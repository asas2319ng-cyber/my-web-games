import { OvernightPassPayload, RegionId, Season, SeededRNG } from '@/core';
import type { EcosystemSaveDelta } from '@/data/schemas/ecosystemSchema';
import {
  FloraAndResourcesSystem,
  OvernightFloraReport,
} from '@/simulation/ecosystem/FloraAndResources';
import {
  OvernightWeatherReport,
  WeatherForecastSummary,
  WeatherSystem,
  WeatherType,
  resolveRegionForTile,
} from '@/simulation/ecosystem/WeatherSystem';
import {
  OvernightWildlifeReport,
  WildlifeSystem,
} from '@/simulation/ecosystem/WildlifeSystem';
import { MacroWorld, TileCoord } from '@/world/types';

export interface OvernightEcosystemReport {
  readonly weather: OvernightWeatherReport;
  readonly flora: OvernightFloraReport;
  readonly wildlife: OvernightWildlifeReport;
  readonly greatCalamityTriggered: false;
}

/**
 * Headless Phase 6 Nature & 28-Day Ecosystem Coordinator.
 * Unifies Regional Weather/Forecast, Seasonal Crops & Natural Resource Reserves, and Biome Wildlife Food Chains.
 * Zero React/DOM/Canvas imports, zero Math.random(), and Great Calamities hard-locked to 0%.
 */
export class EcosystemManager {
  readonly world: MacroWorld;
  readonly weather: WeatherSystem;
  readonly flora: FloraAndResourcesSystem;
  readonly wildlife: WildlifeSystem;

  private lastOvernightReport: OvernightEcosystemReport | null = null;

  constructor(world: MacroWorld, initialSeason: Season = 'Spring', initialDay = 1) {
    this.world = world;
    this.weather = new WeatherSystem(world, initialSeason, initialDay);
    this.flora = new FloraAndResourcesSystem(world);
    this.wildlife = new WildlifeSystem(world);
  }

  getLastOvernightReport(): OvernightEcosystemReport | null {
    return this.lastOvernightReport;
  }

  getRegionAt(pos: TileCoord): RegionId {
    return resolveRegionForTile(this.world, pos.x, pos.y).id;
  }

  getForecastAt(pos: TileCoord): WeatherForecastSummary | null {
    return this.weather.getForecastSummary(this.getRegionAt(pos));
  }

  /**
   * Executes the full Overnight Nature Pass in strict causal order:
   * 1. Snapshot yesterday's regional weather (for crop rain watering).
   * 2. Advance 28-day regional weather & compute tomorrow's forecast.
   * 3. Grow watered seasonal/magical crops, wither out-of-season non-magical crops, auto-water on morning Rain/Storm, and regenerate Timber/Fish/Herbs/Ore.
   * 4. Balance biome Herbivore/Predator/Rare Magical food chains within Carrying Capacity.
   */
  onOvernightPass(
    transition: OvernightPassPayload,
    rng: SeededRNG
  ): OvernightEcosystemReport {
    const yesterdayWeather = new Map<RegionId, WeatherType>();
    for (const r of this.weather.getAllRegionWeather()) {
      yesterdayWeather.set(r.regionId, r.today);
    }

    const weatherReport = this.weather.onOvernightPass(
      transition,
      rng.fork(`eco-weather:${transition.totalDaysElapsed}`)
    );

    const morningWeather = new Map<RegionId, WeatherType>();
    for (const r of this.weather.getAllRegionWeather()) {
      morningWeather.set(r.regionId, r.today);
    }

    const floraReport = this.flora.onOvernightPass({
      transition,
      yesterdayWeatherByRegion: yesterdayWeather,
      morningWeatherByRegion: morningWeather,
      rng: rng.fork(`eco-flora:${transition.totalDaysElapsed}`),
    });

    const floraHealthByRegion = new Map<RegionId, number>();
    for (const region of this.world.regions) {
      floraHealthByRegion.set(region.id, this.flora.getRegionFloraHealth01(region.id));
    }

    const wildlifeReport = this.wildlife.onOvernightPass({
      transition,
      floraHealthByRegion,
      weatherByRegion: morningWeather,
      rng: rng.fork(`eco-wildlife:${transition.totalDaysElapsed}`),
    });

    const report: OvernightEcosystemReport = {
      weather: weatherReport,
      flora: floraReport,
      wildlife: wildlifeReport,
      greatCalamityTriggered: false,
    };
    this.lastOvernightReport = report;
    return report;
  }

  exportEcosystemDelta(): EcosystemSaveDelta {
    const w = this.weather.exportSaveState();
    const f = this.flora.exportSaveState();
    const wild = this.wildlife.exportSaveState();

    return {
      season: w.season,
      day: w.day,
      regionWeather: w.regions.map((r) => ({ ...r })),
      farmPlots: f.plots.map((p) => ({
        plotKey: p.plotKey,
        x: p.x,
        y: p.y,
        regionId: p.regionId,
        tilled: p.tilled,
        watered: p.watered,
        cropId: p.cropId,
        growthStage: p.growthStage,
        maxGrowthStage: p.maxGrowthStage,
        withered: p.withered,
        plantedDay: p.plantedDay,
        readyToHarvest: p.readyToHarvest,
      })),
      resourceReserves: f.reserves.map((r) => ({ ...r })),
      wildlifePopulations: wild.map((reg) => ({
        regionId: reg.regionId,
        populations: { ...reg.populations },
      })),
    };
  }

  applyEcosystemDelta(delta?: EcosystemSaveDelta): void {
    if (delta === undefined) return;
    this.weather.applySaveState({
      season: delta.season,
      day: delta.day,
      regions: delta.regionWeather,
    });
    this.flora.applySaveState({
      plots: delta.farmPlots,
      reserves: delta.resourceReserves,
    });
    this.wildlife.applySaveState(delta.wildlifePopulations);
  }
}
