import { NpcId } from '@/core';
import { RenderableNpcSnapshot } from '@/simulation';
import { TileCoord } from '@/world';

export const WORLD_TILE_PX = 20;

const ACTIVITY_BADGE_LABELS: Record<RenderableNpcSnapshot['currentActivity'], string> = {
  sleeping: 'Sleeping',
  waking: 'Waking',
  commuting: 'Walking',
  working: 'Working',
  patrolling: 'Patrol',
  traveling_route: 'Traveling',
  dining: 'Dining',
  socializing: 'Social',
  resting: 'Resting',
  market_errand: 'Market',
};

const ACTIVITY_DOT_COLORS: Record<RenderableNpcSnapshot['currentActivity'], string> = {
  sleeping: '#94a3b8',
  waking: '#fde68a',
  commuting: '#38bdf8',
  working: '#34d399',
  patrolling: '#60a5fa',
  traveling_route: '#f59e0b',
  dining: '#fb923c',
  socializing: '#f472b6',
  resting: '#a78bfa',
  market_errand: '#facc15',
};

function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  sx: number,
  headTopY: number,
  headgear: string,
  accent: string
): void {
  switch (headgear) {
    case 'straw_hat':
      ctx.fillStyle = '#eab308';
      ctx.fillRect(sx - 7, headTopY - 2, 14, 3);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(sx - 5, headTopY - 4, 10, 2);
      return;
    case 'mage_hat':
      ctx.fillStyle = '#312e81';
      ctx.fillRect(sx - 7, headTopY - 1, 14, 2);
      ctx.fillStyle = '#4c1d95';
      ctx.fillRect(sx - 4, headTopY - 5, 8, 4);
      ctx.fillRect(sx - 2, headTopY - 8, 4, 3);
      ctx.fillStyle = accent;
      ctx.fillRect(sx - 4, headTopY - 2, 8, 1);
      return;
    case 'baker_toque':
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(sx - 5, headTopY - 5, 10, 5);
      ctx.fillRect(sx - 6, headTopY - 4, 12, 3);
      return;
    case 'helm':
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(sx - 5, headTopY - 3, 10, 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(sx - 4, headTopY - 4, 8, 2);
      ctx.fillStyle = accent;
      ctx.fillRect(sx - 1, headTopY - 6, 2, 3);
      return;
    case 'crown':
      ctx.fillStyle = '#facc15';
      ctx.fillRect(sx - 5, headTopY - 3, 10, 3);
      ctx.fillRect(sx - 5, headTopY - 5, 2, 2);
      ctx.fillRect(sx - 1, headTopY - 6, 2, 3);
      ctx.fillRect(sx + 3, headTopY - 5, 2, 2);
      return;
    case 'hood':
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sx - 6, headTopY - 2, 12, 4);
      ctx.fillStyle = accent;
      ctx.fillRect(sx - 5, headTopY - 1, 10, 1);
      return;
    case 'cap':
      ctx.fillStyle = accent;
      ctx.fillRect(sx - 5, headTopY - 2, 10, 3);
      ctx.fillRect(sx - 3, headTopY - 3, 7, 1);
      return;
    case 'bandana':
      ctx.fillStyle = accent;
      ctx.fillRect(sx - 5, headTopY - 1, 10, 2);
      ctx.fillRect(sx + 4, headTopY, 2, 2);
      return;
    case 'circlet':
      ctx.fillStyle = '#fde047';
      ctx.fillRect(sx - 4, headTopY, 8, 1);
      ctx.fillStyle = accent;
      ctx.fillRect(sx - 1, headTopY - 1, 2, 2);
      return;
    default:
      return;
  }
}

export interface LabelRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function rectsOverlap(a: LabelRect, b: LabelRect): boolean {
  return !(a.x + a.w + 2 < b.x || b.x + b.w + 2 < a.x || a.y + a.h + 2 < b.y || b.y + b.h + 2 < a.y);
}

/**
 * Draws a crisp top-down pixel-art NPC sprite encoding race build, distinct racial feature,
 * appearance colors, occupation outfit, headgear, walking bob, and optional status pill.
 */
export function drawNpcSprite(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly npc: RenderableNpcSnapshot;
  readonly screenX: number;
  readonly screenY: number;
  readonly isSelected: boolean;
  readonly isHovered: boolean;
  readonly showLabel: boolean;
  readonly elapsedSeconds: number;
  readonly occupiedLabelRects?: LabelRect[];
}): void {
  const {
    ctx,
    npc,
    screenX,
    screenY,
    isSelected,
    isHovered,
    showLabel,
    elapsedSeconds,
    occupiedLabelRects,
  } = params;
  const app = npc.appearance;
  const isSmall = npc.lifeStage === 'Infant' || npc.lifeStage === 'Child';
  const bob = npc.isMoving ? Math.round(Math.sin(npc.animPhase) * 1.4) : 0;

  const sx = Math.round(screenX);
  const sy = Math.round(screenY) + bob;

  // Selection / hover halo underneath feet
  if (isSelected || isHovered) {
    const pulse = 0.72 + 0.28 * Math.sin(elapsedSeconds * 5);
    ctx.strokeStyle = isSelected
      ? `rgba(251, 191, 36, ${pulse.toFixed(2)})`
      : 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = isSelected ? 2 : 1.5;
    ctx.beginPath();
    ctx.ellipse(sx, Math.round(screenY) + 6, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ancient Bloodline subtle arcane shimmer
  if (app.distinctFeature === 'arcane_crest') {
    ctx.fillStyle = 'rgba(168, 85, 247, 0.24)';
    ctx.beginPath();
    ctx.arc(sx, sy - 4, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.fillRect(sx - 6, Math.round(screenY) + 4, 12, 4);

  // Body dimensions driven by race build & life stage
  let bodyW = 10;
  let bodyH = isSmall ? 6 : 9;
  if (app.bodyBuild === 'broad') bodyW = 12;
  else if (app.bodyBuild === 'stout') {
    bodyW = 12;
    bodyH = isSmall ? 5 : 7;
  } else if (app.bodyBuild === 'slender') {
    bodyW = 8;
  }

  const bodyX = sx - Math.floor(bodyW / 2);
  const bodyY = sy - bodyH + 5;

  // Beastfolk tail accent
  if (app.distinctFeature === 'beast_ears_tail') {
    ctx.fillStyle = app.hairColor;
    ctx.fillRect(bodyX + bodyW, bodyY + 3, 3, 2);
    ctx.fillRect(bodyX + bodyW + 2, bodyY + 1, 2, 2);
  }

  // Outfit tunic / torso
  ctx.fillStyle = app.outfitPrimary;
  ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

  // Outfit sash / trim
  ctx.fillStyle = app.outfitSecondary;
  ctx.fillRect(bodyX, bodyY + bodyH - 3, bodyW, 2);
  ctx.fillStyle = app.outfitAccent;
  ctx.fillRect(sx - 1, bodyY + 1, 2, Math.max(3, bodyH - 3));

  // Head
  const headW = isSmall ? 7 : 8;
  const headH = isSmall ? 6 : 7;
  const headX = sx - Math.floor(headW / 2);
  const headY = bodyY - headH;

  ctx.fillStyle = app.skinTone;
  ctx.fillRect(headX, headY, headW, headH);

  // Hair cap
  ctx.fillStyle = app.hairColor;
  ctx.fillRect(headX, headY, headW, 2);
  if (app.hairStyle === 'long' || app.hairStyle === 'wavy' || app.hairStyle === 'mane') {
    ctx.fillRect(headX - 1, headY + 1, 2, 5);
    ctx.fillRect(headX + headW - 1, headY + 1, 2, 5);
  } else if (app.hairStyle === 'topknot') {
    ctx.fillRect(sx - 2, headY - 2, 4, 2);
  }

  // Distinct racial visual features
  if (app.distinctFeature === 'pointed_ears') {
    ctx.fillStyle = app.skinTone;
    ctx.fillRect(headX - 2, headY + 2, 2, 2);
    ctx.fillRect(headX + headW, headY + 2, 2, 2);
  } else if (app.distinctFeature === 'braided_beard' && !isSmall) {
    ctx.fillStyle = app.hairColor;
    ctx.fillRect(headX + 1, headY + headH - 2, headW - 2, 4);
  } else if (app.distinctFeature === 'beast_ears_tail') {
    ctx.fillStyle = app.hairColor;
    ctx.fillRect(headX, headY - 2, 2, 2);
    ctx.fillRect(headX + headW - 2, headY - 2, 2, 2);
  } else if (app.distinctFeature === 'tusks' && !isSmall) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(headX + 1, headY + headH - 2, 1, 2);
    ctx.fillRect(headX + headW - 2, headY + headH - 2, 1, 2);
  }

  // Eyes (when not facing strictly up)
  if (npc.facing !== 'up') {
    ctx.fillStyle = app.eyeColor;
    ctx.fillRect(headX + 2, headY + 3, 1, 2);
    ctx.fillRect(headX + headW - 3, headY + 3, 1, 2);
  }

  // Occupation headgear
  drawHeadgear(ctx, sx, headY, app.headgear, app.outfitAccent);

  // Subtle status dot (activity indicator at top-right shoulder)
  ctx.fillStyle = ACTIVITY_DOT_COLORS[npc.currentActivity];
  ctx.fillRect(bodyX + bodyW - 1, headY - 1, 3, 3);

  // Floating Name + Occupation + Status tag when selected, hovered, or labels enabled
  if (isSelected || isHovered || showLabel) {
    const statusText = ACTIVITY_BADGE_LABELS[npc.currentActivity];
    const label = isSelected || isHovered
      ? `${npc.givenName} · ${npc.occupationDisplayName} [${statusText}]`
      : `${npc.givenName} · ${npc.occupationDisplayName}`;

    ctx.font = isSelected
      ? 'bold 11px system-ui, sans-serif'
      : '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const padX = 6;
    const boxW = Math.ceil(ctx.measureText(label).width) + padX * 2;
    const boxH = isSelected ? 17 : 15;
    const bx = Math.round(sx - boxW * 0.5);
    const by = headY - (isSelected ? 24 : 21);

    const candidateRect: LabelRect = { x: bx, y: by, w: boxW, h: boxH };
    if (!isSelected && !isHovered && occupiedLabelRects !== undefined) {
      if (occupiedLabelRects.some((existing) => rectsOverlap(existing, candidateRect))) {
        return;
      }
      occupiedLabelRects.push(candidateRect);
    }

    ctx.fillStyle = isSelected ? 'rgba(28, 20, 44, 0.94)' : 'rgba(15, 13, 28, 0.82)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = isSelected
      ? 'rgba(251, 191, 36, 0.9)'
      : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

    ctx.fillStyle = isSelected ? '#fde68a' : '#f1f5f9';
    ctx.fillText(label, sx, by + (isSelected ? 12 : 11));
  }
}

/**
 * Hit-tests screen pixel coordinates (canvas space) against visible Sight Ring NPCs.
 */
export function hitTestVisibleNpc(params: {
  readonly canvasX: number;
  readonly canvasY: number;
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly playerPosition: TileCoord;
  readonly npcs: readonly RenderableNpcSnapshot[];
}): NpcId | null {
  const { canvasX, canvasY, canvasWidth, canvasHeight, playerPosition, npcs } = params;
  const camOriginPxX = playerPosition.x * WORLD_TILE_PX - canvasWidth * 0.5;
  const camOriginPxY = playerPosition.y * WORLD_TILE_PX - canvasHeight * 0.5;

  let closestId: NpcId | null = null;
  let closestDistSq = 18 * 18; // generous touch/iPad tap hit radius (36px diameter)

  for (const npc of npcs) {
    const sx = npc.x * WORLD_TILE_PX - camOriginPxX + WORLD_TILE_PX * 0.5;
    const sy = npc.y * WORLD_TILE_PX - camOriginPxY + WORLD_TILE_PX * 0.3;
    const dx = canvasX - sx;
    const dy = canvasY - sy;
    const distSq = dx * dx + dy * dy;
    if (distSq <= closestDistSq) {
      closestDistSq = distSq;
      closestId = npc.id;
    }
  }

  return closestId;
}
