import { LocationId, NpcId, Season, SettlementId } from '@/core';
import { LifeStage, NpcAppearance, RaceId } from '@/data/definitions/races';
import {
  NpcActivity,
  OccupationId,
  ScheduleTargetZone,
  ShiftType,
} from '@/data/definitions/occupations';
import {
  NpcEmotionState,
  NpcPersonalGoal,
  NpcPersonality,
  NpcTastes,
  UtilityActionId,
} from '@/data/schemas/npcPhase3Schema';
import { NpcMemoryBank } from '@/simulation/npc/MemorySystem';
import { TileCoord } from '@/world/types';

export type LodTier = 0 | 1 | 2 | 3;

export type NpcFacing = 'up' | 'down' | 'left' | 'right';

export interface NpcNeeds {
  energy: number; // 0..100
  hunger: number; // 0..100 (100 = satiated, 0 = hungry)
  social: number; // 0..100
  mood: number; // 0..100
}

export interface NpcBirthday {
  readonly day: number; // 1..28
  readonly season: Season;
}

export interface NpcTravelRoute {
  readonly originSettlementId: SettlementId;
  readonly destinationSettlementId: SettlementId;
  readonly settlementPath: readonly SettlementId[];
  readonly waypoints: readonly TileCoord[];
  waypointIndex: number;
  progress01: number;
  readonly totalDistanceTiles: number;
  readonly tilesPerGameMinute: number;
  readonly legCount: number;
}

/**
 * Lightweight persistent NPC descriptor kept for every resident in the world (2,000+ NPCs).
 * Survives Ring 3 eviction & LOD dehydration with zero data loss.
 */
export interface NpcRosterDescriptor {
  readonly id: NpcId;
  readonly givenName: string;
  readonly familyName: string;
  readonly fullName: string;
  readonly raceId: RaceId;
  ageYears: number;
  lifeStage: LifeStage;
  readonly birthday: NpcBirthday;
  readonly occupationId: OccupationId;
  readonly socialTier: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly shift: ShiftType;
  readonly settlementRoleTitle: string;
  readonly homeSettlementId: SettlementId;
  readonly homeLocationId: LocationId;
  readonly workplaceLocationId: LocationId;
  readonly stationOffset: TileCoord;
  currentSettlementId: SettlementId;
  currentLocationId: LocationId;
  tilePosition: { x: number; y: number };
  readonly equipment: readonly string[];
  readonly appearance: NpcAppearance;
  needs: NpcNeeds;
  readonly personality: NpcPersonality;
  readonly tastes: NpcTastes;
  emotions: NpcEmotionState;
  goals: NpcPersonalGoal[];
  memory: NpcMemoryBank;
  currentActivity: NpcActivity;
  currentScheduleLabel: string;
  currentUtilityAction: UtilityActionId;
  currentUtilityActionStartMinute: number;
  currentUtilityReason: string;
  currentUtilityScore: number;
  isDeltaDirty: boolean;
  lodTier: LodTier;
  travelRoute: NpcTravelRoute | null;
  lastSimulatedMinute: number;
  lastUpdatedDay: number;
}

/**
 * Materialized active entity created ONLY when an NPC enters Ring 1 (Sight) or Ring 2 (Preload).
 * Dropped cleanly back to NpcRosterDescriptor when chunk leaves active rings.
 */
export interface ActiveNpcEntity {
  readonly npcId: NpcId;
  readonly descriptor: NpcRosterDescriptor;
  facing: NpcFacing;
  animPhase: number;
  isMoving: boolean;
  targetTile: TileCoord | null;
  targetZone: ScheduleTargetZone;
  localPath: TileCoord[];
  localPathIndex: number;
  pathCooldownSeconds: number;
  stuckTicks: number;
}

export interface SettlementRosterSummary {
  readonly settlementId: SettlementId;
  readonly npcIds: readonly NpcId[];
  readonly elderNpcId?: NpcId;
  readonly innkeeperNpcId?: NpcId;
  readonly guildReceptionistNpcId?: NpcId;
  readonly raceCounts: Readonly<Record<RaceId, number>>;
  readonly occupationCounts: Readonly<Partial<Record<OccupationId, number>>>;
}

export interface PopulationWorldState {
  readonly seed: string;
  readonly allNpcs: readonly NpcRosterDescriptor[];
  readonly npcById: ReadonlyMap<NpcId, NpcRosterDescriptor>;
  readonly rosterBySettlement: ReadonlyMap<SettlementId, SettlementRosterSummary>;
  readonly travelerNpcIds: readonly NpcId[];
  readonly worldRaceCounts: Readonly<Record<RaceId, number>>;
  readonly worldOccupationCounts: Readonly<Record<OccupationId, number>>;
}

export interface LodPerformanceTelemetry {
  readonly totalPopulation: number;
  readonly materializedCount: number;
  readonly tier0Count: number;
  readonly tier1Count: number;
  readonly tier2Count: number;
  readonly tier3Count: number;
  readonly activeTravelersCount: number;
  readonly lastTickMs: number;
  readonly avgTickMs: number;
  readonly maxTickMs: number;
  readonly totalTicksRun: number;
}

export interface OvernightPopulationReport {
  readonly totalNpcsUpdated: number;
  readonly birthdaysCelebrated: number;
  readonly stageTransitions: number;
  readonly travelersAdvanced: number;
  readonly memoriesPromoted: number;
  readonly memoriesDecayed: number;
  readonly dialoguesPruned: number;
  readonly dayNumber: number;
  readonly season: Season;
  readonly year: number;
}

/** Read-only snapshot for rendering active NPCs on Canvas 2D. */
export interface RenderableNpcSnapshot {
  readonly id: NpcId;
  readonly fullName: string;
  readonly givenName: string;
  readonly raceId: RaceId;
  readonly lifeStage: LifeStage;
  readonly occupationId: OccupationId;
  readonly occupationDisplayName: string;
  readonly settlementRoleTitle: string;
  readonly currentActivity: NpcActivity;
  readonly currentScheduleLabel: string;
  readonly lodTier: LodTier;
  readonly x: number;
  readonly y: number;
  readonly facing: NpcFacing;
  readonly animPhase: number;
  readonly isMoving: boolean;
  readonly appearance: NpcAppearance;
}
