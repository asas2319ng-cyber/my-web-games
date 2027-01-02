import { describe, expect, it } from 'vitest';
import { SeededRNG, SimulationEngine } from '@/core';
import {
  CaravanDisruptionEvent,
  EconomySimulationManager,
  MAX_PRICE_MULTIPLIER,
  MIN_PRICE_MULTIPLIER,
} from '@/simulation/economy';
import { generateWorldPopulation } from '@/simulation/population/PopulationGenerator';
import { generateMacroWorld } from '@/world';

describe('Phase 4 — Shortage Shock, Price Elasticity & Inter-City Caravan Response', () => {
  it('surges prices cleanly under Shortage Shock and attracts inter-city Caravans that replenish stock', () => {
    const world = generateMacroWorld({
      seed: 'phase4-shortage-caravan-test',
      targetSettlementCount: 72,
    });
    const population = generateWorldPopulation(world);
    const economy = new EconomySimulationManager({ world, population });

    // Pick a well-connected settlement that has land neighbors with surplus bread/flour/food
    const targetSettlement =
      world.settlements.find(
        (s) =>
          (s.type === 'MiningOutpost' || s.type === 'TradeTown' || s.type === 'BorderFort') &&
          economy.tradeRoutes.pathfinder.getNeighbors(s.id, { allowSeaRoutes: true }).length >= 2
      ) ?? world.settlements[0]!;

    const itemKey = 'hearth_bread';
    const entryBefore = economy.markets.getItemEntry(targetSettlement.id, itemKey)!;
    const preShockPrice = entryBefore.currentPrice;

    // 1. Apply acute Shortage Shock
    const shocked = economy.markets.applyShortageShock({
      settlementId: targetSettlement.id,
      itemKey,
      drainFraction: 0.96,
      extraDemandUnits: 80,
    })!;

    expect(shocked.stock).toBeLessThanOrEqual(2);
    expect(shocked.shortageSeverity).toBeGreaterThanOrEqual(0.6);
    expect(shocked.currentPrice).toBeGreaterThan(preShockPrice);
    expect(shocked.currentPrice).toBeLessThanOrEqual(
      Math.round(shocked.basePrice * MAX_PRICE_MULTIPLIER)
    );
    expect(shocked.currentPrice).toBeGreaterThanOrEqual(
      Math.max(1, Math.round(shocked.basePrice * MIN_PRICE_MULTIPLIER))
    );

    // 2. Verify neighboring settlement arbitrage evaluation immediately spots profitable route to shocked town
    const neighbors = economy.tradeRoutes.pathfinder.getNeighbors(targetSettlement.id, {
      allowSeaRoutes: true,
    });
    expect(neighbors.length).toBeGreaterThan(0);

    // Ensure at least one neighbor has healthy bread surplus to dispatch
    const supplierId = neighbors[0]!;
    economy.markets.createLedgerPort(supplierId).addStock(itemKey, 45, 'Normal');
    const opps = economy.tradeRoutes.evaluateArbitrageOpportunities(supplierId, true, 1200);
    const reliefOpp = opps.find(
      (o) => o.destinationSettlementId === targetSettlement.id && o.itemKey === itemKey
    );
    expect(reliefOpp).toBeDefined();
    expect(reliefOpp!.expectedSellUnitPrice).toBeGreaterThan(reliefOpp!.buyUnitPrice);

    // 3. Rebalance / dispatch caravans and advance several days so relief caravans arrive
    const testCaravan = economy.tradeRoutes.getCaravans()[0]!;
    testCaravan.currentSettlementId = supplierId;
    testCaravan.status = 'idle';
    testCaravan.capitalGold = Math.max(testCaravan.capitalGold, 1000);
    const dispatched = economy.tradeRoutes.dispatchCaravan(
      testCaravan,
      1,
      new SeededRNG('dispatch-relief')
    );
    expect(dispatched).toBe(true);
    expect(testCaravan.destinationSettlementId).toBe(targetSettlement.id);
    expect(testCaravan.cargo.some((c) => c.itemKey === itemKey)).toBe(true);

    const stockBeforeDelivery = shocked.stock;
    const deliveriesBefore = economy.tradeRoutes.getTotalDeliveriesAllTime();

    const engine = new SimulationEngine({ seed: 'phase4-shortage-caravan-test' });
    engine.registerOvernightSystem({
      id: 'shortage-relief-overnight',
      onOvernight: ({ transition, rng }) => {
        economy.onOvernightPass(transition, rng);
      },
    });

    for (let d = 0; d < 5; d += 1) {
      engine.advanceDayHeadless();
    }

    const entryAfter = economy.markets.getItemEntry(targetSettlement.id, itemKey)!;
    expect(economy.tradeRoutes.getTotalDeliveriesAllTime()).toBeGreaterThan(deliveriesBefore);
    expect(entryAfter.stock).toBeGreaterThan(stockBeforeDelivery);
    expect(Number.isFinite(entryAfter.currentPrice)).toBe(true);
    engine.dispose();
  });

  it('triggers deterministic bandit/dungeon caravan disruption hooks while keeping caravan state valid', () => {
    const world = generateMacroWorld({
      seed: 'phase4-hazard-hook-test',
      targetSettlementCount: 74,
    });
    const population = generateWorldPopulation(world);
    const economy = new EconomySimulationManager({ world, population });

    const observedDisruptions: CaravanDisruptionEvent[] = [];
    const unsubscribe = economy.tradeRoutes.subscribeDisruptions((evt) => {
      observedDisruptions.push(evt);
    });

    const engine = new SimulationEngine({ seed: 'phase4-hazard-hook-test' });
    engine.registerOvernightSystem({
      id: 'hazard-overnight',
      onOvernight: ({ transition, rng }) => {
        economy.onOvernightPass(transition, rng);
      },
    });

    // Run 28 days (1 full season) so multiple inter-city caravans traverse frontier & dungeon zones
    for (let day = 0; day < 28; day += 1) {
      engine.advanceDayHeadless();
    }

    unsubscribe();

    expect(observedDisruptions.length).toBeGreaterThan(0);
    for (const evt of observedDisruptions) {
      expect(['bandit_ambush', 'dungeon_monster_raid', 'sea_squall', 'patrol_escorted']).toContain(
        evt.kind
      );
      expect(evt.cargoLostUnits).toBeGreaterThanOrEqual(0);
      expect(evt.delayMinutes).toBeGreaterThanOrEqual(0);
    }

    // All caravans remain valid (finite capital, valid progress, no NaN coordinates)
    for (const caravan of economy.tradeRoutes.getCaravans()) {
      expect(Number.isFinite(caravan.capitalGold)).toBe(true);
      expect(caravan.capitalGold).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(caravan.position.x)).toBe(true);
      expect(Number.isFinite(caravan.position.y)).toBe(true);
      expect(caravan.progress01).toBeGreaterThanOrEqual(0);
      expect(caravan.progress01).toBeLessThanOrEqual(1);
    }

    engine.dispose();
  });
});
