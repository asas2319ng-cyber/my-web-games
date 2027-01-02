import { WaystoneId } from '@/core';
import {
  MacroWorld,
  StreamingMetrics,
  TileCoord,
  WaystoneNode,
  WaystoneStatus,
} from '@/world/types';
import { ChunkStreamManager } from '@/world/streaming/ChunkStreamManager';

export interface WaystoneStateEntry {
  readonly node: WaystoneNode;
  readonly status: WaystoneStatus;
}

export interface TeleportResult {
  readonly ok: boolean;
  readonly target?: WaystoneNode;
  readonly destination?: TileCoord;
  readonly streamingMetrics?: StreamingMetrics;
  readonly error?: string;
}

export const DEFAULT_WAYSTONE_TOUCH_RADIUS = 2.6;

/**
 * Arcane Waystone Network controller (headless, zero DOM/React imports).
 * Every Waystone starts locked until touched by the player; teleportation strictly
 * requires an unlocked Waystone and preloads 100% of the destination Sight Ring first.
 */
export class WaystoneSystem {
  private readonly world: MacroWorld;
  private readonly unlockedIds = new Set<WaystoneId>();

  constructor(world: MacroWorld, initialUnlockedIds: readonly string[] = []) {
    this.world = world;
    for (const rawId of initialUnlockedIds) {
      const candidate = rawId as WaystoneId;
      if (this.world.waystoneById.has(candidate)) {
        this.unlockedIds.add(candidate);
      }
    }
  }

  getStatus(waystoneId: WaystoneId): WaystoneStatus {
    return this.unlockedIds.has(waystoneId) ? 'unlocked' : 'locked';
  }

  isUnlocked(waystoneId: WaystoneId): boolean {
    return this.unlockedIds.has(waystoneId);
  }

  getAllWaystones(): readonly WaystoneStateEntry[] {
    return this.world.waystones.map((node) => ({
      node,
      status: this.getStatus(node.id),
    }));
  }

  getUnlockedIds(): readonly WaystoneId[] {
    return Array.from(this.unlockedIds);
  }

  getUnlockedCount(): number {
    return this.unlockedIds.size;
  }

  /**
   * Unlocks a specific Waystone when touched by the player.
   * Returns true if newly unlocked, false if already unlocked or invalid.
   */
  unlockWaystone(waystoneId: WaystoneId): boolean {
    if (!this.world.waystoneById.has(waystoneId)) {
      return false;
    }
    if (this.unlockedIds.has(waystoneId)) {
      return false;
    }
    this.unlockedIds.add(waystoneId);
    return true;
  }

  /**
   * Checks whether the player has walked close enough to touch any locked Waystone.
   * Returns all Waystones newly unlocked on this step.
   */
  checkProximityUnlock(
    playerTileX: number,
    playerTileY: number,
    touchRadius = DEFAULT_WAYSTONE_TOUCH_RADIUS
  ): readonly WaystoneNode[] {
    const newlyUnlocked: WaystoneNode[] = [];
    const radiusSq = touchRadius * touchRadius;

    for (const ws of this.world.waystones) {
      if (this.unlockedIds.has(ws.id)) {
        continue;
      }
      const dx = playerTileX - ws.position.x;
      const dy = playerTileY - ws.position.y;
      if (dx * dx + dy * dy <= radiusSq) {
        this.unlockedIds.add(ws.id);
        newlyUnlocked.push(ws);
      }
    }

    return newlyUnlocked;
  }

  /**
   * Teleports player to an unlocked Waystone and synchronously loads 100% of
   * the destination Sight Ring before opening the scene.
   */
  teleportToWaystone(
    targetId: WaystoneId,
    streamManager: ChunkStreamManager,
    viewportSize: { readonly widthTiles: number; readonly heightTiles: number }
  ): TeleportResult {
    const target = this.world.waystoneById.get(targetId);
    if (target === undefined) {
      return { ok: false, error: `Waystone "${targetId}" does not exist in this world.` };
    }
    if (!this.unlockedIds.has(targetId)) {
      return {
        ok: false,
        target,
        error: `Waystone "${target.name}" is still locked. Walk to touch it first.`,
      };
    }

    const destination: TileCoord = {
      x: target.landingTile.x,
      y: target.landingTile.y,
    };

    const streamingMetrics = streamManager.ensureSightRingLoaded(
      destination.x,
      destination.y,
      viewportSize
    );

    return {
      ok: true,
      target,
      destination,
      streamingMetrics,
    };
  }
}
