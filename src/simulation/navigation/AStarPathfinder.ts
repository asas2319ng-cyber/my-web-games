import { TileCoord, TileData } from '@/world/types';

export interface WalkabilityGrid {
  readonly widthTiles: number;
  readonly heightTiles: number;
  getTileAt(worldX: number, worldY: number): TileData | undefined;
}

export interface AStarOptions {
  /** Maximum expanded nodes before returning best partial progress. Default: 280. */
  readonly maxExpandedNodes?: number;
  /** Maximum radius to snap a blocked goal tile to a nearby walkable tile. Default: 4. */
  readonly goalSnapRadius?: number;
}

export interface AStarPathResult {
  readonly found: boolean;
  readonly partial: boolean;
  readonly waypoints: TileCoord[];
  readonly expandedNodes: number;
}

interface HeapEntry {
  readonly key: number;
  readonly fScore: number;
}

class MinBinaryHeap {
  private readonly items: HeapEntry[] = [];

  get size(): number {
    return this.items.length;
  }

  push(entry: HeapEntry): void {
    this.items.push(entry);
    this.bubbleUp(this.items.length - 1);
  }

  pop(): HeapEntry | undefined {
    const first = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last !== undefined) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return first;
  }

  private bubbleUp(index: number): void {
    let idx = index;
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      const cur = this.items[idx];
      const parent = this.items[parentIdx];
      if (cur === undefined || parent === undefined || cur.fScore >= parent.fScore) {
        break;
      }
      this.items[idx] = parent;
      this.items[parentIdx] = cur;
      idx = parentIdx;
    }
  }

  private sinkDown(index: number): void {
    let idx = index;
    const len = this.items.length;
    while (true) {
      const left = idx * 2 + 1;
      const right = left + 1;
      let smallest = idx;

      const cur = this.items[smallest];
      const leftItem = left < len ? this.items[left] : undefined;
      const rightItem = right < len ? this.items[right] : undefined;

      if (leftItem !== undefined && cur !== undefined && leftItem.fScore < cur.fScore) {
        smallest = left;
      }
      const smallestItem = this.items[smallest];
      if (
        rightItem !== undefined &&
        smallestItem !== undefined &&
        rightItem.fScore < smallestItem.fScore
      ) {
        smallest = right;
      }

      if (smallest === idx) {
        break;
      }
      const swapA = this.items[idx];
      const swapB = this.items[smallest];
      if (swapA === undefined || swapB === undefined) {
        break;
      }
      this.items[idx] = swapB;
      this.items[smallest] = swapA;
      idx = smallest;
    }
  }
}

const CARDINAL_DIRS: readonly TileCoord[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

function tileMoveCost(tile: TileData): number {
  switch (tile.terrain) {
    case 'road':
    case 'cobble_plaza':
    case 'wooden_dock':
      return 0.85;
    case 'grass':
    case 'meadow':
    case 'sand':
    case 'tilled_soil':
      return 1.0;
    default:
      return 1.15;
  }
}

function manhattanHeuristic(ax: number, ay: number, bx: number, by: number): number {
  return (Math.abs(ax - bx) + Math.abs(ay - by)) * 0.85;
}

/**
 * Finds the nearest loaded walkable tile around (targetX, targetY) within radius.
 */
export function findNearestWalkableTile(
  grid: WalkabilityGrid,
  targetX: number,
  targetY: number,
  maxRadius = 4
): TileCoord | null {
  const tx = Math.floor(targetX);
  const ty = Math.floor(targetY);

  const exact = grid.getTileAt(tx, ty);
  if (exact !== undefined && exact.walkable) {
    return { x: tx, y: ty };
  }

  for (let r = 1; r <= maxRadius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) {
          continue;
        }
        const nx = tx + dx;
        const ny = ty + dy;
        const tile = grid.getTileAt(nx, ny);
        if (tile !== undefined && tile.walkable) {
          return { x: nx, y: ny };
        }
      }
    }
  }

  return null;
}

/**
 * Bounded, deterministic A* pathfinder operating strictly on currently loaded chunks.
 * Prefers village roads & cobble plazas and never stalls the simulation frame budget.
 */
export class AStarPathfinder {
  findPath(
    grid: WalkabilityGrid,
    start: TileCoord,
    goal: TileCoord,
    options: AStarOptions = {}
  ): AStarPathResult {
    const maxExpandedNodes = options.maxExpandedNodes ?? 280;
    const goalSnapRadius = options.goalSnapRadius ?? 4;

    const startX = Math.floor(start.x);
    const startY = Math.floor(start.y);
    const snappedGoal = findNearestWalkableTile(grid, goal.x, goal.y, goalSnapRadius);

    if (snappedGoal === null) {
      return { found: false, partial: false, waypoints: [], expandedNodes: 0 };
    }

    const goalX = snappedGoal.x;
    const goalY = snappedGoal.y;

    if (startX === goalX && startY === goalY) {
      return { found: true, partial: false, waypoints: [{ x: goalX, y: goalY }], expandedNodes: 0 };
    }

    const stride = grid.widthTiles;
    const encode = (x: number, y: number): number => y * stride + x;
    const decodeX = (key: number): number => key % stride;
    const decodeY = (key: number): number => Math.floor(key / stride);

    const startKey = encode(startX, startY);
    const goalKey = encode(goalX, goalY);

    const openHeap = new MinBinaryHeap();
    const gScore = new Map<number, number>();
    const cameFrom = new Map<number, number>();
    const closed = new Set<number>();

    const initialH = manhattanHeuristic(startX, startY, goalX, goalY);
    gScore.set(startKey, 0);
    openHeap.push({ key: startKey, fScore: initialH });

    let bestNodeKey = startKey;
    let bestNodeH = initialH;
    let expandedNodes = 0;

    while (openHeap.size > 0 && expandedNodes < maxExpandedNodes) {
      const current = openHeap.pop();
      if (current === undefined) break;

      if (closed.has(current.key)) {
        continue;
      }
      closed.add(current.key);
      expandedNodes += 1;

      if (current.key === goalKey) {
        return {
          found: true,
          partial: false,
          waypoints: this.reconstructPath(cameFrom, goalKey, startKey, decodeX, decodeY),
          expandedNodes,
        };
      }

      const cx = decodeX(current.key);
      const cy = decodeY(current.key);
      const currentG = gScore.get(current.key) ?? Number.POSITIVE_INFINITY;

      const curH = manhattanHeuristic(cx, cy, goalX, goalY);
      if (curH < bestNodeH) {
        bestNodeH = curH;
        bestNodeKey = current.key;
      }

      for (const dir of CARDINAL_DIRS) {
        const nx = cx + dir.x;
        const ny = cy + dir.y;
        if (nx < 0 || ny < 0 || nx >= grid.widthTiles || ny >= grid.heightTiles) {
          continue;
        }
        const nKey = encode(nx, ny);
        if (closed.has(nKey)) {
          continue;
        }

        const tile = grid.getTileAt(nx, ny);
        if (tile === undefined || !tile.walkable) {
          continue;
        }

        const tentativeG = currentG + tileMoveCost(tile);
        const existingG = gScore.get(nKey);
        if (existingG === undefined || tentativeG < existingG) {
          cameFrom.set(nKey, current.key);
          gScore.set(nKey, tentativeG);
          const f = tentativeG + manhattanHeuristic(nx, ny, goalX, goalY);
          openHeap.push({ key: nKey, fScore: f });
        }
      }
    }

    // Budget hit or disconnected loaded region: return best partial path toward goal
    if (bestNodeKey !== startKey) {
      return {
        found: false,
        partial: true,
        waypoints: this.reconstructPath(cameFrom, bestNodeKey, startKey, decodeX, decodeY),
        expandedNodes,
      };
    }

    return { found: false, partial: false, waypoints: [], expandedNodes };
  }

  private reconstructPath(
    cameFrom: ReadonlyMap<number, number>,
    endKey: number,
    startKey: number,
    decodeX: (key: number) => number,
    decodeY: (key: number) => number
  ): TileCoord[] {
    const path: TileCoord[] = [];
    let cursor: number | undefined = endKey;
    while (cursor !== undefined && cursor !== startKey) {
      path.push({ x: decodeX(cursor), y: decodeY(cursor) });
      cursor = cameFrom.get(cursor);
    }
    path.reverse();
    return path;
  }
}
