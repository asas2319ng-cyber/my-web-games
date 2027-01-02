import { z } from 'zod';
import { ClockStateSchema } from '@/core/clock/SimulationClock';
import {
  NpcSaveDeltaSchema,
  ReputationSaveStateSchema,
} from '@/data/schemas/npcPhase3Schema';
import { EconomySaveDeltaSchema } from '@/data/schemas/economySchema';
import { FamilySaveDeltaSchema } from '@/data/schemas/familySchema';
import { EcosystemSaveDeltaSchema } from '@/data/schemas/ecosystemSchema';
import { AnimalSaveDeltaSchema } from '@/data/schemas/animalSchema';
import { MagicSaveDeltaSchema } from '@/data/schemas/magicSchema';
import {
  BIOME_TYPES,
  CHUNK_SIZE,
  CULTURE_RACES,
  DUNGEON_RANKS,
  LOCATION_KINDS,
  SETTLEMENT_TYPES,
  TERRAIN_TYPES,
  TILE_FEATURES,
} from '@/world/types';

export const TileCoordSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const TileRectSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const BiomeTypeSchema = z.enum(BIOME_TYPES);
export const SettlementTypeSchema = z.enum(SETTLEMENT_TYPES);
export const CultureRaceSchema = z.enum(CULTURE_RACES);
export const LocationKindSchema = z.enum(LOCATION_KINDS);
export const TerrainTypeSchema = z.enum(TERRAIN_TYPES);
export const TileFeatureSchema = z.enum(TILE_FEATURES);
export const DungeonRankSchema = z.enum(DUNGEON_RANKS);

export const SettlementLocationSchema = z.object({
  id: z.string().min(1),
  settlementId: z.string().min(1),
  kind: LocationKindSchema,
  name: z.string().min(1),
  bounds: TileRectSchema,
  doorTile: TileCoordSchema,
});

export const SettlementNodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: SettlementTypeSchema,
  continentId: z.string().min(1),
  regionId: z.string().min(1),
  center: TileCoordSchema,
  radius: z.number().int().positive(),
  culture: CultureRaceSchema,
  specialties: z.array(z.string().min(1)).min(1),
  populationEstimate: z.number().int().positive(),
  isCoastal: z.boolean(),
  hasGuildHall: z.boolean(),
  hasWaystone: z.boolean(),
  waystoneId: z.string().min(1).optional(),
  locations: z.array(SettlementLocationSchema).min(1),
});

export const RegionNodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  continentId: z.string().min(1),
  primaryBiome: BiomeTypeSchema,
  dominantCulture: CultureRaceSchema,
  center: TileCoordSchema,
  dangerTier: z.number().int().min(1).max(5),
  description: z.string().min(1),
});

export const ContinentNodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  center: TileCoordSchema,
  approxRadius: z.number().positive(),
  regionIds: z.array(z.string().min(1)).min(1),
});

export const WaystoneNodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  regionId: z.string().min(1),
  settlementId: z.string().min(1).optional(),
  dungeonId: z.string().min(1).optional(),
  position: TileCoordSchema,
  landingTile: TileCoordSchema,
  category: z.enum(['capital', 'major_city', 'regional_hub', 'dungeon_frontier']),
});

export const DungeonZoneSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  regionId: z.string().min(1),
  rank: DungeonRankSchema,
  entrance: TileCoordSchema,
  radius: z.number().int().positive(),
  biome: BiomeTypeSchema,
});

export const TileDeltaPatchSchema = z.object({
  terrain: TerrainTypeSchema.optional(),
  walkable: z.boolean().optional(),
  farmable: z.boolean().optional(),
  feature: TileFeatureSchema.optional(),
});

export const ChunkKeySchema = z
  .string()
  .regex(/^-?\d+,-?\d+$/, 'ChunkKey must follow "cx,cy" format');

export const ChunkDeltaSchema = z.object({
  chunkKey: ChunkKeySchema,
  cx: z.number().int(),
  cy: z.number().int(),
  modifiedTiles: z.record(
    z.string().regex(/^\d+,\d+$/, 'Local tile key must follow "lx,ly" format'),
    TileDeltaPatchSchema
  ),
  updatedAtDay: z.number().int().min(0),
});

export const WorldMacroMetadataSchema = z.object({
  worldId: z.string().min(1),
  seed: z.string().min(1),
  widthTiles: z.number().int().positive(),
  heightTiles: z.number().int().positive(),
  chunkSize: z.number().int().refine((v) => v === CHUNK_SIZE, {
    message: `chunkSize must equal ${CHUNK_SIZE}`,
  }),
  continentCount: z.number().int().min(1),
  regionCount: z.number().int().min(6),
  settlementCount: z.number().int().min(60),
  waystoneCount: z.number().int().min(1),
  dungeonZoneCount: z.number().int().min(1),
});

export const WorldSavePayloadV1Schema = z.object({
  schemaVersion: z.literal(1),
  slotId: z.string().min(1),
  savedAtIso: z.string().min(1),
  metadata: WorldMacroMetadataSchema,
  playerPosition: TileCoordSchema,
  unlockedWaystoneIds: z.array(z.string().min(1)),
  chunkDeltas: z.record(ChunkKeySchema, ChunkDeltaSchema),
});

export const WorldSavePayloadSchema = z.object({
  schemaVersion: z.literal(2),
  slotId: z.string().min(1),
  savedAtIso: z.string().min(1),
  metadata: WorldMacroMetadataSchema,
  playerPosition: TileCoordSchema,
  unlockedWaystoneIds: z.array(z.string().min(1)),
  chunkDeltas: z.record(ChunkKeySchema, ChunkDeltaSchema),
  npcDeltas: z.record(z.string().min(1), NpcSaveDeltaSchema),
  reputationDelta: ReputationSaveStateSchema.optional(),
  clockState: ClockStateSchema.optional(),
  economyDelta: EconomySaveDeltaSchema.optional(),
  familyDelta: FamilySaveDeltaSchema.optional(),
  ecosystemDelta: EcosystemSaveDeltaSchema.optional(),
  animalDelta: AnimalSaveDeltaSchema.optional(),
  magicDelta: MagicSaveDeltaSchema.optional(),
});

export const AnyWorldSavePayloadSchema = z.discriminatedUnion('schemaVersion', [
  WorldSavePayloadV1Schema,
  WorldSavePayloadSchema,
]);

export type ValidatedWorldSavePayloadV1 = z.infer<typeof WorldSavePayloadV1Schema>;
export type ValidatedWorldSavePayload = z.infer<typeof WorldSavePayloadSchema>;
