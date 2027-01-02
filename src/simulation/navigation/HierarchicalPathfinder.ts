import { SeededRNG, SettlementId } from '@/core';
import { MacroWorld, RoadConnection, TileCoord } from '@/world/types';
import { NpcTravelRoute } from '@/simulation/population/types';

interface GraphEdge {
  readonly neighborId: SettlementId;
  readonly road: RoadConnection;
  readonly reversed: boolean;
}

export interface InterSettlementRouteResult {
  readonly found: boolean;
  readonly settlementPath: readonly SettlementId[];
  readonly waypoints: readonly TileCoord[];
  readonly totalDistanceTiles: number;
}

export interface RouteQueryOptions {
  readonly allowSeaRoutes?: boolean;
}

function polylineLength(points: readonly TileCoord[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (a !== undefined && b !== undefined) {
      total += Math.hypot(b.x - a.x, b.y - a.y);
    }
  }
  return total;
}

/**
 * Samples concrete road coordinates along a multi-segment waypoint polyline at progress01 in [0, 1].
 */
export function samplePositionAlongWaypoints(
  waypoints: readonly TileCoord[],
  progress01: number
): { readonly x: number; readonly y: number; readonly segmentIndex: number } {
  if (waypoints.length === 0) {
    return { x: 0, y: 0, segmentIndex: 0 };
  }
  if (waypoints.length === 1) {
    const only = waypoints[0]!;
    return { x: only.x, y: only.y, segmentIndex: 0 };
  }

  const clamped = Math.max(0, Math.min(1, progress01));
  const totalLen = polylineLength(waypoints);
  if (totalLen <= 0.001) {
    const first = waypoints[0]!;
    return { x: first.x, y: first.y, segmentIndex: 0 };
  }

  const targetDist = clamped * totalLen;
  let traversed = 0;

  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i]!;
    const b = waypoints[i + 1]!;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (traversed + segLen >= targetDist || i === waypoints.length - 2) {
      const localT = segLen > 0 ? Math.max(0, Math.min(1, (targetDist - traversed) / segLen)) : 0;
      return {
        x: a.x + (b.x - a.x) * localT,
        y: a.y + (b.y - a.y) * localT,
        segmentIndex: i,
      };
    }
    traversed += segLen;
  }

  const last = waypoints[waypoints.length - 1]!;
  return { x: last.x, y: last.y, segmentIndex: waypoints.length - 2 };
}

/**
 * Macro-scale Hierarchical Pathfinder over MacroWorld's Settlement Road & Sea Graph.
 * Drives Couriers, Caravan Merchants, Road Patrols, and Traveling Bards across continents.
 */
export class HierarchicalPathfinder {
  private readonly world: MacroWorld;
  private readonly adjacency = new Map<SettlementId, GraphEdge[]>();

  constructor(world: MacroWorld) {
    this.world = world;

    for (const settlement of world.settlements) {
      this.adjacency.set(settlement.id, []);
    }

    for (const road of world.roads) {
      this.adjacency.get(road.fromSettlementId)?.push({
        neighborId: road.toSettlementId,
        road,
        reversed: false,
      });
      this.adjacency.get(road.toSettlementId)?.push({
        neighborId: road.fromSettlementId,
        road,
        reversed: true,
      });
    }
  }

  getNeighbors(
    settlementId: SettlementId,
    options: RouteQueryOptions = {}
  ): readonly SettlementId[] {
    const allowSea = options.allowSeaRoutes ?? false;
    const edges = this.adjacency.get(settlementId) ?? [];
    const neighbors: SettlementId[] = [];
    for (const edge of edges) {
      if (!allowSea && edge.road.kind === 'sea_route') {
        continue;
      }
      neighbors.push(edge.neighborId);
    }
    return neighbors;
  }

  /**
   * Finds the shortest route across the Settlement Road Graph using A* search.
   */
  findSettlementRoute(
    fromId: SettlementId,
    toId: SettlementId,
    options: RouteQueryOptions = {}
  ): InterSettlementRouteResult {
    if (fromId === toId) {
      const origin = this.world.settlementById.get(fromId);
      return {
        found: origin !== undefined,
        settlementPath: origin !== undefined ? [fromId] : [],
        waypoints: origin !== undefined ? [origin.center] : [],
        totalDistanceTiles: 0,
      };
    }

    const goalSettlement = this.world.settlementById.get(toId);
    if (goalSettlement === undefined) {
      return { found: false, settlementPath: [], waypoints: [], totalDistanceTiles: 0 };
    }

    const allowSea = options.allowSeaRoutes ?? true;
    const open = new Set<SettlementId>([fromId]);
    const closed = new Set<SettlementId>();
    const gScore = new Map<SettlementId, number>([[fromId, 0]]);
    const fScore = new Map<SettlementId, number>();
    const cameFrom = new Map<SettlementId, { readonly prev: SettlementId; readonly edge: GraphEdge }>();

    const heuristic = (id: SettlementId): number => {
      const node = this.world.settlementById.get(id);
      if (node === undefined) return 0;
      return Math.hypot(
        node.center.x - goalSettlement.center.x,
        node.center.y - goalSettlement.center.y
      );
    };

    fScore.set(fromId, heuristic(fromId));

    while (open.size > 0) {
      let current: SettlementId | null = null;
      let bestF = Number.POSITIVE_INFINITY;
      for (const candidate of open) {
        const f = fScore.get(candidate) ?? Number.POSITIVE_INFINITY;
        if (f < bestF) {
          bestF = f;
          current = candidate;
        }
      }

      if (current === null) break;
      if (current === toId) {
        return this.reconstructSettlementRoute(fromId, toId, cameFrom);
      }

      open.delete(current);
      closed.add(current);

      const edges = this.adjacency.get(current) ?? [];
      const curG = gScore.get(current) ?? Number.POSITIVE_INFINITY;

      for (const edge of edges) {
        if (!allowSea && edge.road.kind === 'sea_route') {
          continue;
        }
        if (closed.has(edge.neighborId)) {
          continue;
        }

        const stepCost = Math.max(1, edge.road.distanceTiles);
        const tentativeG = curG + stepCost;
        const existingG = gScore.get(edge.neighborId);

        if (existingG === undefined || tentativeG < existingG) {
          cameFrom.set(edge.neighborId, { prev: current, edge });
          gScore.set(edge.neighborId, tentativeG);
          fScore.set(edge.neighborId, tentativeG + heuristic(edge.neighborId));
          open.add(edge.neighborId);
        }
      }
    }

    return { found: false, settlementPath: [], waypoints: [], totalDistanceTiles: 0 };
  }

  /**
   * Builds a deterministic road trip (1-2 hops) for a Courier, CaravanMerchant, RoadPatrol, or Bard.
   */
  planTravelerRoute(params: {
    readonly fromSettlementId: SettlementId;
    readonly rng: SeededRNG;
    readonly allowSeaRoutes: boolean;
    readonly tilesPerGameMinute: number;
    readonly legCount?: number;
  }): NpcTravelRoute | null {
    const { fromSettlementId, rng, allowSeaRoutes, tilesPerGameMinute, legCount = 0 } = params;
    const directNeighbors = this.getNeighbors(fromSettlementId, { allowSeaRoutes });
    if (directNeighbors.length === 0) {
      return null;
    }

    // 70% direct neighbor, 30% 2-hop regional destination for richer caravan flow
    let destinationId = rng.pick(directNeighbors);
    if (rng.nextFloat() < 0.3) {
      const hop2Neighbors = this.getNeighbors(destinationId, { allowSeaRoutes }).filter(
        (id) => id !== fromSettlementId
      );
      if (hop2Neighbors.length > 0) {
        destinationId = rng.pick(hop2Neighbors);
      }
    }

    const result = this.findSettlementRoute(fromSettlementId, destinationId, {
      allowSeaRoutes,
    });
    if (!result.found || result.waypoints.length < 2) {
      return null;
    }

    return {
      originSettlementId: fromSettlementId,
      destinationSettlementId: destinationId,
      settlementPath: result.settlementPath,
      waypoints: result.waypoints,
      waypointIndex: 1,
      progress01: 0,
      totalDistanceTiles: Math.max(1, result.totalDistanceTiles),
      tilesPerGameMinute,
      legCount,
    };
  }

  private reconstructSettlementRoute(
    fromId: SettlementId,
    toId: SettlementId,
    cameFrom: ReadonlyMap<SettlementId, { readonly prev: SettlementId; readonly edge: GraphEdge }>
  ): InterSettlementRouteResult {
    const reversedEdges: GraphEdge[] = [];
    const settlementPath: SettlementId[] = [toId];

    let cursor: SettlementId = toId;
    while (cursor !== fromId) {
      const link = cameFrom.get(cursor);
      if (link === undefined) {
        return { found: false, settlementPath: [], waypoints: [], totalDistanceTiles: 0 };
      }
      reversedEdges.push(link.edge);
      settlementPath.push(link.prev);
      cursor = link.prev;
    }

    reversedEdges.reverse();
    settlementPath.reverse();

    const waypoints: TileCoord[] = [];
    for (const edge of reversedEdges) {
      const pts = edge.reversed ? [...edge.road.waypoints].reverse() : edge.road.waypoints;
      for (const pt of pts) {
        const last = waypoints[waypoints.length - 1];
        if (last === undefined || last.x !== pt.x || last.y !== pt.y) {
          waypoints.push({ x: pt.x, y: pt.y });
        }
      }
    }

    return {
      found: true,
      settlementPath,
      waypoints,
      totalDistanceTiles: Math.round(polylineLength(waypoints)),
    };
  }
}
