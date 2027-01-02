import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SeededRNG, SimulationEngine } from '@/core';
import {
  ChunkStreamManager,
  WaystoneSystem,
  WorldSavePayloadV1,
  generateMacroWorld,
} from '@/world';
import { LodSimulationManager } from '@/simulation';
import {
  deleteWorldSaveFromIndexedDB,
  estimateSaveSizeBytes,
  loadWorldFromIndexedDB,
  migrateWorldSavePayload,
  saveRawWorldPayloadToIndexedDB,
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

  it('migrates legacy Schema v1 saves to v2 cleanly and persists compact Schema v2 npcDeltas (memories, relationships, dialogue history)', async () => {
    const dbName = 'living-world-v3-schema-v2-test-db';
    const world = generateMacroWorld({
      seed: 'schema-v2-migration-test',
      targetSettlementCount: 68,
    });
    const stream = new ChunkStreamManager(world);
    const waystones = new WaystoneSystem(world);
    const viewport = { widthTiles: 44, heightTiles: 26 };
    const metrics = stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, viewport);

    // 1. Test Schema v1 -> v2 migration via IndexedDB load
    const legacyV1: WorldSavePayloadV1 = {
      schemaVersion: 1,
      slotId: 'legacy-v1-slot',
      savedAtIso: '2027-01-01T00:00:00.000Z',
      metadata: {
        worldId: world.id,
        seed: world.seed,
        widthTiles: world.widthTiles,
        heightTiles: world.heightTiles,
        chunkSize: world.chunkSize,
        continentCount: world.continents.length,
        regionCount: world.regions.length,
        settlementCount: world.settlements.length,
        waystoneCount: world.waystones.length,
        dungeonZoneCount: world.dungeonZones.length,
      },
      playerPosition: { ...world.spawnPoint },
      unlockedWaystoneIds: [...waystones.getUnlockedIds()],
      chunkDeltas: {},
    };

    const migratedInline = migrateWorldSavePayload(legacyV1);
    expect(migratedInline.schemaVersion).toBe(2);
    expect(migratedInline.npcDeltas).toEqual({});

    await saveRawWorldPayloadToIndexedDB(legacyV1, dbName);
    const loadedFromV1 = await loadWorldFromIndexedDB('legacy-v1-slot', dbName);
    expect(loadedFromV1?.schemaVersion).toBe(2);
    expect(loadedFromV1?.npcDeltas).toEqual({});
    expect(loadedFromV1?.metadata.seed).toBe(world.seed);

    // 2. Test Schema v2 compact npcDeltas save + restore
    const lod = new LodSimulationManager(world, stream);
    lod.syncWithStreaming(metrics, world.spawnPoint, true);
    const engine = new SimulationEngine({ seed: 'schema-v2-migration-test' });
    const rng = new SeededRNG('schema-v2-npc-test');

    const npc = lod.getNearbyNpcs(world.spawnPoint, 10)[0]!;
    lod.converseWithNpc({
      npcId: npc.id,
      topic: 'opening',
      clock: engine.clock.getSnapshot(),
      weather: 'Sunlit Dew Morning',
      tomorrowWeather: 'Gentle Blossom Breeze',
      rng,
    });
    const lovedItem = npc.tastes.lovedItems[0]!;
    lod.giveGiftToNpc({
      npcId: npc.id,
      itemName: lovedItem,
      clock: engine.clock.getSnapshot(),
      weather: 'Sunlit Dew Morning',
      tomorrowWeather: 'Gentle Blossom Breeze',
      rng,
    });

    const exportedDeltas = lod.exportNpcDeltas();
    // Only the interacted NPC is patched (not all 2,000+ residents!)
    expect(Object.keys(exportedDeltas)).toEqual([npc.id]);

    const v2Payload = serializeWorldState({
      slotId: 'v2-npc-delta-slot',
      world,
      playerPosition: world.spawnPoint,
      streamManager: stream,
      waystoneSystem: waystones,
      npcDeltas: exportedDeltas,
      reputationDelta: lod.reputation.exportSaveState(),
      clockState: engine.clock.getState(),
    });
    expect(v2Payload.schemaVersion).toBe(2);
    expect(estimateSaveSizeBytes(v2Payload)).toBeLessThan(12288);

    await saveWorldToIndexedDB(v2Payload, dbName);
    const loadedV2 = await loadWorldFromIndexedDB('v2-npc-delta-slot', dbName);
    expect(loadedV2?.schemaVersion).toBe(2);

    // Hydrate into a brand-new LodSimulationManager and verify memories, bond, dialogue log, and reputation restored
    const freshLod = new LodSimulationManager(world, stream);
    const restoredCount = freshLod.applyNpcDeltas(
      loadedV2!.npcDeltas,
      loadedV2!.reputationDelta
    );
    expect(restoredCount).toBe(1);

    const restoredNpc = freshLod.getNpcById(npc.id)!;
    const restoredRel = freshLod.relationships.getPlayerRelationship(npc.id);
    expect(restoredRel.friendship).toBeGreaterThan(10);
    expect(restoredRel.heartTier).toBeGreaterThanOrEqual(1);
    expect(restoredNpc.memory.shortTerm.some((m) => m.summary.includes(lovedItem))).toBe(true);
    expect(restoredNpc.memory.recentDialogueIds.length).toBeGreaterThan(0);
    expect(freshLod.reputation.getSettlementReputation(npc.homeSettlementId)).toBeGreaterThan(0);

    await deleteWorldSaveFromIndexedDB('legacy-v1-slot', dbName);
    await deleteWorldSaveFromIndexedDB('v2-npc-delta-slot', dbName);
    engine.dispose();
  });
});
