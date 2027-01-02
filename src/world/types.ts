import {
  ClockState,
  ContinentId,
  DungeonId,
  LocationId,
  RegionId,
  SettlementId,
  WaystoneId,
  WorldId,
} from '@/core';
import type { NpcSaveDelta, ReputationSaveState } from '@/data/schemas/npcPhase3Schema';
import type { EconomySaveDelta } from '@/data/schemas/economySchema';
import type { FamilySaveDelta } from '@/data/schemas/familySchema';
import type { EcosystemSaveDelta } from '@/data/schemas/ecosystemSchema';
import type { AnimalSaveDelta } from '@/data/schemas/animalSchema';
import type { MagicSaveDelta } from '@/data/schemas/magicSchema';

export const CHUNK_SIZE = 32;
export const DEFAULT_WORLD_CHUNKS_X = 64; // 64 * 32 = 2048 tiles
export const DEFAULT_WORLD_CHUNKS_Y = 64; // 64 * 32 = 2048 tiles

export type ChunkKey = `${number},${number}`;

export function makeChunkKey(cx: number, cy: number): ChunkKey {
  return `${cx},${cy}`;
}

export function parseChunkKey(key: ChunkKey): { readonly cx: number; readonly cy: number } {
  const parts = key.split(',');
  const cx = Number(parts[0]);
  const cy = Number(parts[1]);
  if (!Number.isInteger(cx) || !Number.isInteger(cy)) {
    throw new Error(`Invalid ChunkKey: "${key}"`);
  }
  return { cx, cy };
}

export const BIOME_TYPES = [
  'greenvale_meadow',
  'eldoria_forest',
  'frostpeak_tundra',
  'ashenlands_volcanic',
  'silver_coast',
  'arcane_highlands',
  'ocean',
] as const;

export type BiomeType = (typeof BIOME_TYPES)[number];

export const SETTLEMENT_TYPES = [
  'FarmingVillage',
  'LoggingCamp',
  'MiningOutpost',
  'FishingHamlet',
  'MageEnclave',
  'TradeTown',
  'BorderFort',
  'PortCity',
  'RoyalCapital',
] as const;

export type SettlementType = (typeof SETTLEMENT_TYPES)[number];

export const CULTURE_RACES = [
  'Human',
  'Elf',
  'Dwarf',
  'Beastfolk',
  'Orc',
  'AncientBloodline',
] as const;

export type CultureRace = (typeof CULTURE_RACES)[number];

export const LOCATION_KINDS = [
  'Plaza',
  'House',
  'Inn',
  'Shop',
  'Stable',
  'FarmPlot',
  'GuildHall',
  'RoyalPalace',
  'ArcaneTower',
  'HarborDock',
  'WaystoneShrine',
  'Smithy',
] as const;

export type LocationKind = (typeof LOCATION_KINDS)[number];

export const TERRAIN_TYPES = [
  'deep_water',
  'shallow_water',
  'river',
  'sand',
  'grass',
  'meadow',
  'forest_floor',
  'snow',
  'ash',
  'stone',
  'mountain_peak',
  'road',
  'cobble_plaza',
  'tilled_soil',
  'wooden_dock',
] as const;

export type TerrainType = (typeof TERRAIN_TYPES)[number];

export const TILE_FEATURES = [
  'none',
  'tree',
  'pine_tree',
  'crystal_tree',
  'ore_vein',
  'boulder',
  'fishing_spot',
  'waystone',
  'building_wall',
  'building_roof',
  'building_door',
  'crop_sprout',
  'flower',
  'bridge',
  'dungeon_entrance',
] as const;

export type TileFeature = (typeof TILE_FEATURES)[number];

export const DUNGEON_RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'] as const;
export type DungeonRank = (typeof DUNGEON_RANKS)[number];

export type WaystoneStatus = 'locked' | 'unlocked';

export interface TileCoord {
  readonly x: number;
  readonly y: number;
}

export interface TileRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Tier 6: Tile — finest spatial unit inside a 32x32 Chunk. */
export interface TileData {
  readonly x: number;
  readonly y: number;
  readonly terrain: TerrainType;
  readonly biome: BiomeType;
  readonly elevation: number;
  readonly walkable: boolean;
  readonly farmable: boolean;
  readonly feature: TileFeature;
  readonly settlementId?: SettlementId;
  readonly locationId?: LocationId;
  readonly waystoneId?: WaystoneId;
}

/** Tier 5: Location — walkable structure or functional area inside a Settlement. */
export interface SettlementLocation {
  readonly id: LocationId;
  readonly settlementId: SettlementId;
  readonly kind: LocationKind;
  readonly name: string;
  readonly bounds: TileRect;
  readonly doorTile: TileCoord;
}

/** Tier 4: Settlement — one of 60–100+ named villages, camps, towns, ports, or capitals. */
export interface SettlementNode {
  readonly id: SettlementId;
  readonly name: string;
  readonly type: SettlementType;
  readonly continentId: ContinentId;
  readonly regionId: RegionId;
  readonly center: TileCoord;
  readonly radius: number;
  readonly culture: CultureRace;
  readonly specialties: readonly string[];
  readonly populationEstimate: number;
  readonly isCoastal: boolean;
  readonly hasGuildHall: boolean;
  readonly hasWaystone: boolean;
  readonly waystoneId?: WaystoneId;
  readonly locations: readonly SettlementLocation[];
}

/** Tier 3: Region — distinct ecological and cultural zone within a Continent. */
export interface RegionNode {
  readonly id: RegionId;
  readonly name: string;
  readonly continentId: ContinentId;
  readonly primaryBiome: BiomeType;
  readonly dominantCulture: CultureRace;
  readonly center: TileCoord;
  readonly dangerTier: number; // 1 (peaceful heartland) .. 5 (frontier wilds)
  readonly description: string;
}

/** Tier 2: Continent — macro landmass with mountain spines and coasts. */
export interface ContinentNode {
  readonly id: ContinentId;
  readonly name: string;
  readonly center: TileCoord;
  readonly approxRadius: number;
  readonly regionIds: readonly RegionId[];
}

export interface RiverPath {
  readonly id: string;
  readonly name: string;
  readonly widthTiles: number;
  readonly points: readonly TileCoord[];
}

export interface MountainRange {
  readonly id: string;
  readonly name: string;
  readonly points: readonly TileCoord[];
  readonly ridgeRadius: number;
}

export interface RoadConnection {
  readonly id: string;
  readonly fromSettlementId: SettlementId;
  readonly toSettlementId: SettlementId;
  readonly kind: 'land_road' | 'sea_route';
  readonly waypoints: readonly TileCoord[];
  readonly distanceTiles: number;
}

export interface WaystoneNode {
  readonly id: WaystoneId;
  readonly name: string;
  readonly regionId: RegionId;
  readonly settlementId?: SettlementId;
  readonly dungeonId?: DungeonId;
  readonly position: TileCoord;
  readonly landingTile: TileCoord;
  readonly category: 'capital' | 'major_city' | 'regional_hub' | 'dungeon_frontier';
}

export interface DungeonZone {
  readonly id: DungeonId;
  readonly name: string;
  readonly regionId: RegionId;
  readonly rank: DungeonRank;
  readonly entrance: TileCoord;
  readonly radius: number;
  readonly biome: BiomeType;
}

/** Lightweight per-chunk spatial hint built at macro init for O(1) ChunkGenerator lookup. */
export interface ChunkMacroHint {
  readonly settlementIds: readonly SettlementId[];
  readonly roadIndices: readonly number[];
  readonly riverIndices: readonly number[];
  readonly waystoneIds: readonly WaystoneId[];
  readonly dungeonIds: readonly DungeonId[];
}

/** Tier 1: World — top-level deterministic macro world atlas. */
export interface MacroWorld {
  readonly id: WorldId;
  readonly seed: string;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly chunksX: number;
  readonly chunksY: number;
  readonly chunkSize: number;
  readonly continents: readonly ContinentNode[];
  readonly regions: readonly RegionNode[];
  readonly settlements: readonly SettlementNode[];
  readonly rivers: readonly RiverPath[];
  readonly mountainRanges: readonly MountainRange[];
  readonly roads: readonly RoadConnection[];
  readonly waystones: readonly WaystoneNode[];
  readonly dungeonZones: readonly DungeonZone[];
  readonly starterSettlementId: SettlementId;
  readonly spawnPoint: TileCoord;
  readonly settlementById: ReadonlyMap<SettlementId, SettlementNode>;
  readonly regionById: ReadonlyMap<RegionId, RegionNode>;
  readonly waystoneById: ReadonlyMap<WaystoneId, WaystoneNode>;
  readonly dungeonById: ReadonlyMap<DungeonId, DungeonZone>;
  readonly chunkHints: ReadonlyMap<ChunkKey, ChunkMacroHint>;
}

/** Compact delta applied on top of deterministic base chunk tiles. */
export interface TileDeltaPatch {
  readonly terrain?: TerrainType;
  readonly walkable?: boolean;
  readonly farmable?: boolean;
  readonly feature?: TileFeature;
}

export interface ChunkDelta {
  readonly chunkKey: ChunkKey;
  readonly cx: number;
  readonly cy: number;
  readonly modifiedTiles: Record<string, TileDeltaPatch>; // key: "localX,localY"
  readonly updatedAtDay: number;
}

export type ChunkRingTag = 'ring1_sight' | 'ring2_preload' | 'evicted';

export interface LoadedChunk {
  readonly key: ChunkKey;
  readonly cx: number;
  readonly cy: number;
  readonly size: number;
  readonly tiles: readonly TileData[]; // row-major: localY * size + localX
  readonly hasDelta: boolean;
  readonly estimatedBytes: number;
  lastAccessedTick: number;
}

export interface CameraViewportTiles {
  readonly centerX: number;
  readonly centerY: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
}

export interface StreamingMetrics {
  readonly loadedChunkCount: number;
  readonly sightRingCount: number;
  readonly preloadRingCount: number;
  readonly totalWorldChunks: number;
  readonly cacheCap: number;
  readonly evictedTotal: number;
  readonly estimatedMemoryKB: number;
  readonly sightCoveragePercent: number;
  readonly sightKeys: readonly ChunkKey[];
  readonly preloadKeys: readonly ChunkKey[];
  readonly loadedKeys: readonly ChunkKey[];
}

export interface WorldMacroMetadata {
  readonly worldId: string;
  readonly seed: string;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly chunkSize: number;
  readonly continentCount: number;
  readonly regionCount: number;
  readonly settlementCount: number;
  readonly waystoneCount: number;
  readonly dungeonZoneCount: number;
}

export interface WorldSavePayloadV1 {
  readonly schemaVersion: 1;
  readonly slotId: string;
  readonly savedAtIso: string;
  readonly metadata: WorldMacroMetadata;
  readonly playerPosition: TileCoord;
  readonly unlockedWaystoneIds: readonly string[];
  readonly chunkDeltas: Record<string, ChunkDelta>;
}

export interface WorldSavePayload {
  readonly schemaVersion: 2;
  readonly slotId: string;
  readonly savedAtIso: string;
  readonly metadata: WorldMacroMetadata;
  readonly playerPosition: TileCoord;
  readonly unlockedWaystoneIds: readonly string[];
  readonly chunkDeltas: Record<string, ChunkDelta>;
  readonly npcDeltas: Record<string, NpcSaveDelta>;
  readonly reputationDelta?: ReputationSaveState;
  readonly clockState?: ClockState;
  readonly economyDelta?: EconomySaveDelta;
  readonly familyDelta?: FamilySaveDelta;
  readonly ecosystemDelta?: EcosystemSaveDelta;
  readonly animalDelta?: AnimalSaveDelta;
  readonly magicDelta?: MagicSaveDelta;
}
