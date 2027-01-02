import {
  CHUNK_SIZE,
  CameraViewportTiles,
  ChunkDelta,
  ChunkKey,
  LoadedChunk,
  MacroWorld,
  StreamingMetrics,
  TileData,
  TileDeltaPatch,
  makeChunkKey,
} from '@/world/types';
import { ChunkGenerator } from '@/world/generation/ChunkGenerator';

export interface ChunkStreamOptions {
  /** Number of buffer chunks around Ring 1 (Sight Ring) to preload in Ring 2. Default: 1. */
  readonly preloadMarginChunks?: number;
  /** Extra directional preload chunks ahead of movement vector. Default: 1. */
  readonly directionalLookaheadChunks?: number;
  /** Maximum Ring 2 chunks to generate per update tick for smooth framing. Default: 2. */
  readonly preloadBudgetPerUpdate?: number;
  /** Hard LRU cache cap in RAM (clamped to never be smaller than Ring 1). Default: 42. */
  readonly maxLoadedChunks?: number;
  /** Chunks beyond Sight Ring + evictionMarginChunks are evicted immediately. Default: 2. */
  readonly evictionMarginChunks?: number;
  /** Optional initial persisted deltas restored from IndexedDB. */
  readonly initialDeltas?: Readonly<Record<string, ChunkDelta>>;
  /** Optional hook notified when a chunk is evicted (e.g. to release offscreen canvas cache). */
  readonly onChunkEvicted?: (key: ChunkKey, savedDelta: ChunkDelta | undefined) => void;
}

export interface MovementVector {
  readonly x: number;
  readonly y: number;
}

interface ChunkBounds {
  readonly minCx: number;
  readonly maxCx: number;
  readonly minCy: number;
  readonly maxCy: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function chebyshevDistanceToBox(cx: number, cy: number, box: ChunkBounds): number {
  const dx = cx < box.minCx ? box.minCx - cx : cx > box.maxCx ? cx - box.maxCx : 0;
  const dy = cy < box.minCy ? box.minCy - cy : cy > box.maxCy ? cy - box.maxCy : 0;
  return Math.max(dx, dy);
}

/**
 * 3-Ring Dynamic Chunk Streaming Manager (headless, zero DOM/Canvas imports).
 * - Ring 1 (Sight Ring): 100% of camera viewport chunks synchronously LOADED.
 * - Ring 2 (Preload Buffer): 1-2 chunks beyond Sight Ring loaded progressively along travel vector.
 * - Ring 3 (Eviction / Distant Zone): Flushes ChunkDeltas and evicts distant / LRU chunks to cap RAM.
 */
export class ChunkStreamManager {
  private readonly world: MacroWorld;
  private readonly generator: ChunkGenerator;
  private readonly preloadMarginChunks: number;
  private readonly directionalLookaheadChunks: number;
  private readonly preloadBudgetPerUpdate: number;
  private readonly maxLoadedChunks: number;
  private readonly evictionMarginChunks: number;
  private readonly onChunkEvicted?: (key: ChunkKey, savedDelta: ChunkDelta | undefined) => void;

  private readonly loadedChunks = new Map<ChunkKey, LoadedChunk>();
  private readonly chunkDeltas = new Map<ChunkKey, ChunkDelta>();

  private currentSightBox: ChunkBounds = { minCx: 0, maxCx: 0, minCy: 0, maxCy: 0 };
  private currentSightKeys = new Set<ChunkKey>();
  private currentPreloadKeys = new Set<ChunkKey>();
  private accessTick = 0;
  private evictedTotal = 0;

  constructor(world: MacroWorld, options: ChunkStreamOptions = {}) {
    this.world = world;
    this.generator = new ChunkGenerator(world);
    this.preloadMarginChunks = Math.max(1, options.preloadMarginChunks ?? 1);
    this.directionalLookaheadChunks = Math.max(0, options.directionalLookaheadChunks ?? 1);
    this.preloadBudgetPerUpdate = Math.max(1, options.preloadBudgetPerUpdate ?? 2);
    this.maxLoadedChunks = Math.max(16, options.maxLoadedChunks ?? 42);
    this.evictionMarginChunks = Math.max(
      this.preloadMarginChunks + 1,
      options.evictionMarginChunks ?? this.preloadMarginChunks + 1
    );
    this.onChunkEvicted = options.onChunkEvicted;

    if (options.initialDeltas !== undefined) {
      for (const delta of Object.values(options.initialDeltas)) {
        this.chunkDeltas.set(delta.chunkKey, {
          chunkKey: delta.chunkKey,
          cx: delta.cx,
          cy: delta.cy,
          modifiedTiles: { ...delta.modifiedTiles },
          updatedAtDay: delta.updatedAtDay,
        });
      }
    }
  }

  /**
   * Updates all 3 streaming rings around the active camera viewport.
   * Guarantees 100% of Ring 1 (Sight Ring) chunks are loaded before returning.
   */
  update(viewport: CameraViewportTiles, moveDir: MovementVector = { x: 0, y: 0 }): StreamingMetrics {
    this.accessTick += 1;

    const sightBox = this.computeSightChunkBox(viewport);
    this.currentSightBox = sightBox;

    // 1. Ring 1 — Sight Ring (100% synchronous load guarantee)
    const nextSightKeys = new Set<ChunkKey>();
    for (let cy = sightBox.minCy; cy <= sightBox.maxCy; cy += 1) {
      for (let cx = sightBox.minCx; cx <= sightBox.maxCx; cx += 1) {
        const key = makeChunkKey(cx, cy);
        nextSightKeys.add(key);
        this.ensureChunkLoaded(cx, cy);
      }
    }
    this.currentSightKeys = nextSightKeys;

    // 2. Ring 2 — Preload Buffer Ring (directional prioritization)
    const dirBiasX = Math.sign(moveDir.x) * this.directionalLookaheadChunks;
    const dirBiasY = Math.sign(moveDir.y) * this.directionalLookaheadChunks;

    const preMinCx = clamp(
      sightBox.minCx - this.preloadMarginChunks + Math.min(0, dirBiasX),
      0,
      this.world.chunksX - 1
    );
    const preMaxCx = clamp(
      sightBox.maxCx + this.preloadMarginChunks + Math.max(0, dirBiasX),
      0,
      this.world.chunksX - 1
    );
    const preMinCy = clamp(
      sightBox.minCy - this.preloadMarginChunks + Math.min(0, dirBiasY),
      0,
      this.world.chunksY - 1
    );
    const preMaxCy = clamp(
      sightBox.maxCy + this.preloadMarginChunks + Math.max(0, dirBiasY),
      0,
      this.world.chunksY - 1
    );

    const nextPreloadKeys = new Set<ChunkKey>();
    const pendingPreloads: Array<{ cx: number; cy: number; key: ChunkKey; score: number }> = [];
    const centerCx = (sightBox.minCx + sightBox.maxCx) * 0.5;
    const centerCy = (sightBox.minCy + sightBox.maxCy) * 0.5;

    for (let cy = preMinCy; cy <= preMaxCy; cy += 1) {
      for (let cx = preMinCx; cx <= preMaxCx; cx += 1) {
        const key = makeChunkKey(cx, cy);
        if (nextSightKeys.has(key)) {
          continue;
        }
        nextPreloadKeys.add(key);

        const existing = this.loadedChunks.get(key);
        if (existing !== undefined) {
          existing.lastAccessedTick = this.accessTick;
        } else {
          // Lower score = higher priority: prefer closer chunks aligned with travel vector
          const dx = cx - centerCx;
          const dy = cy - centerCy;
          const dist = Math.hypot(dx, dy);
          const alignment = dx * moveDir.x + dy * moveDir.y;
          const score = dist - alignment * 1.35;
          pendingPreloads.push({ cx, cy, key, score });
        }
      }
    }
    this.currentPreloadKeys = nextPreloadKeys;

    pendingPreloads.sort((a, b) => a.score - b.score);
    const effectiveCap = Math.max(this.maxLoadedChunks, this.currentSightKeys.size);
    let preloadedThisTick = 0;

    for (const candidate of pendingPreloads) {
      if (preloadedThisTick >= this.preloadBudgetPerUpdate) {
        break;
      }
      if (this.loadedChunks.size >= effectiveCap) {
        // Only preload if we can evict an older Ring 3 chunk first
        if (!this.evictOneOutsideSight(sightBox)) {
          break;
        }
      }
      this.ensureChunkLoaded(candidate.cx, candidate.cy);
      preloadedThisTick += 1;
    }

    // 3. Ring 3 — Eviction / Distant Zone & LRU Cache Cap Enforcement
    this.evictDistantAndEnforceCap(sightBox, effectiveCap);

    return this.getStreamingMetrics();
  }

  /**
   * Immediately loads 100% of Ring 1 (Sight Ring) around a target tile coordinate
   * (used by Arcane Waystone teleportation and initial spawn).
   */
  ensureSightRingLoaded(
    targetTileX: number,
    targetTileY: number,
    viewportSize: { readonly widthTiles: number; readonly heightTiles: number }
  ): StreamingMetrics {
    return this.update({
      centerX: targetTileX,
      centerY: targetTileY,
      widthTiles: viewportSize.widthTiles,
      heightTiles: viewportSize.heightTiles,
    });
  }

  getChunk(cx: number, cy: number): LoadedChunk | undefined {
    return this.loadedChunks.get(makeChunkKey(cx, cy));
  }

  getChunkByKey(key: ChunkKey): LoadedChunk | undefined {
    return this.loadedChunks.get(key);
  }

  getLoadedChunks(): readonly LoadedChunk[] {
    return Array.from(this.loadedChunks.values());
  }

  getTileAt(worldX: number, worldY: number): TileData | undefined {
    const tx = Math.floor(worldX);
    const ty = Math.floor(worldY);
    if (tx < 0 || ty < 0 || tx >= this.world.widthTiles || ty >= this.world.heightTiles) {
      return undefined;
    }
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.loadedChunks.get(makeChunkKey(cx, cy));
    if (chunk === undefined) {
      return undefined;
    }
    const lx = tx - cx * CHUNK_SIZE;
    const ly = ty - cy * CHUNK_SIZE;
    return chunk.tiles[ly * CHUNK_SIZE + lx];
  }

  /**
   * Persists a player/world modification into ChunkDelta and updates the loaded chunk in RAM.
   * Survives eviction and subsequent re-streaming seamlessly.
   */
  applyTileDelta(
    worldX: number,
    worldY: number,
    patch: TileDeltaPatch,
    currentDay: number
  ): ChunkDelta {
    const tx = Math.floor(worldX);
    const ty = Math.floor(worldY);
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const lx = tx - cx * CHUNK_SIZE;
    const ly = ty - cy * CHUNK_SIZE;
    const key = makeChunkKey(cx, cy);
    const localKey = `${lx},${ly}`;

    let existing = this.chunkDeltas.get(key);
    if (existing === undefined) {
      existing = {
        chunkKey: key,
        cx,
        cy,
        modifiedTiles: {},
        updatedAtDay: currentDay,
      };
      this.chunkDeltas.set(key, existing);
    }

    const prevPatch = existing.modifiedTiles[localKey] ?? {};
    const mergedPatch: TileDeltaPatch = { ...prevPatch, ...patch };
    const updatedDelta: ChunkDelta = {
      ...existing,
      modifiedTiles: {
        ...existing.modifiedTiles,
        [localKey]: mergedPatch,
      },
      updatedAtDay: currentDay,
    };
    this.chunkDeltas.set(key, updatedDelta);

    // Refresh loaded chunk in RAM if currently active
    if (this.loadedChunks.has(key)) {
      const rebuilt = this.generator.generateChunk(cx, cy, updatedDelta, this.accessTick);
      this.loadedChunks.set(key, rebuilt);
    }

    return updatedDelta;
  }

  exportChunkDeltas(): Record<string, ChunkDelta> {
    const result: Record<string, ChunkDelta> = {};
    for (const [key, delta] of this.chunkDeltas.entries()) {
      result[key] = {
        chunkKey: delta.chunkKey,
        cx: delta.cx,
        cy: delta.cy,
        modifiedTiles: { ...delta.modifiedTiles },
        updatedAtDay: delta.updatedAtDay,
      };
    }
    return result;
  }

  getChunkDelta(key: ChunkKey): ChunkDelta | undefined {
    return this.chunkDeltas.get(key);
  }

  getSightBounds(): ChunkBounds {
    return this.currentSightBox;
  }

  getStreamingMetrics(): StreamingMetrics {
    let loadedSightCount = 0;
    for (const key of this.currentSightKeys) {
      if (this.loadedChunks.has(key)) {
        loadedSightCount += 1;
      }
    }

    let totalBytes = 0;
    for (const chunk of this.loadedChunks.values()) {
      totalBytes += chunk.estimatedBytes;
    }

    const sightTotal = this.currentSightKeys.size;
    const sightCoveragePercent =
      sightTotal === 0 ? 100 : Math.round((loadedSightCount / sightTotal) * 100);

    return {
      loadedChunkCount: this.loadedChunks.size,
      sightRingCount: sightTotal,
      preloadRingCount: this.currentPreloadKeys.size,
      totalWorldChunks: this.world.chunksX * this.world.chunksY,
      cacheCap: Math.max(this.maxLoadedChunks, sightTotal),
      evictedTotal: this.evictedTotal,
      estimatedMemoryKB: Math.round(totalBytes / 1024),
      sightCoveragePercent,
      sightKeys: Array.from(this.currentSightKeys),
      preloadKeys: Array.from(this.currentPreloadKeys),
      loadedKeys: Array.from(this.loadedChunks.keys()),
    };
  }

  private computeSightChunkBox(viewport: CameraViewportTiles): ChunkBounds {
    const halfW = viewport.widthTiles * 0.5;
    const halfH = viewport.heightTiles * 0.5;

    const minTileX = Math.floor(viewport.centerX - halfW);
    const maxTileX = Math.floor(viewport.centerX + halfW);
    const minTileY = Math.floor(viewport.centerY - halfH);
    const maxTileY = Math.floor(viewport.centerY + halfH);

    return {
      minCx: clamp(Math.floor(minTileX / CHUNK_SIZE), 0, this.world.chunksX - 1),
      maxCx: clamp(Math.floor(maxTileX / CHUNK_SIZE), 0, this.world.chunksX - 1),
      minCy: clamp(Math.floor(minTileY / CHUNK_SIZE), 0, this.world.chunksY - 1),
      maxCy: clamp(Math.floor(maxTileY / CHUNK_SIZE), 0, this.world.chunksY - 1),
    };
  }

  private ensureChunkLoaded(cx: number, cy: number): LoadedChunk {
    const key = makeChunkKey(cx, cy);
    const existing = this.loadedChunks.get(key);
    if (existing !== undefined) {
      existing.lastAccessedTick = this.accessTick;
      return existing;
    }

    const delta = this.chunkDeltas.get(key);
    const generated = this.generator.generateChunk(cx, cy, delta, this.accessTick);
    this.loadedChunks.set(key, generated);
    return generated;
  }

  private evictDistantAndEnforceCap(sightBox: ChunkBounds, effectiveCap: number): void {
    // 1. Evict everything beyond evictionMarginChunks from Sight Ring immediately
    const distantKeys: ChunkKey[] = [];
    for (const [key, chunk] of this.loadedChunks.entries()) {
      if (this.currentSightKeys.has(key)) {
        continue;
      }
      const dist = chebyshevDistanceToBox(chunk.cx, chunk.cy, sightBox);
      if (dist > this.evictionMarginChunks) {
        distantKeys.push(key);
      }
    }
    for (const key of distantKeys) {
      this.evictChunk(key);
    }

    // 2. Enforce strict LRU cache cap (never evicting Ring 1 chunks)
    while (this.loadedChunks.size > effectiveCap) {
      if (!this.evictOneOutsideSight(sightBox)) {
        break;
      }
    }
  }

  private evictOneOutsideSight(sightBox: ChunkBounds): boolean {
    let victimKey: ChunkKey | null = null;
    let lowestTick = Number.POSITIVE_INFINITY;
    let furthestDist = -1;

    for (const [key, chunk] of this.loadedChunks.entries()) {
      if (this.currentSightKeys.has(key)) {
        continue;
      }
      const dist = chebyshevDistanceToBox(chunk.cx, chunk.cy, sightBox);
      if (
        chunk.lastAccessedTick < lowestTick ||
        (chunk.lastAccessedTick === lowestTick && dist > furthestDist)
      ) {
        lowestTick = chunk.lastAccessedTick;
        furthestDist = dist;
        victimKey = key;
      }
    }

    if (victimKey === null) {
      return false;
    }
    this.evictChunk(victimKey);
    return true;
  }

  private evictChunk(key: ChunkKey): void {
    if (!this.loadedChunks.has(key)) {
      return;
    }
    const savedDelta = this.chunkDeltas.get(key);
    this.loadedChunks.delete(key);
    this.evictedTotal += 1;
    this.onChunkEvicted?.(key, savedDelta);
  }
}
