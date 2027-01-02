import { DAYS_PER_SEASON, OvernightPassPayload, RegionId, Season, SeededRNG } from '@/core';
import { BiomeType, MacroWorld, RegionNode } from '@/world/types';

export const WEATHER_TYPES = [
  'Sunny',
  'Cloudy',
  'Rain',
  'Storm',
  'Snow',
  'Blizzard',
  'Heatwave',
  'ArcaneMist',
] as const;

export type WeatherType = (typeof WEATHER_TYPES)[number];

/** Phase 6 Iron Rule: Great Calamities are completely locked out (0% chance). */
export const PHASE_6_GREAT_CALAMITIES_ENABLED = false;
export const PHASE_6_GREAT_CALAMITY_CHANCE = 0;

export interface WeatherSpec {
  readonly type: WeatherType;
  readonly displayName: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly autoWatersCrops: boolean;
  readonly isHarshOutdoorWeather: boolean;
  readonly isColdWeather: boolean;
  readonly isArcaneWeather: boolean;
  readonly travelSpeedMultiplier: number;
  readonly staminaDrainMultiplier: number;
  readonly manaRegenBonus: number;
  readonly temperatureOffsetC: number;
}

export const WEATHER_SPECS: Readonly<Record<WeatherType, WeatherSpec>> = {
  Sunny: {
    type: 'Sunny',
    displayName: 'Sunny · Clear Sky',
    shortLabel: 'Sunny',
    description: 'Warm, clear skies ideal for pasture grazing, road travel, and fieldwork.',
    autoWatersCrops: false,
    isHarshOutdoorWeather: false,
    isColdWeather: false,
    isArcaneWeather: false,
    travelSpeedMultiplier: 1.0,
    staminaDrainMultiplier: 1.0,
    manaRegenBonus: 0,
    temperatureOffsetC: 4,
  },
  Cloudy: {
    type: 'Cloudy',
    displayName: 'Cloudy · Mild Breeze',
    shortLabel: 'Cloudy',
    description: 'Soft overcast clouds keep fields cool and comfortable for animals outdoors.',
    autoWatersCrops: false,
    isHarshOutdoorWeather: false,
    isColdWeather: false,
    isArcaneWeather: false,
    travelSpeedMultiplier: 1.0,
    staminaDrainMultiplier: 0.95,
    manaRegenBonus: 0,
    temperatureOffsetC: 0,
  },
  Rain: {
    type: 'Rain',
    displayName: 'Rain · Steady Drizzle',
    shortLabel: 'Rain',
    description: 'Steady rainfall waters all outdoor crops automatically; keep livestock sheltered.',
    autoWatersCrops: true,
    isHarshOutdoorWeather: true,
    isColdWeather: false,
    isArcaneWeather: false,
    travelSpeedMultiplier: 0.94,
    staminaDrainMultiplier: 1.08,
    manaRegenBonus: 0.05,
    temperatureOffsetC: -3,
  },
  Storm: {
    type: 'Storm',
    displayName: 'Storm · Thunder Rain',
    shortLabel: 'Storm',
    description: 'Heavy thunder squall soaking crops automatically; harsh for unsheltered livestock.',
    autoWatersCrops: true,
    isHarshOutdoorWeather: true,
    isColdWeather: false,
    isArcaneWeather: false,
    travelSpeedMultiplier: 0.85,
    staminaDrainMultiplier: 1.2,
    manaRegenBonus: 0.1,
    temperatureOffsetC: -4,
  },
  Snow: {
    type: 'Snow',
    displayName: 'Snow · Frost Flurries',
    shortLabel: 'Snow',
    description: 'Quiet snowfall blankets roads and meadows; warm barns keep ordinary stock happy.',
    autoWatersCrops: false,
    isHarshOutdoorWeather: true,
    isColdWeather: true,
    isArcaneWeather: false,
    travelSpeedMultiplier: 0.88,
    staminaDrainMultiplier: 1.15,
    manaRegenBonus: 0.05,
    temperatureOffsetC: -10,
  },
  Blizzard: {
    type: 'Blizzard',
    displayName: 'Blizzard · Driving Snow',
    shortLabel: 'Blizzard',
    description: 'Biting frost gale; mountain & frost mounts endure best while standard livestock need shelter.',
    autoWatersCrops: false,
    isHarshOutdoorWeather: true,
    isColdWeather: true,
    isArcaneWeather: false,
    travelSpeedMultiplier: 0.76,
    staminaDrainMultiplier: 1.32,
    manaRegenBonus: 0.08,
    temperatureOffsetC: -18,
  },
  Heatwave: {
    type: 'Heatwave',
    displayName: 'Heatwave · Scorching Sun',
    shortLabel: 'Heatwave',
    description: 'Blazing midday heat increases thirst and mount stamina burn; water crops diligently.',
    autoWatersCrops: false,
    isHarshOutdoorWeather: false,
    isColdWeather: false,
    isArcaneWeather: false,
    travelSpeedMultiplier: 0.94,
    staminaDrainMultiplier: 1.25,
    manaRegenBonus: 0,
    temperatureOffsetC: 14,
  },
  ArcaneMist: {
    type: 'ArcaneMist',
    displayName: 'Arcane Mist · Leyline Haze',
    shortLabel: 'Arcane Mist',
    description: 'Luminous leyline vapor enriches magical flora, Mana Slimes, and rare wild encounters.',
    autoWatersCrops: false,
    isHarshOutdoorWeather: false,
    isColdWeather: false,
    isArcaneWeather: true,
    travelSpeedMultiplier: 1.0,
    staminaDrainMultiplier: 0.9,
    manaRegenBonus: 0.35,
    temperatureOffsetC: -1,
  },
};

export interface RegionWeatherState {
  readonly regionId: RegionId;
  readonly regionName: string;
  readonly biome: BiomeType;
  today: WeatherType;
  tomorrow: WeatherType;
  temperatureC: number;
  lastUpdatedDay: number;
}

export interface WeatherForecastSummary {
  readonly regionId: RegionId;
  readonly regionName: string;
  readonly biome: BiomeType;
  readonly season: Season;
  readonly day: number;
  readonly daysPerSeason: number;
  readonly today: WeatherType;
  readonly todaySpec: WeatherSpec;
  readonly tomorrow: WeatherType;
  readonly tomorrowSpec: WeatherSpec;
  readonly temperatureC: number;
}

export interface OvernightWeatherReport {
  readonly toSeason: Season;
  readonly toDay: number;
  readonly toYear: number;
  readonly regionWeatherById: Readonly<Record<string, { readonly today: WeatherType; readonly tomorrow: WeatherType }>>;
  readonly autoWateredRegions: readonly RegionId[];
  readonly greatCalamityTriggered: false;
}

export interface SavedRegionWeather {
  readonly regionId: string;
  readonly today: WeatherType;
  readonly tomorrow: WeatherType;
  readonly temperatureC: number;
  readonly lastUpdatedDay: number;
}

type WeatherWeightTable = Readonly<Partial<Record<WeatherType, number>>>;

const BASE_SEASON_TEMP_C: Readonly<Record<Season, number>> = {
  Spring: 15,
  Summer: 25,
  Autumn: 13,
  Winter: 0,
};

const BIOME_TEMP_OFFSET_C: Readonly<Record<BiomeType, number>> = {
  greenvale_meadow: 1,
  eldoria_forest: -1,
  frostpeak_tundra: -12,
  ashenlands_volcanic: 9,
  silver_coast: 2,
  arcane_highlands: -3,
  ocean: 1,
};

const BIOME_SEASON_WEATHER_WEIGHTS: Readonly<Record<BiomeType, Readonly<Record<Season, WeatherWeightTable>>>> = {
  greenvale_meadow: {
    Spring: { Sunny: 38, Cloudy: 24, Rain: 26, Storm: 6, ArcaneMist: 6 },
    Summer: { Sunny: 44, Cloudy: 16, Rain: 14, Storm: 10, Heatwave: 12, ArcaneMist: 4 },
    Autumn: { Sunny: 26, Cloudy: 32, Rain: 26, Storm: 10, ArcaneMist: 6 },
    Winter: { Sunny: 18, Cloudy: 28, Snow: 40, Blizzard: 10, ArcaneMist: 4 },
  },
  eldoria_forest: {
    Spring: { Sunny: 28, Cloudy: 26, Rain: 30, Storm: 6, ArcaneMist: 10 },
    Summer: { Sunny: 34, Cloudy: 24, Rain: 20, Storm: 8, Heatwave: 4, ArcaneMist: 10 },
    Autumn: { Sunny: 20, Cloudy: 32, Rain: 28, Storm: 8, ArcaneMist: 12 },
    Winter: { Sunny: 12, Cloudy: 28, Snow: 42, Blizzard: 10, ArcaneMist: 8 },
  },
  frostpeak_tundra: {
    Spring: { Sunny: 18, Cloudy: 32, Snow: 32, Rain: 8, Blizzard: 6, ArcaneMist: 4 },
    Summer: { Sunny: 30, Cloudy: 34, Rain: 18, Snow: 10, Storm: 4, ArcaneMist: 4 },
    Autumn: { Sunny: 14, Cloudy: 28, Snow: 38, Blizzard: 14, ArcaneMist: 6 },
    Winter: { Sunny: 8, Cloudy: 18, Snow: 42, Blizzard: 28, ArcaneMist: 4 },
  },
  ashenlands_volcanic: {
    Spring: { Sunny: 36, Cloudy: 26, Heatwave: 16, Storm: 12, Rain: 6, ArcaneMist: 4 },
    Summer: { Sunny: 30, Cloudy: 16, Heatwave: 34, Storm: 14, ArcaneMist: 6 },
    Autumn: { Sunny: 30, Cloudy: 30, Heatwave: 12, Storm: 16, Rain: 8, ArcaneMist: 4 },
    Winter: { Sunny: 24, Cloudy: 36, Rain: 14, Snow: 14, Storm: 8, ArcaneMist: 4 },
  },
  silver_coast: {
    Spring: { Sunny: 32, Cloudy: 24, Rain: 28, Storm: 12, ArcaneMist: 4 },
    Summer: { Sunny: 40, Cloudy: 18, Rain: 18, Storm: 14, Heatwave: 6, ArcaneMist: 4 },
    Autumn: { Sunny: 22, Cloudy: 28, Rain: 30, Storm: 16, ArcaneMist: 4 },
    Winter: { Sunny: 16, Cloudy: 30, Rain: 24, Snow: 20, Storm: 6, Blizzard: 4 },
  },
  arcane_highlands: {
    Spring: { Sunny: 22, Cloudy: 24, Rain: 18, Storm: 8, ArcaneMist: 28 },
    Summer: { Sunny: 26, Cloudy: 20, Rain: 12, Storm: 12, Heatwave: 4, ArcaneMist: 26 },
    Autumn: { Sunny: 18, Cloudy: 24, Rain: 18, Storm: 10, ArcaneMist: 30 },
    Winter: { Sunny: 12, Cloudy: 22, Snow: 30, Blizzard: 10, ArcaneMist: 26 },
  },
  ocean: {
    Spring: { Sunny: 30, Cloudy: 26, Rain: 26, Storm: 14, ArcaneMist: 4 },
    Summer: { Sunny: 38, Cloudy: 20, Rain: 18, Storm: 16, Heatwave: 4, ArcaneMist: 4 },
    Autumn: { Sunny: 20, Cloudy: 28, Rain: 30, Storm: 18, ArcaneMist: 4 },
    Winter: { Sunny: 16, Cloudy: 28, Rain: 26, Storm: 18, Snow: 12 },
  },
};

function computeNextDaySeason(day: number, season: Season): Season {
  if (day < DAYS_PER_SEASON) {
    return season;
  }
  const order: readonly Season[] = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const idx = order.indexOf(season);
  return order[(idx + 1) % order.length] ?? 'Spring';
}

export function rollWeatherForBiomeAndSeason(
  biome: BiomeType,
  season: Season,
  rng: SeededRNG
): WeatherType {
  const weights = BIOME_SEASON_WEATHER_WEIGHTS[biome][season];
  const entries: Array<{ readonly item: WeatherType; readonly weight: number }> = [];
  for (const type of WEATHER_TYPES) {
    const w = weights[type] ?? 0;
    if (w > 0) {
      entries.push({ item: type, weight: w });
    }
  }
  if (entries.length === 0) {
    return 'Sunny';
  }
  return rng.weightedPick(entries);
}

export function computeRegionalTemperatureC(
  biome: BiomeType,
  season: Season,
  weather: WeatherType
): number {
  return (
    BASE_SEASON_TEMP_C[season] +
    BIOME_TEMP_OFFSET_C[biome] +
    WEATHER_SPECS[weather].temperatureOffsetC
  );
}

/**
 * Deterministic 28-Day Seasonal Regional Weather & Tomorrow Forecast System.
 * - Zero React/DOM/Canvas imports.
 * - Zero Math.random() — strictly SeededRNG.
 * - Great Calamities are explicitly locked at 0% probability for Phase 6.
 */
export class WeatherSystem {
  private readonly regionsById = new Map<RegionId, RegionWeatherState>();
  private currentSeason: Season = 'Spring';
  private currentDay = 1;

  constructor(world: MacroWorld, initialSeason: Season = 'Spring', initialDay = 1) {
    this.currentSeason = initialSeason;
    this.currentDay = initialDay;
    const rng = new SeededRNG(`${world.seed}::weather-init`);

    for (const region of world.regions) {
      const regRng = rng.fork(`reg:${region.id}`);
      const today = rollWeatherForBiomeAndSeason(region.primaryBiome, initialSeason, regRng);
      const tomorrowSeason = computeNextDaySeason(initialDay, initialSeason);
      const tomorrow = rollWeatherForBiomeAndSeason(region.primaryBiome, tomorrowSeason, regRng);
      this.regionsById.set(region.id, {
        regionId: region.id,
        regionName: region.name,
        biome: region.primaryBiome,
        today,
        tomorrow,
        temperatureC: computeRegionalTemperatureC(region.primaryBiome, initialSeason, today),
        lastUpdatedDay: 0,
      });
    }
  }

  /**
   * Phase 6 Iron Rule guard: Great Calamities cannot trigger in Phase 6 (Years 1-4 = 0%, deferred to Phase 12).
   */
  getGreatCalamityChance(year: number): number {
    return year >= 0 ? PHASE_6_GREAT_CALAMITY_CHANCE : 0;
  }

  getRegionWeather(regionId: RegionId): RegionWeatherState | undefined {
    return this.regionsById.get(regionId);
  }

  getAllRegionWeather(): readonly RegionWeatherState[] {
    return Array.from(this.regionsById.values());
  }

  getForecastSummary(regionId: RegionId): WeatherForecastSummary | null {
    const state = this.regionsById.get(regionId);
    if (state === undefined) return null;
    return {
      regionId: state.regionId,
      regionName: state.regionName,
      biome: state.biome,
      season: this.currentSeason,
      day: this.currentDay,
      daysPerSeason: DAYS_PER_SEASON,
      today: state.today,
      todaySpec: WEATHER_SPECS[state.today],
      tomorrow: state.tomorrow,
      tomorrowSpec: WEATHER_SPECS[state.tomorrow],
      temperatureC: state.temperatureC,
    };
  }

  /**
   * Sets a specific region's weather explicitly (useful for tests or arcane weather rituals).
   */
  setRegionWeather(regionId: RegionId, today: WeatherType, tomorrow?: WeatherType): void {
    const state = this.regionsById.get(regionId);
    if (state === undefined) return;
    state.today = today;
    if (tomorrow !== undefined) {
      state.tomorrow = tomorrow;
    }
    state.temperatureC = computeRegionalTemperatureC(state.biome, this.currentSeason, state.today);
  }

  /**
   * Runs inside ON_OVERNIGHT_PASS:
   * Promotes yesterday's pre-computed `tomorrow` forecast into today's live weather,
   * then deterministically forecasts the following day using each region's biome climate & new 28-day season.
   */
  onOvernightPass(transition: OvernightPassPayload, rng: SeededRNG): OvernightWeatherReport {
    this.currentSeason = transition.toSeason;
    this.currentDay = transition.toDay;

    const tomorrowSeason = computeNextDaySeason(transition.toDay, transition.toSeason);
    const regionWeatherById: Record<string, { readonly today: WeatherType; readonly tomorrow: WeatherType }> = {};
    const autoWateredRegions: RegionId[] = [];

    for (const state of this.regionsById.values()) {
      const regRng = rng.fork(`weather:${transition.totalDaysElapsed}:${state.regionId}`);
      const nextToday = state.tomorrow;
      const nextTomorrow = rollWeatherForBiomeAndSeason(state.biome, tomorrowSeason, regRng);

      state.today = nextToday;
      state.tomorrow = nextTomorrow;
      state.temperatureC = computeRegionalTemperatureC(state.biome, transition.toSeason, nextToday);
      state.lastUpdatedDay = transition.totalDaysElapsed;

      regionWeatherById[state.regionId] = {
        today: state.today,
        tomorrow: state.tomorrow,
      };

      if (WEATHER_SPECS[state.today].autoWatersCrops) {
        autoWateredRegions.push(state.regionId);
      }
    }

    return {
      toSeason: transition.toSeason,
      toDay: transition.toDay,
      toYear: transition.toYear,
      regionWeatherById,
      autoWateredRegions,
      greatCalamityTriggered: false,
    };
  }

  exportSaveState(): {
    readonly season: Season;
    readonly day: number;
    readonly regions: readonly SavedRegionWeather[];
  } {
    return {
      season: this.currentSeason,
      day: this.currentDay,
      regions: Array.from(this.regionsById.values()).map((r) => ({
        regionId: r.regionId,
        today: r.today,
        tomorrow: r.tomorrow,
        temperatureC: r.temperatureC,
        lastUpdatedDay: r.lastUpdatedDay,
      })),
    };
  }

  applySaveState(saved: {
    readonly season: Season;
    readonly day: number;
    readonly regions: readonly SavedRegionWeather[];
  }): void {
    this.currentSeason = saved.season;
    this.currentDay = saved.day;
    for (const entry of saved.regions) {
      const target = this.regionsById.get(entry.regionId as RegionId);
      if (target !== undefined) {
        target.today = entry.today;
        target.tomorrow = entry.tomorrow;
        target.temperatureC = entry.temperatureC;
        target.lastUpdatedDay = entry.lastUpdatedDay;
      }
    }
  }
}

export function resolveRegionForTile(
  world: MacroWorld,
  x: number,
  y: number
): RegionNode {
  let closest = world.regions[0]!;
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const r of world.regions) {
    const dx = r.center.x - x;
    const dy = r.center.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      closest = r;
    }
  }
  return closest;
}
