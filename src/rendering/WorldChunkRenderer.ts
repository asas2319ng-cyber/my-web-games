import { ClockSnapshot, NpcId, Season, WaystoneId } from '@/core';
import { RenderableNpcSnapshot } from '@/simulation';
import {
  CHUNK_SIZE,
  ChunkKey,
  LoadedChunk,
  MacroWorld,
  StreamingMetrics,
  TerrainType,
  TileCoord,
  TileData,
  makeChunkKey,
} from '@/world';
import { LabelRect, WORLD_TILE_PX, drawNpcSprite } from '@/rendering/NpcSpriteRenderer';

const TILE_PX = WORLD_TILE_PX;
const CHUNK_PX = CHUNK_SIZE * TILE_PX;

const TERRAIN_COLORS_BY_SEASON: Record<Season, Record<TerrainType, string>> = {
  Spring: {
    deep_water: '#1e4a73',
    shallow_water: '#3675a3',
    river: '#3f89bf',
    sand: '#dfca97',
    grass: '#5fa04e',
    meadow: '#74b75e',
    forest_floor: '#3f7b44',
    snow: '#d5e4ee',
    ash: '#5c5557',
    stone: '#7b8089',
    mountain_peak: '#4a4e5c',
    road: '#c9ad81',
    cobble_plaza: '#b2a696',
    tilled_soil: '#6c472c',
    wooden_dock: '#8c613b',
  },
  Summer: {
    deep_water: '#1a4a75',
    shallow_water: '#2e7eb0',
    river: '#3991c7',
    sand: '#e6d39c',
    grass: '#519242',
    meadow: '#68ab4f',
    forest_floor: '#346d3b',
    snow: '#dce7ef',
    ash: '#63595b',
    stone: '#7f848d',
    mountain_peak: '#4c515f',
    road: '#d3b888',
    cobble_plaza: '#b9ad9c',
    tilled_soil: '#654026',
    wooden_dock: '#93653d',
  },
  Autumn: {
    deep_water: '#1f4466',
    shallow_water: '#386c91',
    river: '#457da3',
    sand: '#d4be8e',
    grass: '#8f7d3c',
    meadow: '#a78e44',
    forest_floor: '#705232',
    snow: '#cedce6',
    ash: '#5a5254',
    stone: '#797d85',
    mountain_peak: '#4c4f5c',
    road: '#bfa379',
    cobble_plaza: '#a89c8e',
    tilled_soil: '#644028',
    wooden_dock: '#825937',
  },
  Winter: {
    deep_water: '#173654',
    shallow_water: '#2d587a',
    river: '#5587a8',
    sand: '#b9c4cc',
    grass: '#bacad6',
    meadow: '#cddbe6',
    forest_floor: '#5d7c86',
    snow: '#e7f1f8',
    ash: '#666369',
    stone: '#8b95a1',
    mountain_peak: '#5e6b7c',
    road: '#9da9b5',
    cobble_plaza: '#9ba3ad',
    tilled_soil: '#604b3d',
    wooden_dock: '#755c4a',
  },
};

function getDaylightOverlay(minuteOfDay: number): string {
  if (minuteOfDay < 8 * 60 + 30) return 'rgba(255, 198, 124, 0.10)';
  if (minuteOfDay < 17 * 60) return 'rgba(255, 255, 245, 0.0)';
  if (minuteOfDay < 20 * 60) return 'rgba(218, 108, 56, 0.18)';
  return 'rgba(14, 18, 52, 0.42)';
}

function drawTileFeature(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  tile: TileData,
  season: Season
): void {
  switch (tile.feature) {
    case 'none':
      return;
    case 'flower':
      ctx.fillStyle = season === 'Autumn' ? '#f2a649' : season === 'Winter' ? '#ffffff' : '#f7b2d9';
      ctx.fillRect(px + 6, py + 7, 4, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px + 11, py + 11, 3, 3);
      return;
    case 'tree':
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(px + 7, py + 12, 6, 7);
      ctx.fillStyle = season === 'Autumn' ? '#a64326' : season === 'Winter' ? '#4b737e' : '#266335';
      ctx.fillRect(px + 2, py + 3, 16, 11);
      ctx.fillStyle = season === 'Autumn' ? '#db7a32' : season === 'Winter' ? '#dbe8f0' : '#438f4c';
      ctx.fillRect(px + 4, py + 1, 12, 8);
      return;
    case 'pine_tree':
      ctx.fillStyle = '#523824';
      ctx.fillRect(px + 8, py + 13, 4, 6);
      ctx.fillStyle = '#255249';
      ctx.fillRect(px + 3, py + 8, 14, 6);
      ctx.fillStyle = '#367064';
      ctx.fillRect(px + 5, py + 3, 10, 6);
      if (season === 'Winter') {
        ctx.fillStyle = '#eef6fc';
        ctx.fillRect(px + 7, py + 1, 6, 3);
      }
      return;
    case 'crystal_tree':
      ctx.fillStyle = '#4e416e';
      ctx.fillRect(px + 8, py + 12, 4, 7);
      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(px + 4, py + 3, 12, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px + 7, py + 1, 6, 7);
      return;
    case 'ore_vein':
      ctx.fillStyle = '#525866';
      ctx.fillRect(px + 3, py + 6, 14, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px + 6, py + 8, 4, 3);
      ctx.fillRect(px + 11, py + 11, 3, 3);
      return;
    case 'boulder':
      ctx.fillStyle = '#4c515c';
      ctx.fillRect(px + 3, py + 6, 14, 10);
      ctx.fillStyle = '#6c7382';
      ctx.fillRect(px + 5, py + 7, 9, 5);
      return;
    case 'fishing_spot':
      ctx.fillStyle = '#9be7ff';
      ctx.fillRect(px + 5, py + 9, 10, 2);
      ctx.fillRect(px + 8, py + 12, 5, 2);
      return;
    case 'bridge':
      ctx.fillStyle = '#6e492a';
      ctx.fillRect(px, py + 2, TILE_PX, 2);
      ctx.fillRect(px, py + TILE_PX - 4, TILE_PX, 2);
      return;
    case 'crop_sprout':
      ctx.fillStyle = '#4f321e';
      ctx.fillRect(px + 2, py + 2, TILE_PX - 4, TILE_PX - 4);
      ctx.fillStyle = season === 'Winter' ? '#9fd3e8' : '#7ae05a';
      ctx.fillRect(px + 6, py + 6, 8, 8);
      ctx.fillStyle = '#bef264';
      ctx.fillRect(px + 8, py + 4, 4, 4);
      return;
    case 'building_roof':
      ctx.fillStyle = '#9e4838';
      ctx.fillRect(px, py, TILE_PX, TILE_PX);
      ctx.fillStyle = '#bf5d4a';
      ctx.fillRect(px, py + 4, TILE_PX, 4);
      ctx.fillRect(px, py + 12, TILE_PX, 4);
      return;
    case 'building_wall':
      ctx.fillStyle = '#e5d3b3';
      ctx.fillRect(px, py, TILE_PX, TILE_PX);
      ctx.fillStyle = '#855c3d';
      ctx.fillRect(px, py + TILE_PX - 3, TILE_PX, 3);
      ctx.fillStyle = '#6fa8c7';
      ctx.fillRect(px + 5, py + 5, 10, 7);
      return;
    case 'building_door':
      ctx.fillStyle = '#e5d3b3';
      ctx.fillRect(px, py, TILE_PX, TILE_PX);
      ctx.fillStyle = '#6c4229';
      ctx.fillRect(px + 4, py + 3, 12, 17);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px + 12, py + 11, 2, 2);
      return;
    case 'dungeon_entrance':
      ctx.fillStyle = '#292233';
      ctx.fillRect(px + 2, py + 2, 16, 16);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(px + 6, py + 6, 8, 8);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(px + 8, py + 8, 4, 4);
      return;
    case 'waystone':
      // Base stone drawn here; animated glow drawn dynamically in main pass
      ctx.fillStyle = '#475569';
      ctx.fillRect(px + 4, py + 2, 12, 17);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px + 6, py + 4, 8, 12);
      return;
  }
}

/**
 * Offscreen-cached HTML5 Canvas 2D Chunk Renderer.
 * Evicts offscreen chunk canvases in lockstep with ChunkStreamManager Ring 3 evictions.
 */
export class WorldChunkRenderer {
  private readonly chunkCanvases = new Map<ChunkKey, HTMLCanvasElement>();
  private cachedSeason: Season = 'Spring';

  evictChunk(key: ChunkKey): void {
    this.chunkCanvases.delete(key);
  }

  invalidateChunk(key: ChunkKey): void {
    this.chunkCanvases.delete(key);
  }

  clearAll(): void {
    this.chunkCanvases.clear();
  }

  getCachedCanvasCount(): number {
    return this.chunkCanvases.size;
  }

  private buildChunkCanvas(chunk: LoadedChunk, season: Season): HTMLCanvasElement {
    const offscreen = document.createElement('canvas');
    offscreen.width = CHUNK_PX;
    offscreen.height = CHUNK_PX;
    const octx = offscreen.getContext('2d');
    if (octx === null) {
      return offscreen;
    }

    octx.imageSmoothingEnabled = false;
    const palette = TERRAIN_COLORS_BY_SEASON[season];

    for (let ly = 0; ly < chunk.size; ly += 1) {
      for (let lx = 0; lx < chunk.size; lx += 1) {
        const tile = chunk.tiles[ly * chunk.size + lx];
        if (tile === undefined) continue;
        const px = lx * TILE_PX;
        const py = ly * TILE_PX;

        octx.fillStyle = palette[tile.terrain];
        octx.fillRect(px, py, TILE_PX, TILE_PX);

        // Subtle pixel texture for organic grass/cobble/water feel
        if ((lx + ly) % 2 === 0 && (tile.terrain === 'grass' || tile.terrain === 'meadow')) {
          octx.fillStyle = 'rgba(255, 255, 255, 0.06)';
          octx.fillRect(px + 3, py + 4, 4, 2);
          octx.fillRect(px + 12, py + 13, 3, 2);
        } else if (tile.terrain === 'cobble_plaza' || tile.terrain === 'road') {
          octx.fillStyle = 'rgba(0, 0, 0, 0.08)';
          octx.fillRect(px + 1, py + 1, 8, 7);
          octx.fillRect(px + 10, py + 10, 8, 7);
        } else if (tile.terrain === 'deep_water' || tile.terrain === 'shallow_water' || tile.terrain === 'river') {
          if ((lx * 3 + ly * 5) % 4 === 0) {
            octx.fillStyle = 'rgba(255, 255, 255, 0.14)';
            octx.fillRect(px + 4, py + 8, 8, 2);
          }
        }

        drawTileFeature(octx, px, py, tile, season);
      }
    }

    return offscreen;
  }

  render(params: {
    readonly ctx: CanvasRenderingContext2D;
    readonly width: number;
    readonly height: number;
    readonly world: MacroWorld;
    readonly playerPosition: TileCoord;
    readonly clock: ClockSnapshot;
    readonly metrics: StreamingMetrics;
    readonly showRingOverlay: boolean;
    readonly elapsedSeconds: number;
    readonly getChunk: (cx: number, cy: number) => LoadedChunk | undefined;
    readonly isWaystoneUnlocked: (id: WaystoneId) => boolean;
    readonly visibleNpcs?: readonly RenderableNpcSnapshot[];
    readonly selectedNpcId?: NpcId | null;
    readonly hoveredNpcId?: NpcId | null;
    readonly showNpcLabels?: boolean;
  }): void {
    const {
      ctx,
      width,
      height,
      world,
      playerPosition,
      clock,
      metrics,
      showRingOverlay,
      elapsedSeconds,
      getChunk,
      isWaystoneUnlocked,
      visibleNpcs = [],
      selectedNpcId = null,
      hoveredNpcId = null,
      showNpcLabels = false,
    } = params;

    if (this.cachedSeason !== clock.season) {
      this.chunkCanvases.clear();
      this.cachedSeason = clock.season;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0e1626';
    ctx.fillRect(0, 0, width, height);

    const camOriginPxX = playerPosition.x * TILE_PX - width * 0.5;
    const camOriginPxY = playerPosition.y * TILE_PX - height * 0.5;

    const minCx = Math.max(0, Math.floor(camOriginPxX / CHUNK_PX));
    const maxCx = Math.min(world.chunksX - 1, Math.floor((camOriginPxX + width) / CHUNK_PX));
    const minCy = Math.max(0, Math.floor(camOriginPxY / CHUNK_PX));
    const maxCy = Math.min(world.chunksY - 1, Math.floor((camOriginPxY + height) / CHUNK_PX));

    // 1. Blit every visible Ring 1 chunk from offscreen cache
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const chunk = getChunk(cx, cy);
        if (chunk === undefined) continue;

        let cached = this.chunkCanvases.get(chunk.key);
        if (cached === undefined) {
          cached = this.buildChunkCanvas(chunk, clock.season);
          this.chunkCanvases.set(chunk.key, cached);
        }

        const drawX = Math.round(cx * CHUNK_PX - camOriginPxX);
        const drawY = Math.round(cy * CHUNK_PX - camOriginPxY);
        ctx.drawImage(cached, drawX, drawY);
      }
    }

    // 2. Dynamic glowing Arcane Waystone runes (locked = violet pulse, unlocked = bright cyan aura)
    const pulse = 0.6 + 0.4 * Math.sin(elapsedSeconds * 3.5);
    for (const ws of world.waystones) {
      const sx = Math.round(ws.position.x * TILE_PX - camOriginPxX);
      const sy = Math.round(ws.position.y * TILE_PX - camOriginPxY);
      if (sx < -40 || sy < -40 || sx > width + 40 || sy > height + 40) {
        continue;
      }
      const unlocked = isWaystoneUnlocked(ws.id);
      const auraColor = unlocked
        ? `rgba(56, 226, 255, ${(0.35 * pulse).toFixed(2)})`
        : `rgba(192, 132, 252, ${(0.28 * pulse).toFixed(2)})`;
      ctx.fillStyle = auraColor;
      ctx.beginPath();
      ctx.arc(sx + TILE_PX * 0.5, sy + TILE_PX * 0.5, TILE_PX * 1.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = unlocked ? '#38e2ff' : '#c084fc';
      ctx.fillRect(sx + 8, sy + 6, 4, 8);
      ctx.fillRect(sx + 6, sy + 9, 8, 2);

      // Subtle floating tag
      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(16, 13, 28, 0.84)';
      const label = unlocked ? `${ws.name} (Unlocked)` : `${ws.name} (Walk to Touch)`;
      const textW = ctx.measureText(label).width + 12;
      ctx.fillRect(sx + 10 - textW * 0.5, sy - 20, textW, 16);
      ctx.fillStyle = unlocked ? '#67e8f9' : '#e9d5ff';
      ctx.fillText(label, sx + 10, sy - 8);
    }

    // 3. Depth-sorted Visible Sight Ring NPCs + Cozy Explorer Avatar
    const onScreenNpcs: Array<{
      readonly npc: RenderableNpcSnapshot;
      readonly sx: number;
      readonly sy: number;
    }> = [];

    for (const npc of visibleNpcs) {
      const sx = npc.x * TILE_PX - camOriginPxX + TILE_PX * 0.5;
      const sy = npc.y * TILE_PX - camOriginPxY + TILE_PX * 0.5;
      if (sx < -48 || sy < -48 || sx > width + 48 || sy > height + 48) {
        continue;
      }
      onScreenNpcs.push({ npc, sx, sy });
    }
    onScreenNpcs.sort((a, b) => a.sy - b.sy);

    const playerScreenX = Math.round(width * 0.5);
    const playerScreenY = Math.round(height * 0.5);
    let playerDrawn = false;

    const drawPlayerAvatar = (): void => {
      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(playerScreenX - 7, playerScreenY + 5, 14, 5);
      // Cloak / body
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(playerScreenX - 6, playerScreenY - 3, 12, 10);
      // Scarf
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(playerScreenX - 6, playerScreenY - 4, 12, 3);
      // Head
      ctx.fillStyle = '#fde2c4';
      ctx.fillRect(playerScreenX - 5, playerScreenY - 11, 10, 7);
      // Hat
      ctx.fillStyle = '#92400e';
      ctx.fillRect(playerScreenX - 7, playerScreenY - 14, 14, 4);
    };

    let selectedEntry: { readonly npc: RenderableNpcSnapshot; readonly sx: number; readonly sy: number } | null = null;
    const occupiedLabelRects: LabelRect[] = [];
    for (const entry of onScreenNpcs) {
      if (!playerDrawn && entry.sy >= playerScreenY) {
        drawPlayerAvatar();
        playerDrawn = true;
      }
      const isSelected = entry.npc.id === selectedNpcId;
      if (isSelected) {
        selectedEntry = entry;
      }
      drawNpcSprite({
        ctx,
        npc: entry.npc,
        screenX: entry.sx,
        screenY: entry.sy,
        isSelected: false,
        isHovered: entry.npc.id === hoveredNpcId && !isSelected,
        showLabel: showNpcLabels && !isSelected,
        elapsedSeconds,
        occupiedLabelRects,
      });
    }
    if (!playerDrawn) {
      drawPlayerAvatar();
    }

    // Draw selected NPC cleanly on top with bright badge
    if (selectedEntry !== null) {
      drawNpcSprite({
        ctx,
        npc: selectedEntry.npc,
        screenX: selectedEntry.sx,
        screenY: selectedEntry.sy,
        isSelected: true,
        isHovered: selectedEntry.npc.id === hoveredNpcId,
        showLabel: true,
        elapsedSeconds,
      });
    }

    // 4. Settlement nameplates on screen
    for (const s of world.settlements) {
      const sx = Math.round(s.center.x * TILE_PX - camOriginPxX);
      const rawSy = Math.round((s.center.y - Math.min(11, s.radius - 2)) * TILE_PX - camOriginPxY);
      if (sx < -160 || rawSy < -60 || sx > width + 160 || rawSy > height + 60) {
        continue;
      }
      const sy = Math.max(46, rawSy);
      const badge = `${s.name} · ${s.type}`;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(badge).width + 16;
      ctx.fillStyle = 'rgba(20, 15, 32, 0.82)';
      ctx.fillRect(sx - tw * 0.5, sy - 10, tw, 20);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - tw * 0.5, sy - 10, tw, 20);
      ctx.fillStyle = '#fde68a';
      ctx.fillText(badge, sx, sy + 4);
    }

    // 5. Daylight Tint
    const tint = getDaylightOverlay(clock.minuteOfDay);
    if (tint !== 'rgba(255, 255, 245, 0.0)') {
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, width, height);
    }

    // 6. Optional 3-Ring Chunk Streaming Overlay + Mini Chunk Radar
    if (showRingOverlay) {
      const sightSet = new Set(metrics.sightKeys);
      ctx.lineWidth = 1.5;
      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';

      for (let cy = minCy; cy <= maxCy; cy += 1) {
        for (let cx = minCx; cx <= maxCx; cx += 1) {
          const key = makeChunkKey(cx, cy);
          const drawX = Math.round(cx * CHUNK_PX - camOriginPxX);
          const drawY = Math.round(cy * CHUNK_PX - camOriginPxY);

          ctx.strokeStyle = sightSet.has(key)
            ? 'rgba(52, 211, 153, 0.72)'
            : 'rgba(56, 189, 248, 0.55)';
          ctx.strokeRect(drawX + 0.5, drawY + 0.5, CHUNK_PX - 1, CHUNK_PX - 1);

          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.fillRect(drawX + 6, drawY + 6, 86, 18);
          ctx.fillStyle = '#6ee7b7';
          ctx.fillText(`R1 [${cx},${cy}]`, drawX + 11, drawY + 19);
        }
      }

      this.drawMiniChunkRadar(ctx, width, height, playerPosition, metrics);
    }

    if (clock.status === 'PAUSED') {
      ctx.fillStyle = 'rgba(14, 12, 24, 0.38)';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  private drawMiniChunkRadar(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    playerPosition: TileCoord,
    metrics: StreamingMetrics
  ): void {
    const gridRadius = 4; // 9x9 chunk radar
    const gridCount = gridRadius * 2 + 1;
    const cell = 13;
    const pad = 10;
    const boxW = gridCount * cell + pad * 2;
    const boxH = gridCount * cell + pad * 2 + 30;
    const x0 = canvasWidth - boxW - 14;
    const y0 = Math.max(110, canvasHeight - boxH - 148);

    ctx.fillStyle = 'rgba(15, 13, 28, 0.88)';
    ctx.fillRect(x0, y0, boxW, boxH);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y0, boxW, boxH);

    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('3-RING RADAR', x0 + pad, y0 + 15);

    const playerCx = Math.floor(playerPosition.x / CHUNK_SIZE);
    const playerCy = Math.floor(playerPosition.y / CHUNK_SIZE);
    const sightSet = new Set(metrics.sightKeys);
    const preloadSet = new Set(metrics.preloadKeys);
    const loadedSet = new Set(metrics.loadedKeys);

    for (let dy = -gridRadius; dy <= gridRadius; dy += 1) {
      for (let dx = -gridRadius; dx <= gridRadius; dx += 1) {
        const cx = playerCx + dx;
        const cy = playerCy + dy;
        const key = makeChunkKey(cx, cy);
        const rx = x0 + pad + (dx + gridRadius) * cell;
        const ry = y0 + 22 + (dy + gridRadius) * cell;

        if (sightSet.has(key)) {
          ctx.fillStyle = '#10b981'; // Ring 1 Sight (100% Loaded)
        } else if (preloadSet.has(key) && loadedSet.has(key)) {
          ctx.fillStyle = '#38bdf8'; // Ring 2 Preloaded
        } else if (loadedSet.has(key)) {
          ctx.fillStyle = '#f59e0b'; // Cached LRU
        } else {
          ctx.fillStyle = '#1e293b'; // Ring 3 Evicted / Unloaded
        }

        ctx.fillRect(rx + 1, ry + 1, cell - 2, cell - 2);
        if (dx === 0 && dy === 0) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(rx + 1, ry + 1, cell - 2, cell - 2);
        }
      }
    }

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('G:Sight B:Buf Dk:Evict', x0 + pad, y0 + boxH - 6);
  }
}
