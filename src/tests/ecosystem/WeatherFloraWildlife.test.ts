import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, SeededRNG, SimulationEngine } from '@/core';
import { EcosystemSaveDeltaSchema } from '@/data/schemas/ecosystemSchema';
import {
  CROP_DEFINITIONS,
  EcosystemManager,
  PHASE_6_GREAT_CALAMITIES_ENABLED,
  PHASE_6_GREAT_CALAMITY_CHANCE,
  WEATHER_SPECS,
  WEATHER_TYPES,
  WeatherType,
} from '@/simulation/ecosystem';
import { generateMacroWorld } from '@/world';

describe('Phase 6 — 28-Day Seasons, Regional Weather Forecast, Crops, Resources & Wildlife', () => {
  it('promotes pre-computed tomorrow forecasts overnight across 28-day seasons with biome-linked weather and 0% Great Calamities', () => {
    const world = generateMacroWorld({ seed: 'p6-weather-seed', targetSettlementCount: 64 });
    const engine = new SimulationEngine({
      seed: 'p6-weather-sim',
      clock: { initialDay: 1, initialSeason: 'Spring', initialYear: 1 },
    });
    const eco = new EcosystemManager(world, 'Spring', 1);

    expect(PHASE_6_GREAT_CALAMITIES_ENABLED).toBe(false);
    expect(PHASE_6_GREAT_CALAMITY_CHANCE).toBe(0);
    expect(eco.weather.getGreatCalamityChance(1)).toBe(0);
    expect(eco.weather.getGreatCalamityChance(5)).toBe(0);
    expect(eco.wildlife.getGreatCalamityStatus().probability).toBe(0);

    const seenWeathers = new Set<WeatherType>();
    const starterRegionId = world.regions[0]!.id;

    engine.registerOvernightSystem({
      id: 'eco-test',
      onOvernight: ({ transition, rng }) => {
        const expectedToday = eco.weather.getRegionWeather(starterRegionId)!.tomorrow;
        const report = eco.onOvernightPass(transition, rng);
        expect(report.greatCalamityTriggered).toBe(false);
        expect(report.weather.greatCalamityTriggered).toBe(false);
        expect(report.wildlife.greatCalamityTriggered).toBe(false);
        // Yesterday's forecast must become today's live weather
        expect(eco.weather.getRegionWeather(starterRegionId)!.today).toBe(expectedToday);
        for (const r of eco.weather.getAllRegionWeather()) {
          seenWeathers.add(r.today);
        }
      },
    });

    // Run 1 full 112-day year (4 seasons x 28 days)
    for (let d = 0; d < DAYS_PER_YEAR; d += 1) {
      engine.advanceDayHeadless();
    }

    const snap = engine.clock.getSnapshot();
    expect(snap.daysPerSeason).toBe(DAYS_PER_SEASON);
    expect(snap.year).toBe(2);
    expect(snap.season).toBe('Spring');
    expect(snap.day).toBe(1);

    // Across 7 biomes and 4 seasons we should observe diverse weather types (all 8 valid types)
    expect(seenWeathers.size).toBeGreaterThanOrEqual(6);
    for (const w of seenWeathers) {
      expect(WEATHER_TYPES).toContain(w);
    }
  });

  it('grows watered crops overnight, auto-waters during Rain/Storm, withers out-of-season crops, and preserves magical crops', () => {
    const world = generateMacroWorld({ seed: 'p6-crops-seed', targetSettlementCount: 64 });
    const engine = new SimulationEngine({
      seed: 'p6-crops-sim',
      clock: { initialDay: 24, initialSeason: 'Spring', initialYear: 1 },
    });
    const eco = new EcosystemManager(world, 'Spring', 24);
    const regionId = world.regions[0]!.id;

    // Force dry Sunny days first so manual watering is strictly tested
    eco.weather.setRegionWeather(regionId, 'Sunny', 'Sunny');

    const plantWheat = eco.flora.plantCrop({
      x: 50,
      y: 50,
      regionId,
      cropId: 'wheat',
      season: 'Spring',
      currentDay: 0,
      weather: 'Sunny',
    });
    expect(plantWheat.ok).toBe(true);

    const plantDryWheat = eco.flora.plantCrop({
      x: 51,
      y: 50,
      regionId,
      cropId: 'wheat',
      season: 'Spring',
      currentDay: 0,
      weather: 'Sunny',
    });
    expect(plantDryWheat.ok).toBe(true);

    const plantMagic = eco.flora.plantCrop({
      x: 52,
      y: 50,
      regionId,
      cropId: 'starlight_lotus',
      season: 'Spring',
      currentDay: 0,
      weather: 'Sunny',
    });
    expect(plantMagic.ok).toBe(true);

    engine.registerOvernightSystem({
      id: 'eco-crops',
      onOvernight: ({ transition, rng }) => {
        eco.onOvernightPass(transition, rng);
      },
    });

    // Water only (50,50) and (52,50), leave (51,50) dry -> advance 1 night on Sunny weather
    eco.flora.waterPlot(50, 50);
    eco.flora.waterPlot(52, 50);
    engine.advanceDayHeadless();

    expect(eco.flora.getPlot(50, 50)!.growthStage).toBe(1);
    expect(eco.flora.getPlot(51, 50)!.growthStage).toBe(0); // Unwatered crop did not grow
    expect(eco.flora.getPlot(52, 50)!.growthStage).toBe(1);

    // Rain auto-waters all outdoor plots and grows even manually unwatered crops!
    eco.weather.setRegionWeather(regionId, 'Rain', 'Rain');
    expect(WEATHER_SPECS.Rain.autoWatersCrops).toBe(true);
    engine.advanceDayHeadless();
    expect(eco.flora.getPlot(51, 50)!.growthStage).toBe(1);
    expect(eco.flora.getPlot(51, 50)!.watered).toBe(true);

    // Grow wheat (50,50) to full maturity (maxGrowthStage = 4) and harvest
    eco.weather.setRegionWeather(regionId, 'Rain', 'Rain');
    engine.advanceDayHeadless(); // stage 3
    eco.weather.setRegionWeather(regionId, 'Rain', 'Rain');
    engine.advanceDayHeadless(); // stage 4 -> ready!

    const maturePlot = eco.flora.getPlot(50, 50)!;
    expect(maturePlot.growthStage).toBe(CROP_DEFINITIONS.wheat.maxGrowthStage);
    expect(maturePlot.readyToHarvest).toBe(true);

    const harvest = eco.flora.harvestPlot(50, 50, new SeededRNG('harvest-test'));
    expect(harvest.ok).toBe(true);
    expect(harvest.itemKey).toBe('wheat_grain');
    expect(harvest.quantity).toBeGreaterThanOrEqual(CROP_DEFINITIONS.wheat.harvestQuantityMin);

    // Plant Sunberry (Spring/Summer only) + keep Starlight Lotus (magical) and advance into Autumn
    eco.flora.plantCrop({
      x: 53,
      y: 50,
      regionId,
      cropId: 'sunberry',
      season: 'Summer',
      currentDay: 10,
      weather: 'Sunny',
    });

    // Advance until Autumn Day 1
    while (engine.clock.getSnapshot().season !== 'Autumn') {
      engine.advanceDayHeadless();
    }

    // Sunberry is Spring/Summer only -> must wither in Autumn!
    expect(eco.flora.getPlot(53, 50)!.withered).toBe(true);
    // Starlight Lotus is magical -> must NEVER wither on season change!
    expect(eco.flora.getPlot(52, 50)!.withered).toBe(false);
  });

  it('regenerates timber/fish/herbs/ore reserves, balances wildlife within carrying capacity, and round-trips Zod EcosystemSaveDelta deterministically', () => {
    const world = generateMacroWorld({ seed: 'p6-wild-seed', targetSettlementCount: 64 });
    const ecoA = new EcosystemManager(world, 'Spring', 1);
    const ecoB = new EcosystemManager(world, 'Spring', 1);

    const regionId = world.regions[0]!.id;
    const before = { ...ecoA.flora.getRegionReserves(regionId)! };
    const cutTimber = ecoA.flora.harvestNaturalResource(regionId, 'timber', 40);
    const caughtFish = ecoA.flora.harvestNaturalResource(regionId, 'fish', 30);
    const pickedHerbs = ecoA.flora.harvestNaturalResource(regionId, 'herbs', 30);
    const minedOre = ecoA.flora.harvestNaturalResource(regionId, 'ore', 20);
    expect(cutTimber).toBe(40);
    expect(caughtFish).toBe(30);
    expect(pickedHerbs).toBe(30);
    expect(minedOre).toBe(20);

    // Mirror harvest in ecoB for determinism check
    ecoB.flora.harvestNaturalResource(regionId, 'timber', 40);
    ecoB.flora.harvestNaturalResource(regionId, 'fish', 30);
    ecoB.flora.harvestNaturalResource(regionId, 'herbs', 30);
    ecoB.flora.harvestNaturalResource(regionId, 'ore', 20);

    const engA = new SimulationEngine({ seed: 'p6-det', clock: { initialDay: 1, initialSeason: 'Spring', initialYear: 1 } });
    const engB = new SimulationEngine({ seed: 'p6-det', clock: { initialDay: 1, initialSeason: 'Spring', initialYear: 1 } });
    engA.registerOvernightSystem({ id: 'a', onOvernight: ({ transition, rng }) => ecoA.onOvernightPass(transition, rng) });
    engB.registerOvernightSystem({ id: 'b', onOvernight: ({ transition, rng }) => ecoB.onOvernightPass(transition, rng) });

    for (let d = 0; d < 28; d += 1) {
      engA.advanceDayHeadless();
      engB.advanceDayHeadless();
    }

    const after = ecoA.flora.getRegionReserves(regionId)!;
    expect(after.timber).toBeGreaterThan(before.timber - 40);
    expect(after.fish).toBeGreaterThan(before.fish - 30);
    expect(after.herbs).toBeGreaterThan(before.herbs - 30);
    expect(after.ore).toBeGreaterThan(before.ore - 20);
    expect(after.timber).toBeLessThanOrEqual(after.timberMax);
    expect(after.ore).toBeLessThanOrEqual(after.oreMax);

    // Wildlife stays healthy & bounded
    for (const rw of ecoA.wildlife.getAllRegionWildlife()) {
      const counts = Object.values(rw.populations);
      expect(counts.length).toBeGreaterThan(0);
      for (const c of counts) {
        expect(c).toBeGreaterThanOrEqual(1);
        expect(Number.isFinite(c)).toBe(true);
      }
    }

    // Determinism check
    const deltaA = EcosystemSaveDeltaSchema.parse(ecoA.exportEcosystemDelta());
    const deltaB = EcosystemSaveDeltaSchema.parse(ecoB.exportEcosystemDelta());
    expect(deltaA).toEqual(deltaB);

    // Restore round-trip
    const restored = new EcosystemManager(world, 'Spring', 1);
    restored.applyEcosystemDelta(deltaA);
    expect(restored.exportEcosystemDelta()).toEqual(deltaA);
  });
});
