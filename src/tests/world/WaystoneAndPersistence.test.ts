import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  ChunkStreamManager,
  WaystoneSystem,
  generateMacroWorld,
} from '@/world';
import {
  deleteWorldSaveFromIndexedDB,
  estimateSaveSizeBytes,
  loadWorldFromIndexedDB,
  saveWorldToIndexedDB,
  serializeWorldState,
} from '@/persistence/worldSerializer';

describe('WaystoneSystem & IndexedDB World Persistence', () => {
  it('keeps Waystones locked until touched, then teleports and synchronously loads 100% Sight Ring at destination', () => {
    const world = generateMacroWorld({ seed: 'waystone-network-test' });
    expect(world.waystones.length).toBeGreaterThanOrEqual(8);

    const waystoneSystem = new WaystoneSystem(world);
    const streamManager = new ChunkStreamManager(world, { maxLoadedChunks: 32 });
    const viewport = { widthTiles: 44, heightTiles: 26 };

    const targetWs = world.waystones[world.waystones.length - 1];
    expect(targetWs).toBeDefined();
    if (targetWs === undefined) return;

    // 1. Starts locked — teleport must be rejected
    expect(waystoneSystem.getStatus(targetWs.id)).toBe('locked');
    const lockedAttempt = waystoneSystem.teleportToWaystone(
      targetWs.id,
      streamManager,
      viewport
    );
    expect(lockedAttempt.ok).toBe(false);
    expect(lockedAttempt.error).toContain('locked');

    // 2. Player walks close to touch it -> transitions to unlocked
    const newlyUnlocked = waystoneSystem.checkProximityUnlock(
      targetWs.position.x,
      targetWs.position.y + 1.5
    );
    expect(newlyUnlocked.map((w) => w.id)).toContain(targetWs.id);
    expect(waystoneSystem.getStatus(targetWs.id)).toBe('unlocked');

    // 3. Move player far away, then teleport back via unlocked Waystone
    streamManager.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, viewport);
    const warpResult = waystoneSystem.teleportToWaystone(
      targetWs.id,
      streamManager,
      viewport
    );

    expect(warpResult.ok).toBe(true);
    expect(warpResult.destination).toEqual(targetWs.landingTile);
    expect(warpResult.streamingMetrics?.sightCoveragePercent).toBe(100);

    // Verify destination tile is loaded immediately and walkable
    const landingTile = streamManager.getTileAt(
      targetWs.landingTile.x,
      targetWs.landingTile.y
    );
    expect(landingTile).toBeDefined();
    expect(landingTile?.walkable).toBe(true);
  });

  it('saves and restores compact World Seed + Macro Metadata + Chunk Deltas + Unlocked Waystones via IndexedDB', async () => {
    const dbName = 'living-world-v3-test-db';
    const slotId = 'slot-phase-1-test';

    const world = generateMacroWorld({
      seed: 'idb-persistence-v3',
      targetSettlementCount: 78,
    });
    const streamManager = new ChunkStreamManager(world);
    const waystoneSystem = new WaystoneSystem(world);
    const viewport = { widthTiles: 44, heightTiles: 26 };

    streamManager.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, viewport);

    // Unlock 2 Waystones and apply 2 ChunkDeltas
    const ws0 = world.waystones[0];
    const ws1 = world.waystones[1];
    expect(ws0).toBeDefined();
    expect(ws1).toBeDefined();
    if (ws0 === undefined || ws1 === undefined) return;

    waystoneSystem.unlockWaystone(ws0.id);
    waystoneSystem.unlockWaystone(ws1.id);

    streamManager.applyTileDelta(
      world.spawnPoint.x,
      world.spawnPoint.y,
      { terrain: 'tilled_soil', feature: 'crop_sprout', walkable: true, farmable: true },
      5
    );
    streamManager.applyTileDelta(
      world.spawnPoint.x + 1,
      world.spawnPoint.y,
      { terrain: 'road', feature: 'none', walkable: true },
      5
    );

    const payload = serializeWorldState({
      slotId,
      world,
      playerPosition: { x: world.spawnPoint.x + 2, y: world.spawnPoint.y },
      streamManager,
      waystoneSystem,
    });

    // Save footprint must remain tiny (< 8 KB even with 78 settlements!)
    const bytes = estimateSaveSizeBytes(payload);
    expect(bytes).toBeLessThan(8192);

    const saved = await saveWorldToIndexedDB(payload, dbName);
    expect(saved.bytes).toBe(bytes);

    const loaded = await loadWorldFromIndexedDB(slotId, dbName);
    expect(loaded).not.toBeNull();
    expect(loaded?.metadata.seed).toBe('idb-persistence-v3');
    expect(loaded?.metadata.settlementCount).toBe(world.settlements.length);
    expect(loaded?.unlockedWaystoneIds).toEqual([ws0.id, ws1.id]);
    expect(loaded?.playerPosition).toEqual({
      x: world.spawnPoint.x + 2,
      y: world.spawnPoint.y,
    });

    // Reconstruct world from loaded save and verify deltas & waystones restore cleanly
    if (loaded === null) return;
    const restoredWorld = generateMacroWorld({
      seed: loaded.metadata.seed,
      targetSettlementCount: loaded.metadata.settlementCount,
    });
    const restoredStream = new ChunkStreamManager(restoredWorld, {
      initialDeltas: loaded.chunkDeltas,
    });
    const restoredWaystones = new WaystoneSystem(
      restoredWorld,
      loaded.unlockedWaystoneIds
    );

    restoredStream.ensureSightRingLoaded(
      loaded.playerPosition.x,
      loaded.playerPosition.y,
      viewport
    );
    expect(
      restoredStream.getTileAt(world.spawnPoint.x, world.spawnPoint.y)?.terrain
    ).toBe('tilled_soil');
    expect(restoredWaystones.isUnlocked(ws0.id)).toBe(true);
    expect(restoredWaystones.isUnlocked(ws1.id)).toBe(true);

    await deleteWorldSaveFromIndexedDB(slotId, dbName);
    expect(await loadWorldFromIndexedDB(slotId, dbName)).toBeNull();
  });
});
