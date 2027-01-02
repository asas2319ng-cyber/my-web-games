import { describe, expect, it } from 'vitest';
import {
  CHUNK_SIZE,
  ChunkKey,
  ChunkStreamManager,
  generateMacroWorld,
} from '@/world';

describe('ChunkStreamManager (3-Ring Dynamic Streaming)', () => {
  it('maintains 100% Sight Ring coverage while evicting distant chunks and honoring LRU cap over a 20-chunk journey', () => {
    const world = generateMacroWorld({ seed: 'streaming-walk-test' });
    const evictedKeys: ChunkKey[] = [];
    const cacheCap = 28;

    const manager = new ChunkStreamManager(world, {
      preloadMarginChunks: 1,
      directionalLookaheadChunks: 1,
      preloadBudgetPerUpdate: 2,
      maxLoadedChunks: cacheCap,
      evictionMarginChunks: 2,
      onChunkEvicted: (key) => evictedKeys.push(key),
    });

    const viewportSize = { widthTiles: 44, heightTiles: 26 };
    let x = 256;
    const y = 1024;

    // Walk east across 22 chunks (22 * 32 = 704 tiles)
    for (let step = 0; step < 22; step += 1) {
      x += CHUNK_SIZE;
      const metrics = manager.update(
        { centerX: x, centerY: y, ...viewportSize },
        { x: 1, y: 0 }
      );

      // Ring 1 Sight Coverage must ALWAYS be 100%
      expect(metrics.sightCoveragePercent).toBe(100);
      for (const sightKey of metrics.sightKeys) {
        expect(manager.getChunkByKey(sightKey)).toBeDefined();
      }

      // Loaded chunks must stay strictly bounded by LRU cap (never loading all 4,096 chunks!)
      expect(metrics.loadedChunkCount).toBeLessThanOrEqual(cacheCap);
      expect(metrics.loadedChunkCount).toBeLessThan(metrics.totalWorldChunks * 0.02);
    }

    expect(evictedKeys.length).toBeGreaterThan(20);
    expect(manager.getStreamingMetrics().evictedTotal).toBe(evictedKeys.length);
  });

  it('preserves ChunkDelta modifications after distant Ring 3 eviction and reload', () => {
    const world = generateMacroWorld({ seed: 'chunk-delta-eviction-test' });
    const manager = new ChunkStreamManager(world, {
      maxLoadedChunks: 20,
      evictionMarginChunks: 2,
    });

    const viewport = { widthTiles: 40, heightTiles: 24 };
    const originX = world.spawnPoint.x;
    const originY = world.spawnPoint.y;

    manager.ensureSightRingLoaded(originX, originY, viewport);

    // Apply player farm modification at origin tile
    const delta = manager.applyTileDelta(
      originX,
      originY,
      {
        terrain: 'tilled_soil',
        feature: 'crop_sprout',
        walkable: true,
        farmable: true,
      },
      3
    );

    expect(manager.getTileAt(originX, originY)?.terrain).toBe('tilled_soil');
    expect(manager.getTileAt(originX, originY)?.feature).toBe('crop_sprout');

    // Walk 22 chunks away so origin chunk is guaranteed evicted from RAM
    const farX = Math.min(world.widthTiles - 64, originX + 22 * CHUNK_SIZE);
    manager.ensureSightRingLoaded(farX, originY, viewport);
    expect(manager.getChunkByKey(delta.chunkKey)).toBeUndefined();

    // Return to origin — reloaded chunk must automatically reapply ChunkDelta
    const backMetrics = manager.ensureSightRingLoaded(originX, originY, viewport);
    expect(backMetrics.sightCoveragePercent).toBe(100);

    const restoredTile = manager.getTileAt(originX, originY);
    expect(restoredTile?.terrain).toBe('tilled_soil');
    expect(restoredTile?.feature).toBe('crop_sprout');
    expect(manager.getChunkByKey(delta.chunkKey)?.hasDelta).toBe(true);
  });
});
