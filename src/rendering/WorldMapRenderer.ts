import { WaystoneId } from '@/core';
import { WorldMapTravelerMarker } from '@/simulation';
import {
  BiomeType,
  MacroWorld,
  SettlementNode,
  SettlementType,
  TileCoord,
  WaystoneNode,
  createGeographyNoise,
  sampleGeography,
} from '@/world';

const BIOME_OVERVIEW_COLORS: Record<BiomeType, string> = {
  ocean: '#1b3f66',
  greenvale_meadow: '#5c944c',
  eldoria_forest: '#336b3e',
  frostpeak_tundra: '#b7cedb',
  ashenlands_volcanic: '#5d5256',
  silver_coast: '#89a87a',
  arcane_highlands: '#6c5a99',
};

export const SETTLEMENT_MARKER_COLORS: Record<SettlementType, string> = {
  RoyalCapital: '#fbbf24',
  PortCity: '#38bdf8',
  MageEnclave: '#c084fc',
  TradeTown: '#fb923c',
  BorderFort: '#f87171',
  MiningOutpost: '#94a3b8',
  LoggingCamp: '#4ade80',
  FishingHamlet: '#2dd4bf',
  FarmingVillage: '#bef264',
};

export interface WorldMapHitResult {
  readonly kind: 'waystone' | 'settlement' | 'none';
  readonly waystone?: WaystoneNode;
  readonly settlement?: SettlementNode;
}

/**
 * Renders the Macro World Overview (2 continents, 7 regions, 60-100+ villages,
 * road/sea routes, dungeons, Waystones, and active Sight Ring window).
 */
export class WorldMapRenderer {
  private terrainCache: HTMLCanvasElement | null = null;
  private cachedWorldSeed: string | null = null;

  private ensureTerrainBackdrop(world: MacroWorld, resolution = 256): HTMLCanvasElement {
    if (this.terrainCache !== null && this.cachedWorldSeed === world.seed) {
      return this.terrainCache;
    }

    const canvas = document.createElement('canvas');
    canvas.width = resolution;
    canvas.height = resolution;
    const ctx = canvas.getContext('2d');
    if (ctx === null) {
      return canvas;
    }

    const noisePack = createGeographyNoise(world.seed);
    const geo = {
      widthTiles: world.widthTiles,
      heightTiles: world.heightTiles,
      continents: world.continents,
      regions: world.regions,
      mountainRanges: world.mountainRanges,
      ...noisePack,
    };

    const stepX = world.widthTiles / resolution;
    const stepY = world.heightTiles / resolution;

    for (let py = 0; py < resolution; py += 1) {
      const wy = py * stepY;
      for (let px = 0; px < resolution; px += 1) {
        const wx = px * stepX;
        const sample = sampleGeography(wx, wy, geo);
        if (sample.isDeepWater) {
          ctx.fillStyle = '#142f4f';
        } else if (sample.isWater) {
          ctx.fillStyle = '#235682';
        } else if (sample.isMountainPeak) {
          ctx.fillStyle = '#474c5c';
        } else if (sample.isBeach) {
          ctx.fillStyle = '#d8c593';
        } else {
          ctx.fillStyle = BIOME_OVERVIEW_COLORS[sample.biome];
        }
        ctx.fillRect(px, py, 1, 1);
      }
    }

    this.terrainCache = canvas;
    this.cachedWorldSeed = world.seed;
    return canvas;
  }

  render(params: {
    readonly ctx: CanvasRenderingContext2D;
    readonly width: number;
    readonly height: number;
    readonly world: MacroWorld;
    readonly playerPosition: TileCoord;
    readonly selectedSettlementId: string | null;
    readonly selectedWaystoneId: string | null;
    readonly isWaystoneUnlocked: (id: WaystoneId) => boolean;
    readonly travelers?: readonly WorldMapTravelerMarker[];
  }): void {
    const {
      ctx,
      width,
      height,
      world,
      playerPosition,
      selectedSettlementId,
      selectedWaystoneId,
      isWaystoneUnlocked,
      travelers = [],
    } = params;

    const toX = (tx: number): number => (tx / world.widthTiles) * width;
    const toY = (ty: number): number => (ty / world.heightTiles) * height;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const backdrop = this.ensureTerrainBackdrop(world, 256);
    ctx.drawImage(backdrop, 0, 0, width, height);

    // 1. Rivers
    ctx.strokeStyle = 'rgba(72, 168, 224, 0.78)';
    ctx.lineWidth = 2;
    for (const river of world.rivers) {
      if (river.points.length < 2) continue;
      ctx.beginPath();
      const first = river.points[0];
      if (first === undefined) continue;
      ctx.moveTo(toX(first.x), toY(first.y));
      for (let i = 1; i < river.points.length; i += 1) {
        const pt = river.points[i];
        if (pt !== undefined) ctx.lineTo(toX(pt.x), toY(pt.y));
      }
      ctx.stroke();
    }

    // 2. Road & Sea Network
    for (const road of world.roads) {
      if (road.waypoints.length < 2) continue;
      ctx.beginPath();
      if (road.kind === 'sea_route') {
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
        ctx.lineWidth = 1.5;
      } else {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(245, 222, 179, 0.45)';
        ctx.lineWidth = 1.1;
      }
      const start = road.waypoints[0];
      if (start === undefined) continue;
      ctx.moveTo(toX(start.x), toY(start.y));
      for (let i = 1; i < road.waypoints.length; i += 1) {
        const pt = road.waypoints[i];
        if (pt !== undefined) ctx.lineTo(toX(pt.x), toY(pt.y));
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 3. Region Labels
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const region of world.regions) {
      const rx = toX(region.center.x);
      const ry = toY(region.center.y);
      ctx.fillStyle = 'rgba(15, 13, 28, 0.62)';
      const tw = ctx.measureText(region.name).width + 10;
      ctx.fillRect(rx - tw * 0.5, ry - 9, tw, 15);
      ctx.fillStyle = 'rgba(255, 248, 225, 0.88)';
      ctx.fillText(region.name, rx, ry + 2);
    }

    // 4. Dungeon Risk Zones
    for (const dz of world.dungeonZones) {
      const dx = toX(dz.entrance.x);
      const dy = toY(dz.entrance.y);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(dx, dy - 4);
      ctx.lineTo(dx + 4, dy + 4);
      ctx.lineTo(dx - 4, dy + 4);
      ctx.closePath();
      ctx.fill();
    }

    // 5. All 60–100+ Settlements
    for (const s of world.settlements) {
      const sx = toX(s.center.x);
      const sy = toY(s.center.y);
      const isSelected = s.id === selectedSettlementId;
      const radius =
        s.type === 'RoyalCapital' ? 6.5 : s.type === 'PortCity' || s.type === 'TradeTown' ? 4.5 : 3.2;

      ctx.fillStyle = SETTLEMENT_MARKER_COLORS[s.type];
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(15, 13, 26, 0.9)';
      ctx.lineWidth = isSelected ? 2.5 : 1;
      ctx.stroke();
    }

    // 5b. Active Inter-Settlement Caravans, Couriers, Road Patrols & Bards
    for (const traveler of travelers) {
      const tx = toX(traveler.x);
      const ty = toY(traveler.y);
      ctx.fillStyle =
        traveler.occupationId === 'CaravanMerchant'
          ? '#fbbf24'
          : traveler.occupationId === 'Courier'
            ? '#38bdf8'
            : traveler.occupationId === 'RoadPatrol'
              ? '#60a5fa'
              : '#f472b6';
      ctx.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 3, 3);
    }

    // 6. Arcane Waystones (diamonds: bright cyan if unlocked, muted purple if locked)
    for (const ws of world.waystones) {
      const wx = toX(ws.position.x);
      const wy = toY(ws.position.y);
      const unlocked = isWaystoneUnlocked(ws.id);
      const isSelected = ws.id === selectedWaystoneId;
      const size = unlocked ? 6.5 : 5;

      ctx.fillStyle = unlocked ? '#22d3ee' : '#a855f7';
      ctx.beginPath();
      ctx.moveTo(wx, wy - size);
      ctx.lineTo(wx + size, wy);
      ctx.lineTo(wx, wy + size);
      ctx.lineTo(wx - size, wy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = isSelected ? '#ffffff' : unlocked ? '#ecfeff' : '#3b0764';
      ctx.lineWidth = isSelected ? 2.2 : 1.2;
      ctx.stroke();
    }

    // 7. Player Marker + Active Sight Ring footprint
    const px = toX(playerPosition.x);
    const py = toY(playerPosition.y);
    const sightW = Math.max(10, (44 / world.widthTiles) * width);
    const sightH = Math.max(8, (26 / world.heightTiles) * height);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px - sightW * 0.5, py - sightH * 0.5, sightW, sightH);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  hitTest(
    world: MacroWorld,
    canvasX: number,
    canvasY: number,
    width: number,
    height: number
  ): WorldMapHitResult {
    const toX = (tx: number): number => (tx / world.widthTiles) * width;
    const toY = (ty: number): number => (ty / world.heightTiles) * height;

    // Prioritize Waystones slightly so players can easily click to teleport
    let bestWs: WaystoneNode | undefined;
    let bestWsDist = 14;
    for (const ws of world.waystones) {
      const d = Math.hypot(toX(ws.position.x) - canvasX, toY(ws.position.y) - canvasY);
      if (d < bestWsDist) {
        bestWsDist = d;
        bestWs = ws;
      }
    }
    if (bestWs !== undefined) {
      return { kind: 'waystone', waystone: bestWs };
    }

    let bestSettlement: SettlementNode | undefined;
    let bestSettlementDist = 12;
    for (const s of world.settlements) {
      const d = Math.hypot(toX(s.center.x) - canvasX, toY(s.center.y) - canvasY);
      if (d < bestSettlementDist) {
        bestSettlementDist = d;
        bestSettlement = s;
      }
    }
    if (bestSettlement !== undefined) {
      return { kind: 'settlement', settlement: bestSettlement };
    }

    return { kind: 'none' };
  }
}
