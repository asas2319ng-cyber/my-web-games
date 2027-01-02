import { LocationId, SeededRNG, SettlementId, WaystoneId } from '@/core';
import {
  BiomeType,
  CHUNK_SIZE,
  ChunkDelta,
  LoadedChunk,
  MacroWorld,
  SettlementLocation,
  SettlementNode,
  TerrainType,
  TileData,
  TileFeature,
  makeChunkKey,
} from '@/world/types';
import {
  GeographyContext,
  createGeographyNoise,
  pointToSegmentDistanceSq,
  sampleGeography,
} from '@/world/generation/WorldNoise';

const ESTIMATED_BYTES_PER_TILE = 96;

function baseTerrainForBiome(biome: BiomeType, elevation: number, moisture: number): TerrainType {
  switch (biome) {
    case 'ocean':
      return elevation < 0.27 ? 'deep_water' : 'shallow_water';
    case 'greenvale_meadow':
      return moisture > 0.52 ? 'meadow' : 'grass';
    case 'eldoria_forest':
      return 'forest_floor';
    case 'frostpeak_tundra':
      return elevation > 0.62 ? 'snow' : 'stone';
    case 'ashenlands_volcanic':
      return elevation > 0.66 ? 'stone' : 'ash';
    case 'silver_coast':
      return elevation < 0.44 ? 'sand' : 'grass';
    case 'arcane_highlands':
      return moisture > 0.5 ? 'meadow' : 'stone';
  }
}

function isTerrainFarmable(terrain: TerrainType): boolean {
  return terrain === 'grass' || terrain === 'meadow' || terrain === 'tilled_soil';
}

function isPointInsideRect(
  x: number,
  y: number,
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

function applyLocationTile(
  wx: number,
  wy: number,
  loc: SettlementLocation
): {
  terrain: TerrainType;
  walkable: boolean;
  farmable: boolean;
  feature: TileFeature;
} {
  if (loc.kind === 'Plaza') {
    return { terrain: 'cobble_plaza', walkable: true, farmable: false, feature: 'none' };
  }
  if (loc.kind === 'WaystoneShrine') {
    return { terrain: 'cobble_plaza', walkable: true, farmable: false, feature: 'none' };
  }
  if (loc.kind === 'FarmPlot') {
    const isBorder =
      wx === loc.bounds.x ||
      wy === loc.bounds.y ||
      wx === loc.bounds.x + loc.bounds.width - 1 ||
      wy === loc.bounds.y + loc.bounds.height - 1;
    return {
      terrain: isBorder ? 'grass' : 'tilled_soil',
      walkable: true,
      farmable: true,
      feature: isBorder ? 'none' : 'crop_sprout',
    };
  }
  if (loc.kind === 'HarborDock') {
    return { terrain: 'wooden_dock', walkable: true, farmable: false, feature: 'none' };
  }

  // Building footprint: top rows = roof, bottom row = wall + door
  const relY = wy - loc.bounds.y;
  const isDoor = wx === loc.doorTile.x && relY === loc.bounds.height - 1;
  if (isDoor) {
    return {
      terrain: 'cobble_plaza',
      walkable: true,
      farmable: false,
      feature: 'building_door',
    };
  }
  if (relY < Math.max(1, loc.bounds.height - 2)) {
    return {
      terrain: 'cobble_plaza',
      walkable: false,
      farmable: false,
      feature: 'building_roof',
    };
  }
  return {
    terrain: 'cobble_plaza',
    walkable: false,
    farmable: false,
    feature: 'building_wall',
  };
}

/**
 * Deterministic 32x32 Chunk Detail Generator.
 * Reconstructs any chunk purely from (MacroWorld, cx, cy) + optional ChunkDelta in <2ms.
 */
export class ChunkGenerator {
  private readonly world: MacroWorld;
  private readonly geo: GeographyContext;

  constructor(world: MacroWorld) {
    this.world = world;
    const noisePack = createGeographyNoise(world.seed);
    this.geo = {
      widthTiles: world.widthTiles,
      heightTiles: world.heightTiles,
      continents: world.continents,
      regions: world.regions,
      mountainRanges: world.mountainRanges,
      ...noisePack,
    };
  }

  generateChunk(cx: number, cy: number, delta?: ChunkDelta, accessTick = 0): LoadedChunk {
    const key = makeChunkKey(cx, cy);
    const hint = this.world.chunkHints.get(key);
    const chunkRng = new SeededRNG(`${this.world.seed}::chunk::${cx},${cy}`);

    const localSettlements: SettlementNode[] = [];
    if (hint !== undefined) {
      for (const sId of hint.settlementIds) {
        const s = this.world.settlementById.get(sId);
        if (s !== undefined) localSettlements.push(s);
      }
    }

    const baseWorldX = cx * CHUNK_SIZE;
    const baseWorldY = cy * CHUNK_SIZE;
    const tiles: TileData[] = new Array<TileData>(CHUNK_SIZE * CHUNK_SIZE);

    for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
      const wy = baseWorldY + ly;
      for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
        const wx = baseWorldX + lx;
        const sample = sampleGeography(wx, wy, this.geo);

        let terrain: TerrainType;
        let walkable: boolean;
        let farmable = false;
        let feature: TileFeature = 'none';
        let settlementId: SettlementId | undefined;
        let locationId: LocationId | undefined;
        let waystoneId: WaystoneId | undefined;

        if (sample.isDeepWater) {
          terrain = 'deep_water';
          walkable = false;
        } else if (sample.isWater) {
          terrain = 'shallow_water';
          walkable = false;
        } else if (sample.isMountainPeak) {
          terrain = 'mountain_peak';
          walkable = false;
        } else if (sample.isBeach) {
          terrain = 'sand';
          walkable = true;
        } else {
          terrain = baseTerrainForBiome(sample.biome, sample.elevation, sample.moisture);
          walkable = true;
          farmable = isTerrainFarmable(terrain);
        }

        // 1. Rivers from Macro hints
        let isRiverTile = false;
        if (hint !== undefined && hint.riverIndices.length > 0 && !sample.isWater) {
          for (const rvIdx of hint.riverIndices) {
            const river = this.world.rivers[rvIdx];
            if (river === undefined) continue;
            const halfWidthSq = (river.widthTiles * 0.5) ** 2;
            for (let i = 0; i < river.points.length - 1; i += 1) {
              const a = river.points[i];
              const b = river.points[i + 1];
              if (a === undefined || b === undefined) continue;
              if (pointToSegmentDistanceSq(wx, wy, a.x, a.y, b.x, b.y) <= halfWidthSq) {
                isRiverTile = true;
                break;
              }
            }
            if (isRiverTile) break;
          }
          if (isRiverTile) {
            terrain = 'river';
            walkable = false;
            farmable = false;
            feature = 'none';
          }
        }

        // 2. Roads from Macro hints (automatically place walkable bridges over rivers)
        if (hint !== undefined && hint.roadIndices.length > 0 && !sample.isDeepWater) {
          let onRoad = false;
          for (const rIdx of hint.roadIndices) {
            const road = this.world.roads[rIdx];
            if (road === undefined) continue;
            for (let i = 0; i < road.waypoints.length - 1; i += 1) {
              const a = road.waypoints[i];
              const b = road.waypoints[i + 1];
              if (a === undefined || b === undefined) continue;
              if (pointToSegmentDistanceSq(wx, wy, a.x, a.y, b.x, b.y) <= 2.25) {
                onRoad = true;
                break;
              }
            }
            if (onRoad) break;
          }
          if (onRoad) {
            if (isRiverTile || sample.isWater) {
              terrain = 'wooden_dock';
              feature = 'bridge';
              walkable = true;
              farmable = false;
            } else {
              terrain = 'road';
              walkable = true;
              farmable = false;
              feature = 'none';
            }
          }
        }

        // 3. Settlements & walkable building layouts
        let insideSettlement = false;
        const isNaturalWater = isRiverTile || sample.isWater;
        for (const s of localSettlements) {
          const dist = Math.hypot(wx - s.center.x, wy - s.center.y);
          if (dist <= s.radius + 6) {
            if (dist <= s.radius) {
              insideSettlement = true;
              settlementId = s.id;

              // Level terrain gently inside settlement radius (preserve bridges/roads/water edges)
              if (terrain === 'mountain_peak') {
                terrain = 'grass';
                walkable = true;
              }

              // Cross-streets inside town (automatically bridge over rivers/water instead of erasing water)
              if (
                Math.abs(wx - s.center.x) <= 1 ||
                Math.abs(wy - s.center.y) <= 1
              ) {
                if (isNaturalWater) {
                  terrain = 'wooden_dock';
                  walkable = true;
                  farmable = false;
                  feature = 'bridge';
                } else {
                  terrain = 'road';
                  walkable = true;
                  farmable = false;
                  feature = 'none';
                }
              }
            }

            for (const loc of s.locations) {
              if (isPointInsideRect(wx, wy, loc.bounds)) {
                // Defense-in-depth: never paint non-dock buildings/plots on top of water or rivers
                if (loc.kind !== 'HarborDock' && isNaturalWater) {
                  break;
                }
                insideSettlement = true;
                settlementId = s.id;
                const applied = applyLocationTile(wx, wy, loc);
                terrain = applied.terrain;
                walkable = applied.walkable;
                farmable = applied.farmable;
                feature = applied.feature;
                locationId = loc.id;
                break;
              }
            }
            if (insideSettlement) {
              break;
            }
          }
        }

        // 4. Wilderness natural props (trees, ores, flowers, fishing spots)
        const propRoll = chunkRng.nextFloat();
        if (!insideSettlement && feature === 'none') {
          if (terrain === 'shallow_water' || terrain === 'river') {
            if (propRoll < 0.014) {
              feature = 'fishing_spot';
            }
          } else if (walkable && terrain !== 'road' && terrain !== 'wooden_dock') {
            if (sample.biome === 'eldoria_forest' && propRoll < 0.24) {
              feature = 'tree';
              walkable = false;
              farmable = false;
            } else if (sample.biome === 'frostpeak_tundra' && propRoll < 0.14) {
              feature = propRoll < 0.03 ? 'ore_vein' : 'pine_tree';
              walkable = false;
              farmable = false;
            } else if (sample.biome === 'ashenlands_volcanic' && propRoll < 0.11) {
              feature = propRoll < 0.045 ? 'ore_vein' : 'boulder';
              walkable = false;
              farmable = false;
            } else if (sample.biome === 'arcane_highlands' && propRoll < 0.13) {
              feature = propRoll < 0.09 ? 'crystal_tree' : 'ore_vein';
              walkable = false;
              farmable = false;
            } else if (
              (sample.biome === 'greenvale_meadow' || sample.biome === 'silver_coast') &&
              propRoll < 0.09
            ) {
              if (propRoll < 0.05) {
                feature = 'tree';
                walkable = false;
                farmable = false;
              } else {
                feature = 'flower';
              }
            }
          }
        }

        // 5. Dungeons from Macro hints
        if (hint !== undefined && hint.dungeonIds.length > 0) {
          for (const dId of hint.dungeonIds) {
            const dz = this.world.dungeonById.get(dId);
            if (dz === undefined) continue;
            if (wx === dz.entrance.x && wy === dz.entrance.y) {
              terrain = 'stone';
              walkable = true;
              farmable = false;
              feature = 'dungeon_entrance';
            } else if (Math.hypot(wx - dz.entrance.x, wy - dz.entrance.y) <= 3) {
              terrain = 'stone';
              walkable = true;
              farmable = false;
              feature = 'none';
            }
          }
        }

        // 6. Arcane Waystones (monolith + guaranteed walkable clearing around landingTile)
        if (hint !== undefined && hint.waystoneIds.length > 0) {
          for (const wsId of hint.waystoneIds) {
            const ws = this.world.waystoneById.get(wsId);
            if (ws === undefined) continue;
            if (wx === ws.position.x && wy === ws.position.y) {
              terrain = 'cobble_plaza';
              walkable = false;
              farmable = false;
              feature = 'waystone';
              waystoneId = ws.id;
            } else if (
              Math.abs(wx - ws.position.x) <= 2 &&
              Math.abs(wy - ws.position.y) <= 2
            ) {
              terrain = 'cobble_plaza';
              walkable = true;
              farmable = false;
              feature = 'none';
            } else if (wx === ws.landingTile.x && wy === ws.landingTile.y) {
              terrain = 'cobble_plaza';
              walkable = true;
              farmable = false;
              feature = 'none';
            }
          }
        }

        // 7. Apply persistent ChunkDelta overrides (e.g., tilled soil, cleared trees)
        const patch = delta?.modifiedTiles[`${lx},${ly}`];
        if (patch !== undefined) {
          if (patch.terrain !== undefined) terrain = patch.terrain;
          if (patch.walkable !== undefined) walkable = patch.walkable;
          if (patch.farmable !== undefined) farmable = patch.farmable;
          if (patch.feature !== undefined) feature = patch.feature;
        }

        tiles[ly * CHUNK_SIZE + lx] = {
          x: wx,
          y: wy,
          terrain,
          biome: sample.biome,
          elevation: sample.elevation,
          walkable,
          farmable,
          feature,
          settlementId,
          locationId,
          waystoneId,
        };
      }
    }

    const hasDelta =
      delta !== undefined && Object.keys(delta.modifiedTiles).length > 0;

    return {
      key,
      cx,
      cy,
      size: CHUNK_SIZE,
      tiles,
      hasDelta,
      estimatedBytes: CHUNK_SIZE * CHUNK_SIZE * ESTIMATED_BYTES_PER_TILE,
      lastAccessedTick: accessTick,
    };
  }
}
