import {
  ContinentId,
  DungeonId,
  RegionId,
  SeededRNG,
  SettlementId,
  WaystoneId,
  createContinentId,
  createDungeonId,
  createLocationId,
  createRegionId,
  createSettlementId,
  createWaystoneId,
  createWorldId,
} from '@/core';
import {
  BiomeType,
  CHUNK_SIZE,
  ChunkKey,
  ChunkMacroHint,
  ContinentNode,
  CultureRace,
  DEFAULT_WORLD_CHUNKS_X,
  DEFAULT_WORLD_CHUNKS_Y,
  DungeonRank,
  DungeonZone,
  MacroWorld,
  MountainRange,
  RegionNode,
  RiverPath,
  RoadConnection,
  SettlementLocation,
  SettlementNode,
  SettlementType,
  TileCoord,
  WaystoneNode,
  WorldMacroMetadata,
  makeChunkKey,
} from '@/world/types';
import {
  GeographyContext,
  SEA_LEVEL,
  createGeographyNoise,
  pointToSegmentDistanceSq,
  sampleGeography,
} from '@/world/generation/WorldNoise';

export interface MacroWorldOptions {
  readonly seed: string;
  readonly chunksX?: number;
  readonly chunksY?: number;
  readonly targetSettlementCount?: number;
}

const NAME_PREFIXES: Record<BiomeType, readonly string[]> = {
  greenvale_meadow: [
    'Oak', 'Honey', 'Meadow', 'Clover', 'Sun', 'Hearth', 'Briar', 'Willow',
    'Mill', 'Amber', 'Golden', 'Bramble', 'Green', 'Linden', 'Wheat', 'Brook',
  ],
  eldoria_forest: [
    'Sylvan', 'Moon', 'Loth', 'Fern', 'Thorn', 'Star', 'Moss', 'Whisper',
    'Elder', 'Dew', 'Grove', 'Fey', 'Silver', 'Shade', 'Leaf', 'Ael',
  ],
  frostpeak_tundra: [
    'Frost', 'Iron', 'Snow', 'Krag', 'Glacier', 'Ice', 'Winter', 'Stone',
    'Boreal', 'Rime', 'Cold', 'Hearth', 'Granite', 'Wolf', 'Pine', 'Peak',
  ],
  ashenlands_volcanic: [
    'Cinder', 'Ember', 'Ash', 'Basalt', 'Obsidian', 'Forge', 'Smolder', 'Scorch',
    'Char', 'Brim', 'Pyre', 'Red', 'Slag', 'Iron', 'Flame', 'Crag',
  ],
  silver_coast: [
    'Salt', 'Tide', 'Coral', 'Gull', 'Pearl', 'Drift', 'Harbor', 'Mist',
    'Wave', 'Azure', 'Shell', 'Breeze', 'Bay', 'Beacon', 'Shoal', 'Marina',
  ],
  arcane_highlands: [
    'Aether', 'Rune', 'Astral', 'Ley', 'Crystal', 'Lumen', 'Spire', 'Arc',
    'Vesper', 'Zephyr', 'Prism', 'Sol', 'Nova', 'Chrono', 'Glimmer', 'Vael',
  ],
  ocean: ['Sea', 'Deep'],
};

const NAME_SUFFIXES: Record<SettlementType, readonly string[]> = {
  FarmingVillage: ['stead', 'field', 'vale', 'brook', 'meadow', 'croft', 'hollow'],
  LoggingCamp: ['timber', 'felling', 'camp', 'lodge', 'glade', 'sawmill'],
  MiningOutpost: ['delve', 'pit', 'vein', 'quarry', 'shaft', 'outpost'],
  FishingHamlet: ['cove', 'pier', 'net', 'landing', 'wharf', 'bay'],
  MageEnclave: ['spire', 'sanctum', 'circle', 'atheneum', 'observatory', 'tower'],
  TradeTown: ['cross', 'market', 'ford', 'bridge', 'square', 'exchange'],
  BorderFort: ['watch', 'keep', 'bastion', 'bulwark', 'garrison', 'hold'],
  PortCity: ['port', 'haven', 'anchorage', 'harbor', 'quay'],
  RoyalCapital: ['crown', 'throne', 'citadel'],
};

const SETTLEMENT_SPECIALTIES: Record<SettlementType, readonly string[]> = {
  FarmingVillage: ['Heirloom Grain', 'Wildflower Honey', 'Orchard Cider'],
  LoggingCamp: ['Heartwood Planks', 'Pine Resin', 'Carved Bows'],
  MiningOutpost: ['Mithril Ore', 'Coal Briquettes', 'Cut Garnets'],
  FishingHamlet: ['Salted Trout', 'Sea Kelp', 'Pearl Shells'],
  MageEnclave: ['Arcane Ink', 'Spell Scrolls', 'Mana Crystals'],
  TradeTown: ['Spiced Silk', 'Travel Rations', 'Guild Ledgers'],
  BorderFort: ['Tempered Steel', 'Shields', 'Signal Flares'],
  PortCity: ['Exotic Spices', 'Shipwright Timber', 'Sea Charts'],
  RoyalCapital: ['Royal Tapestries', 'Grand Grimoires', 'Gilded Jewelry'],
};

const SETTLEMENT_RADIUS: Record<SettlementType, number> = {
  FarmingVillage: 14,
  LoggingCamp: 13,
  MiningOutpost: 13,
  FishingHamlet: 13,
  MageEnclave: 16,
  TradeTown: 17,
  BorderFort: 15,
  PortCity: 19,
  RoyalCapital: 23,
};

const SETTLEMENT_POPULATION_RANGE: Record<SettlementType, readonly [number, number]> = {
  FarmingVillage: [35, 95],
  LoggingCamp: [22, 60],
  MiningOutpost: [28, 75],
  FishingHamlet: [25, 70],
  MageEnclave: [45, 140],
  TradeTown: [140, 340],
  BorderFort: [80, 210],
  PortCity: [260, 620],
  RoyalCapital: [900, 1600],
};

function clampCoord(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function buildContinentsAndRegions(
  rng: SeededRNG,
  widthTiles: number,
  heightTiles: number
): {
  readonly continents: readonly ContinentNode[];
  readonly regions: readonly RegionNode[];
  readonly mountainRanges: readonly MountainRange[];
} {
  const jitter = (range: number): number => rng.nextInt(-range, range);

  const mainId = createContinentId('continent:aethelgard');
  const isleId = createContinentId('continent:mystvale');

  const mainCenter: TileCoord = {
    x: Math.round(widthTiles * 0.37) + jitter(32),
    y: Math.round(heightTiles * 0.5) + jitter(32),
  };
  const isleCenter: TileCoord = {
    x: Math.round(widthTiles * 0.8) + jitter(24),
    y: Math.round(heightTiles * 0.51) + jitter(36),
  };

  const rGreenvale = createRegionId('region:greenvale');
  const rEldoria = createRegionId('region:eldoria');
  const rFrostpeak = createRegionId('region:frostpeak');
  const rAshenlands = createRegionId('region:ashenlands');
  const rSilverCoast = createRegionId('region:silver-coast');
  const rArcaneHighlands = createRegionId('region:arcane-highlands');
  const rSunreachCoast = createRegionId('region:sunreach-coast');

  const regions: RegionNode[] = [
    {
      id: rGreenvale,
      name: 'Greenvale Heartland',
      continentId: mainId,
      primaryBiome: 'greenvale_meadow',
      dominantCulture: 'Human',
      center: { x: mainCenter.x + 15, y: mainCenter.y + 10 },
      dangerTier: 1,
      description: 'Fertile sunlit valleys, homesteads, and the crossroads of the realm.',
    },
    {
      id: rEldoria,
      name: 'Eldoria Whisperwoods',
      continentId: mainId,
      primaryBiome: 'eldoria_forest',
      dominantCulture: 'Elf',
      center: { x: mainCenter.x - 255, y: mainCenter.y - 95 },
      dangerTier: 2,
      description: 'Ancient canopy groves steeped in sylvan craft and woodland shrines.',
    },
    {
      id: rFrostpeak,
      name: 'Frostpeak Highlands',
      continentId: mainId,
      primaryBiome: 'frostpeak_tundra',
      dominantCulture: 'Dwarf',
      center: { x: mainCenter.x + 30, y: mainCenter.y - 340 },
      dangerTier: 3,
      description: 'Snow-capped alpine ridges rich in mithril seams and stout mountain holds.',
    },
    {
      id: rAshenlands,
      name: 'Ashenlands Rim',
      continentId: mainId,
      primaryBiome: 'ashenlands_volcanic',
      dominantCulture: 'Orc',
      center: { x: mainCenter.x - 235, y: mainCenter.y + 270 },
      dangerTier: 4,
      description: 'Smoldering basalt badlands prized for obsidian smithies and deep delves.',
    },
    {
      id: rSilverCoast,
      name: 'Silver Coast',
      continentId: mainId,
      primaryBiome: 'silver_coast',
      dominantCulture: 'Human',
      center: { x: mainCenter.x + 255, y: mainCenter.y + 225 },
      dangerTier: 2,
      description: 'Breezy harbors, lantern-lit piers, and bustling maritime merchant towns.',
    },
    {
      id: rArcaneHighlands,
      name: 'Arcane Highlands',
      continentId: isleId,
      primaryBiome: 'arcane_highlands',
      dominantCulture: 'AncientBloodline',
      center: { x: isleCenter.x + 10, y: isleCenter.y - 125 },
      dangerTier: 4,
      description: 'Crystal-veined plateaus pulsing with ley lines and storied Mage Enclaves.',
    },
    {
      id: rSunreachCoast,
      name: 'Sunreach Isles',
      continentId: isleId,
      primaryBiome: 'silver_coast',
      dominantCulture: 'Beastfolk',
      center: { x: isleCenter.x - 20, y: isleCenter.y + 135 },
      dangerTier: 3,
      description: 'Golden coves and eastern spice ports linking Mystvale to the mainland.',
    },
  ];

  const continents: ContinentNode[] = [
    {
      id: mainId,
      name: 'Aethelgard',
      center: mainCenter,
      approxRadius: Math.round(widthTiles * 0.345),
      regionIds: [rGreenvale, rEldoria, rFrostpeak, rAshenlands, rSilverCoast],
    },
    {
      id: isleId,
      name: 'Mystvale',
      center: isleCenter,
      approxRadius: Math.round(widthTiles * 0.175),
      regionIds: [rArcaneHighlands, rSunreachCoast],
    },
  ];

  const mountainRanges: MountainRange[] = [
    {
      id: 'ridge:frostspine',
      name: 'Frostspine Mountains',
      ridgeRadius: 56,
      points: [
        { x: mainCenter.x - 210, y: mainCenter.y - 360 },
        { x: mainCenter.x - 40, y: mainCenter.y - 400 },
        { x: mainCenter.x + 170, y: mainCenter.y - 350 },
      ],
    },
    {
      id: 'ridge:ashcrest',
      name: 'Ashcrest Caldera Spine',
      ridgeRadius: 48,
      points: [
        { x: mainCenter.x - 320, y: mainCenter.y + 210 },
        { x: mainCenter.x - 230, y: mainCenter.y + 320 },
        { x: mainCenter.x - 110, y: mainCenter.y + 350 },
      ],
    },
    {
      id: 'ridge:leycrest',
      name: 'Leycrest Peaks',
      ridgeRadius: 40,
      points: [
        { x: isleCenter.x - 85, y: isleCenter.y - 185 },
        { x: isleCenter.x + 45, y: isleCenter.y - 140 },
        { x: isleCenter.x + 125, y: isleCenter.y - 60 },
      ],
    },
  ];

  return { continents, regions, mountainRanges };
}

function buildRivers(
  rng: SeededRNG,
  geo: GeographyContext
): readonly RiverPath[] {
  const rivers: RiverPath[] = [];
  const main = geo.continents[0];
  const isle = geo.continents[1];

  const riverSpecs = [
    {
      id: 'river:silverrun',
      name: 'Silverrun River',
      start: { x: (main?.center.x ?? 760) + 20, y: (main?.center.y ?? 1024) - 310 },
      dirX: 0.48,
      dirY: 0.88,
      width: 4,
    },
    {
      id: 'river:whisperbrook',
      name: 'Whisperbrook',
      start: { x: (main?.center.x ?? 760) - 180, y: (main?.center.y ?? 1024) - 240 },
      dirX: -0.78,
      dirY: 0.62,
      width: 3,
    },
    {
      id: 'river:amberflow',
      name: 'Amberflow River',
      start: { x: (main?.center.x ?? 760) - 90, y: (main?.center.y ?? 1024) + 120 },
      dirX: 0.72,
      dirY: 0.69,
      width: 4,
    },
    {
      id: 'river:leywater',
      name: 'Leywater Stream',
      start: { x: (isle?.center.x ?? 1620) + 15, y: (isle?.center.y ?? 1024) - 110 },
      dirX: -0.35,
      dirY: 0.94,
      width: 3,
    },
  ];

  for (const spec of riverSpecs) {
    const points: TileCoord[] = [];
    let cx = spec.start.x;
    let cy = spec.start.y;
    let dx = spec.dirX;
    let dy = spec.dirY;

    for (let step = 0; step < 36; step += 1) {
      points.push({ x: Math.round(cx), y: Math.round(cy) });
      const sample = sampleGeography(cx, cy, geo);
      if (step > 4 && sample.isWater) {
        break;
      }
      const bend = (rng.nextFloat() - 0.5) * 0.42;
      const cos = Math.cos(bend);
      const sin = Math.sin(bend);
      const ndx = dx * cos - dy * sin;
      const ndy = dx * sin + dy * cos;
      const len = Math.hypot(ndx, ndy) || 1;
      dx = ndx / len;
      dy = ndy / len;
      cx = clampCoord(cx + dx * 24, 24, geo.widthTiles - 25);
      cy = clampCoord(cy + dy * 24, 24, geo.heightTiles - 25);
    }

    if (points.length >= 3) {
      rivers.push({
        id: spec.id,
        name: spec.name,
        widthTiles: spec.width,
        points,
      });
    }
  }

  return rivers;
}

function isTileInRiver(
  wx: number,
  wy: number,
  rivers: readonly RiverPath[],
  extraMargin = 0
): boolean {
  for (const river of rivers) {
    const halfWidthSq = (river.widthTiles * 0.5 + extraMargin) ** 2;
    for (let i = 0; i < river.points.length - 1; i += 1) {
      const a = river.points[i];
      const b = river.points[i + 1];
      if (a === undefined || b === undefined) continue;
      if (pointToSegmentDistanceSq(wx, wy, a.x, a.y, b.x, b.y) <= halfWidthSq) {
        return true;
      }
    }
  }
  return false;
}

function isTileDryNonRiver(
  wx: number,
  wy: number,
  geo: GeographyContext,
  rivers: readonly RiverPath[],
  riverMargin = 0.75
): boolean {
  if (wx < 4 || wy < 4 || wx >= geo.widthTiles - 4 || wy >= geo.heightTiles - 4) {
    return false;
  }
  const sample = sampleGeography(wx, wy, geo);
  if (sample.isWater) {
    return false;
  }
  return !isTileInRiver(wx, wy, rivers, riverMargin);
}

function isAreaValidLand(
  cx: number,
  cy: number,
  radius: number,
  geo: GeographyContext,
  rivers: readonly RiverPath[] = []
): boolean {
  const centerSample = sampleGeography(cx, cy, geo);
  if (
    centerSample.isWater ||
    centerSample.isMountainPeak ||
    centerSample.elevation < SEA_LEVEL + 0.04 ||
    isTileInRiver(cx, cy, rivers, 4)
  ) {
    return false;
  }

  const innerRadius = Math.max(4, Math.round(radius * 0.42));
  const outerRadius = Math.max(7, Math.round(radius * 0.8));
  for (const checkRadius of [innerRadius, outerRadius]) {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const sx = cx + Math.cos(angle) * checkRadius;
      const sy = cy + Math.sin(angle) * checkRadius;
      const s = sampleGeography(sx, sy, geo);
      if (s.isWater || s.isMountainPeak || isTileInRiver(sx, sy, rivers, 1.5)) {
        return false;
      }
    }
  }
  return true;
}

function hasNearbyCoast(cx: number, cy: number, radius: number, geo: GeographyContext): boolean {
  const inner = radius + 6;
  const outer = radius + 28;
  for (let d = inner; d <= outer; d += 7) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const sx = cx + Math.cos(angle) * d;
      const sy = cy + Math.sin(angle) * d;
      if (sx < 8 || sy < 8 || sx >= geo.widthTiles - 8 || sy >= geo.heightTiles - 8) {
        continue;
      }
      if (sampleGeography(sx, sy, geo).isWater) {
        return true;
      }
    }
  }
  return false;
}

interface PlacedRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly kind: SettlementLocation['kind'];
}

function rectsOverlapWithPadding(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  b: PlacedRect,
  pad: number
): boolean {
  return !(
    ax + aw + pad <= b.x ||
    b.x + b.width + pad <= ax ||
    ay + ah + pad <= b.y ||
    b.y + b.height + pad <= ay
  );
}

function isFootprintValidForLocation(
  x: number,
  y: number,
  width: number,
  height: number,
  kind: SettlementLocation['kind'],
  placed: readonly PlacedRect[],
  geo: GeographyContext,
  rivers: readonly RiverPath[]
): boolean {
  // Prevent overlapping other buildings/locations (WaystoneShrine may sit flush with Plaza)
  for (const existing of placed) {
    const pad =
      kind === 'WaystoneShrine' && existing.kind === 'Plaza'
        ? 0
        : kind === 'Plaza' || existing.kind === 'Plaza'
          ? 0
          : 1;
    if (
      !(kind === 'WaystoneShrine' && existing.kind === 'Plaza') &&
      rectsOverlapWithPadding(x, y, width, height, existing, pad)
    ) {
      return false;
    }
  }

  if (kind === 'HarborDock') {
    for (let ty = y; ty < y + height; ty += 1) {
      for (let tx = x; tx < x + width; tx += 1) {
        if (sampleGeography(tx, ty, geo).isDeepWater) {
          return false;
        }
      }
    }
    return true;
  }

  // Every tile of the building/plot + door landing tile must sit on dry non-river land
  for (let ty = y; ty < y + height; ty += 1) {
    for (let tx = x; tx < x + width; tx += 1) {
      if (!isTileDryNonRiver(tx, ty, geo, rivers, 0.75)) {
        return false;
      }
    }
  }

  const doorX = x + Math.floor(width / 2);
  const doorY = y + height;
  if (!isTileDryNonRiver(doorX, doorY, geo, rivers, 0.5)) {
    return false;
  }

  return true;
}

function findDryPlacementForLocation(
  desiredX: number,
  desiredY: number,
  width: number,
  height: number,
  kind: SettlementLocation['kind'],
  center: TileCoord,
  settlementRadius: number,
  placed: readonly PlacedRect[],
  geo: GeographyContext,
  rivers: readonly RiverPath[]
): { readonly x: number; readonly y: number } {
  if (isFootprintValidForLocation(desiredX, desiredY, width, height, kind, placed, geo, rivers)) {
    return { x: desiredX, y: desiredY };
  }

  // Deterministic expanding ring search around the desired spot, keeping within settlement footprint
  const maxOffset = Math.max(10, settlementRadius + 2);
  for (let r = 1; r <= maxOffset; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const cx = desiredX + dx;
        const cy = desiredY + dy;
        const distFromTown = Math.hypot(cx + width * 0.5 - center.x, cy + height * 0.5 - center.y);
        if (distFromTown > settlementRadius + 3) continue;
        if (isFootprintValidForLocation(cx, cy, width, height, kind, placed, geo, rivers)) {
          return { x: cx, y: cy };
        }
      }
    }
  }

  // Secondary search around town center if desired offset was deep in water
  for (let r = 1; r <= settlementRadius + 4; r += 1) {
    for (let dy = -r; dy <= r; dy += 2) {
      for (let dx = -r; dx <= r; dx += 2) {
        const cx = center.x + dx;
        const cy = center.y + dy;
        if (isFootprintValidForLocation(cx, cy, width, height, kind, placed, geo, rivers)) {
          return { x: cx, y: cy };
        }
      }
    }
  }

  return { x: desiredX, y: desiredY };
}

function buildSettlementLocations(
  settlementId: SettlementId,
  settlementName: string,
  type: SettlementType,
  center: TileCoord,
  radius: number,
  hasGuildHall: boolean,
  hasWaystone: boolean,
  geo: GeographyContext,
  rivers: readonly RiverPath[]
): readonly SettlementLocation[] {
  const locations: SettlementLocation[] = [];
  const placedRects: PlacedRect[] = [];
  let locIdx = 0;

  const addLoc = (
    kind: SettlementLocation['kind'],
    label: string,
    dx: number,
    dy: number,
    width: number,
    height: number
  ): void => {
    locIdx += 1;
    const pos = findDryPlacementForLocation(
      center.x + dx,
      center.y + dy,
      width,
      height,
      kind,
      center,
      radius,
      placedRects,
      geo,
      rivers
    );
    placedRects.push({ x: pos.x, y: pos.y, width, height, kind });
    locations.push({
      id: createLocationId(`${settlementId}:loc:${locIdx}:${kind.toLowerCase()}`),
      settlementId,
      kind,
      name: `${settlementName} ${label}`,
      bounds: { x: pos.x, y: pos.y, width, height },
      doorTile: { x: pos.x + Math.floor(width / 2), y: pos.y + height },
    });
  };

  // Central Plaza
  addLoc('Plaza', 'Square', -3, -3, 7, 7);

  // Inn (bed for Sleep-to-Advance-Day) & General Shop
  addLoc('Inn', 'Hearth Inn', -10, -9, 6, 5);
  addLoc('Shop', 'Market Hall', 5, -9, 6, 5);

  // Residential Houses
  addLoc('House', 'Cottage West', -11, 4, 5, 4);
  addLoc('House', 'Cottage East', 6, 4, 5, 4);

  // Stable for mounts
  addLoc('Stable', 'Stables', -11, -2, 5, 4);

  // Signature buildings by SettlementType
  if (type === 'FarmingVillage' || type === 'TradeTown' || type === 'RoyalCapital') {
    addLoc('FarmPlot', 'Homestead Fields', 6, -2, 6, 5);
  }
  if (type === 'MiningOutpost' || type === 'BorderFort' || type === 'LoggingCamp') {
    addLoc('Smithy', 'Forge & Workshop', 6, -2, 5, 4);
  }
  if (type === 'MageEnclave' || type === 'RoyalCapital') {
    addLoc('ArcaneTower', 'Arcane Spire', -3, -14, 6, 5);
  }
  if (type === 'PortCity' || type === 'FishingHamlet') {
    addLoc('HarborDock', 'Harbor Pier', -3, 9, 7, 4);
  }
  if (hasGuildHall) {
    addLoc('GuildHall', 'Adventurer Guildhall', -12, -15, 7, 5);
  }
  if (type === 'RoyalCapital') {
    addLoc('RoyalPalace', 'Grand Palace', 5, -16, 9, 6);
  }
  if (hasWaystone) {
    addLoc('WaystoneShrine', 'Waystone Dais', 2, -1, 3, 3);
  }

  return locations;
}

function generateUniqueSettlementName(
  rng: SeededRNG,
  biome: BiomeType,
  type: SettlementType,
  usedNames: Set<string>
): string {
  const prefixes = NAME_PREFIXES[biome];
  const suffixes = NAME_SUFFIXES[type];

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const pre = rng.pick(prefixes);
    const suf = rng.pick(suffixes);
    const candidate = `${pre}${suf}`;
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
  }

  let fallbackIndex = usedNames.size + 1;
  while (usedNames.has(`Havenstead ${fallbackIndex}`)) {
    fallbackIndex += 1;
  }
  const fallback = `Havenstead ${fallbackIndex}`;
  usedNames.add(fallback);
  return fallback;
}

function chooseDesiredSettlementPlan(targetCount: number): readonly SettlementType[] {
  const clamped = Math.max(60, Math.min(110, targetCount));
  const corePlan: SettlementType[] = [
    'RoyalCapital',
    'PortCity', 'PortCity', 'PortCity', 'PortCity', 'PortCity', 'PortCity',
    'MageEnclave', 'MageEnclave', 'MageEnclave', 'MageEnclave', 'MageEnclave', 'MageEnclave',
    'TradeTown', 'TradeTown', 'TradeTown', 'TradeTown', 'TradeTown',
    'TradeTown', 'TradeTown', 'TradeTown', 'TradeTown', 'TradeTown',
    'BorderFort', 'BorderFort', 'BorderFort', 'BorderFort', 'BorderFort', 'BorderFort', 'BorderFort',
    'MiningOutpost', 'MiningOutpost', 'MiningOutpost', 'MiningOutpost', 'MiningOutpost',
    'MiningOutpost', 'MiningOutpost', 'MiningOutpost', 'MiningOutpost',
    'LoggingCamp', 'LoggingCamp', 'LoggingCamp', 'LoggingCamp', 'LoggingCamp',
    'LoggingCamp', 'LoggingCamp', 'LoggingCamp', 'LoggingCamp', 'LoggingCamp',
    'FishingHamlet', 'FishingHamlet', 'FishingHamlet', 'FishingHamlet', 'FishingHamlet',
    'FishingHamlet', 'FishingHamlet', 'FishingHamlet', 'FishingHamlet', 'FishingHamlet',
  ];

  // Fill remaining slots with FarmingVillages (always >= 12 when targetCount >= 72)
  const fillerPool: readonly SettlementType[] = [
    'FarmingVillage',
    'FarmingVillage',
    'FarmingVillage',
    'LoggingCamp',
    'MiningOutpost',
    'FishingHamlet',
    'TradeTown',
  ];

  const plan = corePlan.slice(0, clamped);
  let idx = 0;
  while (plan.length < clamped) {
    plan.push(fillerPool[idx % fillerPool.length] ?? 'FarmingVillage');
    idx += 1;
  }
  return plan;
}

function getPreferredBiomeForType(type: SettlementType): readonly BiomeType[] {
  switch (type) {
    case 'RoyalCapital':
      return ['greenvale_meadow'];
    case 'FarmingVillage':
      return ['greenvale_meadow', 'silver_coast', 'eldoria_forest'];
    case 'LoggingCamp':
      return ['eldoria_forest', 'frostpeak_tundra', 'greenvale_meadow'];
    case 'MiningOutpost':
      return ['frostpeak_tundra', 'ashenlands_volcanic', 'arcane_highlands'];
    case 'FishingHamlet':
    case 'PortCity':
      return ['silver_coast', 'greenvale_meadow', 'eldoria_forest', 'frostpeak_tundra', 'arcane_highlands'];
    case 'MageEnclave':
      return ['arcane_highlands', 'eldoria_forest', 'greenvale_meadow'];
    case 'BorderFort':
      return ['ashenlands_volcanic', 'frostpeak_tundra', 'arcane_highlands'];
    case 'TradeTown':
      return ['greenvale_meadow', 'silver_coast', 'eldoria_forest', 'arcane_highlands'];
  }
}

function buildRoadAndSeaNetwork(
  rng: SeededRNG,
  settlements: readonly SettlementNode[],
  continents: readonly ContinentNode[]
): readonly RoadConnection[] {
  const roads: RoadConnection[] = [];
  const existingPairs = new Set<string>();

  const pairKey = (a: SettlementId, b: SettlementId): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

  const addConnection = (
    a: SettlementNode,
    b: SettlementNode,
    kind: 'land_road' | 'sea_route'
  ): void => {
    const key = pairKey(a.id, b.id);
    if (existingPairs.has(key)) {
      return;
    }
    existingPairs.add(key);

    const dx = b.center.x - a.center.x;
    const dy = b.center.y - a.center.y;
    const dist = Math.hypot(dx, dy);
    const midX = (a.center.x + b.center.x) * 0.5;
    const midY = (a.center.y + b.center.y) * 0.5;
    const perpX = dist > 0 ? -dy / dist : 0;
    const perpY = dist > 0 ? dx / dist : 0;
    const curveOffset = (rng.nextFloat() - 0.5) * Math.min(36, dist * 0.16);

    const waypoints: TileCoord[] = [
      { x: a.center.x, y: a.center.y },
      {
        x: Math.round(midX + perpX * curveOffset),
        y: Math.round(midY + perpY * curveOffset),
      },
      { x: b.center.x, y: b.center.y },
    ];

    roads.push({
      id: `${kind}:${roads.length + 1}`,
      fromSettlementId: a.id,
      toSettlementId: b.id,
      kind,
      waypoints,
      distanceTiles: Math.round(dist),
    });
  };

  // 1. Per-continent MST (Prim's algorithm) + extra scenic trade cross-links
  for (const continent of continents) {
    const group = settlements.filter((s) => s.continentId === continent.id);
    if (group.length < 2) {
      continue;
    }

    const connected = new Set<number>([0]);
    while (connected.size < group.length) {
      let bestU = -1;
      let bestV = -1;
      let bestDistSq = Number.POSITIVE_INFINITY;

      for (const u of connected) {
        const su = group[u];
        if (su === undefined) continue;
        for (let v = 0; v < group.length; v += 1) {
          if (connected.has(v)) continue;
          const sv = group[v];
          if (sv === undefined) continue;
          const dSq =
            (su.center.x - sv.center.x) ** 2 + (su.center.y - sv.center.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestU = u;
            bestV = v;
          }
        }
      }

      if (bestU === -1 || bestV === -1) {
        break;
      }
      connected.add(bestV);
      const from = group[bestU];
      const to = group[bestV];
      if (from !== undefined && to !== undefined) {
        addConnection(from, to, 'land_road');
      }
    }

    // Add extra cross-links for major trade hubs so the road graph has loops
    const extraCount = Math.max(2, Math.floor(group.length * 0.25));
    for (let i = 0; i < extraCount; i += 1) {
      const origin = group[(i * 3) % group.length];
      if (origin === undefined) continue;
      let secondClosest: SettlementNode | null = null;
      let bestDistSq = Number.POSITIVE_INFINITY;

      for (const candidate of group) {
        if (candidate.id === origin.id || existingPairs.has(pairKey(origin.id, candidate.id))) {
          continue;
        }
        const dSq =
          (origin.center.x - candidate.center.x) ** 2 +
          (origin.center.y - candidate.center.y) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          secondClosest = candidate;
        }
      }

      if (secondClosest !== null) {
        addConnection(origin, secondClosest, 'land_road');
      }
    }
  }

  // 2. Sea Routes connecting coastal ports across continents (and along coasts)
  if (continents.length >= 2) {
    const mainId = continents[0]?.id;
    const isleId = continents[1]?.id;
    const mainPorts = settlements.filter(
      (s) => s.continentId === mainId && (s.type === 'PortCity' || s.isCoastal)
    );
    const islePorts = settlements.filter(
      (s) => s.continentId === isleId && (s.type === 'PortCity' || s.isCoastal)
    );

    const fallbackMain =
      mainPorts.length > 0
        ? mainPorts
        : settlements.filter((s) => s.continentId === mainId).slice(0, 2);
    const fallbackIsle =
      islePorts.length > 0
        ? islePorts
        : settlements.filter((s) => s.continentId === isleId).slice(0, 2);

    // Connect top 3 closest port pairs across the strait
    const candidatePairs: Array<{ a: SettlementNode; b: SettlementNode; dSq: number }> = [];
    for (const a of fallbackMain) {
      for (const b of fallbackIsle) {
        const dSq = (a.center.x - b.center.x) ** 2 + (a.center.y - b.center.y) ** 2;
        candidatePairs.push({ a, b, dSq });
      }
    }
    candidatePairs.sort((p, q) => p.dSq - q.dSq);
    const seaLinkTarget = Math.min(4, candidatePairs.length);
    for (let i = 0; i < seaLinkTarget; i += 1) {
      const pair = candidatePairs[i];
      if (pair !== undefined) {
        addConnection(pair.a, pair.b, 'sea_route');
      }
    }
  }

  return roads;
}

function buildDungeonZones(
  rng: SeededRNG,
  geo: GeographyContext,
  settlements: readonly SettlementNode[],
  capitalCenter: TileCoord
): readonly DungeonZone[] {
  const dungeonNames = [
    'Goblin Root Cellar', 'Sunken Barrow', 'Mossfang Cavern', 'Frostbite Crypt',
    'Cinder Vault', 'Shattered Reliquary', 'Whispering Catacombs', 'Obsidian Sanctum',
    'Leyline Ruin', 'Siren Grotto', 'Dreadspire Depths', 'Abyssal Citadel',
    'Ironvein Labyrinth', 'Starfall Keep',
  ];

  const zones: DungeonZone[] = [];
  const minDistFromSettlement = 44;

  for (let i = 0; i < dungeonNames.length; i += 1) {
    const name = dungeonNames[i] ?? `Ancient Ruin ${i + 1}`;
    let placed: TileCoord | null = null;
    let regionId: RegionId | null = null;
    let biome: BiomeType = 'greenvale_meadow';

    for (let attempt = 0; attempt < 260; attempt += 1) {
      const tx = rng.nextInt(120, geo.widthTiles - 120);
      const ty = rng.nextInt(120, geo.heightTiles - 120);
      if (!isAreaValidLand(tx, ty, 12, geo)) {
        continue;
      }
      const tooCloseToTown = settlements.some(
        (s) => Math.hypot(s.center.x - tx, s.center.y - ty) < s.radius + minDistFromSettlement
      );
      if (tooCloseToTown) continue;
      const tooCloseToDungeon = zones.some(
        (d) => Math.hypot(d.entrance.x - tx, d.entrance.y - ty) < 90
      );
      if (tooCloseToDungeon) continue;

      const sample = sampleGeography(tx, ty, geo);
      if (sample.region === null) continue;
      placed = { x: tx, y: ty };
      regionId = sample.region.id;
      biome = sample.biome;
      break;
    }

    if (placed === null || regionId === null) {
      continue;
    }

    const distFromCapital = Math.hypot(
      placed.x - capitalCenter.x,
      placed.y - capitalCenter.y
    );
    const rank = pickDungeonRankByDistance(distFromCapital, geo.widthTiles);

    zones.push({
      id: createDungeonId(`dungeon:${i + 1}`),
      name,
      regionId,
      rank,
      entrance: placed,
      radius: 10,
      biome,
    });
  }

  return zones;
}

function pickDungeonRankByDistance(distance: number, worldWidth: number): DungeonRank {
  const ratio = distance / (worldWidth * 0.65);
  if (ratio < 0.2) return 'F';
  if (ratio < 0.34) return 'E';
  if (ratio < 0.48) return 'D';
  if (ratio < 0.62) return 'C';
  if (ratio < 0.76) return 'B';
  if (ratio < 0.9) return 'A';
  return 'S';
}

function buildSpatialChunkHints(
  chunksX: number,
  chunksY: number,
  settlements: readonly SettlementNode[],
  roads: readonly RoadConnection[],
  rivers: readonly RiverPath[],
  waystones: readonly WaystoneNode[],
  dungeons: readonly DungeonZone[]
): ReadonlyMap<ChunkKey, ChunkMacroHint> {
  interface MutableHint {
    settlementIds: SettlementId[];
    roadIndices: number[];
    riverIndices: number[];
    waystoneIds: WaystoneId[];
    dungeonIds: DungeonId[];
  }

  const map = new Map<ChunkKey, MutableHint>();
  const getOrCreate = (cx: number, cy: number): MutableHint | null => {
    if (cx < 0 || cy < 0 || cx >= chunksX || cy >= chunksY) {
      return null;
    }
    const key = makeChunkKey(cx, cy);
    let hint = map.get(key);
    if (hint === undefined) {
      hint = {
        settlementIds: [],
        roadIndices: [],
        riverIndices: [],
        waystoneIds: [],
        dungeonIds: [],
      };
      map.set(key, hint);
    }
    return hint;
  };

  // Register settlements across all chunks their radius touches
  for (const s of settlements) {
    const pad = s.radius + 8;
    const minCx = Math.floor((s.center.x - pad) / CHUNK_SIZE);
    const maxCx = Math.floor((s.center.x + pad) / CHUNK_SIZE);
    const minCy = Math.floor((s.center.y - pad) / CHUNK_SIZE);
    const maxCy = Math.floor((s.center.y + pad) / CHUNK_SIZE);
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        getOrCreate(cx, cy)?.settlementIds.push(s.id);
      }
    }
  }

  // Register land roads across chunks touched by each polyline segment
  for (let rIdx = 0; rIdx < roads.length; rIdx += 1) {
    const road = roads[rIdx];
    if (road === undefined || road.kind !== 'land_road') continue;
    const visitedChunks = new Set<ChunkKey>();
    for (let i = 0; i < road.waypoints.length - 1; i += 1) {
      const a = road.waypoints[i];
      const b = road.waypoints[i + 1];
      if (a === undefined || b === undefined) continue;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
      for (let step = 0; step <= steps; step += 1) {
        const t = step / steps;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        const cx = Math.floor(px / CHUNK_SIZE);
        const cy = Math.floor(py / CHUNK_SIZE);
        for (let oy = -1; oy <= 1; oy += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const ncx = cx + ox;
            const ncy = cy + oy;
            if (ncx < 0 || ncy < 0 || ncx >= chunksX || ncy >= chunksY) continue;
            const key = makeChunkKey(ncx, ncy);
            if (!visitedChunks.has(key)) {
              visitedChunks.add(key);
              getOrCreate(ncx, ncy)?.roadIndices.push(rIdx);
            }
          }
        }
      }
    }
  }

  // Register rivers
  for (let rvIdx = 0; rvIdx < rivers.length; rvIdx += 1) {
    const river = rivers[rvIdx];
    if (river === undefined) continue;
    const visitedChunks = new Set<ChunkKey>();
    for (let i = 0; i < river.points.length - 1; i += 1) {
      const a = river.points[i];
      const b = river.points[i + 1];
      if (a === undefined || b === undefined) continue;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
      for (let step = 0; step <= steps; step += 1) {
        const t = step / steps;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        const cx = Math.floor(px / CHUNK_SIZE);
        const cy = Math.floor(py / CHUNK_SIZE);
        for (let oy = -1; oy <= 1; oy += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const ncx = cx + ox;
            const ncy = cy + oy;
            if (ncx < 0 || ncy < 0 || ncx >= chunksX || ncy >= chunksY) continue;
            const key = makeChunkKey(ncx, ncy);
            if (!visitedChunks.has(key)) {
              visitedChunks.add(key);
              getOrCreate(ncx, ncy)?.riverIndices.push(rvIdx);
            }
          }
        }
      }
    }
  }

  // Register Waystones (with 3-tile pad so clearing & landingTile never clip across chunk seams)
  for (const ws of waystones) {
    const pad = 3;
    const minCx = Math.floor((ws.position.x - pad) / CHUNK_SIZE);
    const maxCx = Math.floor((ws.position.x + pad) / CHUNK_SIZE);
    const minCy = Math.floor((ws.position.y - pad) / CHUNK_SIZE);
    const maxCy = Math.floor((ws.position.y + pad) / CHUNK_SIZE);
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        getOrCreate(cx, cy)?.waystoneIds.push(ws.id);
      }
    }
  }

  // Register Dungeons
  for (const dz of dungeons) {
    const pad = dz.radius + 3;
    const minCx = Math.floor((dz.entrance.x - pad) / CHUNK_SIZE);
    const maxCx = Math.floor((dz.entrance.x + pad) / CHUNK_SIZE);
    const minCy = Math.floor((dz.entrance.y - pad) / CHUNK_SIZE);
    const maxCy = Math.floor((dz.entrance.y + pad) / CHUNK_SIZE);
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        getOrCreate(cx, cy)?.dungeonIds.push(dz.id);
      }
    }
  }

  return map;
}

/**
 * Generates the deterministic 6-tier Macro World (2 continents, 7 regions,
 * 60–100+ settlements, road & sea networks, Arcane Waystones, and dungeon zones).
 */
export function generateMacroWorld(options: MacroWorldOptions): MacroWorld {
  const chunksX = options.chunksX ?? DEFAULT_WORLD_CHUNKS_X;
  const chunksY = options.chunksY ?? DEFAULT_WORLD_CHUNKS_Y;
  const widthTiles = chunksX * CHUNK_SIZE;
  const heightTiles = chunksY * CHUNK_SIZE;
  const targetSettlementCount = options.targetSettlementCount ?? 78;

  const rootRng = new SeededRNG(`${options.seed}::macro-world-v3`);
  const noisePack = createGeographyNoise(options.seed);
  const { continents, regions, mountainRanges } = buildContinentsAndRegions(
    rootRng.fork('continents'),
    widthTiles,
    heightTiles
  );

  const geo: GeographyContext = {
    widthTiles,
    heightTiles,
    continents,
    regions,
    mountainRanges,
    ...noisePack,
  };

  const rivers = buildRivers(rootRng.fork('rivers'), geo);
  const regionById = new Map<RegionId, RegionNode>(regions.map((r) => [r.id, r]));

  // Place 60–100+ Settlements deterministically with strict land & spacing checks
  const settlementRng = rootRng.fork('settlements');
  const settlementPlan = chooseDesiredSettlementPlan(targetSettlementCount);
  const usedNames = new Set<string>();
  const rawSettlements: Array<{
    id: SettlementId;
    name: string;
    type: SettlementType;
    continentId: ContinentId;
    regionId: RegionId;
    center: TileCoord;
    radius: number;
    culture: CultureRace;
    specialties: readonly string[];
    populationEstimate: number;
    isCoastal: boolean;
    hasGuildHall: boolean;
  }> = [];

  const minSpacingBetweenCenters = 58;

  // Ensure both continents have coastal PortCities and interior settlements
  for (let i = 0; i < settlementPlan.length; i += 1) {
    const type = settlementPlan[i] ?? 'FarmingVillage';
    const radius = SETTLEMENT_RADIUS[type];
    const wantsCoast = type === 'PortCity' || type === 'FishingHamlet';
    const preferredBiomes = getPreferredBiomeForType(type);

    // Guarantee roughly 20% of settlements (including at least 2 PortCities) land on Mystvale Isle
    const targetContinentIndex =
      type === 'RoyalCapital'
        ? 0
        : i % 5 === 1
          ? 1
          : 0;
    const targetContinent = continents[targetContinentIndex] ?? continents[0];
    if (targetContinent === undefined) continue;

    let chosenCenter: TileCoord | null = null;
    let chosenRegion: RegionNode | null = null;
    let chosenCoastal = false;

    const searchAttempts = type === 'RoyalCapital' ? 600 : 420;
    for (let attempt = 0; attempt < searchAttempts; attempt += 1) {
      const relaxBiome = attempt > 200;
      const relaxContinent = attempt > 320;
      const activeContinent = relaxContinent
        ? (continents[attempt % continents.length] ?? targetContinent)
        : targetContinent;

      let cx: number;
      let cy: number;
      if (type === 'RoyalCapital') {
        const greenvale = regions[0];
        const angle = settlementRng.nextFloat() * Math.PI * 2;
        const dist = settlementRng.nextFloat() * 140;
        cx = Math.round((greenvale?.center.x ?? activeContinent.center.x) + Math.cos(angle) * dist);
        cy = Math.round((greenvale?.center.y ?? activeContinent.center.y) + Math.sin(angle) * dist);
      } else {
        const angle = settlementRng.nextFloat() * Math.PI * 2;
        const radialSpread = wantsCoast
          ? activeContinent.approxRadius * (0.48 + settlementRng.nextFloat() * 0.44)
          : activeContinent.approxRadius * Math.sqrt(settlementRng.nextFloat()) * 0.88;
        cx = Math.round(activeContinent.center.x + Math.cos(angle) * radialSpread);
        cy = Math.round(activeContinent.center.y + Math.sin(angle) * radialSpread);
      }

      if (cx < 90 || cy < 90 || cx >= widthTiles - 90 || cy >= heightTiles - 90) {
        continue;
      }

      if (!isAreaValidLand(cx, cy, radius, geo, rivers)) {
        continue;
      }

      const sample = sampleGeography(cx, cy, geo);
      if (sample.region === null) {
        continue;
      }
      if (!relaxBiome && !preferredBiomes.includes(sample.biome)) {
        continue;
      }

      const coastal = hasNearbyCoast(cx, cy, radius, geo);
      if (wantsCoast && !coastal && attempt < 280) {
        continue;
      }

      const effectiveSpacing = attempt > 300 ? minSpacingBetweenCenters * 0.78 : minSpacingBetweenCenters;
      const collides = rawSettlements.some(
        (existing) =>
          Math.hypot(existing.center.x - cx, existing.center.y - cy) <
          Math.max(effectiveSpacing, existing.radius + radius + 16)
      );
      if (collides) {
        continue;
      }

      chosenCenter = { x: cx, y: cy };
      chosenRegion = sample.region;
      chosenCoastal = coastal;
      break;
    }

    if (chosenCenter === null || chosenRegion === null) {
      continue;
    }

    const id = createSettlementId(`settlement:${rawSettlements.length + 1}`);
    const name = generateUniqueSettlementName(
      settlementRng,
      chosenRegion.primaryBiome,
      type,
      usedNames
    );
    const [minPop, maxPop] = SETTLEMENT_POPULATION_RANGE[type];
    const hasGuildHall =
      type === 'RoyalCapital' ||
      type === 'PortCity' ||
      type === 'TradeTown' ||
      type === 'MageEnclave';

    rawSettlements.push({
      id,
      name,
      type,
      continentId: chosenRegion.continentId,
      regionId: chosenRegion.id,
      center: chosenCenter,
      radius,
      culture: chosenRegion.dominantCulture,
      specialties: SETTLEMENT_SPECIALTIES[type],
      populationEstimate: settlementRng.nextInt(minPop, maxPop),
      isCoastal: chosenCoastal,
      hasGuildHall,
    });
  }

  // Pick starter village: closest FarmingVillage to RoyalCapital (so player can walk between them!)
  const capital =
    rawSettlements.find((s) => s.type === 'RoyalCapital') ?? rawSettlements[0];
  if (capital === undefined) {
    throw new Error('MacroWorldGenerator failed to place any settlements.');
  }

  const starterCandidate =
    rawSettlements
      .filter((s) => s.type === 'FarmingVillage' && s.continentId === capital.continentId)
      .sort(
        (a, b) =>
          Math.hypot(a.center.x - capital.center.x, a.center.y - capital.center.y) -
          Math.hypot(b.center.x - capital.center.x, b.center.y - capital.center.y)
      )[0] ?? capital;

  // Decide which settlements host Arcane Waystones:
  // Capital + starter hub + all PortCities + selected MageEnclaves + 1 regional hub per Region
  const waystoneSettlementIds = new Set<SettlementId>([capital.id, starterCandidate.id]);
  for (const s of rawSettlements) {
    if (s.type === 'PortCity' || s.type === 'MageEnclave') {
      waystoneSettlementIds.add(s.id);
    }
  }
  for (const region of regions) {
    const alreadyHas = rawSettlements.some(
      (s) => s.regionId === region.id && waystoneSettlementIds.has(s.id)
    );
    if (!alreadyHas) {
      const hub = rawSettlements
        .filter((s) => s.regionId === region.id)
        .sort((a, b) => b.populationEstimate - a.populationEstimate)[0];
      if (hub !== undefined) {
        waystoneSettlementIds.add(hub.id);
      }
    }
  }

  const waystones: WaystoneNode[] = [];
  const settlements: SettlementNode[] = rawSettlements.map((raw) => {
    const hasWaystone = waystoneSettlementIds.has(raw.id);
    let waystoneId: WaystoneId | undefined;

    if (hasWaystone) {
      waystoneId = createWaystoneId(`waystone:${waystones.length + 1}`);
      const wsPos: TileCoord = { x: raw.center.x + 3, y: raw.center.y };
      const landingTile: TileCoord = { x: raw.center.x + 3, y: raw.center.y + 2 };
      const category: WaystoneNode['category'] =
        raw.type === 'RoyalCapital'
          ? 'capital'
          : raw.type === 'PortCity' || raw.type === 'MageEnclave'
            ? 'major_city'
            : 'regional_hub';

      waystones.push({
        id: waystoneId,
        name: `${raw.name} Waystone`,
        regionId: raw.regionId,
        settlementId: raw.id,
        position: wsPos,
        landingTile,
        category,
      });
    }

    const locations = buildSettlementLocations(
      raw.id,
      raw.name,
      raw.type,
      raw.center,
      raw.radius,
      raw.hasGuildHall,
      hasWaystone,
      geo,
      rivers
    );

    return {
      ...raw,
      hasWaystone,
      waystoneId,
      locations,
    };
  });

  const roads = buildRoadAndSeaNetwork(rootRng.fork('roads'), settlements, continents);
  const dungeonZones = buildDungeonZones(
    rootRng.fork('dungeons'),
    geo,
    settlements,
    capital.center
  );

  // Place frontier Waystones near the highest-rank dungeons (ranks B, A, S)
  for (const dungeon of dungeonZones) {
    if (dungeon.rank === 'A' || dungeon.rank === 'S' || dungeon.rank === 'B') {
      const wsId = createWaystoneId(`waystone:${waystones.length + 1}`);
      const pos: TileCoord = { x: dungeon.entrance.x, y: dungeon.entrance.y + 7 };
      waystones.push({
        id: wsId,
        name: `${dungeon.name} Frontier Stone`,
        regionId: dungeon.regionId,
        dungeonId: dungeon.id,
        position: pos,
        landingTile: { x: pos.x, y: pos.y + 2 },
        category: 'dungeon_frontier',
      });
    }
  }

  const settlementById = new Map<SettlementId, SettlementNode>(
    settlements.map((s) => [s.id, s])
  );
  const waystoneById = new Map<WaystoneId, WaystoneNode>(waystones.map((w) => [w.id, w]));
  const dungeonById = new Map<DungeonId, DungeonZone>(dungeonZones.map((d) => [d.id, d]));

  const chunkHints = buildSpatialChunkHints(
    chunksX,
    chunksY,
    settlements,
    roads,
    rivers,
    waystones,
    dungeonZones
  );

  const starterSettlement = settlementById.get(starterCandidate.id) ?? settlements[0];
  if (starterSettlement === undefined) {
    throw new Error('Starter settlement could not be resolved.');
  }

  // Spawn player in starter village plaza just 3 tiles west of its Arcane Waystone
  const spawnPoint: TileCoord = {
    x: starterSettlement.center.x,
    y: starterSettlement.center.y,
  };

  return {
    id: createWorldId(`world:${options.seed}`),
    seed: options.seed,
    widthTiles,
    heightTiles,
    chunksX,
    chunksY,
    chunkSize: CHUNK_SIZE,
    continents,
    regions,
    settlements,
    rivers,
    mountainRanges,
    roads,
    waystones,
    dungeonZones,
    starterSettlementId: starterSettlement.id,
    spawnPoint,
    settlementById,
    regionById,
    waystoneById,
    dungeonById,
    chunkHints,
  };
}

export function extractWorldMacroMetadata(world: MacroWorld): WorldMacroMetadata {
  return {
    worldId: world.id,
    seed: world.seed,
    widthTiles: world.widthTiles,
    heightTiles: world.heightTiles,
    chunkSize: world.chunkSize,
    continentCount: world.continents.length,
    regionCount: world.regions.length,
    settlementCount: world.settlements.length,
    waystoneCount: world.waystones.length,
    dungeonZoneCount: world.dungeonZones.length,
  };
}
