import { OvernightPassPayload, RegionId, Season, SeededRNG } from '@/core';
import { ItemQuality } from '@/data/definitions/items';
import { WEATHER_SPECS, WeatherType } from '@/simulation/ecosystem/WeatherSystem';
import { BiomeType, MacroWorld } from '@/world/types';

export const CROP_IDS = [
  'wheat',
  'sunberry',
  'autumn_root',
  'silverleaf',
  'frostbloom',
  'starlight_lotus',
  'ley_clover',
] as const;

export type CropId = (typeof CROP_IDS)[number];

export interface CropDefinition {
  readonly id: CropId;
  readonly name: string;
  readonly harvestItemKey: string;
  readonly harvestQuantityMin: number;
  readonly harvestQuantityMax: number;
  readonly seedCostGold: number;
  readonly validSeasons: readonly Season[];
  readonly maxGrowthStage: number;
  /** Magical crops survive season changes without withering. */
  readonly isMagical: boolean;
  readonly regrowsToStage: number | null;
  readonly description: string;
}

export const CROP_DEFINITIONS: Readonly<Record<CropId, CropDefinition>> = {
  wheat: {
    id: 'wheat',
    name: 'Heirloom Wheat',
    harvestItemKey: 'wheat_grain',
    harvestQuantityMin: 2,
    harvestQuantityMax: 4,
    seedCostGold: 8,
    validSeasons: ['Spring', 'Summer', 'Autumn'],
    maxGrowthStage: 4,
    isMagical: false,
    regrowsToStage: null,
    description: 'Golden staple grain growing across Spring, Summer, and Autumn; withers in Winter.',
  },
  sunberry: {
    id: 'sunberry',
    name: 'Orchard Sunberry',
    harvestItemKey: 'orchard_apple',
    harvestQuantityMin: 2,
    harvestQuantityMax: 3,
    seedCostGold: 12,
    validSeasons: ['Spring', 'Summer'],
    maxGrowthStage: 3,
    isMagical: false,
    regrowsToStage: 1,
    description: 'Sweet warm-season orchard bush; regrows after harvest until Autumn frost arrives.',
  },
  autumn_root: {
    id: 'autumn_root',
    name: 'Amber Hearthroot',
    harvestItemKey: 'wheat_grain',
    harvestQuantityMin: 3,
    harvestQuantityMax: 5,
    seedCostGold: 10,
    validSeasons: ['Autumn'],
    maxGrowthStage: 4,
    isMagical: false,
    regrowsToStage: null,
    description: 'Hearty Autumn harvest crop yielding abundant pantry stores before Winter.',
  },
  silverleaf: {
    id: 'silverleaf',
    name: 'Silverleaf Herb',
    harvestItemKey: 'silverleaf_herb',
    harvestQuantityMin: 2,
    harvestQuantityMax: 3,
    seedCostGold: 14,
    validSeasons: ['Spring', 'Summer', 'Autumn'],
    maxGrowthStage: 4,
    isMagical: false,
    regrowsToStage: null,
    description: 'Medicinal herb favored by village apothecaries and herbalists.',
  },
  frostbloom: {
    id: 'frostbloom',
    name: 'Winter Frostbloom',
    harvestItemKey: 'silverleaf_herb',
    harvestQuantityMin: 2,
    harvestQuantityMax: 4,
    seedCostGold: 18,
    validSeasons: ['Winter'],
    maxGrowthStage: 3,
    isMagical: false,
    regrowsToStage: null,
    description: 'Hardy cold-season botanical that thrives in Winter frost and withers in Spring thaw.',
  },
  starlight_lotus: {
    id: 'starlight_lotus',
    name: 'Starlight Lotus',
    harvestItemKey: 'mana_crystal',
    harvestQuantityMin: 1,
    harvestQuantityMax: 2,
    seedCostGold: 36,
    validSeasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    maxGrowthStage: 5,
    isMagical: true,
    regrowsToStage: null,
    description: 'Arcane crystalline blossom immune to seasonal withering; thrives in Arcane Mist.',
  },
  ley_clover: {
    id: 'ley_clover',
    name: 'Leyline Honeyclover',
    harvestItemKey: 'wildflower_honey',
    harvestQuantityMin: 2,
    harvestQuantityMax: 3,
    seedCostGold: 24,
    validSeasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    maxGrowthStage: 3,
    isMagical: true,
    regrowsToStage: 1,
    description: 'Enchanted perennial clover immune to frost; attracts bees and restores meadow nectar.',
  },
};

export interface FarmPlotState {
  readonly plotKey: string;
  readonly x: number;
  readonly y: number;
  readonly regionId: RegionId;
  tilled: boolean;
  watered: boolean;
  cropId: CropId | null;
  growthStage: number;
  maxGrowthStage: number;
  withered: boolean;
  plantedDay: number;
  readyToHarvest: boolean;
}

export const NATURAL_RESOURCE_KINDS = ['timber', 'fish', 'herbs', 'ore'] as const;
export type NaturalResourceKind = (typeof NATURAL_RESOURCE_KINDS)[number];

export interface RegionalResourceReserves {
  readonly regionId: RegionId;
  readonly regionName: string;
  readonly biome: BiomeType;
  timber: number;
  readonly timberMax: number;
  fish: number;
  readonly fishMax: number;
  herbs: number;
  readonly herbsMax: number;
  ore: number;
  readonly oreMax: number;
}

export interface CropHarvestResult {
  readonly ok: boolean;
  readonly message: string;
  readonly cropId?: CropId;
  readonly itemKey?: string;
  readonly quality?: ItemQuality;
  readonly quantity?: number;
}

export interface OvernightFloraReport {
  readonly plotsGrown: number;
  readonly plotsBecameReady: number;
  readonly plotsWithered: number;
  readonly plotsAutoWatered: number;
  readonly totalTimberRegenerated: number;
  readonly totalFishRegenerated: number;
  readonly totalHerbsRegenerated: number;
  readonly totalOreRegenerated: number;
}

export function makePlotKey(x: number, y: number): string {
  return `${Math.floor(x)},${Math.floor(y)}`;
}

function getBiomeResourceCaps(biome: BiomeType): {
  readonly timberMax: number;
  readonly fishMax: number;
  readonly herbsMax: number;
  readonly oreMax: number;
} {
  switch (biome) {
    case 'eldoria_forest':
      return { timberMax: 240, fishMax: 110, herbsMax: 190, oreMax: 90 };
    case 'greenvale_meadow':
      return { timberMax: 160, fishMax: 130, herbsMax: 170, oreMax: 100 };
    case 'frostpeak_tundra':
      return { timberMax: 120, fishMax: 120, herbsMax: 110, oreMax: 220 };
    case 'ashenlands_volcanic':
      return { timberMax: 80, fishMax: 70, herbsMax: 95, oreMax: 260 };
    case 'silver_coast':
      return { timberMax: 130, fishMax: 240, herbsMax: 130, oreMax: 100 };
    case 'arcane_highlands':
      return { timberMax: 150, fishMax: 100, herbsMax: 220, oreMax: 180 };
    case 'ocean':
      return { timberMax: 20, fishMax: 280, herbsMax: 30, oreMax: 40 };
  }
}

function getSeasonalRegenFactor(kind: NaturalResourceKind, season: Season): number {
  switch (kind) {
    case 'timber':
      return season === 'Spring' ? 1.3 : season === 'Summer' ? 1.15 : season === 'Autumn' ? 0.9 : 0.45;
    case 'fish':
      return season === 'Spring' ? 1.25 : season === 'Summer' ? 1.05 : season === 'Autumn' ? 1.2 : 0.75;
    case 'herbs':
      return season === 'Spring' ? 1.4 : season === 'Summer' ? 1.2 : season === 'Autumn' ? 0.85 : 0.35;
    case 'ore':
      // Deep mineral veins replenish very slowly via geological pressure and new seam discovery
      return 1.0;
  }
}

/**
 * Manages player farm plots (Tilled, Watered, CropId, GrowthStage, seasonal withering,
 * magical frost immunity) and regional ecological reserves (Forestry, Fish, Herbs, Ore).
 * Zero React/DOM/Canvas imports, strictly deterministic SeededRNG.
 */
export class FloraAndResourcesSystem {
  private readonly plots = new Map<string, FarmPlotState>();
  private readonly reservesByRegion = new Map<RegionId, RegionalResourceReserves>();

  constructor(world: MacroWorld) {
    for (const region of world.regions) {
      const caps = getBiomeResourceCaps(region.primaryBiome);
      this.reservesByRegion.set(region.id, {
        regionId: region.id,
        regionName: region.name,
        biome: region.primaryBiome,
        timber: Math.round(caps.timberMax * 0.85),
        timberMax: caps.timberMax,
        fish: Math.round(caps.fishMax * 0.85),
        fishMax: caps.fishMax,
        herbs: Math.round(caps.herbsMax * 0.82),
        herbsMax: caps.herbsMax,
        ore: Math.round(caps.oreMax * 0.9),
        oreMax: caps.oreMax,
      });
    }
  }

  getPlot(x: number, y: number): FarmPlotState | undefined {
    return this.plots.get(makePlotKey(x, y));
  }

  getAllPlots(): readonly FarmPlotState[] {
    return Array.from(this.plots.values());
  }

  getRegionReserves(regionId: RegionId): RegionalResourceReserves | undefined {
    return this.reservesByRegion.get(regionId);
  }

  getAllRegionReserves(): readonly RegionalResourceReserves[] {
    return Array.from(this.reservesByRegion.values());
  }

  /**
   * Computes ecological flora health [0.25..1.0] for a region — drives Wildlife carrying capacity.
   */
  getRegionFloraHealth01(regionId: RegionId): number {
    const res = this.reservesByRegion.get(regionId);
    if (res === undefined) return 0.75;
    const timberRatio = res.timberMax > 0 ? res.timber / res.timberMax : 0.75;
    const herbRatio = res.herbsMax > 0 ? res.herbs / res.herbsMax : 0.75;
    const fishRatio = res.fishMax > 0 ? res.fish / res.fishMax : 0.75;
    const avg = (timberRatio + herbRatio + fishRatio) / 3;
    return Math.max(0.25, Math.min(1, avg));
  }

  tillPlot(x: number, y: number, regionId: RegionId, currentDay: number, autoWatered = false): FarmPlotState {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const key = makePlotKey(tx, ty);
    const existing = this.plots.get(key);
    if (existing !== undefined) {
      existing.tilled = true;
      if (autoWatered) existing.watered = true;
      return existing;
    }
    const created: FarmPlotState = {
      plotKey: key,
      x: tx,
      y: ty,
      regionId,
      tilled: true,
      watered: autoWatered,
      cropId: null,
      growthStage: 0,
      maxGrowthStage: 0,
      withered: false,
      plantedDay: currentDay,
      readyToHarvest: false,
    };
    this.plots.set(key, created);
    return created;
  }

  plantCrop(params: {
    readonly x: number;
    readonly y: number;
    readonly regionId: RegionId;
    readonly cropId: CropId;
    readonly season: Season;
    readonly currentDay: number;
    readonly weather?: WeatherType;
  }): { readonly ok: boolean; readonly message: string; readonly plot?: FarmPlotState } {
    const def = CROP_DEFINITIONS[params.cropId];
    if (!def.isMagical && !def.validSeasons.includes(params.season)) {
      return {
        ok: false,
        message: `${def.name} cannot grow in ${params.season} (valid: ${def.validSeasons.join(', ')}).`,
      };
    }

    const autoWater =
      params.weather !== undefined && WEATHER_SPECS[params.weather].autoWatersCrops;
    const plot = this.tillPlot(params.x, params.y, params.regionId, params.currentDay, autoWater);

    if (plot.cropId !== null && !plot.withered) {
      return {
        ok: false,
        message: `Plot (${plot.x}, ${plot.y}) already has ${CROP_DEFINITIONS[plot.cropId].name} growing.`,
        plot,
      };
    }

    plot.cropId = params.cropId;
    plot.growthStage = 0;
    plot.maxGrowthStage = def.maxGrowthStage;
    plot.withered = false;
    plot.readyToHarvest = false;
    plot.plantedDay = params.currentDay;
    if (autoWater) {
      plot.watered = true;
    }

    return {
      ok: true,
      message: `Planted ${def.name} at (${plot.x}, ${plot.y})${plot.watered ? ' (watered by rain)' : ''}.`,
      plot,
    };
  }

  waterPlot(x: number, y: number): { readonly ok: boolean; readonly message: string } {
    const plot = this.plots.get(makePlotKey(x, y));
    if (plot === undefined || !plot.tilled) {
      return { ok: false, message: 'Till soil before watering.' };
    }
    if (plot.withered) {
      return { ok: false, message: 'Clear withered stalks before watering.' };
    }
    plot.watered = true;
    return { ok: true, message: `Watered plot (${plot.x}, ${plot.y}).` };
  }

  waterAllPlots(): number {
    let count = 0;
    for (const plot of this.plots.values()) {
      if (plot.tilled && !plot.withered && !plot.watered) {
        plot.watered = true;
        count += 1;
      }
    }
    return count;
  }

  /**
   * Waters all tilled, non-withered farm plots within an odd square grid (e.g., 3x3, 5x5, 7x7)
   * centered at (centerX, centerY). Used directly by Phase 7 Nature irrigation spells.
   */
  waterPlotsInGrid(centerX: number, centerY: number, gridSize: 3 | 5 | 7): number {
    const cx = Math.floor(centerX);
    const cy = Math.floor(centerY);
    const half = Math.floor(gridSize / 2);
    let count = 0;
    for (let dy = -half; dy <= half; dy += 1) {
      for (let dx = -half; dx <= half; dx += 1) {
        const plot = this.plots.get(makePlotKey(cx + dx, cy + dy));
        if (plot !== undefined && plot.tilled && !plot.withered) {
          plot.watered = true;
          count += 1;
        }
      }
    }
    return count;
  }

  /**
   * Accelerates planted crop growth stages within an odd square grid centered at (centerX, centerY).
   * Used directly by Phase 7 Nature growth spells (Verdant Growth Surge, Bountiful Harvest Rite, etc.).
   */
  accelerateCropsInGrid(
    centerX: number,
    centerY: number,
    gridSize: 3 | 5 | 7,
    stages: number
  ): number {
    const cx = Math.floor(centerX);
    const cy = Math.floor(centerY);
    const half = Math.floor(gridSize / 2);
    const step = Math.max(1, Math.round(stages));
    let count = 0;
    for (let dy = -half; dy <= half; dy += 1) {
      for (let dx = -half; dx <= half; dx += 1) {
        const plot = this.plots.get(makePlotKey(cx + dx, cy + dy));
        if (plot !== undefined && plot.cropId !== null && !plot.withered && !plot.readyToHarvest) {
          plot.growthStage = Math.min(plot.maxGrowthStage, plot.growthStage + step);
          if (plot.growthStage >= plot.maxGrowthStage) {
            plot.readyToHarvest = true;
          }
          count += 1;
        }
      }
    }
    return count;
  }

  clearWitheredPlot(x: number, y: number): boolean {
    const plot = this.plots.get(makePlotKey(x, y));
    if (plot === undefined || !plot.withered) return false;
    plot.cropId = null;
    plot.growthStage = 0;
    plot.maxGrowthStage = 0;
    plot.withered = false;
    plot.readyToHarvest = false;
    return true;
  }

  harvestPlot(x: number, y: number, rng: SeededRNG): CropHarvestResult {
    const plot = this.plots.get(makePlotKey(x, y));
    if (plot === undefined || plot.cropId === null) {
      return { ok: false, message: 'No planted crop at this tile.' };
    }
    if (plot.withered) {
      this.clearWitheredPlot(x, y);
      return { ok: false, message: 'Cleared withered crop stalks.' };
    }
    if (!plot.readyToHarvest) {
      const def = CROP_DEFINITIONS[plot.cropId];
      return {
        ok: false,
        message: `${def.name} is at stage ${plot.growthStage}/${plot.maxGrowthStage} — sleep after watering to grow.`,
      };
    }

    const def = CROP_DEFINITIONS[plot.cropId];
    const quantity = rng.nextInt(def.harvestQuantityMin, def.harvestQuantityMax);
    const roll = rng.nextFloat();
    const quality: ItemQuality =
      roll >= 0.94 ? 'Masterwork' : roll >= 0.76 ? 'Gold' : roll >= 0.48 ? 'Silver' : 'Normal';

    const harvestedCropId = plot.cropId;
    if (def.regrowsToStage !== null) {
      plot.growthStage = def.regrowsToStage;
      plot.readyToHarvest = false;
    } else {
      plot.cropId = null;
      plot.growthStage = 0;
      plot.maxGrowthStage = 0;
      plot.readyToHarvest = false;
    }

    return {
      ok: true,
      message: `Harvested ${quantity}x ${def.name} (${quality})!`,
      cropId: harvestedCropId,
      itemKey: def.harvestItemKey,
      quality,
      quantity,
    };
  }

  /**
   * Harvests from regional natural resource reserves (forestry, fish, wild herbs, ore).
   * Returns actual harvested units clamped to available reserves.
   */
  harvestNaturalResource(
    regionId: RegionId,
    kind: NaturalResourceKind,
    requestedUnits: number
  ): number {
    const res = this.reservesByRegion.get(regionId);
    const req = Math.max(0, Math.floor(requestedUnits));
    if (res === undefined || req === 0) return 0;
    const avail = res[kind];
    const taken = Math.min(avail, req);
    res[kind] = Math.max(0, avail - taken);
    return taken;
  }

  /**
   * Runs inside ON_OVERNIGHT_PASS:
   * 1. Grows watered seasonal/magical crops by +1 stage (ArcaneMist grants a chance for magical crops to surge +1 extra).
   * 2. Withers non-magical crops when crossing into an invalid season.
   * 3. Auto-waters plots on the new morning if the morning weather is Rain or Storm.
   * 4. Regenerates forest timber, fish stocks, wild herbs, and slow deep-mine ore seams.
   */
  onOvernightPass(params: {
    readonly transition: OvernightPassPayload;
    readonly yesterdayWeatherByRegion: ReadonlyMap<RegionId, WeatherType>;
    readonly morningWeatherByRegion: ReadonlyMap<RegionId, WeatherType>;
    readonly rng: SeededRNG;
  }): OvernightFloraReport {
    const { transition, yesterdayWeatherByRegion, morningWeatherByRegion, rng } = params;
    const seasonChanged = transition.fromSeason !== transition.toSeason;

    let plotsGrown = 0;
    let plotsBecameReady = 0;
    let plotsWithered = 0;
    let plotsAutoWatered = 0;

    for (const plot of this.plots.values()) {
      const yesterdayWeather = yesterdayWeatherByRegion.get(plot.regionId) ?? 'Sunny';
      const morningWeather = morningWeatherByRegion.get(plot.regionId) ?? 'Sunny';
      const yesterdayRain = WEATHER_SPECS[yesterdayWeather].autoWatersCrops;
      const morningRain = WEATHER_SPECS[morningWeather].autoWatersCrops;

      if (plot.cropId !== null && !plot.withered) {
        const def = CROP_DEFINITIONS[plot.cropId];

        if (seasonChanged && !def.isMagical && !def.validSeasons.includes(transition.toSeason)) {
          plot.withered = true;
          plot.readyToHarvest = false;
          plot.watered = false;
          plotsWithered += 1;
          continue;
        }

        const wasWatered = plot.watered || yesterdayRain;
        if (wasWatered && plot.growthStage < plot.maxGrowthStage) {
          const arcaneBonusStep =
            def.isMagical &&
            yesterdayWeather === 'ArcaneMist' &&
            rng.nextFloat() < 0.35
              ? 1
              : 0;
          const prevStage = plot.growthStage;
          plot.growthStage = Math.min(plot.maxGrowthStage, plot.growthStage + 1 + arcaneBonusStep);
          if (plot.growthStage > prevStage) {
            plotsGrown += 1;
          }
          if (plot.growthStage >= plot.maxGrowthStage && !plot.readyToHarvest) {
            plot.readyToHarvest = true;
            plotsBecameReady += 1;
          }
        }
      }

      // Reset daily moisture, then auto-water if morning brings Rain or Storm
      if (plot.tilled && !plot.withered && morningRain) {
        plot.watered = true;
        plotsAutoWatered += 1;
      } else {
        plot.watered = false;
      }
    }

    // Regenerate regional natural reserves (Timber, Fish, Herbs, Ore)
    let totalTimberRegenerated = 0;
    let totalFishRegenerated = 0;
    let totalHerbsRegenerated = 0;
    let totalOreRegenerated = 0;

    for (const res of this.reservesByRegion.values()) {
      const weather = morningWeatherByRegion.get(res.regionId) ?? 'Sunny';
      const rainBoost = WEATHER_SPECS[weather].autoWatersCrops ? 1.25 : 1.0;
      const arcaneHerbBoost = WEATHER_SPECS[weather].isArcaneWeather ? 1.35 : 1.0;

      const regTimber = this.regeneratePool(
        res.timber,
        res.timberMax,
        0.045 * getSeasonalRegenFactor('timber', transition.toSeason) * rainBoost
      );
      totalTimberRegenerated += regTimber - res.timber;
      res.timber = regTimber;

      const regFish = this.regeneratePool(
        res.fish,
        res.fishMax,
        0.055 * getSeasonalRegenFactor('fish', transition.toSeason)
      );
      totalFishRegenerated += regFish - res.fish;
      res.fish = regFish;

      const regHerbs = this.regeneratePool(
        res.herbs,
        res.herbsMax,
        0.06 * getSeasonalRegenFactor('herbs', transition.toSeason) * rainBoost * arcaneHerbBoost
      );
      totalHerbsRegenerated += regHerbs - res.herbs;
      res.herbs = regHerbs;

      // Mine reserves recover very slowly (deep seam discovery & tectonic replenishment)
      const regOre = this.regeneratePool(res.ore, res.oreMax, 0.012);
      totalOreRegenerated += regOre - res.ore;
      res.ore = regOre;
    }

    return {
      plotsGrown,
      plotsBecameReady,
      plotsWithered,
      plotsAutoWatered,
      totalTimberRegenerated,
      totalFishRegenerated,
      totalHerbsRegenerated,
      totalOreRegenerated,
    };
  }

  private regeneratePool(current: number, maxCap: number, rate: number): number {
    if (current >= maxCap) return maxCap;
    const deficit = maxCap - current;
    const gain = Math.max(1, Math.round(Math.max(maxCap * rate * 0.5, deficit * rate)));
    return Math.min(maxCap, current + gain);
  }

  exportSaveState(): {
    readonly plots: readonly FarmPlotState[];
    readonly reserves: readonly {
      readonly regionId: string;
      readonly timber: number;
      readonly fish: number;
      readonly herbs: number;
      readonly ore: number;
    }[];
  } {
    return {
      plots: Array.from(this.plots.values()).map((p) => ({ ...p })),
      reserves: Array.from(this.reservesByRegion.values()).map((r) => ({
        regionId: r.regionId,
        timber: r.timber,
        fish: r.fish,
        herbs: r.herbs,
        ore: r.ore,
      })),
    };
  }

  applySaveState(saved: {
    readonly plots: readonly {
      readonly plotKey: string;
      readonly x: number;
      readonly y: number;
      readonly regionId: string;
      readonly tilled: boolean;
      readonly watered: boolean;
      readonly cropId: CropId | null;
      readonly growthStage: number;
      readonly maxGrowthStage: number;
      readonly withered: boolean;
      readonly plantedDay: number;
      readonly readyToHarvest: boolean;
    }[];
    readonly reserves: readonly {
      readonly regionId: string;
      readonly timber: number;
      readonly fish: number;
      readonly herbs: number;
      readonly ore: number;
    }[];
  }): void {
    this.plots.clear();
    for (const p of saved.plots) {
      this.plots.set(p.plotKey, {
        ...p,
        regionId: p.regionId as RegionId,
      });
    }
    for (const r of saved.reserves) {
      const target = this.reservesByRegion.get(r.regionId as RegionId);
      if (target !== undefined) {
        target.timber = Math.max(0, Math.min(target.timberMax, Math.round(r.timber)));
        target.fish = Math.max(0, Math.min(target.fishMax, Math.round(r.fish)));
        target.herbs = Math.max(0, Math.min(target.herbsMax, Math.round(r.herbs)));
        target.ore = Math.max(0, Math.min(target.oreMax, Math.round(r.ore)));
      }
    }
  }
}
