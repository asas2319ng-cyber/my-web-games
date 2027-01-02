import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, SimulationEngine } from '@/core';
import { ITEM_DEFINITIONS } from '@/data/definitions/items';
import {
  EconomySimulationManager,
  MAX_PRICE_MULTIPLIER,
  MIN_PRICE_MULTIPLIER,
} from '@/simulation/economy';
import { generateWorldPopulation } from '@/simulation/population/PopulationGenerator';
import { serializeWorldState } from '@/persistence/worldSerializer';
import { ChunkStreamManager, WaystoneSystem, generateMacroWorld } from '@/world';

describe('Phase 4 — 1-Year (112-Day) Headless Economic Stability & Determinism', () => {
  it('simulates 1 full calendar year (112 days) across 78 settlements with zero NaN, zero Infinity, bounded prices, and active caravan trade', () => {
    const seed = 'phase4-112-day-stability-v3';
    const world = generateMacroWorld({ seed, targetSettlementCount: 78 });
    const population = generateWorldPopulation(world);
    const economy = new EconomySimulationManager({ world, population });
    const engine = new SimulationEngine({ seed });

    const seasonalPriceIndices: number[] = [];

    engine.registerOvernightSystem({
      id: 'economy-year-stability',
      onOvernight: ({ transition, rng }) => {
        const summary = economy.onOvernightPass(transition, rng);
        if (transition.toDay === 1) {
          seasonalPriceIndices.push(summary.market.worldPriceIndex);
        }
      },
    });

    // Run exactly 112 days (Spring 28 + Summer 28 + Autumn 28 + Winter 28 -> Year 2 Spring Day 1)
    for (let day = 0; day < DAYS_PER_YEAR; day += 1) {
      engine.advanceDayHeadless();
    }

    const endClock = engine.clock.getSnapshot();
    expect(endClock.year).toBe(2);
    expect(endClock.season).toBe('Spring');
    expect(endClock.day).toBe(1);
    expect(endClock.totalDaysElapsed).toBe(112);

    // 1. Validate EVERY item in EVERY settlement across all 78 settlements
    let totalChecks = 0;
    for (const market of economy.markets.getAllMarkets()) {
      expect(Number.isFinite(market.priceIndex)).toBe(true);
      expect(market.priceIndex).toBeGreaterThanOrEqual(45);
      expect(market.priceIndex).toBeLessThanOrEqual(240);
      expect(Number.isFinite(market.shortageIndex)).toBe(true);
      expect(market.shortageIndex).toBeGreaterThanOrEqual(0);
      expect(market.shortageIndex).toBeLessThanOrEqual(100);

      for (const def of ITEM_DEFINITIONS) {
        const entry = market.items.get(def.key);
        expect(entry).toBeDefined();
        if (entry === undefined) continue;

        const minAllowed = Math.max(1, Math.round(def.basePrice * MIN_PRICE_MULTIPLIER));
        const maxAllowed = Math.max(minAllowed + 1, Math.round(def.basePrice * MAX_PRICE_MULTIPLIER));

        expect(Number.isFinite(entry.currentPrice)).toBe(true);
        expect(Number.isNaN(entry.currentPrice)).toBe(false);
        expect(entry.currentPrice).toBeGreaterThanOrEqual(minAllowed);
        expect(entry.currentPrice).toBeLessThanOrEqual(maxAllowed);

        expect(Number.isFinite(entry.stock)).toBe(true);
        expect(entry.stock).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(entry.priceTrendPct)).toBe(true);
        totalChecks += 1;
      }
    }
    expect(totalChecks).toBe(world.settlements.length * ITEM_DEFINITIONS.length);

    // 2. Verify active inter-city trade across the year
    expect(economy.tradeRoutes.getTotalDeliveriesAllTime()).toBeGreaterThan(100);
    expect(economy.tradeRoutes.getTotalUnitsDeliveredAllTime()).toBeGreaterThan(1000);

    // 3. Verify treasuries, businesses, and regional summaries remain finite and non-collapsed
    for (const treasury of economy.regional.getAllTreasuries()) {
      expect(Number.isFinite(treasury.treasuryGold)).toBe(true);
      expect(treasury.treasuryGold).toBeGreaterThan(0);
      expect(treasury.wealthIndex).toBeGreaterThanOrEqual(8);
      expect(treasury.wealthIndex).toBeLessThanOrEqual(100);
    }

    for (const biz of economy.regional.getAllBusinesses()) {
      expect(Number.isFinite(biz.capitalGold)).toBe(true);
      expect(biz.capitalGold).toBeGreaterThan(0);
      expect(Number.isFinite(biz.dailyNetProfitGold)).toBe(true);
    }

    const regions = economy.regional.getRegionalSummaries();
    expect(regions.length).toBe(world.regions.length);
    for (const r of regions) {
      expect(Number.isFinite(r.averagePriceIndex)).toBe(true);
      expect(Number.isFinite(r.averageWealthIndex)).toBe(true);
      expect(r.averagePriceIndex).toBeGreaterThan(50);
      expect(r.averagePriceIndex).toBeLessThan(220);
    }

    // 4. World price index never collapsed or exploded across all 4 seasonal transitions
    expect(seasonalPriceIndices.length).toBe(4);
    for (const idx of seasonalPriceIndices) {
      expect(idx).toBeGreaterThan(60);
      expect(idx).toBeLessThan(190);
    }

    engine.dispose();
  }, 15_000);

  it('produces 100% deterministic multi-week snapshots for identical seeds and round-trips compact EconomySaveDelta via Zod', () => {
    const runDays = (seed: string, days: number) => {
      const world = generateMacroWorld({ seed, targetSettlementCount: 64 });
      const population = generateWorldPopulation(world);
      const economy = new EconomySimulationManager({ world, population });
      const engine = new SimulationEngine({ seed });
      engine.registerOvernightSystem({
        id: 'det-econ',
        onOvernight: ({ transition, rng }) => {
          economy.onOvernightPass(transition, rng);
        },
      });
      for (let i = 0; i < days; i += 1) {
        engine.advanceDayHeadless();
      }
      engine.dispose();
      return { world, population, economy };
    };

    const runA = runDays('phase4-determinism-seed', 14);
    const runB = runDays('phase4-determinism-seed', 14);

    const sampleSettlementId = runA.world.settlements[0]!.id;
    const mA = runA.economy.markets.getMarket(sampleSettlementId)!;
    const mB = runB.economy.markets.getMarket(sampleSettlementId)!;

    expect(mA.priceIndex).toBe(mB.priceIndex);
    expect(mA.shortageIndex).toBe(mB.shortageIndex);
    expect(runA.economy.tradeRoutes.getTotalDeliveriesAllTime()).toBe(
      runB.economy.tradeRoutes.getTotalDeliveriesAllTime()
    );
    expect(runA.economy.regional.getTreasury(sampleSettlementId)?.treasuryGold).toBe(
      runB.economy.regional.getTreasury(sampleSettlementId)?.treasuryGold
    );

    // Compact EconomySaveDelta Zod round-trip
    const stream = new ChunkStreamManager(runA.world);
    const waystones = new WaystoneSystem(runA.world);
    const bizSettlement = runA.world.settlements.find((s) => s.type === 'TradeTown') ?? runA.world.settlements[0]!;
    runA.economy.depositPlayerGoldToBank({
      settlementId: bizSettlement.id,
      amountGold: 150,
      minuteOfDay: 11 * 60,
    });
    runA.economy.foundPlayerBusinessWithGold({
      settlementId: bizSettlement.id,
      name: 'Starlight Provisions',
      kind: 'general_store',
      initialCapitalGold: 220,
      currentDay: 14,
    });

    const payload = serializeWorldState({
      slotId: 'phase4-save-test',
      world: runA.world,
      playerPosition: runA.world.spawnPoint,
      streamManager: stream,
      waystoneSystem: waystones,
      economyDelta: runA.economy.exportEconomyDelta(),
    });

    expect(payload.economyDelta).toBeDefined();
    expect(payload.economyDelta?.bankGoldBalance).toBe(150);
    expect(payload.economyDelta?.playerBusinesses.length).toBe(1);

    const freshEcon = new EconomySimulationManager({
      world: runA.world,
      population: runA.population,
    });
    freshEcon.applyEconomyDelta(payload.economyDelta);
    expect(freshEcon.getPlayerGold()).toBe(runA.economy.getPlayerGold());
    expect(freshEcon.regional.getBankAccount().goldBalance).toBe(150);
    expect(freshEcon.regional.getPlayerBusinesses().length).toBe(1);
  });
});
