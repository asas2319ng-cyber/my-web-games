import { describe, expect, it } from 'vitest';
import { SeededRNG, SimulationEngine } from '@/core';
import {
  ITEM_BY_KEY,
  ITEM_DEFINITIONS,
  ITEM_QUALITIES,
  OCCUPATION_ECONOMIC_PROFILES,
  computeQualityUnitPrice,
} from '@/data/definitions/items';
import { OCCUPATION_IDS, OccupationId } from '@/data/definitions/occupations';
import {
  EconomySimulationManager,
  PRODUCTION_RECIPES,
  RECIPE_BY_ID,
  StockLedgerPort,
  computeDailySpoilageUnits,
  executeSettlementProductionCycle,
  isShopOpenAtMinute,
  rollItemQuality,
} from '@/simulation/economy';
import { generateWorldPopulation } from '@/simulation/population/PopulationGenerator';
import { generateMacroWorld } from '@/world';

function createMemoryLedger(initialStock: Record<string, number>): {
  readonly stock: Record<string, number>;
  readonly port: StockLedgerPort;
} {
  const stock: Record<string, number> = { ...initialStock };
  const port: StockLedgerPort = {
    getStock: (key) => stock[key] ?? 0,
    addStock: (key, qty) => {
      stock[key] = (stock[key] ?? 0) + qty;
    },
    consumeStock: (key, qty) => {
      const avail = stock[key] ?? 0;
      const used = Math.min(avail, qty);
      stock[key] = avail - used;
      return used;
    },
    recordSupply: () => undefined,
    recordDemand: () => undefined,
  };
  return { stock, port };
}

describe('Phase 4 — 5-Stage Production Chains, Quality, Spoilage, Shop Hours & Consignment', () => {
  it('links all 47 NPC occupations to valid recipes and consumer items with ordered quality multipliers', () => {
    expect(OCCUPATION_IDS.length).toBe(47);
    for (const occId of OCCUPATION_IDS) {
      const profile = OCCUPATION_ECONOMIC_PROFILES[occId];
      expect(profile).toBeDefined();
      expect(profile.dailyWageGold).toBeGreaterThan(0);
      for (const recipeId of profile.producesRecipeIds) {
        expect(RECIPE_BY_ID.has(recipeId)).toBe(true);
      }
      for (const need of profile.dailyConsumerItems) {
        expect(ITEM_BY_KEY.has(need.itemKey)).toBe(true);
        expect(need.qty).toBeGreaterThan(0);
      }
    }

    expect(PRODUCTION_RECIPES.length).toBeGreaterThanOrEqual(35);

    // Quality pricing strictly ascends Normal < Silver < Gold < Masterwork
    const base = 100;
    const prices = ITEM_QUALITIES.map((q) => computeQualityUnitPrice(base, q));
    expect(prices[0]!).toBeLessThan(prices[1]!);
    expect(prices[1]!).toBeLessThan(prices[2]!);
    expect(prices[2]!).toBeLessThan(prices[3]!);

    // Deterministic quality distribution produces all 4 tiers across samples
    const rng = new SeededRNG('quality-dist-check');
    const seen = new Set<string>();
    for (let i = 0; i < 400; i += 1) {
      seen.add(rollItemQuality(0.65, rng));
    }
    expect(seen.size).toBe(4);
  });

  it('executes End-to-End 5-stage production chains across Agriculture, Mining, and Magic sectors', () => {
    // 1. Agriculture Chain: Seeds -> Grain -> Milled Flour -> Warm Honeyed Loaf -> Market -> Consumers
    const agriLedger = createMemoryLedger({
      heirloom_seeds: 20,
      farm_tools: 10,
    });
    const agriWorkforce: Partial<Record<OccupationId, number>> = {
      Farmer: 4,
      Rancher: 2,
      Miller: 2,
      Baker: 2,
      TownGuard: 2,
    };
    const agriReport = executeSettlementProductionCycle({
      settlementType: 'FarmingVillage',
      biome: 'greenvale_meadow',
      season: 'Summer',
      occupationCounts: agriWorkforce,
      ledger: agriLedger.port,
      rng: new SeededRNG('chain-agri'),
    });
    expect(agriReport.producedByItem['wheat_grain']).toBeGreaterThan(0);
    expect(agriReport.producedByItem['milled_flour']).toBeGreaterThan(0);
    expect(agriReport.producedByItem['hearth_bread']).toBeGreaterThan(0);
    expect(agriReport.producedByItem['aged_cheese']).toBeGreaterThan(0);
    expect(agriReport.stages.rawUnitsProduced).toBeGreaterThan(0);
    expect(agriReport.stages.processedUnitsProduced).toBeGreaterThan(0);
    expect(agriReport.stages.finishedUnitsProduced).toBeGreaterThan(0);
    expect(agriReport.stages.consumerUnitsConsumed).toBeGreaterThan(0);

    // 2. Mining & Smithing Chain: Iron/Mithril/Silver Ore + Charcoal -> Ingots -> Tools, Weapons, Armor & Jewelry
    const miningLedger = createMemoryLedger({
      timber_log: 20,
      raw_pelt: 12,
      tanned_leather: 8,
      heartwood_plank: 10,
    });
    const miningWorkforce: Partial<Record<OccupationId, number>> = {
      Lumberjack: 2,
      CharcoalBurner: 3,
      Miner: 5,
      Blacksmith: 3,
      Armorsmith: 2,
      Jeweler: 2,
      Knight: 2,
    };
    const miningReport = executeSettlementProductionCycle({
      settlementType: 'MiningOutpost',
      biome: 'frostpeak_tundra',
      season: 'Autumn',
      occupationCounts: miningWorkforce,
      ledger: miningLedger.port,
      rng: new SeededRNG('chain-mining'),
    });
    expect(miningReport.producedByItem['iron_ore']).toBeGreaterThan(0);
    expect(miningReport.producedByItem['forge_coal']).toBeGreaterThan(0);
    expect(miningReport.producedByItem['iron_ingot']).toBeGreaterThan(0);
    expect(miningReport.producedByItem['farm_tools']).toBeGreaterThan(0);
    expect(miningReport.producedByItem['steel_weapon']).toBeGreaterThan(0);
    expect(miningReport.producedByItem['plate_armor']).toBeGreaterThan(0);
    expect(miningReport.producedByItem['cut_jewelry']).toBeGreaterThan(0);

    // 3. Magic & Medicine Chain: Herbs + Mana Crystal -> Arcane Ink + Parchment -> Potions & Spell Scrolls
    const magicLedger = createMemoryLedger({
      timber_log: 12,
      raw_pelt: 12,
      orchard_apple: 10,
      wildflower_honey: 10,
    });
    const magicWorkforce: Partial<Record<OccupationId, number>> = {
      Herbalist: 3,
      TowerMage: 3,
      Alchemist: 3,
      Scribe: 2,
      Enchanter: 2,
      Scholar: 2,
    };
    const magicReport = executeSettlementProductionCycle({
      settlementType: 'MageEnclave',
      biome: 'arcane_highlands',
      season: 'Spring',
      occupationCounts: magicWorkforce,
      ledger: magicLedger.port,
      rng: new SeededRNG('chain-magic'),
    });
    expect(magicReport.producedByItem['silverleaf_herb']).toBeGreaterThan(0);
    expect(magicReport.producedByItem['mana_crystal']).toBeGreaterThan(0);
    expect(magicReport.producedByItem['arcane_ink']).toBeGreaterThan(0);
    expect(magicReport.producedByItem['spell_parchment']).toBeGreaterThan(0);
    expect(magicReport.producedByItem['health_potion']).toBeGreaterThan(0);
    expect(magicReport.producedByItem['mana_potion']).toBeGreaterThan(0);
    expect(magicReport.producedByItem['spell_scroll']).toBeGreaterThan(0);

    // 4. Spoilage: Fresh Fish spoils significantly faster in Summer than Winter; Smoked Fish spoils 0
    const rawFish = ITEM_DEFINITIONS.find((i) => i.key === 'raw_fish')!;
    const smokedFish = ITEM_DEFINITIONS.find((i) => i.key === 'smoked_fish')!;
    const summerSpoil = computeDailySpoilageUnits(rawFish, 40, 'Summer');
    const winterSpoil = computeDailySpoilageUnits(rawFish, 40, 'Winter');
    const smokedSpoil = computeDailySpoilageUnits(smokedFish, 40, 'Summer');
    expect(summerSpoil).toBeGreaterThan(winterSpoil);
    expect(winterSpoil).toBeGreaterThan(0);
    expect(smokedSpoil).toBe(0);
  });

  it('enforces real Shop Operating Hours, settles Overnight Consignments, and runs Banks & Businesses', () => {
    // Verify canonical shop operating hours
    expect(isShopOpenAtMinute('general_store', 7 * 60 + 50)).toBe(false);
    expect(isShopOpenAtMinute('general_store', 8 * 60)).toBe(true);
    expect(isShopOpenAtMinute('general_store', 18 * 60)).toBe(false);

    expect(isShopOpenAtMinute('smithy', 8 * 60)).toBe(true);
    expect(isShopOpenAtMinute('smithy', 17 * 60)).toBe(false);

    expect(isShopOpenAtMinute('tavern', 10 * 60 + 30)).toBe(false);
    expect(isShopOpenAtMinute('tavern', 11 * 60)).toBe(true);
    expect(isShopOpenAtMinute('tavern', 22 * 60 + 50)).toBe(true);
    expect(isShopOpenAtMinute('tavern', 23 * 60)).toBe(false);

    expect(isShopOpenAtMinute('black_market', 20 * 60)).toBe(false);
    expect(isShopOpenAtMinute('black_market', 21 * 60)).toBe(true);
    expect(isShopOpenAtMinute('black_market', 25 * 60 + 30)).toBe(true); // 01:30

    const world = generateMacroWorld({ seed: 'phase4-shops-test', targetSettlementCount: 66 });
    const population = generateWorldPopulation(world);
    const economy = new EconomySimulationManager({ world, population });

    const portOrTrade =
      world.settlements.find((s) => s.type === 'TradeTown' || s.type === 'PortCity' || s.type === 'RoyalCapital') ??
      world.settlements[0]!;

    // Buying iron tools at 06:30 (before Smithy 08:00 open) must fail
    const closedBuy = economy.buyItemFromSettlement({
      settlementId: portOrTrade.id,
      itemKey: 'farm_tools',
      quantity: 1,
      minuteOfDay: 6 * 60 + 30,
    });
    expect(closedBuy.ok).toBe(false);
    expect(closedBuy.reason).toContain('closed');

    // Buying iron tools at 10:00 (Smithy open 08:00-17:00) must succeed and credit city tax
    const goldBeforeBuy = economy.getPlayerGold();
    const openBuy = economy.buyItemFromSettlement({
      settlementId: portOrTrade.id,
      itemKey: 'farm_tools',
      quantity: 1,
      minuteOfDay: 10 * 60,
    });
    expect(openBuy.ok).toBe(true);
    expect(openBuy.taxGold).toBeGreaterThanOrEqual(1);
    expect(economy.getPlayerGold()).toBe(goldBeforeBuy - openBuy.netGold);

    // Bank deposit rejected at 18:00, succeeds at 11:00; Safe Vault stores item safely
    const closedDeposit = economy.depositPlayerGoldToBank({
      settlementId: portOrTrade.id,
      amountGold: 100,
      minuteOfDay: 18 * 60,
    });
    expect(closedDeposit.ok).toBe(false);

    const openDeposit = economy.depositPlayerGoldToBank({
      settlementId: portOrTrade.id,
      amountGold: 100,
      minuteOfDay: 11 * 60,
    });
    expect(openDeposit.ok).toBe(true);
    expect(openDeposit.newBankBalance).toBe(100);

    const vaultDeposit = economy.depositSatchelItemToVault({
      settlementId: portOrTrade.id,
      itemKey: 'farm_tools',
      quality: 'Normal',
      quantity: 1,
      minuteOfDay: 11 * 60,
    });
    expect(vaultDeposit.ok).toBe(true);
    expect(economy.regional.getBankAccount().vaultSlots.some((s) => s.itemKey === 'farm_tools')).toBe(true);

    // Found a player business and queue an Overnight Consignment order (works even after shop hours!)
    const bizRes = economy.foundPlayerBusinessWithGold({
      settlementId: portOrTrade.id,
      name: 'Golden Wheat Exchange',
      kind: 'trading_house',
      initialCapitalGold: 250,
      currentDay: 1,
    });
    expect(bizRes.ok).toBe(true);
    expect(economy.regional.getPlayerBusinesses().length).toBe(1);

    const consignRes = economy.consignPlayerItem({
      settlementId: portOrTrade.id,
      itemKey: 'wildflower_honey',
      quality: 'Silver',
      quantity: 2,
      currentDay: 1,
    });
    expect(consignRes.ok).toBe(true);
    expect(economy.markets.getPendingConsignments('player').length).toBe(1);

    // Run Overnight Pass via SimulationEngine
    const engine = new SimulationEngine({ seed: 'phase4-shops-test' });
    let overnightPayout = 0;
    engine.registerOvernightSystem({
      id: 'test-econ-overnight',
      onOvernight: ({ transition, rng }) => {
        const summary = economy.onOvernightPass(transition, rng);
        overnightPayout = summary.market.totalPlayerConsignmentGold;
      },
    });

    const goldBeforeSleep = economy.getPlayerGold();
    engine.advanceDayHeadless();
    expect(overnightPayout).toBeGreaterThan(0);
    expect(economy.markets.getPendingConsignments('player').length).toBe(0);
    expect(economy.getPlayerGold()).toBeGreaterThan(goldBeforeSleep);
    engine.dispose();
  });
});
