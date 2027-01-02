import { SeededRNG } from '@/core';
import {
  BiomeType,
  ContinentNode,
  MountainRange,
  RegionNode,
} from '@/world/types';

export const SEA_LEVEL = 0.36;
export const DEEP_WATER_LEVEL = 0.27;
export const BEACH_LEVEL = 0.405;
export const MOUNTAIN_PEAK_LEVEL = 0.82;

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Pure deterministic 2D gradient noise seeded strictly from SeededRNG.
 * Zero Math.random() usage; safe for headless simulation and chunk streaming.
 */
export class WorldNoise {
  private readonly perm: Uint8Array;
  private readonly gradX: Float32Array;
  private readonly gradY: Float32Array;

  constructor(rng: SeededRNG) {
    const base = new Uint8Array(256);
    for (let i = 0; i < 256; i += 1) {
      base[i] = i;
    }
    // Fisher-Yates shuffle with SeededRNG
    for (let i = 255; i > 0; i -= 1) {
      const j = rng.nextInt(0, i);
      const tmp = base[i] ?? 0;
      base[i] = base[j] ?? 0;
      base[j] = tmp;
    }

    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i += 1) {
      this.perm[i] = base[i & 255] ?? 0;
    }

    this.gradX = new Float32Array(256);
    this.gradY = new Float32Array(256);
    for (let i = 0; i < 256; i += 1) {
      const angle = (i / 256) * Math.PI * 2;
      this.gradX[i] = Math.cos(angle);
      this.gradY[i] = Math.sin(angle);
    }
  }

  /** Returns smooth 2D gradient noise in roughly [-1, 1]. */
  noise2D(x: number, y: number): number {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);

    const u = fade(xf);
    const v = fade(yf);

    const aa = this.perm[(this.perm[xi] ?? 0) + yi] ?? 0;
    const ab = this.perm[(this.perm[xi] ?? 0) + yi + 1] ?? 0;
    const ba = this.perm[(this.perm[xi + 1] ?? 0) + yi] ?? 0;
    const bb = this.perm[(this.perm[xi + 1] ?? 0) + yi + 1] ?? 0;

    const x1 = lerp(
      this.dotGrad(aa, xf, yf),
      this.dotGrad(ba, xf - 1, yf),
      u
    );
    const x2 = lerp(
      this.dotGrad(ab, xf, yf - 1),
      this.dotGrad(bb, xf - 1, yf - 1),
      u
    );
    return lerp(x1, x2, v);
  }

  /** Fractional Brownian Motion in [0, 1]. */
  fbm(x: number, y: number, octaves = 4, persistence = 0.5, lacunarity = 2.0): number {
    let amplitude = 1;
    let frequency = 1;
    let sum = 0;
    let maxAmplitude = 0;

    for (let i = 0; i < octaves; i += 1) {
      sum += this.noise2D(x * frequency, y * frequency) * amplitude;
      maxAmplitude += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    const normalized = maxAmplitude > 0 ? sum / maxAmplitude : 0;
    return Math.min(1, Math.max(0, (normalized + 1) * 0.5));
  }

  private dotGrad(hash: number, dx: number, dy: number): number {
    const idx = hash & 255;
    return (this.gradX[idx] ?? 0) * dx + (this.gradY[idx] ?? 0) * dy;
  }
}

export function pointToSegmentDistanceSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-6) {
    return wx * wx + wy * wy;
  }
  const t = Math.min(1, Math.max(0, (wx * vx + wy * vy) / lenSq));
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  const dx = px - projX;
  const dy = py - projY;
  return dx * dx + dy * dy;
}

export interface TerrainSample {
  readonly elevation: number;
  readonly moisture: number;
  readonly isWater: boolean;
  readonly isDeepWater: boolean;
  readonly isBeach: boolean;
  readonly isMountainPeak: boolean;
  readonly region: RegionNode | null;
  readonly biome: BiomeType;
}

export interface GeographyContext {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly continents: readonly ContinentNode[];
  readonly regions: readonly RegionNode[];
  readonly mountainRanges: readonly MountainRange[];
  readonly elevationNoise: WorldNoise;
  readonly moistureNoise: WorldNoise;
  readonly detailNoise: WorldNoise;
}

export function createGeographyNoise(seed: string): {
  readonly elevationNoise: WorldNoise;
  readonly moistureNoise: WorldNoise;
  readonly detailNoise: WorldNoise;
} {
  const root = new SeededRNG(`${seed}::geography-noise`);
  return {
    elevationNoise: new WorldNoise(root.fork('elevation')),
    moistureNoise: new WorldNoise(root.fork('moisture')),
    detailNoise: new WorldNoise(root.fork('detail')),
  };
}

/**
 * Evaluates continuous elevation, biome, and region membership at any world tile (x, y).
 * Shared by MacroWorldGenerator and ChunkGenerator to ensure 100% map/chunk consistency.
 */
export function sampleGeography(
  x: number,
  y: number,
  ctx: GeographyContext
): TerrainSample {
  // Border ocean margin so the world always ends gracefully in open sea
  const borderMargin = 72;
  const edgeDist = Math.min(x, y, ctx.widthTiles - 1 - x, ctx.heightTiles - 1 - y);
  const edgeFactor = Math.min(1, Math.max(0, edgeDist / borderMargin));

  // Continent radial landmass contribution with gentle domain warping
  const warpX = (ctx.elevationNoise.noise2D(x * 0.0025 + 17.3, y * 0.0025 - 9.1)) * 95;
  const warpY = (ctx.elevationNoise.noise2D(x * 0.0025 - 23.7, y * 0.0025 + 14.5)) * 95;

  let continentMask = 0;
  for (const continent of ctx.continents) {
    const dx = x + warpX - continent.center.x;
    const dy = y + warpY - continent.center.y;
    const dist = Math.hypot(dx, dy);
    const normalized = dist / continent.approxRadius;
    const contribution = Math.max(0, 1 - Math.pow(normalized, 1.85));
    if (contribution > continentMask) {
      continentMask = contribution;
    }
  }

  const macroNoise = ctx.elevationNoise.fbm(x * 0.0042, y * 0.0042, 4, 0.5, 2.05);
  let elevation = (continentMask * 0.78 + macroNoise * 0.34 - 0.12) * edgeFactor;

  // Mountain ranges add dramatic ridges on land
  if (elevation > SEA_LEVEL) {
    let ridgeBoost = 0;
    for (const range of ctx.mountainRanges) {
      const radiusSq = range.ridgeRadius * range.ridgeRadius;
      for (let i = 0; i < range.points.length - 1; i += 1) {
        const a = range.points[i];
        const b = range.points[i + 1];
        if (a === undefined || b === undefined) continue;
        const dSq = pointToSegmentDistanceSq(x, y, a.x, a.y, b.x, b.y);
        if (dSq < radiusSq) {
          const factor = 1 - Math.sqrt(dSq) / range.ridgeRadius;
          const ridgeNoise = ctx.detailNoise.fbm(x * 0.03, y * 0.03, 2);
          const candidate = factor * (0.28 + ridgeNoise * 0.18);
          if (candidate > ridgeBoost) {
            ridgeBoost = candidate;
          }
        }
      }
    }
    elevation += ridgeBoost;
  }

  elevation = Math.min(1, Math.max(0, elevation));
  const moisture = ctx.moistureNoise.fbm(x * 0.0055, y * 0.0055, 3);

  const isWater = elevation < SEA_LEVEL;
  const isDeepWater = elevation < DEEP_WATER_LEVEL;
  const isBeach = !isWater && elevation < BEACH_LEVEL;
  const isMountainPeak = elevation >= MOUNTAIN_PEAK_LEVEL;

  if (isWater) {
    return {
      elevation,
      moisture,
      isWater: true,
      isDeepWater,
      isBeach: false,
      isMountainPeak: false,
      region: null,
      biome: 'ocean',
    };
  }

  // Voronoi-with-noise nearest region assignment
  const rx = x + warpX * 0.45;
  const ry = y + warpY * 0.45;
  let closestRegion: RegionNode | null = null;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const region of ctx.regions) {
    const dx = rx - region.center.x;
    const dy = ry - region.center.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      closestRegion = region;
    }
  }

  const biome: BiomeType = closestRegion?.primaryBiome ?? 'greenvale_meadow';
  return {
    elevation,
    moisture,
    isWater: false,
    isDeepWater: false,
    isBeach,
    isMountainPeak,
    region: closestRegion,
    biome,
  };
}
