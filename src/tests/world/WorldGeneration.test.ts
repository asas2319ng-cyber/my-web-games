import { describe, expect, it } from 'vitest';
import {
  CHUNK_SIZE,
  ChunkGenerator,
  SETTLEMENT_TYPES,
  createGeographyNoise,
  extractWorldMacroMetadata,
  generateMacroWorld,
  sampleGeography,
} from '@/world';
import {
  SettlementNodeSchema,
  WorldMacroMetadataSchema,
} from '@/data/schemas/worldSchema';

describe('MacroWorldGenerator & ChunkGenerator', () => {
  it('generates 100% deterministic MacroWorld and Chunk tiles for the same seed', () => {
    const worldA = generateMacroWorld({ seed: 'hearthvale-determinism-v3' });
    const worldB = generateMacroWorld({ seed: 'hearthvale-determinism-v3' });

    expect(worldA.continents).toEqual(worldB.continents);
    expect(worldA.regions).toEqual(worldB.regions);
    expect(worldA.settlements).toEqual(worldB.settlements);
    expect(worldA.roads).toEqual(worldB.roads);
    expect(worldA.waystones).toEqual(worldB.waystones);
    expect(worldA.dungeonZones).toEqual(worldB.dungeonZones);

    const genA = new ChunkGenerator(worldA);
    const genB = new ChunkGenerator(worldB);
    const cx = Math.floor(worldA.spawnPoint.x / CHUNK_SIZE);
    const cy = Math.floor(worldA.spawnPoint.y / CHUNK_SIZE);

    const chunkA = genA.generateChunk(cx, cy);
    const chunkB = genB.generateChunk(cx, cy);
    expect(chunkA.tiles).toEqual(chunkB.tiles);

    const differentWorld = generateMacroWorld({ seed: 'other-seed-999' });
    expect(differentWorld.settlements[0]?.name).not.toBe(worldA.settlements[0]?.name);
  });

  it('creates 60-100+ diverse settlements across all 9 types, 6+ regions, never in water, and fully connected via roads/sea routes', () => {
    const world = generateMacroWorld({
      seed: 'living-world-v3-hearth',
      targetSettlementCount: 78,
    });

    expect(world.continents.length).toBeGreaterThanOrEqual(2);
    expect(world.regions.length).toBeGreaterThanOrEqual(6);
    expect(world.settlements.length).toBeGreaterThanOrEqual(60);
    expect(world.settlements.length).toBeLessThanOrEqual(110);

    // Validate Zod schemas for metadata and settlements
    expect(() =>
      WorldMacroMetadataSchema.parse(extractWorldMacroMetadata(world))
    ).not.toThrow();

    const presentTypes = new Set<string>();
    const uniqueNames = new Set<string>();

    const noisePack = createGeographyNoise(world.seed);
    const geo = {
      widthTiles: world.widthTiles,
      heightTiles: world.heightTiles,
      continents: world.continents,
      regions: world.regions,
      mountainRanges: world.mountainRanges,
      ...noisePack,
    };

    for (const settlement of world.settlements) {
      expect(() => SettlementNodeSchema.parse(settlement)).not.toThrow();
      presentTypes.add(settlement.type);
      uniqueNames.add(settlement.name);
      expect(settlement.locations.length).toBeGreaterThanOrEqual(6);

      // Must NOT be placed in water or impassable mountain peak
      const centerGeo = sampleGeography(settlement.center.x, settlement.center.y, geo);
      expect(centerGeo.isWater).toBe(false);
      expect(centerGeo.isMountainPeak).toBe(false);
    }

    // All 9 required settlement types must exist in the world
    for (const requiredType of SETTLEMENT_TYPES) {
      expect(presentTypes.has(requiredType)).toBe(true);
    }
    expect(uniqueNames.size).toBe(world.settlements.length);

    // Verify full graph connectivity across all settlements via land roads + sea routes (BFS)
    const adjacency = new Map<string, Set<string>>();
    for (const s of world.settlements) {
      adjacency.set(s.id, new Set());
    }
    for (const road of world.roads) {
      adjacency.get(road.fromSettlementId)?.add(road.toSettlementId);
      adjacency.get(road.toSettlementId)?.add(road.fromSettlementId);
    }

    const startId = world.settlements[0]?.id;
    expect(startId).toBeDefined();
    const visited = new Set<string>();
    const queue: string[] = startId !== undefined ? [startId] : [];
    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined || visited.has(current)) continue;
      visited.add(current);
      const neighbors = adjacency.get(current);
      if (neighbors !== undefined) {
        for (const n of neighbors) {
          if (!visited.has(n)) queue.push(n);
        }
      }
    }

    expect(visited.size).toBe(world.settlements.length);
    expect(world.roads.some((r) => r.kind === 'land_road')).toBe(true);
    expect(world.roads.some((r) => r.kind === 'sea_route')).toBe(true);
  });

  it('generates walkable settlement layouts including RoyalPalace in RoyalCapital and GuildHall in major towns', () => {
    const world = generateMacroWorld({ seed: 'layout-check-v3' });
    const capital = world.settlements.find((s) => s.type === 'RoyalCapital');
    expect(capital).toBeDefined();
    expect(capital?.hasGuildHall).toBe(true);
    expect(capital?.locations.some((l) => l.kind === 'RoyalPalace')).toBe(true);
    expect(capital?.locations.some((l) => l.kind === 'GuildHall')).toBe(true);
    expect(capital?.locations.some((l) => l.kind === 'Inn')).toBe(true);

    // Verify generated chunk tiles at starter spawn are walkable
    const generator = new ChunkGenerator(world);
    const cx = Math.floor(world.spawnPoint.x / CHUNK_SIZE);
    const cy = Math.floor(world.spawnPoint.y / CHUNK_SIZE);
    const chunk = generator.generateChunk(cx, cy);
    const lx = world.spawnPoint.x - cx * CHUNK_SIZE;
    const ly = world.spawnPoint.y - cy * CHUNK_SIZE;
    const spawnTile = chunk.tiles[ly * CHUNK_SIZE + lx];
    expect(spawnTile?.walkable).toBe(true);
  });

  it('never places houses or non-dock settlement buildings overlapping water or rivers across all settlements', () => {
    const world = generateMacroWorld({
      seed: 'living-world-v3-hearth',
      targetSettlementCount: 78,
    });
    const noisePack = createGeographyNoise(world.seed);
    const geo = {
      widthTiles: world.widthTiles,
      heightTiles: world.heightTiles,
      continents: world.continents,
      regions: world.regions,
      mountainRanges: world.mountainRanges,
      ...noisePack,
    };

    const isRiverTile = (wx: number, wy: number): boolean => {
      for (const river of world.rivers) {
        const halfWidthSq = (river.widthTiles * 0.5) ** 2;
        for (let i = 0; i < river.points.length - 1; i += 1) {
          const a = river.points[i];
          const b = river.points[i + 1];
          if (a === undefined || b === undefined) continue;
          const vx = b.x - a.x;
          const vy = b.y - a.y;
          const lenSq = vx * vx + vy * vy;
          const t = lenSq <= 1e-6 ? 0 : Math.min(1, Math.max(0, ((wx - a.x) * vx + (wy - a.y) * vy) / lenSq));
          const dx = wx - (a.x + t * vx);
          const dy = wy - (a.y + t * vy);
          if (dx * dx + dy * dy <= halfWidthSq) {
            return true;
          }
        }
      }
      return false;
    };

    let checkedBuildings = 0;
    let waterOverlaps = 0;

    for (const settlement of world.settlements) {
      for (const loc of settlement.locations) {
        if (loc.kind === 'HarborDock') continue;
        checkedBuildings += 1;
        for (let ty = loc.bounds.y; ty < loc.bounds.y + loc.bounds.height; ty += 1) {
          for (let tx = loc.bounds.x; tx < loc.bounds.x + loc.bounds.width; tx += 1) {
            const sample = sampleGeography(tx, ty, geo);
            if (sample.isWater || isRiverTile(tx, ty)) {
              waterOverlaps += 1;
            }
          }
        }
      }
    }

    expect(checkedBuildings).toBeGreaterThan(450);
    expect(waterOverlaps).toBe(0);
  });
});
