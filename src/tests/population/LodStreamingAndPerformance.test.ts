import { describe, expect, it } from 'vitest';
import { SeededRNG, SimulationEngine } from '@/core';
import { ChunkStreamManager, generateMacroWorld } from '@/world';
import { LodSimulationManager } from '@/simulation';

describe('LodSimulationManager — 4-Tier Streaming LOD & Performance Budget', () => {
  it('simulates 2,000+ world NPCs with ~80-150 Materialized in Sight/Preload Ring at < 8ms average tick', () => {
    const world = generateMacroWorld({
      seed: 'living-world-v3-hearth',
      targetSettlementCount: 78,
    });

    // Focus camera on RoyalCapital so Sight + Preload Ring materializes a dense ~80-150 NPC crowd
    const capital = world.settlements.find((s) => s.type === 'RoyalCapital')!;
    expect(capital).toBeDefined();

    const stream = new ChunkStreamManager(world, {
      preloadMarginChunks: 1,
      maxLoadedChunks: 42,
    });
    const metrics = stream.ensureSightRingLoaded(capital.center.x, capital.center.y, {
      widthTiles: 44,
      heightTiles: 26,
    });

    const lod = new LodSimulationManager(world, stream);
    lod.syncWithStreaming(metrics, capital.center, true);

    const initialTelemetry = lod.getPerformanceTelemetry();
    expect(initialTelemetry.totalPopulation).toBeGreaterThanOrEqual(2000);
    expect(initialTelemetry.materializedCount).toBeGreaterThanOrEqual(80);
    expect(initialTelemetry.materializedCount).toBeLessThanOrEqual(200);
    expect(
      initialTelemetry.tier0Count +
        initialTelemetry.tier1Count +
        initialTelemetry.tier2Count +
        initialTelemetry.tier3Count
    ).toBe(initialTelemetry.totalPopulation);
    expect(initialTelemetry.tier0Count).toBeGreaterThan(0);
    expect(initialTelemetry.tier2Count).toBeGreaterThan(0);
    expect(initialTelemetry.tier3Count).toBeGreaterThan(0);

    const engine = new SimulationEngine({
      seed: 'lod-perf-benchmark',
      clock: { initialMinuteOfDay: 8 * 60 },
    });
    const simRng = new SeededRNG('lod-perf-benchmark');

    // Run 120 realistic daytime ticks crossing multiple 10-min (Tier 1) and hourly (Tier 2/3) buckets
    for (let frame = 0; frame < 120; frame += 1) {
      engine.step(0.5);
      lod.tick(0.05, engine.clock.getSnapshot(), simRng, capital.center);
    }

    const perf = lod.getPerformanceTelemetry();
    expect(perf.totalTicksRun).toBe(120);
    expect(perf.avgTickMs).toBeLessThan(8);

    engine.dispose();
  });

  it('preserves 100% of NPC state across Tier 0 -> Tier 3 dehydration and re-materialization', () => {
    const world = generateMacroWorld({
      seed: 'lod-transition-integrity',
      targetSettlementCount: 72,
    });
    const stream = new ChunkStreamManager(world);
    const viewport = { widthTiles: 44, heightTiles: 26 };

    const startMetrics = stream.ensureSightRingLoaded(
      world.spawnPoint.x,
      world.spawnPoint.y,
      viewport
    );
    const lod = new LodSimulationManager(world, stream);
    lod.syncWithStreaming(startMetrics, world.spawnPoint, true);

    const starterNpcs = lod.getVisibleRenderSnapshots();
    expect(starterNpcs.length).toBeGreaterThan(5);

    const trackedId = starterNpcs[0]!.id;
    const before = lod.getNpcById(trackedId)!;
    expect(before.lodTier).toBe(0);
    expect(lod.getActiveEntity(trackedId)).toBeDefined();

    // Record key persistent identity & state markers
    const snapshotBefore = {
      fullName: before.fullName,
      raceId: before.raceId,
      occupationId: before.occupationId,
      appearanceCode: before.appearance.code,
      homeSettlementId: before.homeSettlementId,
      homeLocationId: before.homeLocationId,
      workplaceLocationId: before.workplaceLocationId,
      equipment: [...before.equipment],
      birthday: { ...before.birthday },
      ageYears: before.ageYears,
    };

    // Teleport far away to the distant second continent so tracked NPC dehydrates to Tier 3
    const distantTown = world.settlements.find(
      (s) => s.continentId !== world.continents[0]?.id
    )!;
    expect(distantTown).toBeDefined();

    const farMetrics = stream.ensureSightRingLoaded(
      distantTown.center.x,
      distantTown.center.y,
      viewport
    );
    lod.syncWithStreaming(farMetrics, distantTown.center, true);

    expect(before.lodTier).toBe(3);
    expect(lod.getActiveEntity(trackedId)).toBeUndefined();

    // Run ticks and an overnight pass while NPC is dehydrated in Tier 3
    const engine = new SimulationEngine({ seed: 'lod-transition-integrity' });
    const rng = new SeededRNG('lod-transition-integrity');
    for (let i = 0; i < 12; i += 1) {
      engine.step(45);
      lod.tick(0.05, engine.clock.getSnapshot(), rng, distantTown.center);
    }
    const overnightTransition = {
      fromDay: 1,
      fromSeason: 'Spring' as const,
      fromYear: 1,
      toDay: 2,
      toSeason: 'Spring' as const,
      toYear: 1,
      totalDaysElapsed: 1,
      reason: 'sleep' as const,
    };
    lod.onOvernightPass(overnightTransition, rng, distantTown.center);

    // Return back to starter village -> NPC re-materializes into Tier 0 with ZERO lost data
    const returnMetrics = stream.ensureSightRingLoaded(
      world.spawnPoint.x,
      world.spawnPoint.y,
      viewport
    );
    lod.syncWithStreaming(returnMetrics, world.spawnPoint, true);

    const after = lod.getNpcById(trackedId)!;
    expect(after.lodTier).toBe(0);
    expect(lod.getActiveEntity(trackedId)).toBeDefined();
    expect(after.fullName).toBe(snapshotBefore.fullName);
    expect(after.raceId).toBe(snapshotBefore.raceId);
    expect(after.occupationId).toBe(snapshotBefore.occupationId);
    expect(after.appearance.code).toBe(snapshotBefore.appearanceCode);
    expect(after.homeSettlementId).toBe(snapshotBefore.homeSettlementId);
    expect(after.homeLocationId).toBe(snapshotBefore.homeLocationId);
    expect(after.workplaceLocationId).toBe(snapshotBefore.workplaceLocationId);
    expect(after.equipment).toEqual(snapshotBefore.equipment);
    expect(after.birthday).toEqual(snapshotBefore.birthday);
    expect(after.lastUpdatedDay).toBe(1);

    const tile = stream.getTileAt(after.tilePosition.x, after.tilePosition.y);
    expect(tile?.walkable).toBe(true);

    engine.dispose();
  });
});
