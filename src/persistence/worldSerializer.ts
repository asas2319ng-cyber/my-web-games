import { DBSchema, IDBPDatabase, openDB } from 'idb';
import { WorldSavePayloadSchema } from '@/data/schemas/worldSchema';
import { extractWorldMacroMetadata } from '@/world/generation/MacroWorldGenerator';
import { ChunkStreamManager } from '@/world/streaming/ChunkStreamManager';
import { WaystoneSystem } from '@/world/travel/WaystoneSystem';
import { MacroWorld, TileCoord, WorldSavePayload } from '@/world/types';

export const WORLD_DB_NAME = 'living-world-v3-db';
export const WORLD_DB_VERSION = 1;
export const WORLD_SAVES_STORE = 'world_saves';

interface LivingWorldDbSchema extends DBSchema {
  world_saves: {
    key: string;
    value: WorldSavePayload;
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
 * Builds a compact, Zod-validated WorldSavePayload containing only:
 * World Seed + Macro Metadata + Chunk Deltas + Unlocked Waystones + Player Position.
 */
export function serializeWorldState(params: {
  readonly slotId: string;
  readonly world: MacroWorld;
  readonly playerPosition: TileCoord;
  readonly streamManager: ChunkStreamManager;
  readonly waystoneSystem: WaystoneSystem;
  readonly savedAtIso?: string;
}): WorldSavePayload {
  const payload: WorldSavePayload = {
    schemaVersion: 1,
    slotId: params.slotId,
    savedAtIso: params.savedAtIso ?? new Date().toISOString(),
    metadata: extractWorldMacroMetadata(params.world),
    playerPosition: {
      x: params.playerPosition.x,
      y: params.playerPosition.y,
    },
    unlockedWaystoneIds: [...params.waystoneSystem.getUnlockedIds()],
    chunkDeltas: params.streamManager.exportChunkDeltas(),
  };

  WorldSavePayloadSchema.parse(payload);
  return payload;
}

export function estimateSaveSizeBytes(payload: WorldSavePayload): number {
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

export async function loadWorldFromIndexedDB(
  slotId: string,
  dbName = WORLD_DB_NAME
): Promise<WorldSavePayload | null> {
  const db = await openWorldDatabase(dbName);
  const raw = await db.get(WORLD_SAVES_STORE, slotId);
  if (raw === undefined) {
    return null;
  }
  return WorldSavePayloadSchema.parse(raw) as WorldSavePayload;
}

export async function listWorldSavesInIndexedDB(
  dbName = WORLD_DB_NAME
): Promise<readonly WorldSavePayload[]> {
  const db = await openWorldDatabase(dbName);
  const all = await db.getAll(WORLD_SAVES_STORE);
  return all.map((entry) => WorldSavePayloadSchema.parse(entry) as WorldSavePayload);
}

export async function deleteWorldSaveFromIndexedDB(
  slotId: string,
  dbName = WORLD_DB_NAME
): Promise<void> {
  const db = await openWorldDatabase(dbName);
  await db.delete(WORLD_SAVES_STORE, slotId);
}
