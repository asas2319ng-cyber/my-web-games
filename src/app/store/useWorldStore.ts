import { create } from 'zustand';
import { NpcId, SettlementId, WaystoneId } from '@/core';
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
  LodPerformanceTelemetry,
  LodSimulationManager,
  NpcRosterDescriptor,
  RenderableNpcSnapshot,
  SettlementRosterSummary,
  WorldMapTravelerMarker,
} from '@/simulation';
import {
  loadWorldFromIndexedDB,
  saveWorldToIndexedDB,
  serializeWorldState,
} from '@/persistence/worldSerializer';
import {
  getSimulationEngine,
  useSimulationStore,
} from '@/app/store/useSimulationStore';

export type ExplorerViewMode = 'local' | 'world_map';
export type FacingDirection = 'up' | 'down' | 'left' | 'right';

export const DEFAULT_LOCAL_VIEWPORT_TILES = {
  widthTiles: 44,
  heightTiles: 26,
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
    maxLoadedChunks: 42,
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

const initialMetrics = activeStreamManager.ensureSightRingLoaded(
  activeWorld.spawnPoint.x,
  activeWorld.spawnPoint.y,
  DEFAULT_LOCAL_VIEWPORT_TILES
);

let activeLodManager: LodSimulationManager = new LodSimulationManager(
  activeWorld,
  activeStreamManager
);
activeLodManager.syncWithStreaming(initialMetrics, activeWorld.spawnPoint, true);

const initialNearbyNpcs = activeLodManager.getNearbyNpcs(activeWorld.spawnPoint, 16);
const initialSelectedNpcId: NpcId | null = initialNearbyNpcs[0]?.id ?? null;

export interface SaveStatusInfo {
  readonly slotId: string;
  readonly bytes: number;
  readonly savedAtIso: string;
  readonly deltaCount: number;
}

export interface WorldExplorerState {
  readonly world: MacroWorld;
  readonly playerPosition: TileCoord;
  readonly facing: FacingDirection;
  readonly activeView: ExplorerViewMode;
  readonly showRingOverlay: boolean;
  readonly showNpcLabels: boolean;
  readonly streamingMetrics: StreamingMetrics;
  readonly unlockedWaystoneIds: readonly WaystoneId[];
  readonly selectedSettlementId: SettlementId | null;
  readonly selectedWaystoneId: WaystoneId | null;
  readonly selectedNpcId: NpcId | null;
  readonly lodTelemetry: LodPerformanceTelemetry;
  readonly nearbyNpcs: readonly NpcRosterDescriptor[];
  readonly populationRevision: number;
  readonly deltaCount: number;
  readonly lastSaveInfo: SaveStatusInfo | null;
  readonly statusBanner: string | null;

  readonly setActiveView: (view: ExplorerViewMode) => void;
  readonly toggleRingOverlay: () => void;
  readonly toggleNpcLabels: () => void;
  readonly selectSettlement: (id: SettlementId | null) => void;
  readonly selectWaystone: (id: WaystoneId | null) => void;
  readonly selectNpc: (id: NpcId | null) => void;
  readonly movePlayer: (dx: number, dy: number) => void;
  readonly tillCurrentTile: () => void;
  readonly teleportToWaystone: (targetId: WaystoneId) => boolean;
  readonly saveWorld: () => Promise<void>;
  readonly loadWorld: () => Promise<void>;
  readonly getLoadedChunk: (cx: number, cy: number) => LoadedChunk | undefined;
  readonly isWaystoneUnlocked: (id: WaystoneId) => boolean;
  readonly getNearestSettlement: () => string;
  readonly getCurrentRegionName: () => string;
  readonly getVisibleNpcs: () => readonly RenderableNpcSnapshot[];
  readonly getNpcDetail: (id: NpcId) => NpcRosterDescriptor | undefined;
  readonly getSettlementRoster: (id: SettlementId) => SettlementRosterSummary | undefined;
  readonly getActiveTravelerMarkers: () => readonly WorldMapTravelerMarker[];
}

function findNearestSettlementName(world: MacroWorld, pos: TileCoord): string {
  let closestName = 'Wilderness';
  let bestDist = Number.POSITIVE_INFINITY;
  for (const s of world.settlements) {
    const dist = Math.hypot(s.center.x - pos.x, s.center.y - pos.y);
    if (dist < bestDist) {
      bestDist = dist;
      closestName =
        dist <= s.radius + 4
          ? `${s.name} (${s.type})`
          : `Near ${s.name} (${Math.round(dist)}t)`;
    }
  }
  return closestName;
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

export const useWorldStore = create<WorldExplorerState>((set, get) => {
  // Wire headless Multi-Tier LOD Population systems into the canonical SimulationEngine
  const simEngine = getSimulationEngine();
  let uiSyncAccumulatorSec = 0;

  simEngine.registerTickSystem({
    id: 'population-lod-tick',
    priority: 20,
    onTick: ({ deltaRealSeconds, clock, rng }) => {
      const currentPos = get().playerPosition;
      activeLodManager.tick(deltaRealSeconds, clock, rng, currentPos);

      uiSyncAccumulatorSec += deltaRealSeconds;
      if (uiSyncAccumulatorSec >= 0.35) {
        uiSyncAccumulatorSec = 0;
        set((state) => ({
          lodTelemetry: activeLodManager.getPerformanceTelemetry(),
          nearbyNpcs: activeLodManager.getNearbyNpcs(state.playerPosition, 16),
          populationRevision: state.populationRevision + 1,
        }));
      }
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
        .logWorldEvent(
          `Population overnight pass: ${report.totalNpcsUpdated.toLocaleString()} NPCs rested, ${report.birthdaysCelebrated} birthdays, ${report.travelersAdvanced} road arrivals.`
        );
      set((state) => ({
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(state.playerPosition, 16),
        populationRevision: state.populationRevision + 1,
      }));
    },
  });

  return {
    world: activeWorld,
    playerPosition: { ...activeWorld.spawnPoint },
    facing: 'down',
    activeView: 'local',
    showRingOverlay: true,
    showNpcLabels: false,
    streamingMetrics: initialMetrics,
    unlockedWaystoneIds: activeWaystoneSystem.getUnlockedIds(),
    selectedSettlementId: activeWorld.starterSettlementId,
    selectedWaystoneId: null,
    selectedNpcId: initialSelectedNpcId,
    lodTelemetry: activeLodManager.getPerformanceTelemetry(),
    nearbyNpcs: initialNearbyNpcs,
    populationRevision: 0,
    deltaCount: 0,
    lastSaveInfo: null,
    statusBanner: null,

    setActiveView: (view) => set({ activeView: view }),

    toggleRingOverlay: () => set((s) => ({ showRingOverlay: !s.showRingOverlay })),

    toggleNpcLabels: () => set((s) => ({ showNpcLabels: !s.showNpcLabels })),

    selectSettlement: (id) =>
      set({ selectedSettlementId: id, selectedWaystoneId: null }),

    selectWaystone: (id) =>
      set({ selectedWaystoneId: id, selectedSettlementId: null }),

    selectNpc: (id) => set({ selectedNpcId: id }),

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
          ...DEFAULT_LOCAL_VIEWPORT_TILES,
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
        nearbyNpcs: activeLodManager.getNearbyNpcs(nextPos, 16),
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
        statusBanner: `Tilled soil & planted sprout at (${tx}, ${ty}) — saved in ChunkDelta [${delta.chunkKey}].`,
      });
    },

    teleportToWaystone: (targetId) => {
      const result = activeWaystoneSystem.teleportToWaystone(
        targetId,
        activeStreamManager,
        DEFAULT_LOCAL_VIEWPORT_TILES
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
      const refreshedNearby = activeLodManager.getNearbyNpcs(destPos, 16);

      const targetName = result.target?.name ?? targetId;
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Teleported via ${targetName} to (${destPos.x}, ${destPos.y}) — Sight Ring ${result.streamingMetrics.sightCoveragePercent}% loaded · ${activeLodManager.getPerformanceTelemetry().tier0Count} local NPCs materialized.`
        );

      set({
        playerPosition: destPos,
        activeView: 'local',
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
      const payload = serializeWorldState({
        slotId: DEFAULT_SAVE_SLOT,
        world: state.world,
        playerPosition: state.playerPosition,
        streamManager: activeStreamManager,
        waystoneSystem: activeWaystoneSystem,
      });

      const res = await saveWorldToIndexedDB(payload);
      const deltaCount = Object.keys(payload.chunkDeltas).length;
      const kb = (res.bytes / 1024).toFixed(2);
      useSimulationStore
        .getState()
        .logWorldEvent(
          `World saved to IndexedDB (${kb} KB · ${payload.unlockedWaystoneIds.length} Waystones · ${deltaCount} Chunk Deltas).`
        );

      set({
        lastSaveInfo: {
          slotId: res.slotId,
          bytes: res.bytes,
          savedAtIso: payload.savedAtIso,
          deltaCount,
        },
        statusBanner: `Saved compact world snapshot to IndexedDB (${kb} KB).`,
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
        DEFAULT_LOCAL_VIEWPORT_TILES
      );

      activeLodManager = new LodSimulationManager(activeWorld, activeStreamManager);
      activeLodManager.syncWithStreaming(metrics, loaded.playerPosition, true);
      const refreshedNearby = activeLodManager.getNearbyNpcs(loaded.playerPosition, 16);

      useSimulationStore
        .getState()
        .logWorldEvent(
          `Restored world "${loaded.metadata.seed}" from IndexedDB (${loaded.unlockedWaystoneIds.length} Waystones, ${Object.keys(loaded.chunkDeltas).length} Chunk Deltas).`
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
        statusBanner: `Restored saved world at (${Math.round(loaded.playerPosition.x)}, ${Math.round(loaded.playerPosition.y)}).`,
      });
    },

    getLoadedChunk: (cx, cy) => activeStreamManager.getChunk(cx, cy),

    isWaystoneUnlocked: (id) => activeWaystoneSystem.isUnlocked(id),

    getNearestSettlement: () => {
      const { world, playerPosition } = get();
      return findNearestSettlementName(world, playerPosition);
    },

    getCurrentRegionName: () => {
      const { world, playerPosition } = get();
      return findNearestRegionName(world, playerPosition);
    },

    getVisibleNpcs: () => activeLodManager.getVisibleRenderSnapshots(),

    getNpcDetail: (id) => activeLodManager.getNpcById(id),

    getSettlementRoster: (id) => activeLodManager.getSettlementRoster(id),

    getActiveTravelerMarkers: () => activeLodManager.getActiveTravelerMarkers(),
  };
});
