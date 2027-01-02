import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, DAY_START_MINUTE, SimulationEngine } from '@/core';
import { ChunkStreamManager, generateMacroWorld } from '@/world';
import {
  AStarPathfinder,
  HierarchicalPathfinder,
  LodSimulationManager,
  evaluateScheduleSlot,
  generateWorldPopulation,
} from '@/simulation';

describe('Navigation (A* & Hierarchical Road Graph) & Daily Schedule / Overnight Reset', () => {
  it('routes locally via AStarPathfinder across loaded chunks and globally via HierarchicalPathfinder across road/sea graphs', () => {
    const world = generateMacroWorld({
      seed: 'living-world-v3-hearth',
      targetSettlementCount: 78,
    });
    const stream = new ChunkStreamManager(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });

    const astar = new AStarPathfinder();
    const grid = {
      widthTiles: world.widthTiles,
      heightTiles: world.heightTiles,
      getTileAt: (x: number, y: number) => stream.getTileAt(x, y),
    };

    const start = { x: world.spawnPoint.x, y: world.spawnPoint.y };
    const goal = { x: world.spawnPoint.x + 12, y: world.spawnPoint.y + 8 };
    const localResult = astar.findPath(grid, start, goal);

    expect(localResult.found || localResult.partial).toBe(true);
    expect(localResult.waypoints.length).toBeGreaterThan(0);
    for (const wp of localResult.waypoints) {
      const tile = stream.getTileAt(wp.x, wp.y);
      expect(tile?.walkable).toBe(true);
    }

    // Hierarchical Road Graph across continents
    const roadPathfinder = new HierarchicalPathfinder(world);
    const mainlandSettlements = world.settlements.filter(
      (s) => s.continentId === world.continents[0]?.id
    );
    const islandSettlements = world.settlements.filter(
      (s) => s.continentId === world.continents[1]?.id
    );

    expect(mainlandSettlements.length).toBeGreaterThan(10);
    expect(islandSettlements.length).toBeGreaterThan(2);

    const a = mainlandSettlements[0]!;
    const b = mainlandSettlements[mainlandSettlements.length - 1]!;
    const landRoute = roadPathfinder.findSettlementRoute(a.id, b.id, {
      allowSeaRoutes: false,
    });
    expect(landRoute.found).toBe(true);
    expect(landRoute.settlementPath[0]).toBe(a.id);
    expect(landRoute.settlementPath[landRoute.settlementPath.length - 1]).toBe(b.id);
    expect(landRoute.waypoints.length).toBeGreaterThanOrEqual(2);

    // Cross-continent sea route requires allowSeaRoutes: true
    const island = islandSettlements[0]!;
    const blockedSea = roadPathfinder.findSettlementRoute(a.id, island.id, {
      allowSeaRoutes: false,
    });
    const allowedSea = roadPathfinder.findSettlementRoute(a.id, island.id, {
      allowSeaRoutes: true,
    });
    expect(blockedSea.found).toBe(false);
    expect(allowedSea.found).toBe(true);
    expect(allowedSea.waypoints.length).toBeGreaterThanOrEqual(2);
  });

  it('gives distinct occupation schedules (Baker dawn, Guard day/night shifts, Bartender late, Courier road travel)', () => {
    const world = generateMacroWorld({
      seed: 'living-world-v3-hearth',
      targetSettlementCount: 78,
    });
    const pop = generateWorldPopulation(world);

    const baker = pop.allNpcs.find((n) => n.occupationId === 'Baker' && n.lifeStage === 'Adult');
    const dayGuard = pop.allNpcs.find(
      (n) => n.occupationId === 'TownGuard' && n.shift === 'day' && n.lifeStage === 'Adult'
    );
    const nightGuard = pop.allNpcs.find(
      (n) => n.occupationId === 'TownGuard' && n.shift === 'night' && n.lifeStage === 'Adult'
    );
    const bartender = pop.allNpcs.find(
      (n) => n.occupationId === 'Bartender' && n.lifeStage === 'Adult'
    );
    const courier = pop.allNpcs.find(
      (n) => n.occupationId === 'Courier' && n.lifeStage === 'Adult'
    );

    expect(baker).toBeDefined();
    expect(dayGuard).toBeDefined();
    expect(nightGuard).toBeDefined();
    expect(bartender).toBeDefined();
    expect(courier).toBeDefined();

    // 06:00 (360): Baker already working, Day Guard patrolling, Night Guard & Bartender sleeping
    expect(evaluateScheduleSlot(baker!, 360).activity).toBe('working');
    expect(evaluateScheduleSlot(dayGuard!, 360).activity).toBe('patrolling');
    expect(evaluateScheduleSlot(nightGuard!, 360).activity).toBe('sleeping');
    expect(evaluateScheduleSlot(bartender!, 360).activity).toBe('sleeping');

    // 11:00 (660): Courier traveling between settlements on road_travel
    expect(evaluateScheduleSlot(courier!, 660).activity).toBe('traveling_route');
    expect(evaluateScheduleSlot(courier!, 660).targetZone).toBe('road_travel');

    // 22:00 (1320): Baker sleeping early, Night Guard patrolling, Bartender working tavern
    expect(evaluateScheduleSlot(baker!, 1320).activity).toBe('sleeping');
    expect(evaluateScheduleSlot(nightGuard!, 1320).activity).toBe('patrolling');
    expect(evaluateScheduleSlot(bartender!, 1320).activity).toBe('working');
  });

  it('recovers energy, resets to 06:00, and ages every NPC by exactly 1 year over a full 112-day (4x28) calendar year', () => {
    const world = generateMacroWorld({
      seed: 'overnight-birthday-test',
      targetSettlementCount: 64,
    });
    const stream = new ChunkStreamManager(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });

    const lod = new LodSimulationManager(world, stream);
    const engine = new SimulationEngine({
      seed: 'overnight-birthday-test',
      clock: { initialDay: 1, initialSeason: 'Spring', initialYear: 1 },
    });

    let totalBirthdays = 0;
    engine.registerOvernightSystem({
      id: 'test-population-overnight',
      onOvernight: ({ transition, rng }) => {
        const report = lod.onOvernightPass(transition, rng, world.spawnPoint);
        totalBirthdays += report.birthdaysCelebrated;
      },
    });

    // Deplete a daytime Farmer's energy before sleeping
    const farmer = lod.population.allNpcs.find(
      (n) => n.occupationId === 'Farmer' && n.lifeStage === 'Adult'
    )!;
    farmer.needs.energy = 24;
    const initialAges = new Map(lod.population.allNpcs.map((n) => [n.id, n.ageYears]));

    // Advance 1 day via sleep -> energy recovers & resets to 06:00
    engine.advanceDayHeadless();
    expect(farmer.needs.energy).toBeGreaterThanOrEqual(75);
    expect(farmer.lastSimulatedMinute).toBe(DAY_START_MINUTE);

    // Advance remaining 111 days to complete exactly 1 full 112-day year (4 seasons * 28 days)
    for (let d = 1; d < DAYS_PER_YEAR; d += 1) {
      engine.advanceDayHeadless();
    }

    expect(engine.clock.getSnapshot().year).toBe(2);
    expect(engine.clock.getSnapshot().day).toBe(1);
    expect(totalBirthdays).toBe(lod.population.allNpcs.length);

    for (const npc of lod.population.allNpcs) {
      const startAge = initialAges.get(npc.id)!;
      expect(npc.ageYears).toBe(startAge + 1);
    }

    engine.dispose();
  });
});
