import { Season, SeededRNG } from '@/core';
import {
  ITEM_BY_KEY,
  ITEM_DEFINITIONS,
  ItemDefinition,
  ItemQuality,
  ItemSector,
  OCCUPATION_ECONOMIC_PROFILES,
  ProductionStage,
  SETTLEMENT_ECONOMY_PROFILES,
} from '@/data/definitions/items';
import { OccupationId } from '@/data/definitions/occupations';
import { BiomeType, SettlementType } from '@/world/types';

export interface RecipeIngredient {
  readonly itemKey: string;
  readonly qty: number;
}

export interface ProductionRecipe {
  readonly id: string;
  readonly name: string;
  readonly sector: ItemSector;
  readonly stage: Exclude<ProductionStage, 'market' | 'consumer'>;
  readonly inputs: readonly RecipeIngredient[];
  readonly outputs: readonly RecipeIngredient[];
  readonly primaryOccupations: readonly OccupationId[];
  /** Base output cycles per worker per day at normal productivity. */
  readonly dailyCyclesPerWorker: number;
  readonly preferredSettlementTypes?: readonly SettlementType[];
  readonly preferredBiomes?: readonly BiomeType[];
  readonly seasonalMultipliers?: Readonly<Partial<Record<Season, number>>>;
}

export interface StockLedgerPort {
  getStock(itemKey: string): number;
  addStock(itemKey: string, qty: number, quality: ItemQuality): void;
  consumeStock(itemKey: string, qty: number): number;
  recordSupply(itemKey: string, qty: number): void;
  recordDemand(itemKey: string, qty: number): void;
}

export interface ProductionBottleneck {
  readonly recipeId: string;
  readonly recipeName: string;
  readonly missingItemKey: string;
  readonly missingItemName: string;
  readonly stage: Exclude<ProductionStage, 'market' | 'consumer'>;
}

export interface StageProductionTotals {
  readonly rawUnitsProduced: number;
  readonly processedUnitsProduced: number;
  readonly finishedUnitsProduced: number;
  readonly marketUnitsSupplied: number;
  readonly consumerUnitsConsumed: number;
  readonly consumerUnitsUnmet: number;
  readonly qualityBreakdown: Readonly<Record<ItemQuality, number>>;
}

export interface SettlementProductionReport {
  readonly stages: StageProductionTotals;
  readonly producedByItem: Readonly<Record<string, number>>;
  readonly consumedByItem: Readonly<Record<string, number>>;
  readonly bottlenecks: readonly ProductionBottleneck[];
  readonly activeRecipesRun: number;
}

export const PRODUCTION_RECIPES: readonly ProductionRecipe[] = [
  // ================= STAGE 1: RAW MATERIALS =================
  {
    id: 'raw:seed_saving',
    name: 'Heirloom Seed Selection',
    sector: 'agriculture',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'heirloom_seeds', qty: 3 }],
    primaryOccupations: ['Farmer'],
    dailyCyclesPerWorker: 0.7,
    preferredSettlementTypes: ['FarmingVillage'],
    preferredBiomes: ['greenvale_meadow'],
    seasonalMultipliers: { Spring: 1.35, Summer: 1.1, Autumn: 1.15, Winter: 0.45 },
  },
  {
    id: 'raw:grain_harvest',
    name: 'Seasonal Grain Farming',
    sector: 'agriculture',
    stage: 'raw',
    inputs: [{ itemKey: 'heirloom_seeds', qty: 1 }],
    outputs: [{ itemKey: 'wheat_grain', qty: 5 }],
    primaryOccupations: ['Farmer'],
    dailyCyclesPerWorker: 1.1,
    preferredSettlementTypes: ['FarmingVillage'],
    preferredBiomes: ['greenvale_meadow'],
    seasonalMultipliers: { Spring: 1.15, Summer: 1.35, Autumn: 1.25, Winter: 0.45 },
  },
  {
    id: 'raw:orchard_harvest',
    name: 'Orchard Fruit Picking',
    sector: 'agriculture',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'orchard_apple', qty: 3 }],
    primaryOccupations: ['Farmer'],
    dailyCyclesPerWorker: 0.85,
    preferredSettlementTypes: ['FarmingVillage'],
    preferredBiomes: ['greenvale_meadow', 'eldoria_forest'],
    seasonalMultipliers: { Spring: 0.85, Summer: 1.3, Autumn: 1.4, Winter: 0.4 },
  },
  {
    id: 'raw:honey_apiary',
    name: 'Meadow Apiary Gathering',
    sector: 'agriculture',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'wildflower_honey', qty: 2 }],
    primaryOccupations: ['Rancher', 'Herbalist'],
    dailyCyclesPerWorker: 0.75,
    preferredSettlementTypes: ['FarmingVillage'],
    preferredBiomes: ['greenvale_meadow', 'eldoria_forest'],
    seasonalMultipliers: { Spring: 1.3, Summer: 1.3, Autumn: 0.9, Winter: 0.45 },
  },
  {
    id: 'raw:dairy_eggs',
    name: 'Barn Milking & Coop Collection',
    sector: 'livestock',
    stage: 'raw',
    inputs: [],
    outputs: [
      { itemKey: 'fresh_milk', qty: 3 },
      { itemKey: 'farm_eggs', qty: 3 },
    ],
    primaryOccupations: ['Rancher'],
    dailyCyclesPerWorker: 1.0,
    preferredSettlementTypes: ['FarmingVillage'],
    seasonalMultipliers: { Spring: 1.1, Summer: 1.1, Autumn: 1.0, Winter: 0.8 },
  },
  {
    id: 'raw:wool_shearing',
    name: 'Highland Flock Shearing',
    sector: 'livestock',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'raw_wool', qty: 2 }],
    primaryOccupations: ['Rancher'],
    dailyCyclesPerWorker: 0.85,
    preferredSettlementTypes: ['FarmingVillage'],
    seasonalMultipliers: { Spring: 1.25, Summer: 1.1, Autumn: 1.0, Winter: 0.75 },
  },
  {
    id: 'raw:game_pelt',
    name: 'Frontier Game Trapping',
    sector: 'livestock',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'raw_pelt', qty: 2 }],
    primaryOccupations: ['Hunter'],
    dailyCyclesPerWorker: 0.9,
    preferredSettlementTypes: ['LoggingCamp', 'BorderFort'],
    preferredBiomes: ['eldoria_forest', 'frostpeak_tundra'],
    seasonalMultipliers: { Spring: 1.0, Summer: 0.95, Autumn: 1.15, Winter: 1.2 },
  },
  {
    id: 'raw:timber_felling',
    name: 'Forest Timber Felling',
    sector: 'forestry',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'timber_log', qty: 4 }],
    primaryOccupations: ['Lumberjack'],
    dailyCyclesPerWorker: 1.1,
    preferredSettlementTypes: ['LoggingCamp'],
    preferredBiomes: ['eldoria_forest'],
    seasonalMultipliers: { Spring: 1.05, Summer: 1.1, Autumn: 1.1, Winter: 0.85 },
  },
  {
    id: 'raw:quarry_stone',
    name: 'Highland Stone Quarrying',
    sector: 'forestry',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'quarry_stone', qty: 3 }],
    primaryOccupations: ['Stonemason', 'Miner'],
    dailyCyclesPerWorker: 0.95,
    preferredSettlementTypes: ['MiningOutpost', 'BorderFort'],
    preferredBiomes: ['frostpeak_tundra', 'ashenlands_volcanic'],
  },
  {
    id: 'raw:copper_mining',
    name: 'Copper Vein Mining',
    sector: 'mining',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'copper_ore', qty: 3 }],
    primaryOccupations: ['Miner'],
    dailyCyclesPerWorker: 0.8,
    preferredSettlementTypes: ['MiningOutpost'],
    preferredBiomes: ['frostpeak_tundra', 'ashenlands_volcanic'],
  },
  {
    id: 'raw:iron_mining',
    name: 'Deep Iron Vein Mining',
    sector: 'mining',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'iron_ore', qty: 4 }],
    primaryOccupations: ['Miner'],
    dailyCyclesPerWorker: 1.05,
    preferredSettlementTypes: ['MiningOutpost'],
    preferredBiomes: ['frostpeak_tundra', 'ashenlands_volcanic'],
  },
  {
    id: 'raw:precious_mining',
    name: 'Silver, Mithril & Garnet Delving',
    sector: 'mining',
    stage: 'raw',
    inputs: [],
    outputs: [
      { itemKey: 'silver_ore', qty: 2 },
      { itemKey: 'mithril_ore', qty: 1 },
      { itemKey: 'rough_gem', qty: 1 },
    ],
    primaryOccupations: ['Miner'],
    dailyCyclesPerWorker: 0.6,
    preferredSettlementTypes: ['MiningOutpost'],
    preferredBiomes: ['frostpeak_tundra', 'ashenlands_volcanic'],
  },
  {
    id: 'raw:fish_catch',
    name: 'Harbor & River Net Casting',
    sector: 'fishing',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'raw_fish', qty: 4 }],
    primaryOccupations: ['Fisher'],
    dailyCyclesPerWorker: 1.1,
    preferredSettlementTypes: ['FishingHamlet', 'PortCity'],
    preferredBiomes: ['silver_coast'],
    seasonalMultipliers: { Spring: 1.1, Summer: 1.2, Autumn: 1.05, Winter: 0.75 },
  },
  {
    id: 'raw:herb_forage',
    name: 'Wild Silverleaf Foraging',
    sector: 'magic',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'silverleaf_herb', qty: 4 }],
    primaryOccupations: ['Herbalist'],
    dailyCyclesPerWorker: 1.1,
    preferredSettlementTypes: ['MageEnclave', 'FarmingVillage', 'LoggingCamp'],
    preferredBiomes: ['eldoria_forest', 'arcane_highlands'],
    seasonalMultipliers: { Spring: 1.3, Summer: 1.2, Autumn: 1.0, Winter: 0.5 },
  },
  {
    id: 'raw:mana_crystal_harvest',
    name: 'Ley-Line Crystal Attunement',
    sector: 'magic',
    stage: 'raw',
    inputs: [],
    outputs: [{ itemKey: 'mana_crystal', qty: 3 }],
    primaryOccupations: ['TowerMage'],
    dailyCyclesPerWorker: 0.8,
    preferredSettlementTypes: ['MageEnclave', 'RoyalCapital'],
    preferredBiomes: ['arcane_highlands'],
  },

  // ================= STAGE 2: PROCESSED GOODS =================
  {
    id: 'proc:mill_flour',
    name: 'Watermill Grain Grinding',
    sector: 'agriculture',
    stage: 'processed',
    inputs: [{ itemKey: 'wheat_grain', qty: 2 }],
    outputs: [{ itemKey: 'milled_flour', qty: 3 }],
    primaryOccupations: ['Miller'],
    dailyCyclesPerWorker: 1.15,
    preferredSettlementTypes: ['FarmingVillage', 'TradeTown'],
  },
  {
    id: 'proc:age_cheese',
    name: 'Farmhouse Cheese Pressing',
    sector: 'livestock',
    stage: 'processed',
    inputs: [{ itemKey: 'fresh_milk', qty: 2 }],
    outputs: [{ itemKey: 'aged_cheese', qty: 2 }],
    primaryOccupations: ['Miller', 'Rancher'],
    dailyCyclesPerWorker: 0.9,
    preferredSettlementTypes: ['FarmingVillage'],
  },
  {
    id: 'proc:weave_cloth',
    name: 'Highland Wool Looming',
    sector: 'livestock',
    stage: 'processed',
    inputs: [{ itemKey: 'raw_wool', qty: 2 }],
    outputs: [{ itemKey: 'woven_cloth', qty: 2 }],
    primaryOccupations: ['Tailor'],
    dailyCyclesPerWorker: 0.9,
    preferredSettlementTypes: ['TradeTown', 'FarmingVillage'],
  },
  {
    id: 'proc:tan_leather',
    name: 'Bark-Pit Hide Tanning',
    sector: 'livestock',
    stage: 'processed',
    inputs: [{ itemKey: 'raw_pelt', qty: 2 }],
    outputs: [{ itemKey: 'tanned_leather', qty: 2 }],
    primaryOccupations: ['Cobbler', 'Hunter'],
    dailyCyclesPerWorker: 0.85,
  },
  {
    id: 'proc:saw_planks',
    name: 'Sawmill Timber Planing',
    sector: 'forestry',
    stage: 'processed',
    inputs: [{ itemKey: 'timber_log', qty: 2 }],
    outputs: [{ itemKey: 'heartwood_plank', qty: 3 }],
    primaryOccupations: ['Carpenter'],
    dailyCyclesPerWorker: 1.1,
    preferredSettlementTypes: ['LoggingCamp', 'PortCity'],
  },
  {
    id: 'proc:kiln_charcoal',
    name: 'Slow-Kiln Charcoal Burning',
    sector: 'forestry',
    stage: 'processed',
    inputs: [{ itemKey: 'timber_log', qty: 2 }],
    outputs: [{ itemKey: 'forge_coal', qty: 3 }],
    primaryOccupations: ['CharcoalBurner'],
    dailyCyclesPerWorker: 1.2,
    preferredSettlementTypes: ['LoggingCamp', 'MiningOutpost'],
    seasonalMultipliers: { Spring: 1.0, Summer: 1.0, Autumn: 1.1, Winter: 1.25 },
  },
  {
    id: 'proc:smelt_copper',
    name: 'Copper Hearth Smelting',
    sector: 'mining',
    stage: 'processed',
    inputs: [
      { itemKey: 'copper_ore', qty: 2 },
      { itemKey: 'forge_coal', qty: 1 },
    ],
    outputs: [{ itemKey: 'copper_ingot', qty: 2 }],
    primaryOccupations: ['Blacksmith'],
    dailyCyclesPerWorker: 0.7,
    preferredSettlementTypes: ['MiningOutpost'],
  },
  {
    id: 'proc:smelt_iron',
    name: 'Bloomery Iron Smelting',
    sector: 'mining',
    stage: 'processed',
    inputs: [
      { itemKey: 'iron_ore', qty: 2 },
      { itemKey: 'forge_coal', qty: 1 },
    ],
    outputs: [{ itemKey: 'iron_ingot', qty: 3 }],
    primaryOccupations: ['Blacksmith'],
    dailyCyclesPerWorker: 1.15,
    preferredSettlementTypes: ['MiningOutpost', 'BorderFort'],
  },
  {
    id: 'proc:smelt_silver',
    name: 'Crucible Silver Refining',
    sector: 'mining',
    stage: 'processed',
    inputs: [
      { itemKey: 'silver_ore', qty: 2 },
      { itemKey: 'forge_coal', qty: 1 },
    ],
    outputs: [{ itemKey: 'silver_ingot', qty: 2 }],
    primaryOccupations: ['Jeweler'],
    dailyCyclesPerWorker: 0.75,
  },
  {
    id: 'proc:smelt_mithril',
    name: 'High-Kiln Mithril Refining',
    sector: 'mining',
    stage: 'processed',
    inputs: [
      { itemKey: 'mithril_ore', qty: 2 },
      { itemKey: 'forge_coal', qty: 2 },
    ],
    outputs: [{ itemKey: 'mithril_ingot', qty: 2 }],
    primaryOccupations: ['Armorsmith'],
    dailyCyclesPerWorker: 0.65,
    preferredSettlementTypes: ['MiningOutpost'],
  },
  {
    id: 'proc:smoke_fish',
    name: 'Alder Smokehouse Curing',
    sector: 'fishing',
    stage: 'processed',
    inputs: [
      { itemKey: 'raw_fish', qty: 2 },
      { itemKey: 'timber_log', qty: 1 },
    ],
    outputs: [{ itemKey: 'smoked_fish', qty: 3 }],
    primaryOccupations: ['Fisher'],
    dailyCyclesPerWorker: 1.0,
    preferredSettlementTypes: ['FishingHamlet', 'PortCity'],
  },
  {
    id: 'proc:distill_ink',
    name: 'Starlight Arcane Ink Distillation',
    sector: 'magic',
    stage: 'processed',
    inputs: [
      { itemKey: 'silverleaf_herb', qty: 1 },
      { itemKey: 'mana_crystal', qty: 1 },
    ],
    outputs: [{ itemKey: 'arcane_ink', qty: 2 }],
    primaryOccupations: ['Alchemist', 'Enchanter'],
    dailyCyclesPerWorker: 0.85,
    preferredSettlementTypes: ['MageEnclave', 'RoyalCapital'],
  },
  {
    id: 'proc:prepare_parchment',
    name: 'Scribe Vellum Parchment Curing',
    sector: 'magic',
    stage: 'processed',
    inputs: [
      { itemKey: 'raw_pelt', qty: 1 },
      { itemKey: 'timber_log', qty: 1 },
    ],
    outputs: [{ itemKey: 'spell_parchment', qty: 3 }],
    primaryOccupations: ['Scribe', 'Cartographer'],
    dailyCyclesPerWorker: 0.9,
    preferredSettlementTypes: ['MageEnclave', 'RoyalCapital'],
  },

  // ================= STAGE 3: FINISHED PRODUCTS =================
  {
    id: 'fin:bake_bread',
    name: 'Dawn Oven Hearth Baking',
    sector: 'agriculture',
    stage: 'finished',
    inputs: [
      { itemKey: 'milled_flour', qty: 2 },
      { itemKey: 'wildflower_honey', qty: 1 },
    ],
    outputs: [{ itemKey: 'hearth_bread', qty: 4 }],
    primaryOccupations: ['Baker'],
    dailyCyclesPerWorker: 1.35,
  },
  {
    id: 'fin:cook_stew',
    name: 'Tavern Cauldron Cooking',
    sector: 'agriculture',
    stage: 'finished',
    inputs: [
      { itemKey: 'wheat_grain', qty: 1 },
      { itemKey: 'farm_eggs', qty: 2 },
    ],
    outputs: [{ itemKey: 'hearty_stew', qty: 3 }],
    primaryOccupations: ['Innkeeper', 'Bartender'],
    dailyCyclesPerWorker: 1.2,
  },
  {
    id: 'fin:brew_cider',
    name: 'Orchard Cider & Ale Brewing',
    sector: 'agriculture',
    stage: 'finished',
    inputs: [
      { itemKey: 'orchard_apple', qty: 2 },
      { itemKey: 'wildflower_honey', qty: 1 },
    ],
    outputs: [{ itemKey: 'spiced_cider', qty: 3 }],
    primaryOccupations: ['Brewer', 'Bartender'],
    dailyCyclesPerWorker: 1.0,
  },
  {
    id: 'fin:stitch_garments',
    name: 'Tailor Garment Sewing',
    sector: 'livestock',
    stage: 'finished',
    inputs: [{ itemKey: 'woven_cloth', qty: 2 }],
    outputs: [{ itemKey: 'tailored_clothes', qty: 2 }],
    primaryOccupations: ['Tailor'],
    dailyCyclesPerWorker: 0.85,
  },
  {
    id: 'fin:craft_boots',
    name: 'Cobbler Road Boot Crafting',
    sector: 'livestock',
    stage: 'finished',
    inputs: [{ itemKey: 'tanned_leather', qty: 2 }],
    outputs: [{ itemKey: 'road_boots', qty: 2 }],
    primaryOccupations: ['Cobbler'],
    dailyCyclesPerWorker: 0.85,
  },
  {
    id: 'fin:craft_furniture',
    name: 'Heartwood Joinery & Furniture',
    sector: 'forestry',
    stage: 'finished',
    inputs: [{ itemKey: 'heartwood_plank', qty: 3 }],
    outputs: [{ itemKey: 'oak_furniture', qty: 2 }],
    primaryOccupations: ['Carpenter'],
    dailyCyclesPerWorker: 0.75,
  },
  {
    id: 'fin:repair_kit',
    name: 'Civic Building Repair Materials',
    sector: 'forestry',
    stage: 'finished',
    inputs: [
      { itemKey: 'heartwood_plank', qty: 2 },
      { itemKey: 'quarry_stone', qty: 1 },
    ],
    outputs: [{ itemKey: 'building_repair_kit', qty: 2 }],
    primaryOccupations: ['Carpenter', 'Stonemason'],
    dailyCyclesPerWorker: 0.85,
  },
  {
    id: 'fin:forge_farm_tools',
    name: 'Farm & Forestry Tool Forging',
    sector: 'mining',
    stage: 'finished',
    inputs: [
      { itemKey: 'iron_ingot', qty: 1 },
      { itemKey: 'heartwood_plank', qty: 1 },
    ],
    outputs: [{ itemKey: 'farm_tools', qty: 2 }],
    primaryOccupations: ['Blacksmith'],
    dailyCyclesPerWorker: 1.0,
  },
  {
    id: 'fin:forge_weapons',
    name: 'Tempered Steel Blade Forging',
    sector: 'mining',
    stage: 'finished',
    inputs: [
      { itemKey: 'iron_ingot', qty: 2 },
      { itemKey: 'forge_coal', qty: 1 },
    ],
    outputs: [{ itemKey: 'steel_weapon', qty: 2 }],
    primaryOccupations: ['Blacksmith'],
    dailyCyclesPerWorker: 0.75,
    preferredSettlementTypes: ['BorderFort', 'MiningOutpost'],
  },
  {
    id: 'fin:forge_armor',
    name: 'Chainmail & Plate Shaping',
    sector: 'mining',
    stage: 'finished',
    inputs: [
      { itemKey: 'iron_ingot', qty: 2 },
      { itemKey: 'tanned_leather', qty: 1 },
    ],
    outputs: [{ itemKey: 'plate_armor', qty: 1 }],
    primaryOccupations: ['Armorsmith'],
    dailyCyclesPerWorker: 0.8,
    preferredSettlementTypes: ['BorderFort', 'MiningOutpost', 'RoyalCapital'],
  },
  {
    id: 'fin:craft_jewelry',
    name: 'Gem Cutting & Silver Setting',
    sector: 'mining',
    stage: 'finished',
    inputs: [
      { itemKey: 'silver_ingot', qty: 1 },
      { itemKey: 'rough_gem', qty: 1 },
    ],
    outputs: [{ itemKey: 'cut_jewelry', qty: 1 }],
    primaryOccupations: ['Jeweler'],
    dailyCyclesPerWorker: 0.7,
    preferredSettlementTypes: ['RoyalCapital', 'TradeTown', 'PortCity'],
  },
  {
    id: 'fin:cook_seafood',
    name: 'Harbor Seafood Platter Cooking',
    sector: 'fishing',
    stage: 'finished',
    inputs: [
      { itemKey: 'raw_fish', qty: 2 },
      { itemKey: 'farm_eggs', qty: 1 },
    ],
    outputs: [{ itemKey: 'seafood_feast', qty: 2 }],
    primaryOccupations: ['Innkeeper'],
    dailyCyclesPerWorker: 0.8,
    preferredSettlementTypes: ['PortCity', 'FishingHamlet'],
  },
  {
    id: 'fin:brew_health_potion',
    name: 'Vitality Potion Brewing',
    sector: 'magic',
    stage: 'finished',
    inputs: [
      { itemKey: 'silverleaf_herb', qty: 1 },
      { itemKey: 'wildflower_honey', qty: 1 },
    ],
    outputs: [{ itemKey: 'health_potion', qty: 2 }],
    primaryOccupations: ['Alchemist', 'Apothecary', 'Healer'],
    dailyCyclesPerWorker: 0.95,
  },
  {
    id: 'fin:brew_mana_potion',
    name: 'Mana Elixir Distillation',
    sector: 'magic',
    stage: 'finished',
    inputs: [
      { itemKey: 'mana_crystal', qty: 1 },
      { itemKey: 'silverleaf_herb', qty: 1 },
    ],
    outputs: [{ itemKey: 'mana_potion', qty: 2 }],
    primaryOccupations: ['Alchemist'],
    dailyCyclesPerWorker: 0.8,
    preferredSettlementTypes: ['MageEnclave', 'RoyalCapital'],
  },
  {
    id: 'fin:brew_energy_tonic',
    name: 'Stamina Tonic Compounding',
    sector: 'magic',
    stage: 'finished',
    inputs: [
      { itemKey: 'silverleaf_herb', qty: 1 },
      { itemKey: 'orchard_apple', qty: 1 },
    ],
    outputs: [{ itemKey: 'energy_tonic', qty: 2 }],
    primaryOccupations: ['Alchemist', 'Apothecary'],
    dailyCyclesPerWorker: 0.85,
  },
  {
    id: 'fin:inscribe_scroll',
    name: 'Grimoire & Spell Scroll Inscription',
    sector: 'magic',
    stage: 'finished',
    inputs: [
      { itemKey: 'arcane_ink', qty: 1 },
      { itemKey: 'spell_parchment', qty: 1 },
    ],
    outputs: [{ itemKey: 'spell_scroll', qty: 2 }],
    primaryOccupations: ['TowerMage', 'Enchanter', 'Scribe'],
    dailyCyclesPerWorker: 0.75,
    preferredSettlementTypes: ['MageEnclave', 'RoyalCapital'],
  },
  {
    id: 'fin:weave_royal_silk',
    name: 'Gilded Tapestry Silk Weaving',
    sector: 'luxury',
    stage: 'finished',
    inputs: [
      { itemKey: 'woven_cloth', qty: 2 },
      { itemKey: 'silver_ingot', qty: 1 },
    ],
    outputs: [{ itemKey: 'royal_silk', qty: 1 }],
    primaryOccupations: ['Tailor'],
    dailyCyclesPerWorker: 0.45,
    preferredSettlementTypes: ['RoyalCapital', 'PortCity'],
  },
  {
    id: 'fin:import_spices',
    name: 'Maritime Spice Packaging',
    sector: 'luxury',
    stage: 'finished',
    inputs: [],
    outputs: [{ itemKey: 'exotic_spices', qty: 2 }],
    primaryOccupations: ['Grocer'],
    dailyCyclesPerWorker: 0.65,
    preferredSettlementTypes: ['PortCity', 'TradeTown'],
    preferredBiomes: ['silver_coast'],
  },
  {
    id: 'fin:craft_contraband',
    name: 'Shadow Broker Contraband Assembly',
    sector: 'luxury',
    stage: 'finished',
    inputs: [
      { itemKey: 'iron_ingot', qty: 1 },
      { itemKey: 'tanned_leather', qty: 1 },
    ],
    outputs: [{ itemKey: 'shadow_contraband', qty: 1 }],
    primaryOccupations: ['BlackMarketBroker'],
    dailyCyclesPerWorker: 0.7,
    preferredSettlementTypes: ['PortCity', 'TradeTown', 'RoyalCapital', 'FishingHamlet'],
  },
];

export const RECIPE_BY_ID: ReadonlyMap<string, ProductionRecipe> = new Map(
  PRODUCTION_RECIPES.map((r) => [r.id, r])
);

const STAGE_ORDER: readonly Exclude<ProductionStage, 'market' | 'consumer'>[] = [
  'raw',
  'processed',
  'finished',
];

const SEASON_SPOILAGE_MULTIPLIER: Readonly<Record<Season, number>> = {
  Spring: 1.0,
  Summer: 1.25,
  Autumn: 0.95,
  Winter: 0.65,
};

/**
 * Deterministically rolls item quality tier based on artisan mastery [0..1] and SeededRNG.
 */
export function rollItemQuality(artisanSkill01: number, rng: SeededRNG): ItemQuality {
  const skill = Math.max(0, Math.min(1, artisanSkill01));
  const roll = rng.nextFloat();
  const masterworkChance = 0.02 + skill * 0.08;
  const goldChance = 0.08 + skill * 0.16;
  const silverChance = 0.22 + skill * 0.24;

  if (roll < masterworkChance) return 'Masterwork';
  if (roll < masterworkChance + goldChance) return 'Gold';
  if (roll < masterworkChance + goldChance + silverChance) return 'Silver';
  return 'Normal';
}

/**
 * Calculates daily spoiled units for an item stock given the season.
 * Durable items (`isPerishable === false`) always spoil 0 units.
 */
export function computeDailySpoilageUnits(
  item: ItemDefinition,
  currentStock: number,
  season: Season
): number {
  if (!item.isPerishable || item.dailySpoilageRate <= 0 || currentStock <= 1) {
    return 0;
  }
  const effectiveRate = Math.min(
    0.45,
    item.dailySpoilageRate * SEASON_SPOILAGE_MULTIPLIER[season]
  );
  const rawLoss = currentStock * effectiveRate;
  return Math.max(0, Math.min(Math.floor(currentStock), Math.floor(rawLoss)));
}

export function getRecipesBySector(sector: ItemSector): readonly ProductionRecipe[] {
  return PRODUCTION_RECIPES.filter((r) => r.sector === sector);
}

export function getRecipesForOccupation(occupationId: OccupationId): readonly ProductionRecipe[] {
  const profile = OCCUPATION_ECONOMIC_PROFILES[occupationId];
  const results: ProductionRecipe[] = [];
  for (const recipeId of profile.producesRecipeIds) {
    const recipe = RECIPE_BY_ID.get(recipeId);
    if (recipe !== undefined) {
      results.push(recipe);
    }
  }
  return results;
}

export interface SectorChainOverview {
  readonly sector: ItemSector;
  readonly rawItems: readonly ItemDefinition[];
  readonly processedItems: readonly ItemDefinition[];
  readonly finishedItems: readonly ItemDefinition[];
  readonly recipes: readonly ProductionRecipe[];
}

export function getSectorChainOverview(sector: ItemSector): SectorChainOverview {
  const sectorItems = ITEM_DEFINITIONS.filter((i) => i.sector === sector);
  return {
    sector,
    rawItems: sectorItems.filter((i) => i.stage === 'raw'),
    processedItems: sectorItems.filter((i) => i.stage === 'processed'),
    finishedItems: sectorItems.filter((i) => i.stage === 'finished'),
    recipes: getRecipesBySector(sector),
  };
}

/**
 * Executes all 5 stages of a settlement's daily economy cycle in strict order:
 * 1. Raw Extraction -> 2. Processing -> 3. Finished Crafting -> 4. Market Supply -> 5. Consumer Consumption.
 */
export function executeSettlementProductionCycle(params: {
  readonly settlementType: SettlementType;
  readonly biome: BiomeType;
  readonly season: Season;
  readonly occupationCounts: Readonly<Partial<Record<OccupationId, number>>>;
  readonly ledger: StockLedgerPort;
  readonly rng: SeededRNG;
}): SettlementProductionReport {
  const { settlementType, biome, season, occupationCounts, ledger, rng } = params;
  const producedByItem: Record<string, number> = {};
  const consumedByItem: Record<string, number> = {};
  const bottlenecks: ProductionBottleneck[] = [];
  const qualityCounts: Record<ItemQuality, number> = {
    Normal: 0,
    Silver: 0,
    Gold: 0,
    Masterwork: 0,
  };

  let rawUnitsProduced = 0;
  let processedUnitsProduced = 0;
  let finishedUnitsProduced = 0;
  let activeRecipesRun = 0;

  // Tool availability bonus: having farm_tools in local stock boosts raw/forestry yields
  const hasToolBonus = ledger.getStock('farm_tools') >= 3 ? 1.12 : 0.92;
  const settlementProfile = SETTLEMENT_ECONOMY_PROFILES[settlementType];
  const specialtySet = new Set(settlementProfile.specialtyItemKeys);

  // Stages 1 -> 2 -> 3 in topological production order
  for (const stage of STAGE_ORDER) {
    for (const recipe of PRODUCTION_RECIPES) {
      if (recipe.stage !== stage) continue;

      let workerCount = 0;
      for (const occId of recipe.primaryOccupations) {
        workerCount += occupationCounts[occId] ?? 0;
      }

      // Skip port-only maritime spice import in non-port / non-trade settlements
      if (
        recipe.id === 'fin:import_spices' &&
        settlementType !== 'PortCity' &&
        settlementType !== 'TradeTown'
      ) {
        continue;
      }

      if (workerCount <= 0) continue;

      let multiplier = 1.0;
      if (
        recipe.preferredSettlementTypes !== undefined &&
        recipe.preferredSettlementTypes.includes(settlementType)
      ) {
        multiplier *= 1.35;
      }
      if (recipe.preferredBiomes !== undefined && recipe.preferredBiomes.includes(biome)) {
        multiplier *= 1.2;
      }
      const seasonMult = recipe.seasonalMultipliers?.[season] ?? 1.0;
      multiplier *= seasonMult;
      if (stage === 'raw') {
        multiplier *= hasToolBonus;
      }

      const desiredCycles = Math.max(
        1,
        Math.round(workerCount * recipe.dailyCyclesPerWorker * multiplier)
      );

      // Register input demand regardless of fulfillment so prices reflect workshop demand
      let maxAffordableCycles = desiredCycles;
      let limitingIngredient: RecipeIngredient | null = null;

      for (const ing of recipe.inputs) {
        const wanted = ing.qty * desiredCycles;
        ledger.recordDemand(ing.itemKey, wanted);
        const available = ledger.getStock(ing.itemKey);
        const cyclesSupported = Math.floor(available / ing.qty);
        if (cyclesSupported < maxAffordableCycles) {
          maxAffordableCycles = cyclesSupported;
          limitingIngredient = ing;
        }
      }

      if (maxAffordableCycles <= 0) {
        if (limitingIngredient !== null) {
          const itemDef = ITEM_BY_KEY.get(limitingIngredient.itemKey);
          bottlenecks.push({
            recipeId: recipe.id,
            recipeName: recipe.name,
            missingItemKey: limitingIngredient.itemKey,
            missingItemName: itemDef?.name ?? limitingIngredient.itemKey,
            stage,
          });
        }
        continue;
      }

      // Consume inputs for executed cycles
      for (const ing of recipe.inputs) {
        const used = ledger.consumeStock(ing.itemKey, ing.qty * maxAffordableCycles);
        consumedByItem[ing.itemKey] = (consumedByItem[ing.itemKey] ?? 0) + used;
      }

      // Produce outputs with quality roll and deliver into Stage 4 (Market)
      activeRecipesRun += 1;
      for (const out of recipe.outputs) {
        const producedQty = out.qty * maxAffordableCycles;
        if (producedQty <= 0) continue;

        const skillBonus =
          (specialtySet.has(out.itemKey) ? 0.35 : 0.15) +
          (stage === 'finished' ? 0.15 : stage === 'processed' ? 0.08 : 0);
        const quality = rollItemQuality(skillBonus, rng);

        ledger.addStock(out.itemKey, producedQty, quality);
        ledger.recordSupply(out.itemKey, producedQty);

        producedByItem[out.itemKey] = (producedByItem[out.itemKey] ?? 0) + producedQty;
        qualityCounts[quality] += producedQty;

        if (stage === 'raw') rawUnitsProduced += producedQty;
        else if (stage === 'processed') processedUnitsProduced += producedQty;
        else finishedUnitsProduced += producedQty;
      }
    }
  }

  // Stage 5: Consumer Demand across all active occupations in this settlement
  let consumerUnitsConsumed = 0;
  let consumerUnitsUnmet = 0;
  const highDemandSet = new Set(settlementProfile.highDemandItemKeys);

  // Aggregate fractional daily demand per item before rounding cleanly
  const aggregatedConsumerDemand = new Map<string, number>();
  let totalWorkers = 0;
  for (const [occKey, rawCount] of Object.entries(occupationCounts)) {
    const count = rawCount ?? 0;
    if (count <= 0) continue;
    totalWorkers += count;
    const profile = OCCUPATION_ECONOMIC_PROFILES[occKey as OccupationId];
    for (const need of profile.dailyConsumerItems) {
      const demandMult = highDemandSet.has(need.itemKey) ? 1.35 : 1.0;
      const winterFuelBoost =
        season === 'Winter' && need.itemKey === 'forge_coal' ? 1.45 : 1.0;
      const prev = aggregatedConsumerDemand.get(need.itemKey) ?? 0;
      aggregatedConsumerDemand.set(
        need.itemKey,
        prev + need.qty * count * demandMult * winterFuelBoost
      );
    }
  }

  // Baseline household staple demand scaled by settlement population
  if (totalWorkers > 0) {
    const addBase = (key: string, amount: number) => {
      aggregatedConsumerDemand.set(key, (aggregatedConsumerDemand.get(key) ?? 0) + amount);
    };
    addBase('hearth_bread', totalWorkers * 0.18);
    addBase('aged_cheese', totalWorkers * 0.08);
    if (season === 'Winter') {
      addBase('forge_coal', totalWorkers * 0.12);
      addBase('tailored_clothes', totalWorkers * 0.04);
    }
  }

  for (const [itemKey, rawDemand] of aggregatedConsumerDemand.entries()) {
    const desiredQty = Math.max(0, Math.round(rawDemand));
    if (desiredQty <= 0) continue;
    ledger.recordDemand(itemKey, desiredQty);
    const bought = ledger.consumeStock(itemKey, desiredQty);
    consumedByItem[itemKey] = (consumedByItem[itemKey] ?? 0) + bought;
    consumerUnitsConsumed += bought;
    consumerUnitsUnmet += Math.max(0, desiredQty - bought);
  }

  const marketUnitsSupplied =
    rawUnitsProduced + processedUnitsProduced + finishedUnitsProduced;

  return {
    stages: {
      rawUnitsProduced,
      processedUnitsProduced,
      finishedUnitsProduced,
      marketUnitsSupplied,
      consumerUnitsConsumed,
      consumerUnitsUnmet,
      qualityBreakdown: qualityCounts,
    },
    producedByItem,
    consumedByItem,
    bottlenecks,
    activeRecipesRun,
  };
}
