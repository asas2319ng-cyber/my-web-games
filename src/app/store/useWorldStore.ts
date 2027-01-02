import { create } from 'zustand';
import { NpcId, SeededRNG, SettlementId, WaystoneId } from '@/core';
import { ItemQuality } from '@/data/definitions/items';
import {
  NpcRelationshipEdge,
} from '@/data/schemas/npcPhase3Schema';
import {
  ChunkDelta,
  ChunkKey,
  ChunkStreamManager,
  LoadedChunk,
  MacroWorld,
  StreamingMetrics,
  TileCoord,
  WaystoneNode,
  WaystoneSystem,
  generateMacroWorld,
} from '@/world';
import {
  BankAccountState,
  BusinessEntity,
  BusinessKind,
  CaravanDisruptionEvent,
  CaravanInstance,
  CompletedCaravanTrade,
  DialogueTopicId,
  DialogueTurn,
  EconomyActionFeedback,
  EconomySimulationManager,
  FamilyManager,
  FamilyMemberRecord,
  FamilyTreeSnapshot,
  LodPerformanceTelemetry,
  LodSimulationManager,
  NpcRosterDescriptor,
  OtherNpcSocialContext,
  OvernightConsignmentOrder,
  OvernightEconomySummary,
  OvernightFamilyReport,
  PlayerCourtshipState,
  PlayerProposalResult,
  PlayerSatchelSlot,
  RegionalEconomySummary,
  RenderableNpcSnapshot,
  ReputationSummarySnapshot,
  SettlementMarket,
  SettlementRosterSummary,
  SettlementShopStatus,
  SettlementTreasury,
  WorldMapTravelerMarker,
} from '@/simulation';
import {
  WORLD_SAVE_SCHEMA_VERSION,
  loadWorldFromIndexedDB,
  saveWorldToIndexedDB,
  serializeWorldState,
} from '@/persistence/worldSerializer';
import {
  getSimulationEngine,
  useSimulationStore,
} from '@/app/store/useSimulationStore';

export type ActiveModalKind =
  | 'none'
  | 'world_map'
  | 'chronicle'
  | 'npc_profile'
  | 'dialogue'
  | 'economy'
  | 'save_load';

export type FacingDirection = 'up' | 'down' | 'left' | 'right';

export const DEFAULT_LOCAL_VIEWPORT_TILES = {
  widthTiles: 48,
  heightTiles: 30,
} as const;

export const DEFAULT_SAVE_SLOT = 'living-world-main';

type EvictionListener = (key: ChunkKey) => void;
type InvalidationListener = (key: ChunkKey) => void;

const evictionListeners = new Set<EvictionListener>();
const invalidationListeners = new Set<InvalidationListener>();

export function subscribeChunkEviction(listener: EvictionListener): () => void {
  evictionListeners.add(listener);
  return () => {
    evictionListeners.delete(listener);
  };
}

export function subscribeChunkInvalidation(listener: InvalidationListener): () => void {
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

const DEFAULT_WORLD_SEED = 'living-world-v3-hearth';

let activeWorld: MacroWorld = generateMacroWorld({
  seed: DEFAULT_WORLD_SEED,
  targetSettlementCount: 78,
});

function createStreamManager(
  world: MacroWorld,
  initialDeltas?: Readonly<Record<string, ChunkDelta>>
): ChunkStreamManager {
  return new ChunkStreamManager(world, {
    preloadMarginChunks: 1,
    directionalLookaheadChunks: 1,
    preloadBudgetPerUpdate: 2,
    maxLoadedChunks: 48,
    evictionMarginChunks: 2,
    initialDeltas,
    onChunkEvicted: (key) => {
      for (const listener of evictionListeners) {
        listener(key);
      }
    },
  });
}

let activeStreamManager: ChunkStreamManager = createStreamManager(activeWorld);
let activeWaystoneSystem: WaystoneSystem = new WaystoneSystem(activeWorld);
let currentViewportTiles: { widthTiles: number; heightTiles: number } = {
  ...DEFAULT_LOCAL_VIEWPORT_TILES,
};

const initialMetrics = activeStreamManager.ensureSightRingLoaded(
  activeWorld.spawnPoint.x,
  activeWorld.spawnPoint.y,
  currentViewportTiles
);

let activeLodManager: LodSimulationManager = new LodSimulationManager(
  activeWorld,
  activeStreamManager
);
activeLodManager.syncWithStreaming(initialMetrics, activeWorld.spawnPoint, true);

let activeEconomyManager: EconomySimulationManager = new EconomySimulationManager({
  world: activeWorld,
  population: activeLodManager.population,
  pathfinder: activeLodManager.roadPathfinder,
});

function createFamilyManager(
  world: MacroWorld,
  lodManager: LodSimulationManager,
  economyManager: EconomySimulationManager
): FamilyManager {
  return new FamilyManager({
    world,
    population: lodManager.population,
    relationships: lodManager.relationships,
    regionalEconomy: economyManager.regional,
    tradeRoutes: economyManager.tradeRoutes,
    onPlayerInheritGold: (amountGold) => {
      economyManager.creditPlayerGold(amountGold);
    },
    onNpcRetired: (npcId) => {
      lodManager.retireDeceasedNpc(npcId);
    },
  });
}

let activeFamilyManager: FamilyManager = createFamilyManager(
  activeWorld,
  activeLodManager,
  activeEconomyManager
);

const initialNearbyNpcs = activeLodManager.getNearbyNpcs(activeWorld.spawnPoint, 18);
const initialSelectedNpcId: NpcId | null = initialNearbyNpcs[0]?.id ?? null;

let dialogueTurnCounter = 0;

export interface SaveStatusInfo {
  readonly schemaVersion: number;
  readonly slotId: string;
  readonly bytes: number;
  readonly savedAtIso: string;
  readonly deltaCount: number;
  readonly npcDeltaCount: number;
}

export interface ActiveDialogueSession {
  readonly npcId: NpcId;
  readonly history: readonly DialogueTurn[];
  readonly latestTurn: DialogueTurn;
  readonly ended: boolean;
}

export interface WorldExplorerState {
  readonly world: MacroWorld;
  readonly playerPosition: TileCoord;
  readonly facing: FacingDirection;
  readonly activeModal: ActiveModalKind;
  readonly showDebugOverlay: boolean;
  readonly showRingOverlay: boolean;
  readonly showNpcLabels: boolean;
  readonly streamingMetrics: StreamingMetrics;
  readonly unlockedWaystoneIds: readonly WaystoneId[];
  readonly selectedSettlementId: SettlementId | null;
  readonly selectedWaystoneId: WaystoneId | null;
  readonly selectedNpcId: NpcId | null;
  readonly dialogueSession: ActiveDialogueSession | null;
  readonly lodTelemetry: LodPerformanceTelemetry;
  readonly nearbyNpcs: readonly NpcRosterDescriptor[];
  readonly populationRevision: number;
  readonly economyRevision: number;
  readonly familyRevision: number;
  readonly playerGold: number;
  readonly deltaCount: number;
  readonly npcDeltaCount: number;
  readonly lastSaveInfo: SaveStatusInfo | null;
  readonly statusBanner: string | null;

  readonly openModal: (modal: Exclude<ActiveModalKind, 'dialogue'>) => void;
  readonly closeModal: () => void;
  readonly toggleDebugOverlay: () => void;
  readonly toggleRingOverlay: () => void;
  readonly toggleNpcLabels: () => void;
  readonly updateViewportTiles: (widthTiles: number, heightTiles: number) => void;
  readonly selectSettlement: (id: SettlementId | null) => void;
  readonly selectWaystone: (id: WaystoneId | null) => void;
  readonly selectNpc: (id: NpcId | null) => void;
  readonly openNpcProfile: (id: NpcId) => void;
  readonly openDialogueWithNpc: (id: NpcId) => void;
  readonly chooseDialogueTopic: (topic: Exclude<DialogueTopicId, 'opening' | 'gift_reaction'>) => void;
  readonly giveGiftInDialogue: (itemName: string) => void;
  readonly interactNearest: () => void;
  readonly movePlayer: (dx: number, dy: number) => void;
  readonly tillCurrentTile: () => void;
  readonly teleportToWaystone: (targetId: WaystoneId) => boolean;
  readonly saveWorld: () => Promise<void>;
  readonly loadWorld: () => Promise<void>;
  readonly dismissStatusBanner: () => void;
  readonly getLoadedChunk: (cx: number, cy: number) => LoadedChunk | undefined;
  readonly isWaystoneUnlocked: (id: WaystoneId) => boolean;
  readonly getNearestSettlement: () => string;
  readonly getNearestSettlementNode: () => { readonly id: SettlementId; readonly name: string };
  readonly getCurrentRegionName: () => string;
  readonly getInteractTargetLabel: () => string;
  readonly getVisibleNpcs: () => readonly RenderableNpcSnapshot[];
  readonly getNpcDetail: (id: NpcId) => NpcRosterDescriptor | undefined;
  readonly getNpcPlayerRelationship: (id: NpcId) => NpcRelationshipEdge;
  readonly getNpcSocialCircle: (id: NpcId) => readonly OtherNpcSocialContext[];
  readonly getCurrentReputationSummary: () => ReputationSummarySnapshot;
  readonly getSettlementRoster: (id: SettlementId) => SettlementRosterSummary | undefined;
  readonly getActiveTravelerMarkers: () => readonly WorldMapTravelerMarker[];

  // Phase 4 Economy read-only snapshots & commands
  readonly getSettlementMarket: (id: SettlementId) => SettlementMarket | undefined;
  readonly getSettlementTreasury: (id: SettlementId) => SettlementTreasury | undefined;
  readonly getSettlementBusinesses: (id: SettlementId) => readonly BusinessEntity[];
  readonly getSettlementShopStatuses: (id: SettlementId) => readonly SettlementShopStatus[];
  readonly getSettlementBankerName: (id: SettlementId) => string | null;
  readonly getActiveCaravans: () => readonly CaravanInstance[];
  readonly getRecentCaravanTrades: () => readonly CompletedCaravanTrade[];
  readonly getRecentCaravanDisruptions: () => readonly CaravanDisruptionEvent[];
  readonly getRegionalEconomySummaries: () => readonly RegionalEconomySummary[];
  readonly getPlayerSatchel: () => readonly PlayerSatchelSlot[];
  readonly getBankAccount: () => BankAccountState;
  readonly getPendingConsignments: () => readonly OvernightConsignmentOrder[];
  readonly getLastOvernightEconomySummary: () => OvernightEconomySummary | null;
  readonly buyMarketItem: (settlementId: SettlementId, itemKey: string, quantity: number, quality?: ItemQuality) => EconomyActionFeedback;
  readonly sellMarketItem: (settlementId: SettlementId, itemKey: string, quantity: number, quality?: ItemQuality) => EconomyActionFeedback;
  readonly consignMarketItem: (settlementId: SettlementId, itemKey: string, quality: ItemQuality, quantity: number) => EconomyActionFeedback;
  readonly depositBankGold: (settlementId: SettlementId, amountGold: number) => EconomyActionFeedback;
  readonly withdrawBankGold: (settlementId: SettlementId, amountGold: number) => EconomyActionFeedback;
  readonly depositVaultItem: (settlementId: SettlementId, itemKey: string, quality: ItemQuality, quantity: number) => EconomyActionFeedback;
  readonly withdrawVaultItem: (settlementId: SettlementId, itemKey: string, quality: ItemQuality, quantity: number) => EconomyActionFeedback;
  readonly foundPlayerBusiness: (settlementId: SettlementId, name: string, kind: BusinessKind, initialCapitalGold: number) => EconomyActionFeedback;

  // Phase 5 Family, Dynasty & Generational read-only snapshots & commands
  readonly getFamilyTreeSnapshot: (npcId: NpcId) => FamilyTreeSnapshot | null;
  readonly getNpcFamilyMember: (npcId: NpcId) => FamilyMemberRecord | undefined;
  readonly getPlayerCourtshipState: () => Readonly<PlayerCourtshipState>;
  readonly getLastOvernightFamilyReport: () => OvernightFamilyReport | null;
  readonly beginCourtshipWithNpc: (npcId: NpcId) => PlayerProposalResult;
  readonly proposeMarriageToNpc: (npcId: NpcId, playerSurname?: string) => PlayerProposalResult;
}

function findNearestSettlement(world: MacroWorld, pos: TileCoord): {
  readonly id: SettlementId;
  readonly name: string;
  readonly label: string;
} {
  let closest = world.settlements[0]!;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const s of world.settlements) {
    const dist = Math.hypot(s.center.x - pos.x, s.center.y - pos.y);
    if (dist < bestDist) {
      bestDist = dist;
      closest = s;
    }
  }
  const label =
    bestDist <= closest.radius + 5
      ? `${closest.name} (${closest.type})`
      : `Near ${closest.name} (${Math.round(bestDist)}t)`;
  return { id: closest.id, name: closest.name, label };
}

function findNearestRegionName(world: MacroWorld, pos: TileCoord): string {
  let bestName = 'Open Sea';
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const r of world.regions) {
    const dSq = (r.center.x - pos.x) ** 2 + (r.center.y - pos.y) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestName = r.name;
    }
  }
  return bestName;
}

function findNearestWaystoneInRange(
  world: MacroWorld,
  pos: TileCoord,
  maxRangeTiles: number
): WaystoneNode | null {
  let best: WaystoneNode | null = null;
  let bestDist = maxRangeTiles;
  for (const ws of world.waystones) {
    const d = Math.hypot(ws.position.x - pos.x, ws.position.y - pos.y);
    if (d <= bestDist) {
      bestDist = d;
      best = ws;
    }
  }
  return best;
}

export const useWorldStore = create<WorldExplorerState>((set, get) => {
  const simEngine = getSimulationEngine();
  let uiSyncAccumulatorSec = 0;

  simEngine.registerTickSystem({
    id: 'population-lod-tick',
    priority: 20,
    onTick: ({ deltaRealSeconds, clock, rng }) => {
      const currentPos = get().playerPosition;
      activeLodManager.tick(deltaRealSeconds, clock, rng, currentPos);

      uiSyncAccumulatorSec += deltaRealSeconds;
      if (uiSyncAccumulatorSec >= 0.4) {
        uiSyncAccumulatorSec = 0;
        set((state) => ({
          lodTelemetry: activeLodManager.getPerformanceTelemetry(),
          nearbyNpcs: activeLodManager.getNearbyNpcs(state.playerPosition, 18),
          populationRevision: state.populationRevision + 1,
        }));
      }
    },
  });

  simEngine.registerTickSystem({
    id: 'economy-caravan-tick',
    priority: 30,
    onTick: ({ deltaRealSeconds, clock, rng }) => {
      activeEconomyManager.tick(deltaRealSeconds, clock, rng);
    },
  });

  simEngine.registerOvernightSystem({
    id: 'population-overnight-reset',
    priority: 20,
    onOvernight: ({ transition, rng }) => {
      const currentPos = get().playerPosition;
      const report = activeLodManager.onOvernightPass(transition, rng, currentPos);
      useSimulationStore
        .getState()
        .logSocialEvent(
          `Overnight Mind & Population Pass: ${report.totalNpcsUpdated.toLocaleString()} NPCs rested · ${report.memoriesPromoted} long-term memories consolidated · ${report.memoriesDecayed} short-term decayed · ${report.birthdaysCelebrated} birthdays.`
        );
      set((state) => ({
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(state.playerPosition, 18),
        npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
        populationRevision: state.populationRevision + 1,
      }));
    },
  });

  simEngine.registerOvernightSystem({
    id: 'family-overnight-pass',
    priority: 25,
    onOvernight: ({ transition, rng }) => {
      const currentPos = get().playerPosition;
      const report = activeFamilyManager.onOvernightPass(transition, rng);
      activeLodManager.resyncAfterDemographicChange(currentPos);

      const highlights: string[] = [];
      if (report.marriagesCelebrated > 0) highlights.push(`${report.marriagesCelebrated} weddings`);
      if (report.birthsDelivered > 0) highlights.push(`${report.birthsDelivered} births`);
      if (report.graduationsCompleted > 0) {
        highlights.push(`${report.graduationsCompleted} apprenticeships graduated`);
      }
      if (report.naturalDeaths > 0) {
        highlights.push(
          `${report.naturalDeaths} passings (${report.inheritancesExecuted} estates inherited)`
        );
      }
      if (report.pioneersImmigrated > 0) {
        highlights.push(`${report.pioneersImmigrated} pioneers arrived`);
      }

      const detail =
        highlights.length > 0
          ? highlights.join(' · ')
          : `${report.educationLessonsTaught} lessons taught across ${report.activeHouseholdsCount} households`;

      useSimulationStore
        .getState()
        .logSocialEvent(
          `Overnight Family & Generations: ${detail} · ${report.livingPopulationCount.toLocaleString()} living residents.`
        );

      set((state) => ({
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(state.playerPosition, 18),
        playerGold: activeEconomyManager.getPlayerGold(),
        populationRevision: state.populationRevision + 1,
        familyRevision: state.familyRevision + 1,
      }));
    },
  });

  simEngine.registerOvernightSystem({
    id: 'economy-overnight-pass',
    priority: 30,
    onOvernight: ({ transition, rng }) => {
      const summary = activeEconomyManager.onOvernightPass(transition, rng);
      const earnedText =
        summary.totalPlayerGoldEarned > 0
          ? ` · You earned +${summary.totalPlayerGoldEarned}g`
          : '';
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Overnight Economy & Caravans: ${summary.market.totalUnitsProduced.toLocaleString()} goods crafted · ${summary.caravans.deliveriesCompleted} caravan deliveries (${summary.caravans.unitsDelivered}u) · World Price Index ${summary.market.worldPriceIndex}${earnedText}.`
        );
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
    },
  });

  return {
    world: activeWorld,
    playerPosition: { ...activeWorld.spawnPoint },
    facing: 'down',
    activeModal: 'none',
    showDebugOverlay: false,
    showRingOverlay: false,
    showNpcLabels: false,
    streamingMetrics: initialMetrics,
    unlockedWaystoneIds: activeWaystoneSystem.getUnlockedIds(),
    selectedSettlementId: activeWorld.starterSettlementId,
    selectedWaystoneId: null,
    selectedNpcId: initialSelectedNpcId,
    dialogueSession: null,
    lodTelemetry: activeLodManager.getPerformanceTelemetry(),
    nearbyNpcs: initialNearbyNpcs,
    populationRevision: 0,
    economyRevision: 0,
    familyRevision: 0,
    playerGold: activeEconomyManager.getPlayerGold(),
    deltaCount: 0,
    npcDeltaCount: 0,
    lastSaveInfo: null,
    statusBanner: null,

    openModal: (modal) => {
      const prev = get().activeModal;
      if (prev === 'dialogue') {
        useSimulationStore.getState().resumeFromDialogue();
      }
      set({
        activeModal: modal,
        dialogueSession: null,
      });
    },

    closeModal: () => {
      const prev = get().activeModal;
      if (prev === 'dialogue') {
        useSimulationStore.getState().resumeFromDialogue();
      }
      set({
        activeModal: 'none',
        dialogueSession: null,
      });
    },

    toggleDebugOverlay: () =>
      set((s) => {
        const next = !s.showDebugOverlay;
        return {
          showDebugOverlay: next,
          showRingOverlay: next,
        };
      }),

    toggleRingOverlay: () =>
      set((s) => ({ showRingOverlay: !s.showRingOverlay })),

    toggleNpcLabels: () =>
      set((s) => ({ showNpcLabels: !s.showNpcLabels })),

    updateViewportTiles: (widthTiles, heightTiles) => {
      const clampedW = Math.max(24, Math.min(110, Math.ceil(widthTiles)));
      const clampedH = Math.max(18, Math.min(80, Math.ceil(heightTiles)));
      if (
        Math.abs(clampedW - currentViewportTiles.widthTiles) < 3 &&
        Math.abs(clampedH - currentViewportTiles.heightTiles) < 3
      ) {
        return;
      }
      currentViewportTiles = { widthTiles: clampedW, heightTiles: clampedH };
      const pos = get().playerPosition;
      const metrics = activeStreamManager.ensureSightRingLoaded(
        pos.x,
        pos.y,
        currentViewportTiles
      );
      activeLodManager.syncWithStreaming(metrics, pos);
      set({
        streamingMetrics: metrics,
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(pos, 18),
      });
    },

    selectSettlement: (id) =>
      set({ selectedSettlementId: id, selectedWaystoneId: null }),

    selectWaystone: (id) =>
      set({ selectedWaystoneId: id, selectedSettlementId: null }),

    selectNpc: (id) => set({ selectedNpcId: id }),

    openNpcProfile: (id) => {
      const prev = get().activeModal;
      if (prev === 'dialogue') {
        useSimulationStore.getState().resumeFromDialogue();
      }
      set({
        selectedNpcId: id,
        activeModal: 'npc_profile',
        dialogueSession: null,
      });
    },

    openDialogueWithNpc: (id) => {
      const sim = useSimulationStore.getState();
      sim.pauseForDialogue();
      dialogueTurnCounter += 1;
      const rng = new SeededRNG(
        `${activeWorld.seed}::dlg::${id}::d${sim.clock.totalDaysElapsed}::t${dialogueTurnCounter}`
      );
      const latestNews = sim.chronicle.find((c) => c.kind === 'world')?.message;
      const npcObj = activeLodManager.getNpcById(id);
      const liveMarketQuote =
        npcObj !== undefined
          ? activeEconomyManager.markets.getLiveSpecialtyQuote(
              npcObj.currentSettlementId,
              sim.clock.totalDaysElapsed
            )
          : null;
      const res = activeLodManager.converseWithNpc({
        npcId: id,
        topic: 'opening',
        clock: sim.clock,
        weather: sim.weather,
        tomorrowWeather: sim.tomorrowWeather,
        recentChronicleRumor: latestNews,
        liveMarketQuote,
        rng,
      });
      if (res === null) {
        sim.resumeFromDialogue();
        return;
      }
      sim.logSocialEvent(
        `Spoke with ${res.turn.speakerName} (${res.turn.speakerRole} · ${res.turn.voiceLabel}).`
      );
      set((state) => ({
        selectedNpcId: id,
        activeModal: 'dialogue',
        dialogueSession: {
          npcId: id,
          history: [res.turn],
          latestTurn: res.turn,
          ended: false,
        },
        npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
        populationRevision: state.populationRevision + 1,
      }));
    },

    chooseDialogueTopic: (topic) => {
      const session = get().dialogueSession;
      if (session === null) return;
      const sim = useSimulationStore.getState();
      dialogueTurnCounter += 1;
      const rng = new SeededRNG(
        `${activeWorld.seed}::dlg::${session.npcId}::${topic}::d${sim.clock.totalDaysElapsed}::t${dialogueTurnCounter}`
      );
      const latestNews = sim.chronicle.find((c) => c.kind === 'world')?.message;
      const npcObj = activeLodManager.getNpcById(session.npcId);
      const liveMarketQuote =
        npcObj !== undefined
          ? activeEconomyManager.markets.getLiveSpecialtyQuote(
              npcObj.currentSettlementId,
              sim.clock.totalDaysElapsed
            )
          : null;
      const res = activeLodManager.converseWithNpc({
        npcId: session.npcId,
        topic,
        clock: sim.clock,
        weather: sim.weather,
        tomorrowWeather: sim.tomorrowWeather,
        recentChronicleRumor: latestNews,
        liveMarketQuote,
        rng,
      });
      if (res === null) return;

      if (res.relationship?.milestoneReached) {
        sim.logSocialEvent(
          `Bond Milestone! Reached Heart Tier ${res.relationship.edge.heartTier}/10 with ${res.turn.speakerName}.`
        );
      }

      set((state) => ({
        dialogueSession: {
          npcId: session.npcId,
          history: [...session.history, res.turn],
          latestTurn: res.turn,
          ended: topic === 'farewell',
        },
        npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
        populationRevision: state.populationRevision + 1,
      }));
    },

    giveGiftInDialogue: (itemName) => {
      const session = get().dialogueSession;
      if (session === null) return;
      const sim = useSimulationStore.getState();
      dialogueTurnCounter += 1;
      const rng = new SeededRNG(
        `${activeWorld.seed}::gift::${session.npcId}::${itemName}::t${dialogueTurnCounter}`
      );
      const res = activeLodManager.giveGiftToNpc({
        npcId: session.npcId,
        itemName,
        clock: sim.clock,
        weather: sim.weather,
        tomorrowWeather: sim.tomorrowWeather,
        rng,
      });
      if (res === null) return;

      sim.logSocialEvent(
        `Gifted ${itemName} to ${res.turn.speakerName} (${res.giftResult.reactionTier.toUpperCase()} · Heart ${res.giftResult.relationship.edge.heartTier}/10).`
      );

      set((state) => ({
        dialogueSession: {
          npcId: session.npcId,
          history: [...session.history, res.turn],
          latestTurn: res.turn,
          ended: false,
        },
        npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
        populationRevision: state.populationRevision + 1,
      }));
    },

    interactNearest: () => {
      const state = get();
      const nearWaystone = findNearestWaystoneInRange(
        state.world,
        state.playerPosition,
        2.2
      );
      if (nearWaystone !== null) {
        const newlyUnlocked = activeWaystoneSystem.checkProximityUnlock(
          state.playerPosition.x,
          state.playerPosition.y
        );
        if (newlyUnlocked.length > 0) {
          set({
            unlockedWaystoneIds: activeWaystoneSystem.getUnlockedIds(),
            statusBanner: `Attuned ${nearWaystone.name}! Opening Waystone Map.`,
          });
        }
        set({
          selectedWaystoneId: nearWaystone.id,
          selectedSettlementId: null,
          activeModal: 'world_map',
        });
        return;
      }

      const closestNpc = state.nearbyNpcs[0];
      if (closestNpc !== undefined) {
        get().openDialogueWithNpc(closestNpc.id);
      } else {
        set({
          statusBanner: 'No villagers or Waystones close by — walk toward town to chat.',
        });
      }
    },

    movePlayer: (dx, dy) => {
      const state = get();
      if (dx === 0 && dy === 0) return;

      const facing: FacingDirection =
        Math.abs(dx) >= Math.abs(dy)
          ? dx > 0
            ? 'right'
            : 'left'
          : dy > 0
            ? 'down'
            : 'up';

      const targetX = Math.max(
        2,
        Math.min(state.world.widthTiles - 3, state.playerPosition.x + dx)
      );
      const targetY = Math.max(
        2,
        Math.min(state.world.heightTiles - 3, state.playerPosition.y + dy)
      );

      const tile = activeStreamManager.getTileAt(targetX, targetY);
      let finalX = state.playerPosition.x;
      let finalY = state.playerPosition.y;

      if (tile === undefined || tile.walkable) {
        finalX = targetX;
        finalY = targetY;
      } else {
        const tileX = activeStreamManager.getTileAt(targetX, state.playerPosition.y);
        const tileY = activeStreamManager.getTileAt(state.playerPosition.x, targetY);
        if (dx !== 0 && tileX !== undefined && tileX.walkable) {
          finalX = targetX;
        } else if (dy !== 0 && tileY !== undefined && tileY.walkable) {
          finalY = targetY;
        }
      }

      const nextPos = { x: finalX, y: finalY };
      const nextMetrics = activeStreamManager.update(
        {
          centerX: finalX,
          centerY: finalY,
          ...currentViewportTiles,
        },
        { x: Math.sign(dx), y: Math.sign(dy) }
      );

      activeLodManager.syncWithStreaming(nextMetrics, nextPos);

      const newlyUnlocked: readonly WaystoneNode[] =
        activeWaystoneSystem.checkProximityUnlock(finalX, finalY);

      let nextBanner = state.statusBanner;
      if (newlyUnlocked.length > 0) {
        const names = newlyUnlocked.map((w) => w.name).join(', ');
        nextBanner = `Attuned Arcane Waystone: ${names}!`;
        useSimulationStore
          .getState()
          .logWorldEvent(`Waystone unlocked by touch: ${names}. Fast travel enabled.`);
      }

      set({
        playerPosition: nextPos,
        facing,
        streamingMetrics: nextMetrics,
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(nextPos, 18),
        unlockedWaystoneIds:
          newlyUnlocked.length > 0
            ? activeWaystoneSystem.getUnlockedIds()
            : state.unlockedWaystoneIds,
        statusBanner: nextBanner,
      });
    },

    tillCurrentTile: () => {
      const state = get();
      const currentDay = useSimulationStore.getState().clock.totalDaysElapsed;
      const tx = Math.floor(state.playerPosition.x);
      const ty = Math.floor(state.playerPosition.y);

      const delta = activeStreamManager.applyTileDelta(
        tx,
        ty,
        {
          terrain: 'tilled_soil',
          walkable: true,
          farmable: true,
          feature: 'crop_sprout',
        },
        currentDay
      );

      for (const listener of invalidationListeners) {
        listener(delta.chunkKey);
      }

      const totalDeltas = Object.keys(activeStreamManager.exportChunkDeltas()).length;
      useSimulationStore
        .getState()
        .logWorldEvent(`Recorded ChunkDelta at (${tx}, ${ty}) in chunk [${delta.chunkKey}].`);

      set({
        deltaCount: totalDeltas,
        streamingMetrics: activeStreamManager.getStreamingMetrics(),
        statusBanner: `Tilled soil & planted sprout at (${tx}, ${ty}).`,
      });
    },

    teleportToWaystone: (targetId) => {
      const result = activeWaystoneSystem.teleportToWaystone(
        targetId,
        activeStreamManager,
        currentViewportTiles
      );

      if (
        !result.ok ||
        result.destination === undefined ||
        result.streamingMetrics === undefined
      ) {
        set({
          statusBanner: result.error ?? 'Waystone teleport failed.',
        });
        return false;
      }

      const destPos = { ...result.destination };
      activeLodManager.syncWithStreaming(result.streamingMetrics, destPos, true);
      const refreshedNearby = activeLodManager.getNearbyNpcs(destPos, 18);

      const targetName = result.target?.name ?? targetId;
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Teleported via ${targetName} to (${destPos.x}, ${destPos.y}) — Sight Ring ${result.streamingMetrics.sightCoveragePercent}% loaded · ${activeLodManager.getPerformanceTelemetry().tier0Count} local NPCs materialized.`
        );

      set({
        playerPosition: destPos,
        activeModal: 'none',
        streamingMetrics: result.streamingMetrics,
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: refreshedNearby,
        selectedNpcId: refreshedNearby[0]?.id ?? null,
        selectedWaystoneId: targetId,
        statusBanner: `Warped to ${targetName} — Sight Ring 100% loaded.`,
      });
      return true;
    },

    saveWorld: async () => {
      const state = get();
      const npcDeltas = activeLodManager.exportNpcDeltas();
      const reputationDelta = activeLodManager.reputation.exportSaveState();
      const clockState = getSimulationEngine().clock.getState();
      const economyDelta = activeEconomyManager.exportEconomyDelta();
      const familyDelta = activeFamilyManager.exportFamilyDelta();

      const payload = serializeWorldState({
        slotId: DEFAULT_SAVE_SLOT,
        world: state.world,
        playerPosition: state.playerPosition,
        streamManager: activeStreamManager,
        waystoneSystem: activeWaystoneSystem,
        npcDeltas,
        reputationDelta,
        clockState,
        economyDelta,
        familyDelta,
      });

      const res = await saveWorldToIndexedDB(payload);
      const deltaCount = Object.keys(payload.chunkDeltas).length;
      const npcDeltaCount = Object.keys(payload.npcDeltas).length;
      const kb = (res.bytes / 1024).toFixed(2);
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Saved World Schema v${WORLD_SAVE_SCHEMA_VERSION} to IndexedDB (${kb} KB · ${payload.unlockedWaystoneIds.length} Waystones · ${deltaCount} Chunk Deltas · ${npcDeltaCount} NPC Deltas · Economy & Families synced).`
        );

      set({
        npcDeltaCount,
        lastSaveInfo: {
          schemaVersion: payload.schemaVersion,
          slotId: res.slotId,
          bytes: res.bytes,
          savedAtIso: payload.savedAtIso,
          deltaCount,
          npcDeltaCount,
        },
        statusBanner: `Saved Schema v2 to IndexedDB (${kb} KB · ${npcDeltaCount} NPC deltas).`,
      });
    },

    loadWorld: async () => {
      const loaded = await loadWorldFromIndexedDB(DEFAULT_SAVE_SLOT);
      if (loaded === null) {
        set({ statusBanner: 'No saved world found in IndexedDB yet.' });
        return;
      }

      activeWorld = generateMacroWorld({
        seed: loaded.metadata.seed,
        chunksX: Math.round(loaded.metadata.widthTiles / loaded.metadata.chunkSize),
        chunksY: Math.round(loaded.metadata.heightTiles / loaded.metadata.chunkSize),
        targetSettlementCount: loaded.metadata.settlementCount,
      });
      activeStreamManager = createStreamManager(activeWorld, loaded.chunkDeltas);
      activeWaystoneSystem = new WaystoneSystem(activeWorld, loaded.unlockedWaystoneIds);

      for (const key of activeStreamManager.getStreamingMetrics().loadedKeys) {
        for (const listener of invalidationListeners) {
          listener(key);
        }
      }

      const metrics = activeStreamManager.ensureSightRingLoaded(
        loaded.playerPosition.x,
        loaded.playerPosition.y,
        currentViewportTiles
      );

      activeLodManager = new LodSimulationManager(activeWorld, activeStreamManager);
      const restoredNpcs = activeLodManager.applyNpcDeltas(
        loaded.npcDeltas,
        loaded.reputationDelta
      );

      activeEconomyManager = new EconomySimulationManager({
        world: activeWorld,
        population: activeLodManager.population,
        pathfinder: activeLodManager.roadPathfinder,
      });
      activeEconomyManager.applyEconomyDelta(loaded.economyDelta);

      activeFamilyManager = createFamilyManager(
        activeWorld,
        activeLodManager,
        activeEconomyManager
      );
      activeFamilyManager.applyFamilyDelta(loaded.familyDelta);

      activeLodManager.syncWithStreaming(metrics, loaded.playerPosition, true);
      const refreshedNearby = activeLodManager.getNearbyNpcs(loaded.playerPosition, 18);

      if (loaded.clockState !== undefined) {
        useSimulationStore.getState().restoreClockState(loaded.clockState);
      }

      useSimulationStore
        .getState()
        .logWorldEvent(
          `Restored Schema v${loaded.schemaVersion} world "${loaded.metadata.seed}" (${loaded.unlockedWaystoneIds.length} Waystones, ${Object.keys(loaded.chunkDeltas).length} Chunk Deltas, ${restoredNpcs} NPC Deltas, Economy & Dynasties restored).`
        );

      set({
        world: activeWorld,
        playerPosition: { ...loaded.playerPosition },
        streamingMetrics: metrics,
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: refreshedNearby,
        selectedNpcId: refreshedNearby[0]?.id ?? null,
        unlockedWaystoneIds: activeWaystoneSystem.getUnlockedIds(),
        deltaCount: Object.keys(loaded.chunkDeltas).length,
        npcDeltaCount: restoredNpcs,
        playerGold: activeEconomyManager.getPlayerGold(),
        populationRevision: get().populationRevision + 1,
        economyRevision: get().economyRevision + 1,
        familyRevision: get().familyRevision + 1,
        statusBanner: `Restored Schema v2 save (${restoredNpcs} NPC minds, Economy & Dynasties restored).`,
      });
    },

    dismissStatusBanner: () => set({ statusBanner: null }),

    getLoadedChunk: (cx, cy) => activeStreamManager.getChunk(cx, cy),

    isWaystoneUnlocked: (id) => activeWaystoneSystem.isUnlocked(id),

    getNearestSettlement: () => {
      const { world, playerPosition } = get();
      return findNearestSettlement(world, playerPosition).label;
    },

    getNearestSettlementNode: () => {
      const { world, playerPosition } = get();
      const nearest = findNearestSettlement(world, playerPosition);
      return { id: nearest.id, name: nearest.name };
    },

    getCurrentRegionName: () => {
      const { world, playerPosition } = get();
      return findNearestRegionName(world, playerPosition);
    },

    getInteractTargetLabel: () => {
      const { world, playerPosition, nearbyNpcs } = get();
      const ws = findNearestWaystoneInRange(world, playerPosition, 2.2);
      if (ws !== null) {
        return 'Waystone';
      }
      const closest = nearbyNpcs[0];
      if (closest !== undefined) {
        return `Talk: ${closest.givenName}`;
      }
      return 'Talk / Interact';
    },

    getVisibleNpcs: () => activeLodManager.getVisibleRenderSnapshots(),

    getNpcDetail: (id) => activeLodManager.getNpcById(id),

    getNpcPlayerRelationship: (id) => activeLodManager.relationships.getPlayerRelationship(id),

    getNpcSocialCircle: (id) => activeLodManager.getNpcSocialCircleDetails(id),

    getCurrentReputationSummary: () => {
      const { world, playerPosition } = get();
      const nearest = findNearestSettlement(world, playerPosition);
      return activeLodManager.reputation.getSummaryForSettlement(nearest.id);
    },

    getSettlementRoster: (id) => activeLodManager.getSettlementRoster(id),

    getActiveTravelerMarkers: () => activeLodManager.getActiveTravelerMarkers(),

    getSettlementMarket: (id) => activeEconomyManager.markets.getMarket(id),

    getSettlementTreasury: (id) => activeEconomyManager.regional.getTreasury(id),

    getSettlementBusinesses: (id) => activeEconomyManager.regional.getSettlementBusinesses(id),

    getSettlementShopStatuses: (id) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      return activeEconomyManager.markets.getSettlementShopStatuses(id, minuteOfDay);
    },

    getSettlementBankerName: (id) => activeEconomyManager.regional.getSettlementBankerName(id),

    getActiveCaravans: () => activeEconomyManager.tradeRoutes.getCaravans(),

    getRecentCaravanTrades: () => activeEconomyManager.tradeRoutes.getRecentTrades(20),

    getRecentCaravanDisruptions: () => activeEconomyManager.tradeRoutes.getRecentDisruptions(20),

    getRegionalEconomySummaries: () => activeEconomyManager.regional.getRegionalSummaries(),

    getPlayerSatchel: () => activeEconomyManager.getPlayerSatchel(),

    getBankAccount: () => activeEconomyManager.regional.getBankAccount(),

    getPendingConsignments: () => activeEconomyManager.markets.getPendingConsignments('player'),

    getLastOvernightEconomySummary: () => activeEconomyManager.getLastOvernightSummary(),

    buyMarketItem: (settlementId, itemKey, quantity, quality = 'Normal') => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const res = activeEconomyManager.buyItemFromSettlement({
        settlementId,
        itemKey,
        quantity,
        quality,
        minuteOfDay,
      });
      if (!res.ok) {
        return { ok: false, message: res.reason ?? 'Purchase failed.' };
      }
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
      return {
        ok: true,
        message: `Bought ${res.quantity}x (${res.quality}) for ${res.netGold}g (incl. ${res.taxGold}g town tax).`,
      };
    },

    sellMarketItem: (settlementId, itemKey, quantity, quality = 'Normal') => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const res = activeEconomyManager.sellItemToSettlement({
        settlementId,
        itemKey,
        quantity,
        quality,
        minuteOfDay,
      });
      if (!res.ok) {
        return { ok: false, message: res.reason ?? 'Sale failed.' };
      }
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
      return {
        ok: true,
        message: `Sold ${res.quantity}x (${res.quality}) for +${res.netGold}g (tax ${res.taxGold}g).`,
      };
    },

    consignMarketItem: (settlementId, itemKey, quality, quantity) => {
      const currentDay = useSimulationStore.getState().clock.totalDaysElapsed;
      const feedback = activeEconomyManager.consignPlayerItem({
        settlementId,
        itemKey,
        quality,
        quantity,
        currentDay,
      });
      if (feedback.ok) {
        set((state) => ({
          economyRevision: state.economyRevision + 1,
        }));
      }
      return feedback;
    },

    depositBankGold: (settlementId, amountGold) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const res = activeEconomyManager.depositPlayerGoldToBank({
        settlementId,
        amountGold,
        minuteOfDay,
      });
      if (!res.ok) {
        return { ok: false, message: res.reason ?? 'Deposit failed.' };
      }
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
      return {
        ok: true,
        message: `Deposited ${amountGold}g into Realm Bank (Balance: ${res.newBankBalance.toLocaleString()}g).`,
      };
    },

    withdrawBankGold: (settlementId, amountGold) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const res = activeEconomyManager.withdrawPlayerGoldFromBank({
        settlementId,
        amountGold,
        minuteOfDay,
      });
      if (!res.ok) {
        return { ok: false, message: res.reason ?? 'Withdrawal failed.' };
      }
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
      return {
        ok: true,
        message: `Withdrew ${amountGold}g from Realm Bank (Balance: ${res.newBankBalance.toLocaleString()}g).`,
      };
    },

    depositVaultItem: (settlementId, itemKey, quality, quantity) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const feedback = activeEconomyManager.depositSatchelItemToVault({
        settlementId,
        itemKey,
        quality,
        quantity,
        minuteOfDay,
      });
      if (feedback.ok) {
        set((state) => ({ economyRevision: state.economyRevision + 1 }));
      }
      return feedback;
    },

    withdrawVaultItem: (settlementId, itemKey, quality, quantity) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const feedback = activeEconomyManager.withdrawVaultItemToSatchel({
        settlementId,
        itemKey,
        quality,
        quantity,
        minuteOfDay,
      });
      if (feedback.ok) {
        set((state) => ({ economyRevision: state.economyRevision + 1 }));
      }
      return feedback;
    },

    foundPlayerBusiness: (settlementId, name, kind, initialCapitalGold) => {
      const currentDay = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeEconomyManager.foundPlayerBusinessWithGold({
        settlementId,
        name,
        kind,
        initialCapitalGold,
        currentDay,
      });
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((state) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          economyRevision: state.economyRevision + 1,
        }));
      }
      return { ok: res.ok, message: res.message };
    },

    getFamilyTreeSnapshot: (npcId) => activeFamilyManager.getFamilyTreeSnapshot(npcId),

    getNpcFamilyMember: (npcId) => activeFamilyManager.getMemberRecord(npcId),

    getPlayerCourtshipState: () => activeFamilyManager.getPlayerCourtshipState(),

    getLastOvernightFamilyReport: () => activeFamilyManager.getLastOvernightReport(),

    beginCourtshipWithNpc: (npcId) => {
      const clock = useSimulationStore.getState().clock;
      const res = activeFamilyManager.beginCourtshipWithNpc(npcId, clock);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.reason);
        set((state) => ({
          familyRevision: state.familyRevision + 1,
          populationRevision: state.populationRevision + 1,
          statusBanner: res.reason,
        }));
      }
      return res;
    },

    proposeMarriageToNpc: (npcId, playerSurname = 'Wayfarer') => {
      const clock = useSimulationStore.getState().clock;
      const res = activeFamilyManager.proposeMarriageToNpc(npcId, clock, playerSurname);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.reason);
        set((state) => ({
          familyRevision: state.familyRevision + 1,
          populationRevision: state.populationRevision + 1,
          statusBanner: res.reason,
        }));
      }
      return res;
    },
  };
});
