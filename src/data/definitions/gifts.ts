import { OccupationCategory, OccupationId } from '@/data/definitions/occupations';
import { RaceId } from '@/data/definitions/races';

export interface GiftItemDefinition {
  readonly id: string;
  readonly name: string;
  readonly category:
    | 'farm'
    | 'culinary'
    | 'craft'
    | 'arcane'
    | 'wild'
    | 'luxury'
    | 'martial'
    | 'tavern'
    | 'unwanted';
  readonly valueGold: number;
}

export const GIFT_ITEM_CATALOG: readonly GiftItemDefinition[] = [
  // Farm & Hearth
  { id: 'item:wildflower_honey', name: 'Wildflower Honey', category: 'farm', valueGold: 24 },
  { id: 'item:heirloom_seeds', name: 'Heirloom Grain Seeds', category: 'farm', valueGold: 18 },
  { id: 'item:sun_apple', name: 'Sun-Ripened Orchard Apple', category: 'farm', valueGold: 14 },
  { id: 'item:wool_skein', name: 'Soft Highland Wool', category: 'farm', valueGold: 26 },
  { id: 'item:silver_herb', name: 'Silverleaf Herb Bundle', category: 'wild', valueGold: 22 },
  // Culinary & Tavern
  { id: 'item:honeyed_loaf', name: 'Warm Honeyed Loaf', category: 'culinary', valueGold: 16 },
  { id: 'item:spiced_cider', name: 'Spiced Autumn Cider', category: 'tavern', valueGold: 28 },
  { id: 'item:dwarven_stout', name: 'Oak-Aged Mountain Stout', category: 'tavern', valueGold: 32 },
  { id: 'item:elven_tea', name: 'Moonpetal Herbal Tea', category: 'culinary', valueGold: 30 },
  { id: 'item:smoked_trout', name: 'Alder-Smoked River Trout', category: 'culinary', valueGold: 22 },
  { id: 'item:berry_tart', name: 'Brambleberry Hearth Tart', category: 'culinary', valueGold: 20 },
  // Craft & Materials
  { id: 'item:mithril_ingot', name: 'Refined Mithril Ingot', category: 'craft', valueGold: 75 },
  { id: 'item:tempered_coal', name: 'High-Heat Forge Coal', category: 'craft', valueGold: 25 },
  { id: 'item:heartwood_plank', name: 'Seasoned Heartwood Plank', category: 'craft', valueGold: 28 },
  { id: 'item:fine_leather', name: 'Supple Bridle Leather', category: 'craft', valueGold: 30 },
  { id: 'item:cut_garnet', name: 'Faceted Flame Garnet', category: 'luxury', valueGold: 80 },
  { id: 'item:velvet_bolt', name: 'Dyed Velvet Cloth', category: 'luxury', valueGold: 52 },
  { id: 'item:brass_calipers', name: 'Masterwork Brass Calipers', category: 'craft', valueGold: 48 },
  // Arcane & Scholarship
  { id: 'item:mana_crystal', name: 'Resonant Mana Crystal', category: 'arcane', valueGold: 70 },
  { id: 'item:starlight_ink', name: 'Bottle of Starlight Ink', category: 'arcane', valueGold: 58 },
  { id: 'item:ancient_parchment', name: 'Illuminated Lore Scroll', category: 'arcane', valueGold: 62 },
  { id: 'item:alchemical_vial', name: 'Distilled Dew Essence', category: 'arcane', valueGold: 44 },
  { id: 'item:compass_astrolabe', name: 'Brass Star Astrolabe', category: 'arcane', valueGold: 68 },
  // Wild & Maritime
  { id: 'item:pearl_shell', name: 'Lustrous Tide Pearl', category: 'luxury', valueGold: 64 },
  { id: 'item:pine_resin', name: 'Fragrant Pine Resin', category: 'wild', valueGold: 18 },
  { id: 'item:wolf_pelt', name: 'Winter-Tanned Pelt', category: 'wild', valueGold: 42 },
  { id: 'item:sea_kelp_salt', name: 'Silver Coast Sea Salt', category: 'wild', valueGold: 20 },
  // Martial & Adventure
  { id: 'item:whetstone', name: 'Obsidian Blade Whetstone', category: 'martial', valueGold: 34 },
  { id: 'item:trail_rations', name: 'Spiced Traveler Jerky', category: 'martial', valueGold: 19 },
  { id: 'item:signal_flare', name: 'Alchemical Signal Flare', category: 'martial', valueGold: 38 },
  { id: 'item:lockpick_set', name: 'Shadow-Tempered Picks', category: 'martial', valueGold: 46 },
  // Luxury & Court
  { id: 'item:royal_silk', name: 'Gilded Tapestry Silk', category: 'luxury', valueGold: 95 },
  { id: 'item:silver_lute_strings', name: 'Silver-Spun Lute Strings', category: 'luxury', valueGold: 42 },
  { id: 'item:amber_brooch', name: 'Carved Amber Brooch', category: 'luxury', valueGold: 72 },
  // Generally Disliked / Unwanted
  { id: 'item:soggy_boot', name: 'Soggy River Boot', category: 'unwanted', valueGold: 1 },
  { id: 'item:rusty_scrap', name: 'Rusted Iron Scrap', category: 'unwanted', valueGold: 2 },
  { id: 'item:spoiled_turnip', name: 'Spoiled Swamp Turnip', category: 'unwanted', valueGold: 1 },
  { id: 'item:raw_slime_gel', name: 'Foul Cave Slime Gel', category: 'unwanted', valueGold: 4 },
  { id: 'item:moldy_parchment', name: 'Moldy Damp Parchment', category: 'unwanted', valueGold: 2 },
  { id: 'item:charred_crust', name: 'Burnt Hearth Crust', category: 'unwanted', valueGold: 1 },
];

export const RACE_LOVED_GIFTS: Record<RaceId, readonly string[]> = {
  Human: ['Wildflower Honey', 'Warm Honeyed Loaf', 'Spiced Autumn Cider'],
  Elf: ['Moonpetal Herbal Tea', 'Silverleaf Herb Bundle', 'Seasoned Heartwood Plank'],
  Dwarf: ['Refined Mithril Ingot', 'Oak-Aged Mountain Stout', 'Faceted Flame Garnet'],
  Beastfolk: ['Alder-Smoked River Trout', 'Spiced Traveler Jerky', 'Winter-Tanned Pelt'],
  Orc: ['Obsidian Blade Whetstone', 'High-Heat Forge Coal', 'Oak-Aged Mountain Stout'],
  AncientBloodline: ['Resonant Mana Crystal', 'Bottle of Starlight Ink', 'Illuminated Lore Scroll'],
};

export const RACE_DISLIKED_GIFTS: Record<RaceId, readonly string[]> = {
  Human: ['Soggy River Boot', 'Spoiled Swamp Turnip'],
  Elf: ['High-Heat Forge Coal', 'Rusted Iron Scrap'],
  Dwarf: ['Spoiled Swamp Turnip', 'Moonpetal Herbal Tea'],
  Beastfolk: ['Foul Cave Slime Gel', 'Burnt Hearth Crust'],
  Orc: ['Moldy Damp Parchment', 'Soggy River Boot'],
  AncientBloodline: ['Rusted Iron Scrap', 'Foul Cave Slime Gel'],
};

export const OCCUPATION_CATEGORY_GIFTS: Record<
  OccupationCategory,
  { readonly loved: readonly string[]; readonly liked: readonly string[] }
> = {
  agriculture_resource: {
    loved: ['Heirloom Grain Seeds', 'Wildflower Honey', 'Silverleaf Herb Bundle', 'Alder-Smoked River Trout'],
    liked: ['Sun-Ripened Orchard Apple', 'Soft Highland Wool', 'Fragrant Pine Resin', 'Warm Honeyed Loaf'],
  },
  craft_processing: {
    loved: ['Refined Mithril Ingot', 'Masterwork Brass Calipers', 'Seasoned Heartwood Plank', 'High-Heat Forge Coal'],
    liked: ['Supple Bridle Leather', 'Dyed Velvet Cloth', 'Warm Honeyed Loaf', 'Oak-Aged Mountain Stout'],
  },
  magic_scholarship: {
    loved: ['Resonant Mana Crystal', 'Bottle of Starlight Ink', 'Illuminated Lore Scroll', 'Brass Star Astrolabe'],
    liked: ['Distilled Dew Essence', 'Moonpetal Herbal Tea', 'Silverleaf Herb Bundle', 'Carved Amber Brooch'],
  },
  service_commerce: {
    loved: ['Spiced Autumn Cider', 'Gilded Tapestry Silk', 'Faceted Flame Garnet', 'Carved Amber Brooch'],
    liked: ['Wildflower Honey', 'Brambleberry Hearth Tart', 'Silver Coast Sea Salt', 'Lustrous Tide Pearl'],
  },
  adventure_military: {
    loved: ['Obsidian Blade Whetstone', 'Alchemical Signal Flare', 'Spiced Traveler Jerky', 'Refined Mithril Ingot'],
    liked: ['Oak-Aged Mountain Stout', 'Supple Bridle Leather', 'Winter-Tanned Pelt', 'Distilled Dew Essence'],
  },
  governance_fringe: {
    loved: ['Gilded Tapestry Silk', 'Carved Amber Brooch', 'Silver-Spun Lute Strings', 'Shadow-Tempered Picks'],
    liked: ['Spiced Autumn Cider', 'Illuminated Lore Scroll', 'Faceted Flame Garnet', 'Lustrous Tide Pearl'],
  },
};

export const OCCUPATION_SPECIFIC_LOVED_GIFT: Partial<Record<OccupationId, string>> = {
  Farmer: 'Heirloom Grain Seeds',
  Rancher: 'Soft Highland Wool',
  Lumberjack: 'Seasoned Heartwood Plank',
  CharcoalBurner: 'High-Heat Forge Coal',
  Fisher: 'Lustrous Tide Pearl',
  Herbalist: 'Silverleaf Herb Bundle',
  Miner: 'Refined Mithril Ingot',
  Hunter: 'Winter-Tanned Pelt',
  Blacksmith: 'Refined Mithril Ingot',
  Armorsmith: 'High-Heat Forge Coal',
  Carpenter: 'Seasoned Heartwood Plank',
  Stonemason: 'Masterwork Brass Calipers',
  Tailor: 'Dyed Velvet Cloth',
  Cobbler: 'Supple Bridle Leather',
  Baker: 'Wildflower Honey',
  Miller: 'Heirloom Grain Seeds',
  Brewer: 'Spiced Autumn Cider',
  Jeweler: 'Faceted Flame Garnet',
  TowerMage: 'Resonant Mana Crystal',
  Alchemist: 'Distilled Dew Essence',
  Enchanter: 'Bottle of Starlight Ink',
  Healer: 'Moonpetal Herbal Tea',
  Apothecary: 'Silverleaf Herb Bundle',
  Cartographer: 'Brass Star Astrolabe',
  Scribe: 'Bottle of Starlight Ink',
  Scholar: 'Illuminated Lore Scroll',
  Grocer: 'Sun-Ripened Orchard Apple',
  CaravanMerchant: 'Gilded Tapestry Silk',
  Innkeeper: 'Brambleberry Hearth Tart',
  Bartender: 'Oak-Aged Mountain Stout',
  Courier: 'Spiced Traveler Jerky',
  Banker: 'Faceted Flame Garnet',
  Stablemaster: 'Supple Bridle Leather',
  FreelanceAdventurer: 'Alchemical Signal Flare',
  GuildReceptionist: 'Bottle of Starlight Ink',
  TownGuard: 'Obsidian Blade Whetstone',
  RoadPatrol: 'Spiced Traveler Jerky',
  Knight: 'Obsidian Blade Whetstone',
  Scout: 'Brass Star Astrolabe',
  Royalty: 'Gilded Tapestry Silk',
  NobleLord: 'Carved Amber Brooch',
  VillageElder: 'Moonpetal Herbal Tea',
  TaxCollector: 'Faceted Flame Garnet',
  Gravedigger: 'Silverleaf Herb Bundle',
  TravelingBard: 'Silver-Spun Lute Strings',
  Bandit: 'Shadow-Tempered Picks',
  BlackMarketBroker: 'Shadow-Tempered Picks',
};

export const UNIVERSAL_DISLIKED_POOL: readonly string[] = [
  'Soggy River Boot',
  'Rusted Iron Scrap',
  'Spoiled Swamp Turnip',
  'Foul Cave Slime Gel',
  'Moldy Damp Parchment',
  'Burnt Hearth Crust',
];
