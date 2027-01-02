import {
  ClockSnapshot,
  DAY_START_MINUTE,
  NpcId,
  OvernightPassPayload,
  RegionId,
  SeededRNG,
  SettlementId,
} from '@/core';
import {
  OCCUPATION_DEFINITIONS,
  OccupationId,
} from '@/data/definitions/occupations';
import {
  CHUNK_SIZE,
  ChunkKey,
  ChunkStreamManager,
  MacroWorld,
  StreamingMetrics,
  TileCoord,
  makeChunkKey,
} from '@/world';
import {
  ActiveNpcEntity,
  LodPerformanceTelemetry,
  LodTier,
  NpcFacing,
  NpcRosterDescriptor,
  OvernightPopulationReport,
  PopulationWorldState,
  RenderableNpcSnapshot,
  SettlementRosterSummary,
} from '@/simulation/population/types';
import { generateWorldPopulation } from '@/simulation/population/PopulationGenerator';
import {
  applyNeedsForElapsedMinutes,
  evaluateScheduleSlot,
  isNpcChildOrInfant,
  resolveScheduleDestination,
  runOvernightPopulationPass,
} from '@/simulation/npc/ScheduleSystem';
import {
  NpcSaveDelta,
  ReputationSaveState,
} from '@/data/schemas/npcPhase3Schema';
import {
  AStarPathfinder,
  WalkabilityGrid,
  findNearestWalkableTile,
} from '@/simulation/navigation/AStarPathfinder';
import {
  HierarchicalPathfinder,
  samplePositionAlongWaypoints,
} from '@/simulation/navigation/HierarchicalPathfinder';
import { evaluateUtilityDecision } from '@/simulation/npc/UtilityAI';
import { recordNpcMemory } from '@/simulation/npc/MemorySystem';
import {
  GiftInteractionResult,
  PLAYER_SUBJECT_ID,
  RelationshipGraph,
  RelationshipUpdateResult,
  SocialSeedCandidate,
} from '@/simulation/relationships/RelationshipGraph';
import { ReputationSystem } from '@/simulation/relationships/ReputationSystem';
import {
  DialogueTopicId,
  DialogueTurn,
  OtherNpcSocialContext,
  generateDialogueTurn,
} from '@/simulation/dialogue/DialogueEngine';
import { LiveSpecialtyQuote } from '@/simulation/economy/MarketSystem';

const NPC_WALK_TILES_PER_REAL_SECOND = 2.6;
const NPC_TRAVEL_TILES_PER_GAME_MINUTE = 0.85;
const MAX_ASTAR_SOLVES_PER_TICK = 6;
const TICK_SAMPLE_WINDOW = 60;

export interface DistantSettlementAggregate {
  readonly settlementId: SettlementId;
  readonly totalResidents: number;
  readonly workingCount: number;
  readonly restingCount: number;
  readonly travelingCount: number;
  readonly avgEnergy: number;
  readonly lastSimulatedHour: number;
}

export interface WorldMapTravelerMarker {
  readonly npcId: NpcId;
  readonly fullName: string;
  readonly occupationId: OccupationId;
  readonly x: number;
  readonly y: number;
  readonly originSettlementId: SettlementId;
  readonly destinationSettlementId: SettlementId;
  readonly progress01: number;
}

function resolveFacingFromDelta(dx: number, dy: number, fallback: NpcFacing): NpcFacing {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return fallback;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'down' : 'up';
}

function getChunkKeyForTile(x: number, y: number): ChunkKey {
  return makeChunkKey(Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE));
}

function findNearestSettlementId(world: MacroWorld, pos: TileCoord): SettlementId | null {
  let closestId: SettlementId | null = null;
  let closestDist = Number.POSITIVE_INFINITY;
  for (const s of world.settlements) {
    const dist = Math.hypot(s.center.x - pos.x, s.center.y - pos.y);
    if (dist < closestDist) {
      closestDist = dist;
      closestId = s.id;
    }
  }
  return closestId;
}

function findNearestRegionId(world: MacroWorld, pos: TileCoord): RegionId | null {
  let closestId: RegionId | null = null;
  let closestDistSq = Number.POSITIVE_INFINITY;
  for (const r of world.regions) {
    const dSq = (r.center.x - pos.x) ** 2 + (r.center.y - pos.y) ** 2;
    if (dSq < closestDistSq) {
      closestDistSq = dSq;
      closestId = r.id;
    }
  }
  return closestId;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * 4-Tier Multi-LOD Population Simulation Manager linked directly to ChunkStreamManager.
 * - Tier 0 (Sight Ring): Full tile-by-tile A* & road movement every tick.
 * - Tier 1 (Preload Ring / Same Settlement): Materialized buffer; location & needs updated every 10 game minutes.
 * - Tier 2 (Same Continent / Regional Settlements): Lightweight roster; hourly updates + overnight summary.
 * - Tier 3 (Distant Regions / Other Continent): Aggregate settlement stats + macro caravan/courier schedules.
 */
export class LodSimulationManager {
  readonly world: MacroWorld;
  readonly population: PopulationWorldState;
  readonly localPathfinder: AStarPathfinder;
  readonly roadPathfinder: HierarchicalPathfinder;
  readonly relationships: RelationshipGraph;
  readonly reputation: ReputationSystem;

  private readonly streamManager: ChunkStreamManager;
  private readonly walkabilityGrid: WalkabilityGrid;
  private readonly activeEntities = new Map<NpcId, ActiveNpcEntity>();
  private readonly distantAggregates = new Map<SettlementId, DistantSettlementAggregate>();

  private tier0Ids: NpcId[] = [];
  private tier1Ids: NpcId[] = [];
  private tier2Ids: NpcId[] = [];
  private tier3Ids: NpcId[] = [];
  private tier3TravelerIds: NpcId[] = [];

  private lastSightSignature = '';
  private lastPlayerSettlementId: SettlementId | null = null;
  private lastPlayerRegionId: RegionId | null = null;

  private lastTenMinuteBucket = Math.floor(DAY_START_MINUTE / 10);
  private lastHourBucket = Math.floor(DAY_START_MINUTE / 60);

  private readonly tickDurationsMs: number[] = [];
  private lastTickMs = 0;
  private maxTickMs = 0;
  private totalTicksRun = 0;
  private lastOvernightReport: OvernightPopulationReport | null = null;

  constructor(
    world: MacroWorld,
    streamManager: ChunkStreamManager,
    populationOverride?: PopulationWorldState
  ) {
    this.world = world;
    this.streamManager = streamManager;
    this.population = populationOverride ?? generateWorldPopulation(world);
    this.localPathfinder = new AStarPathfinder();
    this.roadPathfinder = new HierarchicalPathfinder(world);
    this.relationships = new RelationshipGraph();
    this.reputation = new ReputationSystem();
    this.walkabilityGrid = {
      widthTiles: world.widthTiles,
      heightTiles: world.heightTiles,
      getTileAt: (x, y) => this.streamManager.getTileAt(x, y),
    };

    // Deterministically seed NPC <-> NPC village social webs (Family, Colleague, Master/Disciple, Friend, Rival)
    const bySettlement = new Map<SettlementId, SocialSeedCandidate[]>();
    for (const [settlementId, roster] of this.population.rosterBySettlement.entries()) {
      const candidates: SocialSeedCandidate[] = [];
      for (const npcId of roster.npcIds) {
        const npc = this.population.npcById.get(npcId);
        if (npc !== undefined) {
          candidates.push(npc);
        }
      }
      bySettlement.set(settlementId, candidates);
    }
    this.relationships.seedSettlementSocialWebs(bySettlement, world.seed);

    // Seed initial planned road routes for inter-settlement travelers deterministically
    const routeRng = new SeededRNG(`${world.seed}::initial-traveler-routes`);
    this.assignMissingTravelerRoutes(routeRng);

    // Initial LOD synchronization around world spawn
    this.syncWithStreaming(streamManager.getStreamingMetrics(), world.spawnPoint, true);
  }

  /**
   * Synchronizes NPC LOD tiers (0..3) and Materialization/Dehydration with ChunkStreamManager.
   * Zero persistent NPC state is ever lost during dehydration or re-materialization.
   */
  syncWithStreaming(
    metrics: StreamingMetrics,
    playerPosition: TileCoord,
    forceReclassify = false
  ): void {
    const sightSet = new Set<ChunkKey>(metrics.sightKeys);
    const preloadSet = new Set<ChunkKey>(metrics.preloadKeys);

    const playerSettlementId = findNearestSettlementId(this.world, playerPosition);
    const playerRegionId = findNearestRegionId(this.world, playerPosition);
    const playerSettlement =
      playerSettlementId !== null ? this.world.settlementById.get(playerSettlementId) : undefined;
    const isInsidePlayerSettlement =
      playerSettlement !== undefined &&
      Math.hypot(
        playerSettlement.center.x - playerPosition.x,
        playerSettlement.center.y - playerPosition.y
      ) <=
        playerSettlement.radius + CHUNK_SIZE;

    const activeSettlementId = isInsidePlayerSettlement ? playerSettlementId : null;
    const signature = `${metrics.sightKeys.join('|')}#${metrics.preloadKeys.join('|')}#${activeSettlementId ?? 'wild'}#${playerRegionId ?? 'none'}`;

    if (!forceReclassify && signature === this.lastSightSignature) {
      return;
    }

    this.lastSightSignature = signature;
    this.lastPlayerSettlementId = activeSettlementId;
    this.lastPlayerRegionId = playerRegionId;

    const playerRegion =
      playerRegionId !== null ? this.world.regionById.get(playerRegionId) : undefined;
    const playerContinentId = playerRegion?.continentId ?? null;

    const nextTier0: NpcId[] = [];
    const nextTier1: NpcId[] = [];
    const nextTier2: NpcId[] = [];
    const nextTier3: NpcId[] = [];
    const nextTier3Travelers: NpcId[] = [];
    const shouldBeMaterialized = new Set<NpcId>();

    for (const npc of this.population.allNpcs) {
      const chunkKey = getChunkKeyForTile(npc.tilePosition.x, npc.tilePosition.y);
      let nextTier: LodTier;

      if (sightSet.has(chunkKey)) {
        nextTier = 0;
        nextTier0.push(npc.id);
        shouldBeMaterialized.add(npc.id);
      } else if (
        preloadSet.has(chunkKey) ||
        (activeSettlementId !== null && npc.currentSettlementId === activeSettlementId)
      ) {
        nextTier = 1;
        nextTier1.push(npc.id);
        shouldBeMaterialized.add(npc.id);
      } else {
        const npcSettlement = this.world.settlementById.get(npc.currentSettlementId);
        if (
          npcSettlement !== undefined &&
          playerContinentId !== null &&
          (npcSettlement.regionId === playerRegionId ||
            npcSettlement.continentId === playerContinentId)
        ) {
          // Nearby regional / same-continent settlements -> Tier 2; very distant regions -> Tier 3
          const isSameRegion = npcSettlement.regionId === playerRegionId;
          const distToPlayer = Math.hypot(
            npcSettlement.center.x - playerPosition.x,
            npcSettlement.center.y - playerPosition.y
          );
          if (isSameRegion || distToPlayer <= 420) {
            nextTier = 2;
            nextTier2.push(npc.id);
          } else {
            nextTier = 3;
            nextTier3.push(npc.id);
            if (OCCUPATION_DEFINITIONS[npc.occupationId].isInterSettlementTraveler) {
              nextTier3Travelers.push(npc.id);
            }
          }
        } else {
          nextTier = 3;
          nextTier3.push(npc.id);
          if (OCCUPATION_DEFINITIONS[npc.occupationId].isInterSettlementTraveler) {
            nextTier3Travelers.push(npc.id);
          }
        }
      }

      npc.lodTier = nextTier;
    }

    // Dehydrate entities that left Ring 1 / Ring 2 (descriptor retains 100% of persistent data)
    for (const activeId of this.activeEntities.keys()) {
      if (!shouldBeMaterialized.has(activeId)) {
        this.activeEntities.delete(activeId);
      }
    }

    // Materialize newly visible Ring 1 / Ring 2 entities
    for (const npcId of shouldBeMaterialized) {
      if (!this.activeEntities.has(npcId)) {
        const descriptor = this.population.npcById.get(npcId);
        if (descriptor !== undefined) {
          this.materializeNpc(descriptor);
        }
      }
    }

    this.tier0Ids = nextTier0;
    this.tier1Ids = nextTier1;
    this.tier2Ids = nextTier2;
    this.tier3Ids = nextTier3;
    this.tier3TravelerIds = nextTier3Travelers;
  }

  /**
   * Advances Multi-Tier LOD simulation for the current frame.
   * Respects strict per-tier cadences so 2,000+ NPCs run well under 8ms/tick.
   */
  tick(
    deltaRealSeconds: number,
    clock: ClockSnapshot,
    rng: SeededRNG,
    playerPosition?: TileCoord
  ): void {
    const startTime = nowMs();

    const minuteOfDay = clock.minuteOfDay;
    const tenMinuteBucket = Math.floor(minuteOfDay / 10);
    const hourBucket = Math.floor(minuteOfDay / 60);

    // 1. Tier 0 (Sight Ring): fine-grained tile movement & AI every tick
    let astarSolvesRemaining = MAX_ASTAR_SOLVES_PER_TICK;
    for (const npcId of this.tier0Ids) {
      const entity = this.activeEntities.get(npcId);
      if (entity === undefined) continue;
      astarSolvesRemaining = this.tickTier0Entity(
        entity,
        deltaRealSeconds,
        minuteOfDay,
        astarSolvesRemaining,
        rng
      );
    }

    // 2. Utility AI refresh for Tier 0 & Tier 1 + Preload Ring update every 10 game minutes
    if (tenMinuteBucket !== this.lastTenMinuteBucket) {
      const elapsedMinutes = Math.max(10, (tenMinuteBucket - this.lastTenMinuteBucket) * 10);
      this.lastTenMinuteBucket = tenMinuteBucket;
      for (const npcId of this.tier0Ids) {
        const npc = this.population.npcById.get(npcId);
        if (npc !== undefined) {
          this.refreshUtilityDecision(npc, minuteOfDay, rng);
        }
      }
      for (const npcId of this.tier1Ids) {
        const npc = this.population.npcById.get(npcId);
        if (npc !== undefined) {
          this.refreshUtilityDecision(npc, minuteOfDay, rng);
          this.updateTier1Descriptor(npc, minuteOfDay, elapsedMinutes, rng);
        }
      }
    }

    // 3. Tier 2 (Regional Towns) & Tier 3 (Distant Regions + Caravans): hourly update
    if (hourBucket !== this.lastHourBucket) {
      const elapsedMinutes = Math.max(60, (hourBucket - this.lastHourBucket) * 60);
      this.lastHourBucket = hourBucket;

      for (const npcId of this.tier2Ids) {
        const npc = this.population.npcById.get(npcId);
        if (npc !== undefined) {
          this.updateTier2Descriptor(npc, minuteOfDay, elapsedMinutes, rng);
        }
      }

      this.updateTier3MacroLayer(minuteOfDay, elapsedMinutes, hourBucket, rng);

      // Re-sync streaming classification hourly in case traveling Caravans/Couriers entered/exited Sight Ring
      if (playerPosition !== undefined) {
        this.syncWithStreaming(this.streamManager.getStreamingMetrics(), playerPosition, true);
      }
    }

    const duration = nowMs() - startTime;
    this.recordTickDuration(duration);
  }

  /**
   * Executes Overnight Pass across all 4 tiers, resets morning schedules, and re-materializes active rings cleanly.
   */
  onOvernightPass(
    transition: OvernightPassPayload,
    rng: SeededRNG,
    playerPosition?: TileCoord
  ): OvernightPopulationReport {
    const report = runOvernightPopulationPass({
      population: this.population,
      world: this.world,
      transition,
      rng,
    });

    this.lastOvernightReport = report;
    this.lastTenMinuteBucket = Math.floor(DAY_START_MINUTE / 10);
    this.lastHourBucket = Math.floor(DAY_START_MINUTE / 60);

    // Assign fresh morning routes for travelers
    this.assignMissingTravelerRoutes(rng.fork(`overnight-routes:${transition.totalDaysElapsed}`));

    // Clear stale local paths on materialized entities so they start fresh at 06:00
    for (const entity of this.activeEntities.values()) {
      entity.localPath = [];
      entity.localPathIndex = 0;
      entity.targetTile = null;
      entity.isMoving = false;
      entity.pathCooldownSeconds = 0;
      this.snapToWalkableIfLoaded(entity.descriptor);
    }

    if (playerPosition !== undefined) {
      this.syncWithStreaming(this.streamManager.getStreamingMetrics(), playerPosition, true);
    }

    return report;
  }

  getVisibleRenderSnapshots(): readonly RenderableNpcSnapshot[] {
    const list: RenderableNpcSnapshot[] = [];
    for (const npcId of this.tier0Ids) {
      const entity = this.activeEntities.get(npcId);
      if (entity === undefined) continue;
      const d = entity.descriptor;
      const occ = OCCUPATION_DEFINITIONS[d.occupationId];
      list.push({
        id: d.id,
        fullName: d.fullName,
        givenName: d.givenName,
        raceId: d.raceId,
        lifeStage: d.lifeStage,
        occupationId: d.occupationId,
        occupationDisplayName: occ.displayName,
        settlementRoleTitle: d.settlementRoleTitle,
        currentActivity: d.currentActivity,
        currentScheduleLabel: d.currentScheduleLabel,
        lodTier: d.lodTier,
        x: d.tilePosition.x,
        y: d.tilePosition.y,
        facing: entity.facing,
        animPhase: entity.animPhase,
        isMoving: entity.isMoving,
        appearance: d.appearance,
      });
    }
    return list;
  }

  getNearbyNpcs(position: TileCoord, limit = 16): readonly NpcRosterDescriptor[] {
    const candidates: Array<{ readonly npc: NpcRosterDescriptor; readonly distSq: number }> = [];
    for (const entity of this.activeEntities.values()) {
      const d = entity.descriptor;
      const dx = d.tilePosition.x - position.x;
      const dy = d.tilePosition.y - position.y;
      candidates.push({ npc: d, distSq: dx * dx + dy * dy });
    }
    candidates.sort((a, b) => a.distSq - b.distSq);
    return candidates.slice(0, limit).map((c) => c.npc);
  }

  getActiveTravelerMarkers(): readonly WorldMapTravelerMarker[] {
    const markers: WorldMapTravelerMarker[] = [];
    for (const npcId of this.population.travelerNpcIds) {
      const npc = this.population.npcById.get(npcId);
      if (npc === undefined || npc.travelRoute === null) continue;
      markers.push({
        npcId: npc.id,
        fullName: npc.fullName,
        occupationId: npc.occupationId,
        x: npc.tilePosition.x,
        y: npc.tilePosition.y,
        originSettlementId: npc.travelRoute.originSettlementId,
        destinationSettlementId: npc.travelRoute.destinationSettlementId,
        progress01: npc.travelRoute.progress01,
      });
    }
    return markers;
  }

  getNpcById(id: NpcId): NpcRosterDescriptor | undefined {
    return this.population.npcById.get(id);
  }

  getActiveEntity(id: NpcId): ActiveNpcEntity | undefined {
    return this.activeEntities.get(id);
  }

  /**
   * Immediately purges a deceased NPC from materialized active entities and LOD tier buckets.
   */
  retireDeceasedNpc(npcId: NpcId): void {
    this.activeEntities.delete(npcId);
    this.tier0Ids = this.tier0Ids.filter((id) => id !== npcId);
    this.tier1Ids = this.tier1Ids.filter((id) => id !== npcId);
    this.tier2Ids = this.tier2Ids.filter((id) => id !== npcId);
    this.tier3Ids = this.tier3Ids.filter((id) => id !== npcId);
    this.tier3TravelerIds = this.tier3TravelerIds.filter((id) => id !== npcId);
  }

  /**
   * Re-classifies LOD rings after births, deaths, or pioneer arrivals.
   */
  resyncAfterDemographicChange(playerPosition?: TileCoord): void {
    const pos = playerPosition ?? this.world.spawnPoint;
    this.syncWithStreaming(this.streamManager.getStreamingMetrics(), pos, true);
  }

  getSettlementRoster(settlementId: SettlementId): SettlementRosterSummary | undefined {
    return this.population.rosterBySettlement.get(settlementId);
  }

  getDistantAggregates(): ReadonlyMap<SettlementId, DistantSettlementAggregate> {
    return this.distantAggregates;
  }

  getLastOvernightReport(): OvernightPopulationReport | null {
    return this.lastOvernightReport;
  }

  getPerformanceTelemetry(): LodPerformanceTelemetry {
    const sum = this.tickDurationsMs.reduce((acc, v) => acc + v, 0);
    const avg = this.tickDurationsMs.length > 0 ? sum / this.tickDurationsMs.length : 0;

    let activeTravelersCount = 0;
    for (const id of this.population.travelerNpcIds) {
      const npc = this.population.npcById.get(id);
      if (npc !== undefined && npc.travelRoute !== null) {
        activeTravelersCount += 1;
      }
    }

    return {
      totalPopulation: this.population.allNpcs.length,
      materializedCount: this.activeEntities.size,
      tier0Count: this.tier0Ids.length,
      tier1Count: this.tier1Ids.length,
      tier2Count: this.tier2Ids.length,
      tier3Count: this.tier3Ids.length,
      activeTravelersCount,
      lastTickMs: Number(this.lastTickMs.toFixed(3)),
      avgTickMs: Number(avg.toFixed(3)),
      maxTickMs: Number(this.maxTickMs.toFixed(3)),
      totalTicksRun: this.totalTicksRun,
    };
  }

  getLastPlayerContext(): {
    readonly settlementId: SettlementId | null;
    readonly regionId: RegionId | null;
  } {
    return {
      settlementId: this.lastPlayerSettlementId,
      regionId: this.lastPlayerRegionId,
    };
  }

  getNpcSocialCircleDetails(npcId: NpcId): readonly OtherNpcSocialContext[] {
    const edges = this.relationships.getNpcSocialCircle(npcId);
    const results: OtherNpcSocialContext[] = [];
    for (const edge of edges) {
      const other = this.population.npcById.get(edge.targetId as NpcId);
      if (other !== undefined) {
        results.push({ npc: other, edge });
      }
    }
    return results;
  }

  /**
   * Executes a live offline multi-turn conversation turn with an NPC, updating
   * Relationship axes, Short-Term Memory, anti-repeat dialogue history, and delta tracking.
   */
  converseWithNpc(params: {
    readonly npcId: NpcId;
    readonly topic: DialogueTopicId;
    readonly clock: ClockSnapshot;
    readonly weather: string;
    readonly tomorrowWeather: string;
    readonly recentChronicleRumor?: string;
    readonly liveMarketQuote?: LiveSpecialtyQuote | null;
    readonly rng: SeededRNG;
  }): {
    readonly turn: DialogueTurn;
    readonly relationship: RelationshipUpdateResult | null;
  } | null {
    const npc = this.population.npcById.get(params.npcId);
    if (npc === undefined) return null;

    const settlement =
      this.world.settlementById.get(npc.currentSettlementId) ??
      this.world.settlementById.get(npc.homeSettlementId) ??
      this.world.settlements[0];
    if (settlement === undefined) return null;

    const region = this.world.regionById.get(settlement.regionId) ?? this.world.regions[0];
    if (region === undefined) return null;

    const workplace = settlement.locations.find((l) => l.id === npc.workplaceLocationId);
    const socialCircle = this.getNpcSocialCircleDetails(npc.id);
    const playerEdge = this.relationships.getPlayerRelationship(npc.id);
    const settlementRep = this.reputation.getSettlementReputation(settlement.id);

    const turn = generateDialogueTurn({
      topic: params.topic,
      speaker: {
        npc,
        personality: npc.personality,
        tastes: npc.tastes,
        emotions: npc.emotions,
        goals: npc.goals,
        memory: npc.memory,
        playerRelationship: playerEdge,
        socialCircle,
      },
      worldCtx: {
        world: this.world,
        clock: params.clock,
        weather: params.weather,
        tomorrowWeather: params.tomorrowWeather,
        settlement,
        region,
        workplaceName: workplace?.name ?? `${settlement.name} Square`,
        settlementReputation: settlementRep,
        kingdomReputation: this.reputation.getKingdomReputation(),
        playerSocialTier: this.reputation.getPlayerSocialTier(),
        recentChronicleRumor: params.recentChronicleRumor,
        liveMarketQuote: params.liveMarketQuote,
      },
      rng: params.rng,
    });

    // Apply gentle organic bond gain & record daily conversation memory once per day
    let relationshipUpdate: RelationshipUpdateResult | null = null;
    if (params.topic === 'opening' || params.topic === 'daily_chat') {
      const chattedToday = npc.memory.shortTerm.some(
        (m) =>
          m.category === 'conversation' &&
          m.subjectId === PLAYER_SUBJECT_ID &&
          m.totalDayStamp === params.clock.totalDaysElapsed
      );
      if (!chattedToday) {
        relationshipUpdate = this.relationships.applyPlayerInteraction(
          npc.id,
          { friendship: 3, trust: 2, respect: 1 },
          params.clock.totalDaysElapsed
        );
        this.reputation.adjustSettlementReputation(settlement.id, 1);
        recordNpcMemory(
          npc.memory,
          npc.id,
          {
            day: params.clock.day,
            season: params.clock.season,
            year: params.clock.year,
            totalDayStamp: params.clock.totalDaysElapsed,
            category: 'conversation',
            summary: `Shared a pleasant chat with the traveler in ${settlement.name} during ${params.weather}.`,
            subjectId: PLAYER_SUBJECT_ID,
            importance: 4,
            emotionalValence: 30,
            emotionTag: 'contentment',
          },
          npc.emotions
        );
      }
    } else if (params.topic === 'lore_history' || params.topic === 'apprenticeship') {
      relationshipUpdate = this.relationships.applyPlayerInteraction(
        npc.id,
        { respect: 2, friendship: 1 },
        params.clock.totalDaysElapsed
      );
    }

    npc.needs.social = Math.min(100, npc.needs.social + 4);
    npc.isDeltaDirty = true;

    return { turn, relationship: relationshipUpdate };
  }

  /**
   * Gives an item to an NPC, evaluating Gift Preferences, updating Relationships, Reputation,
   * Emotions, and Two-Tier Memory, and generating an in-character voiced Gift Reaction turn.
   */
  giveGiftToNpc(params: {
    readonly npcId: NpcId;
    readonly itemName: string;
    readonly clock: ClockSnapshot;
    readonly weather: string;
    readonly tomorrowWeather: string;
    readonly rng: SeededRNG;
  }): {
    readonly giftResult: GiftInteractionResult;
    readonly turn: DialogueTurn;
  } | null {
    const npc = this.population.npcById.get(params.npcId);
    if (npc === undefined) return null;

    const settlement =
      this.world.settlementById.get(npc.currentSettlementId) ??
      this.world.settlementById.get(npc.homeSettlementId) ??
      this.world.settlements[0];
    if (settlement === undefined) return null;

    const region = this.world.regionById.get(settlement.regionId) ?? this.world.regions[0];
    if (region === undefined) return null;

    const giftResult = this.relationships.applyPlayerGift({
      npcId: npc.id,
      npcName: npc.fullName,
      tastes: npc.tastes,
      memory: npc.memory,
      emotions: npc.emotions,
      itemName: params.itemName,
      clock: params.clock,
    });

    const repDelta =
      giftResult.reactionTier === 'loved'
        ? 4
        : giftResult.reactionTier === 'liked'
          ? 2
          : giftResult.reactionTier === 'disliked'
            ? -2
            : 1;
    this.reputation.adjustSettlementReputation(settlement.id, repDelta);

    const workplace = settlement.locations.find((l) => l.id === npc.workplaceLocationId);
    const turn = generateDialogueTurn({
      topic: 'gift_reaction',
      speaker: {
        npc,
        personality: npc.personality,
        tastes: npc.tastes,
        emotions: npc.emotions,
        goals: npc.goals,
        memory: npc.memory,
        playerRelationship: giftResult.relationship.edge,
        socialCircle: this.getNpcSocialCircleDetails(npc.id),
      },
      worldCtx: {
        world: this.world,
        clock: params.clock,
        weather: params.weather,
        tomorrowWeather: params.tomorrowWeather,
        settlement,
        region,
        workplaceName: workplace?.name ?? `${settlement.name} Square`,
        settlementReputation: this.reputation.getSettlementReputation(settlement.id),
        kingdomReputation: this.reputation.getKingdomReputation(),
        playerSocialTier: this.reputation.getPlayerSocialTier(),
      },
      rng: params.rng,
      giftContext: {
        itemName: params.itemName,
        reactionTier: giftResult.reactionTier,
        milestoneReached: giftResult.relationship.milestoneReached,
        newHeartTier: giftResult.relationship.edge.heartTier,
      },
    });

    npc.isDeltaDirty = true;
    return { giftResult, turn };
  }

  /**
   * Exports a compact Save Schema v2 npcDeltas map containing ONLY NPCs whose
   * memories, relationships, dialogue history, or states diverged from baseline.
   */
  exportNpcDeltas(): Record<string, NpcSaveDelta> {
    const deltas: Record<string, NpcSaveDelta> = {};
    for (const npc of this.population.allNpcs) {
      const playerRel = this.relationships.exportPlayerEdgeIfDirty(npc.id);
      const hasMemoryOrDialogue =
        npc.memory.shortTerm.length > 0 ||
        npc.memory.longTerm.length > 1 ||
        npc.memory.recentDialogueIds.length > 0;

      if (!npc.isDeltaDirty && playerRel === undefined && !hasMemoryOrDialogue) {
        continue;
      }

      deltas[npc.id] = {
        npcId: npc.id,
        needs: { ...npc.needs },
        emotions: { ...npc.emotions },
        shortTermMemories: npc.memory.shortTerm.map((m) => ({ ...m })),
        longTermMemories: npc.memory.longTerm.map((m) => ({ ...m })),
        recentDialogueIds: npc.memory.recentDialogueIds.map((r) => ({ ...r })),
        ...(playerRel !== undefined ? { playerRelationship: { ...playerRel, tags: [...playerRel.tags] } } : {}),
        ageYears: npc.ageYears,
        lifeStage: npc.lifeStage,
        lastUtilityAction: npc.currentUtilityAction,
        lastUpdatedDay: npc.lastUpdatedDay,
      };
    }
    return deltas;
  }

  /**
   * Applies compact Schema v2 npcDeltas + Reputation state onto deterministically regenerated NPCs.
   */
  applyNpcDeltas(
    deltas: Readonly<Record<string, NpcSaveDelta>>,
    reputationDelta?: ReputationSaveState
  ): number {
    this.reputation.restoreSaveState(reputationDelta);

    let applied = 0;
    for (const [npcKey, patch] of Object.entries(deltas)) {
      const npc = this.population.npcById.get(npcKey as NpcId);
      if (npc === undefined) continue;

      if (patch.needs !== undefined) {
        npc.needs = { ...patch.needs };
      }
      if (patch.emotions !== undefined) {
        npc.emotions = { ...patch.emotions };
      }
      if (patch.shortTermMemories !== undefined) {
        npc.memory.shortTerm = patch.shortTermMemories.map((m) => ({ ...m }));
      }
      if (patch.longTermMemories !== undefined) {
        npc.memory.longTerm = patch.longTermMemories.map((m) => ({ ...m }));
      }
      if (patch.recentDialogueIds !== undefined) {
        npc.memory.recentDialogueIds = patch.recentDialogueIds.map((r) => ({ ...r }));
      }
      if (patch.playerRelationship !== undefined) {
        this.relationships.restorePlayerEdge(npc.id, patch.playerRelationship);
      }
      if (patch.ageYears !== undefined) {
        npc.ageYears = patch.ageYears;
      }
      if (patch.lifeStage !== undefined) {
        npc.lifeStage = patch.lifeStage;
      }
      if (patch.lastUtilityAction !== undefined) {
        npc.currentUtilityAction = patch.lastUtilityAction;
      }
      if (patch.lastUpdatedDay !== undefined) {
        npc.lastUpdatedDay = patch.lastUpdatedDay;
      }
      npc.memory.nextMemorySeq =
        npc.memory.shortTerm.length + npc.memory.longTerm.length + 1;
      npc.isDeltaDirty = true;
      applied += 1;
    }

    return applied;
  }

  private refreshUtilityDecision(
    npc: NpcRosterDescriptor,
    minuteOfDay: number,
    rng: SeededRNG
  ): void {
    const slot = evaluateScheduleSlot(npc, minuteOfDay);
    const decision = evaluateUtilityDecision({
      occupationId: npc.occupationId,
      isChildOrInfant: isNpcChildOrInfant(npc),
      needs: npc.needs,
      personality: npc.personality,
      emotions: npc.emotions,
      goals: npc.goals,
      scheduleSlot: slot,
      minuteOfDay,
      currentAction: npc.currentUtilityAction,
      currentActionStartedMinute: npc.currentUtilityActionStartMinute,
      rng,
    });
    if (decision.action !== npc.currentUtilityAction) {
      npc.currentUtilityAction = decision.action;
      npc.currentUtilityActionStartMinute = minuteOfDay;
    }
    npc.currentUtilityReason = decision.reason;
    npc.currentUtilityScore = decision.score;
  }

  private materializeNpc(descriptor: NpcRosterDescriptor): ActiveNpcEntity {
    this.snapToWalkableIfLoaded(descriptor);
    const slot = evaluateScheduleSlot(descriptor, descriptor.lastSimulatedMinute);
    const entity: ActiveNpcEntity = {
      npcId: descriptor.id,
      descriptor,
      facing: 'down',
      animPhase: 0,
      isMoving: false,
      targetTile: null,
      targetZone: slot.targetZone,
      localPath: [],
      localPathIndex: 0,
      pathCooldownSeconds: 0,
      stuckTicks: 0,
    };
    this.activeEntities.set(descriptor.id, entity);
    return entity;
  }

  private snapToWalkableIfLoaded(descriptor: NpcRosterDescriptor): void {
    const currentTile = this.streamManager.getTileAt(
      descriptor.tilePosition.x,
      descriptor.tilePosition.y
    );
    if (currentTile !== undefined && !currentTile.walkable) {
      const safe = findNearestWalkableTile(
        this.walkabilityGrid,
        descriptor.tilePosition.x,
        descriptor.tilePosition.y,
        5
      );
      if (safe !== null) {
        descriptor.tilePosition.x = safe.x;
        descriptor.tilePosition.y = safe.y;
      }
    }
  }

  private tickTier0Entity(
    entity: ActiveNpcEntity,
    deltaRealSeconds: number,
    minuteOfDay: number,
    astarSolvesRemaining: number,
    rng: SeededRNG
  ): number {
    const d = entity.descriptor;
    const elapsedGameMinutes = Math.max(0, minuteOfDay - d.lastSimulatedMinute);
    if (elapsedGameMinutes > 0) {
      applyNeedsForElapsedMinutes(d, d.currentActivity, elapsedGameMinutes);
      d.lastSimulatedMinute = minuteOfDay;
    }

    const dest = resolveScheduleDestination(d, minuteOfDay, this.world);
    const slot = dest.slot;
    d.currentScheduleLabel = slot.label;

    // Handle inter-settlement travelers (Couriers, CaravanMerchants, RoadPatrol, TravelingBards)
    if (slot.targetZone === 'road_travel') {
      if (d.travelRoute === null) {
        this.planRouteForTraveler(d, rng);
      }
      if (d.travelRoute !== null) {
        d.currentActivity = 'traveling_route';
        const prevX = d.tilePosition.x;
        const prevY = d.tilePosition.y;
        const stepTiles = NPC_WALK_TILES_PER_REAL_SECOND * 1.15 * deltaRealSeconds;
        this.advanceTravelRouteByTiles(d, stepTiles, rng);
        const dx = d.tilePosition.x - prevX;
        const dy = d.tilePosition.y - prevY;
        entity.facing = resolveFacingFromDelta(dx, dy, entity.facing);
        entity.isMoving = Math.hypot(dx, dy) > 0.002;
        if (entity.isMoving) {
          entity.animPhase = (entity.animPhase + deltaRealSeconds * 6.5) % (Math.PI * 2);
        }
        return astarSolvesRemaining;
      }
    }

    // Standard local schedule movement using AStarPathfinder on loaded chunks
    entity.pathCooldownSeconds = Math.max(0, entity.pathCooldownSeconds - deltaRealSeconds);

    const desiredGoal = this.computeLocalGoalWithWorkRoam(entity, dest.targetTile, minuteOfDay);
    const distToGoal = Math.hypot(
      desiredGoal.x - d.tilePosition.x,
      desiredGoal.y - d.tilePosition.y
    );

    if (distToGoal <= 0.45) {
      // Arrived at scheduled destination
      d.currentSettlementId = dest.settlementId;
      d.currentLocationId = dest.locationId;
      d.currentActivity = slot.activity;
      entity.isMoving = false;
      entity.localPath = [];
      entity.localPathIndex = 0;
      entity.targetTile = desiredGoal;
      entity.targetZone = slot.targetZone;
      return astarSolvesRemaining;
    }

    // Need a new or refreshed A* path?
    const goalChanged =
      entity.targetTile === null ||
      entity.targetTile.x !== desiredGoal.x ||
      entity.targetTile.y !== desiredGoal.y ||
      entity.targetZone !== slot.targetZone;

    if (
      (goalChanged || entity.localPathIndex >= entity.localPath.length) &&
      entity.pathCooldownSeconds <= 0 &&
      astarSolvesRemaining > 0
    ) {
      const result = this.localPathfinder.findPath(
        this.walkabilityGrid,
        { x: Math.round(d.tilePosition.x), y: Math.round(d.tilePosition.y) },
        desiredGoal,
        { maxExpandedNodes: 240, goalSnapRadius: 4 }
      );
      astarSolvesRemaining -= 1;
      entity.targetTile = desiredGoal;
      entity.targetZone = slot.targetZone;
      entity.localPath = result.waypoints;
      entity.localPathIndex = 0;
      entity.pathCooldownSeconds = result.found ? 1.8 : 2.8;
    }

    // Walk smoothly along A* waypoints
    const nextWaypoint = entity.localPath[entity.localPathIndex];
    if (nextWaypoint !== undefined) {
      const dx = nextWaypoint.x - d.tilePosition.x;
      const dy = nextWaypoint.y - d.tilePosition.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = NPC_WALK_TILES_PER_REAL_SECOND * deltaRealSeconds;

      d.currentActivity =
        slot.activity === 'patrolling' ? 'patrolling' : 'commuting';
      entity.facing = resolveFacingFromDelta(dx, dy, entity.facing);
      entity.isMoving = true;
      entity.animPhase = (entity.animPhase + deltaRealSeconds * 6.0) % (Math.PI * 2);

      if (dist <= stepDist) {
        d.tilePosition.x = nextWaypoint.x;
        d.tilePosition.y = nextWaypoint.y;
        entity.localPathIndex += 1;
      } else {
        d.tilePosition.x += (dx / dist) * stepDist;
        d.tilePosition.y += (dy / dist) * stepDist;
      }
    } else {
      // Waiting for next pathfinding budget slot
      entity.isMoving = false;
      d.currentActivity = slot.activity;
    }

    return astarSolvesRemaining;
  }

  private computeLocalGoalWithWorkRoam(
    entity: ActiveNpcEntity,
    baseTarget: TileCoord,
    minuteOfDay: number
  ): TileCoord {
    const d = entity.descriptor;
    const slot = evaluateScheduleSlot(d, minuteOfDay);
    if (slot.activity === 'sleeping' || slot.activity === 'resting') {
      return baseTarget;
    }

    // Subtle deterministic bustle shift every ~15 game minutes around work/patrol/plaza station
    const roamPeriod = slot.activity === 'patrolling' ? 10 : 18;
    const bucket = Math.floor(minuteOfDay / roamPeriod);
    const idSeed = d.id.charCodeAt(d.id.length - 1) + d.id.length * 13;
    const phase = (bucket + idSeed) % 5;

    const offsets: readonly TileCoord[] = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: -2, y: 1 },
      { x: 1, y: -1 },
      { x: -1, y: 2 },
    ];
    const delta = offsets[phase] ?? { x: 0, y: 0 };
    return {
      x: Math.max(2, Math.min(this.world.widthTiles - 3, baseTarget.x + delta.x)),
      y: Math.max(2, Math.min(this.world.heightTiles - 3, baseTarget.y + delta.y)),
    };
  }

  private updateTier1Descriptor(
    npc: NpcRosterDescriptor,
    minuteOfDay: number,
    elapsedMinutes: number,
    rng: SeededRNG
  ): void {
    const dest = resolveScheduleDestination(npc, minuteOfDay, this.world);
    npc.currentScheduleLabel = dest.slot.label;
    npc.lastSimulatedMinute = minuteOfDay;

    if (dest.slot.targetZone === 'road_travel') {
      if (npc.travelRoute === null) {
        this.planRouteForTraveler(npc, rng);
      }
      if (npc.travelRoute !== null) {
        npc.currentActivity = 'traveling_route';
        this.advanceTravelRouteByTiles(
          npc,
          npc.travelRoute.tilesPerGameMinute * elapsedMinutes,
          rng
        );
        applyNeedsForElapsedMinutes(npc, npc.currentActivity, elapsedMinutes);
        return;
      }
    }

    // Move smoothly toward scheduled location by 10-minute travel budget (~16 tiles)
    const maxStep = 16;
    const dx = dest.targetTile.x - npc.tilePosition.x;
    const dy = dest.targetTile.y - npc.tilePosition.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= maxStep) {
      npc.tilePosition.x = dest.targetTile.x;
      npc.tilePosition.y = dest.targetTile.y;
      npc.currentSettlementId = dest.settlementId;
      npc.currentLocationId = dest.locationId;
      npc.currentActivity = dest.slot.activity;
    } else {
      npc.tilePosition.x += (dx / dist) * maxStep;
      npc.tilePosition.y += (dy / dist) * maxStep;
      npc.currentActivity = 'commuting';
    }

    applyNeedsForElapsedMinutes(npc, npc.currentActivity, elapsedMinutes);
  }

  private updateTier2Descriptor(
    npc: NpcRosterDescriptor,
    minuteOfDay: number,
    elapsedMinutes: number,
    rng: SeededRNG
  ): void {
    const dest = resolveScheduleDestination(npc, minuteOfDay, this.world);
    npc.currentScheduleLabel = dest.slot.label;
    npc.lastSimulatedMinute = minuteOfDay;

    if (dest.slot.targetZone === 'road_travel') {
      if (npc.travelRoute === null) {
        this.planRouteForTraveler(npc, rng);
      }
      if (npc.travelRoute !== null) {
        npc.currentActivity = 'traveling_route';
        this.advanceTravelRouteByTiles(
          npc,
          npc.travelRoute.tilesPerGameMinute * elapsedMinutes,
          rng
        );
        applyNeedsForElapsedMinutes(npc, npc.currentActivity, elapsedMinutes);
        return;
      }
    }

    // Hourly snap to scheduled settlement location
    npc.currentSettlementId = dest.settlementId;
    npc.currentLocationId = dest.locationId;
    npc.tilePosition.x = dest.targetTile.x;
    npc.tilePosition.y = dest.targetTile.y;
    npc.currentActivity = dest.slot.activity;
    applyNeedsForElapsedMinutes(npc, npc.currentActivity, elapsedMinutes);
  }

  private updateTier3MacroLayer(
    minuteOfDay: number,
    elapsedMinutes: number,
    hourBucket: number,
    rng: SeededRNG
  ): void {
    // 1. Advance distant caravans, couriers, road patrols, and bards along the macro road graph
    for (const npcId of this.tier3TravelerIds) {
      const npc = this.population.npcById.get(npcId);
      if (npc === undefined) continue;
      const slot = evaluateScheduleSlot(npc, minuteOfDay);
      npc.currentScheduleLabel = slot.label;
      npc.lastSimulatedMinute = minuteOfDay;

      if (slot.targetZone === 'road_travel') {
        if (npc.travelRoute === null) {
          this.planRouteForTraveler(npc, rng);
        }
        if (npc.travelRoute !== null) {
          npc.currentActivity = 'traveling_route';
          this.advanceTravelRouteByTiles(
            npc,
            npc.travelRoute.tilesPerGameMinute * elapsedMinutes,
            rng
          );
        }
      } else {
        npc.currentActivity = slot.activity;
      }
    }

    // 2. Compute lightweight per-settlement aggregate statistics for Tier 3 communities
    const grouped = new Map<
      SettlementId,
      { total: number; working: number; resting: number; traveling: number; energySum: number }
    >();

    for (const npcId of this.tier3Ids) {
      const npc = this.population.npcById.get(npcId);
      if (npc === undefined) continue;
      const slot = evaluateScheduleSlot(npc, minuteOfDay);
      npc.currentActivity = slot.activity;
      npc.currentScheduleLabel = slot.label;
      npc.lastSimulatedMinute = minuteOfDay;

      let bucket = grouped.get(npc.currentSettlementId);
      if (bucket === undefined) {
        bucket = { total: 0, working: 0, resting: 0, traveling: 0, energySum: 0 };
        grouped.set(npc.currentSettlementId, bucket);
      }
      bucket.total += 1;
      bucket.energySum += npc.needs.energy;
      if (slot.activity === 'working' || slot.activity === 'patrolling') {
        bucket.working += 1;
      } else if (slot.activity === 'traveling_route') {
        bucket.traveling += 1;
      } else if (slot.activity === 'sleeping' || slot.activity === 'resting') {
        bucket.resting += 1;
      }
    }

    this.distantAggregates.clear();
    for (const [settlementId, b] of grouped.entries()) {
      this.distantAggregates.set(settlementId, {
        settlementId,
        totalResidents: b.total,
        workingCount: b.working,
        restingCount: b.resting,
        travelingCount: b.traveling,
        avgEnergy: b.total > 0 ? Math.round(b.energySum / b.total) : 85,
        lastSimulatedHour: hourBucket,
      });
    }
  }

  private assignMissingTravelerRoutes(rng: SeededRNG): void {
    for (const npcId of this.population.travelerNpcIds) {
      const npc = this.population.npcById.get(npcId);
      if (npc === undefined || npc.travelRoute !== null || isNpcChildOrInfant(npc)) {
        continue;
      }
      this.planRouteForTraveler(npc, rng);
    }
  }

  private planRouteForTraveler(npc: NpcRosterDescriptor, rng: SeededRNG): void {
    const occ = OCCUPATION_DEFINITIONS[npc.occupationId];
    if (!occ.isInterSettlementTraveler) {
      return;
    }
    const prevLegs = npc.travelRoute?.legCount ?? 0;
    const speedMultiplier = npc.occupationId === 'Courier' ? 1.25 : 1.0;
    const route = this.roadPathfinder.planTravelerRoute({
      fromSettlementId: npc.currentSettlementId,
      rng,
      allowSeaRoutes: occ.canCrossSeaRoutes,
      tilesPerGameMinute: NPC_TRAVEL_TILES_PER_GAME_MINUTE * speedMultiplier,
      legCount: prevLegs,
    });
    if (route !== null) {
      npc.travelRoute = route;
    }
  }

  private advanceTravelRouteByTiles(
    npc: NpcRosterDescriptor,
    tilesDelta: number,
    rng: SeededRNG
  ): void {
    const route = npc.travelRoute;
    if (route === null || tilesDelta <= 0) {
      return;
    }

    const deltaProgress = tilesDelta / Math.max(1, route.totalDistanceTiles);
    const nextProgress = route.progress01 + deltaProgress;

    if (nextProgress >= 1) {
      const destSettlement = this.world.settlementById.get(route.destinationSettlementId);
      if (destSettlement !== undefined) {
        npc.currentSettlementId = destSettlement.id;
        npc.tilePosition.x = destSettlement.center.x + npc.stationOffset.x;
        npc.tilePosition.y = destSettlement.center.y + npc.stationOffset.y;
        const plaza = destSettlement.locations.find((l) => l.kind === 'Plaza');
        if (plaza !== undefined) {
          npc.currentLocationId = plaza.id;
        }
      }
      // Immediately queue next connecting leg so trade caravans & couriers stay in motion
      const occ = OCCUPATION_DEFINITIONS[npc.occupationId];
      const nextRoute = this.roadPathfinder.planTravelerRoute({
        fromSettlementId: npc.currentSettlementId,
        rng,
        allowSeaRoutes: occ.canCrossSeaRoutes,
        tilesPerGameMinute: route.tilesPerGameMinute,
        legCount: route.legCount + 1,
      });
      npc.travelRoute = nextRoute;
      return;
    }

    route.progress01 = nextProgress;
    const sampled = samplePositionAlongWaypoints(route.waypoints, nextProgress);
    route.waypointIndex = Math.min(route.waypoints.length - 1, sampled.segmentIndex + 1);
    npc.tilePosition.x = sampled.x;
    npc.tilePosition.y = sampled.y;
  }

  private recordTickDuration(durationMs: number): void {
    this.lastTickMs = durationMs;
    this.totalTicksRun += 1;
    if (durationMs > this.maxTickMs) {
      this.maxTickMs = durationMs;
    }
    this.tickDurationsMs.push(durationMs);
    if (this.tickDurationsMs.length > TICK_SAMPLE_WINDOW) {
      this.tickDurationsMs.shift();
    }
  }
}
