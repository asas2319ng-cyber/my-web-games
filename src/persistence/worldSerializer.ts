import { DBSchema, IDBPDatabase, openDB } from 'idb';
import { ClockState } from '@/core';
import { EconomySaveDelta } from '@/data/schemas/economySchema';
import { FamilySaveDelta } from '@/data/schemas/familySchema';
import { EcosystemSaveDelta } from '@/data/schemas/ecosystemSchema';
import { AnimalSaveDelta } from '@/data/schemas/animalSchema';
import { MagicSaveDelta } from '@/data/schemas/magicSchema';
import { NpcSaveDelta, ReputationSaveState } from '@/data/schemas/npcPhase3Schema';
import {
  AnyWorldSavePayloadSchema,
  WorldSavePayloadSchema,
} from '@/data/schemas/worldSchema';
import { extractWorldMacroMetadata } from '@/world/generation/MacroWorldGenerator';
import { ChunkStreamManager } from '@/world/streaming/ChunkStreamManager';
import { WaystoneSystem } from '@/world/travel/WaystoneSystem';
import {
  MacroWorld,
  TileCoord,
  WorldSavePayload,
  WorldSavePayloadV1,
} from '@/world/types';

export const WORLD_DB_NAME = 'living-world-v3-db';
export const WORLD_DB_VERSION = 2;
export const WORLD_SAVES_STORE = 'world_saves';
export const WORLD_SAVE_SCHEMA_VERSION = 2 as const;

interface LivingWorldDbSchema extends DBSchema {
  world_saves: {
    key: string;
    value: WorldSavePayload | WorldSavePayloadV1;
  };
}

let cachedDbPromise: Promise<IDBPDatabase<LivingWorldDbSchema>> | null = null;

function openWorldDatabase(dbName = WORLD_DB_NAME): Promise<IDBPDatabase<LivingWorldDbSchema>> {
  if (dbName === WORLD_DB_NAME && cachedDbPromise !== null) {
    return cachedDbPromise;
  }

  const promise = openDB<LivingWorldDbSchema>(dbName, WORLD_DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(WORLD_SAVES_STORE)) {
        db.createObjectStore(WORLD_SAVES_STORE, { keyPath: 'slotId' });
      }
    },
  });

  if (dbName === WORLD_DB_NAME) {
    cachedDbPromise = promise;
  }
  return promise;
}

/**
 * Validates and migrates any supported save payload (Schema v1 or v2) into Schema v2.
 * Schema v1 saves seamlessly gain empty npcDeltas while preserving seed, deltas, and waystones.
 */
export function migrateWorldSavePayload(raw: unknown): WorldSavePayload {
  const parsed = AnyWorldSavePayloadSchema.parse(raw);
  if (parsed.schemaVersion === 2) {
    return parsed as WorldSavePayload;
  }

  const migrated: WorldSavePayload = {
    schemaVersion: 2,
    slotId: parsed.slotId,
    savedAtIso: parsed.savedAtIso,
    metadata: parsed.metadata,
    playerPosition: parsed.playerPosition,
    unlockedWaystoneIds: parsed.unlockedWaystoneIds,
    chunkDeltas: parsed.chunkDeltas as WorldSavePayload['chunkDeltas'],
    npcDeltas: {},
  };
  return WorldSavePayloadSchema.parse(migrated) as WorldSavePayload;
}

/**
 * Builds a compact, Zod-validated Schema v2 WorldSavePayload containing:
 * World Seed + Macro Metadata + Chunk Deltas + Compact NPC Deltas + Reputation + Economy Delta + Unlocked Waystones + Player Position.
 */
export function serializeWorldState(params: {
  readonly slotId: string;
  readonly world: MacroWorld;
  readonly playerPosition: TileCoord;
  readonly streamManager: ChunkStreamManager;
  readonly waystoneSystem: WaystoneSystem;
  readonly npcDeltas?: Record<string, NpcSaveDelta>;
  readonly reputationDelta?: ReputationSaveState;
  readonly clockState?: ClockState;
  readonly economyDelta?: EconomySaveDelta;
  readonly familyDelta?: FamilySaveDelta;
  readonly ecosystemDelta?: EcosystemSaveDelta;
  readonly animalDelta?: AnimalSaveDelta;
  readonly magicDelta?: MagicSaveDelta;
  readonly savedAtIso?: string;
}): WorldSavePayload {
  const payload: WorldSavePayload = {
    schemaVersion: WORLD_SAVE_SCHEMA_VERSION,
    slotId: params.slotId,
    savedAtIso: params.savedAtIso ?? new Date().toISOString(),
    metadata: extractWorldMacroMetadata(params.world),
    playerPosition: {
      x: params.playerPosition.x,
      y: params.playerPosition.y,
    },
    unlockedWaystoneIds: [...params.waystoneSystem.getUnlockedIds()],
    chunkDeltas: params.streamManager.exportChunkDeltas(),
    npcDeltas: params.npcDeltas ?? {},
    ...(params.reputationDelta !== undefined ? { reputationDelta: params.reputationDelta } : {}),
    ...(params.clockState !== undefined ? { clockState: params.clockState } : {}),
    ...(params.economyDelta !== undefined ? { economyDelta: params.economyDelta } : {}),
    ...(params.familyDelta !== undefined ? { familyDelta: params.familyDelta } : {}),
    ...(params.ecosystemDelta !== undefined ? { ecosystemDelta: params.ecosystemDelta } : {}),
    ...(params.animalDelta !== undefined ? { animalDelta: params.animalDelta } : {}),
    ...(params.magicDelta !== undefined ? { magicDelta: params.magicDelta } : {}),
  };

  WorldSavePayloadSchema.parse(payload);
  return payload;
}

export function estimateSaveSizeBytes(payload: WorldSavePayload | WorldSavePayloadV1): number {
  const serialized = JSON.stringify(payload);
  return new TextEncoder().encode(serialized).byteLength;
}

export async function saveWorldToIndexedDB(
  payload: WorldSavePayload,
  dbName = WORLD_DB_NAME
): Promise<{ readonly bytes: number; readonly slotId: string }> {
  const validated = WorldSavePayloadSchema.parse(payload) as WorldSavePayload;
  const db = await openWorldDatabase(dbName);
  await db.put(WORLD_SAVES_STORE, validated);
  return {
    bytes: estimateSaveSizeBytes(validated),
    slotId: validated.slotId,
  };
}

/**
 * Persists a raw payload (including legacy v1 fixtures during migration testing) to IndexedDB.
 */
export async function saveRawWorldPayloadToIndexedDB(
  payload: WorldSavePayload | WorldSavePayloadV1,
  dbName = WORLD_DB_NAME
): Promise<void> {
  const db = await openWorldDatabase(dbName);
  await db.put(WORLD_SAVES_STORE, payload);
}

export async function loadWorldFromIndexedDB(
  slotId: string,
  dbName = WORLD_DB_NAME
): Promise<WorldSavePayload | null> {
  const db = await openWorldDatabase(dbName);
  const raw = await db.get(WORLD_SAVES_STORE, slotId);
  if (raw === undefined) {
    return null;
  }
  return migrateWorldSavePayload(raw);
}

export async function listWorldSavesInIndexedDB(
  dbName = WORLD_DB_NAME
): Promise<readonly WorldSavePayload[]> {
  const db = await openWorldDatabase(dbName);
  const all = await db.getAll(WORLD_SAVES_STORE);
  return all.map((entry) => migrateWorldSavePayload(entry));
}

export async function deleteWorldSaveFromIndexedDB(
  slotId: string,
  dbName = WORLD_DB_NAME
): Promise<void> {
  const db = await openWorldDatabase(dbName);
  await db.delete(WORLD_SAVES_STORE, slotId);
}
