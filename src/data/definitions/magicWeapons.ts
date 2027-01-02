import { SpellSubElement } from '@/data/definitions/spells';

export const MAGIC_WEAPON_TYPES = [
  'Sword',
  'Greatsword',
  'DualDaggers',
  'Spear',
  'BattleAxe',
  'RunicHammer',
  'MagicBow',
  'Staff',
  'Wand',
  'Spellblade',
] as const;

export type MagicWeaponType = (typeof MAGIC_WEAPON_TYPES)[number];

export const WEAPON_RARITIES = [
  'Common',
  'Uncommon',
  'Rare',
  'Epic',
  'Legendary',
  'MythicRelic',
] as const;

export type WeaponRarity = (typeof WEAPON_RARITIES)[number];

export const WEAPON_STATUS_BONUSES = [
  'Burn',
  'Freeze',
  'Shock',
  'Poison',
  'Lifesteal',
  'ArmorPierce',
] as const;

export type WeaponStatusBonus = (typeof WEAPON_STATUS_BONUSES)[number];

export interface WeaponRarityMeta {
  readonly rarity: WeaponRarity;
  readonly displayName: string;
  readonly colorHex: string;
  readonly statMultiplier: number;
  readonly defaultMaxSockets: number;
  readonly maxEnhanceLevel: number;
}

export const WEAPON_RARITY_METADATA: Readonly<Record<WeaponRarity, WeaponRarityMeta>> = {
  Common: {
    rarity: 'Common',
    displayName: 'Common',
    colorHex: '#cbd5e1',
    statMultiplier: 1.0,
    defaultMaxSockets: 1,
    maxEnhanceLevel: 5,
  },
  Uncommon: {
    rarity: 'Uncommon',
    displayName: 'Uncommon',
    colorHex: '#4ade80',
    statMultiplier: 1.25,
    defaultMaxSockets: 1,
    maxEnhanceLevel: 6,
  },
  Rare: {
    rarity: 'Rare',
    displayName: 'Rare',
    colorHex: '#38bdf8',
    statMultiplier: 1.55,
    defaultMaxSockets: 2,
    maxEnhanceLevel: 7,
  },
  Epic: {
    rarity: 'Epic',
    displayName: 'Epic',
    colorHex: '#c084fc',
    statMultiplier: 1.95,
    defaultMaxSockets: 3,
    maxEnhanceLevel: 8,
  },
  Legendary: {
    rarity: 'Legendary',
    displayName: 'Legendary',
    colorHex: '#fbbf24',
    statMultiplier: 2.45,
    defaultMaxSockets: 3,
    maxEnhanceLevel: 10,
  },
  MythicRelic: {
    rarity: 'MythicRelic',
    displayName: 'Mythic Relic',
    colorHex: '#fb7185',
    statMultiplier: 3.1,
    defaultMaxSockets: 4,
    maxEnhanceLevel: 10,
  },
};

export interface WeaponArtDefinition {
  readonly id: string;
  readonly name: string;
  readonly manaCost: number;
  readonly energyCost: number;
  readonly cooldownSec: number;
  readonly damageMultiplier: number;
  readonly rangeTiles: number;
  readonly element: SpellSubElement;
  readonly statusEffect?: WeaponStatusBonus;
  readonly vfxColor: string;
  readonly description: string;
}

export interface RuneDefinition {
  readonly id: string;
  readonly name: string;
  readonly element: SpellSubElement;
  readonly rarity: WeaponRarity;
  readonly bonusAttack: number;
  readonly bonusMagicPower: number;
  readonly bonusCritChancePct: number;
  readonly bonusElementalDamage: number;
  readonly grantedStatus?: WeaponStatusBonus;
  readonly statusChancePct: number;
  readonly priceGold: number;
  readonly description: string;
}

export interface MagicWeaponDefinition {
  readonly key: string;
  readonly name: string;
  readonly weaponType: MagicWeaponType;
  readonly rarity: WeaponRarity;
  readonly baseAttack: number;
  readonly baseMagicPower: number;
  readonly critChancePct: number;
  readonly attackSpeed: number; // swings/casts per second
  readonly maxDurability: number;
  readonly maxRuneSockets: number;
  readonly innateElement: SpellSubElement;
  readonly innateStatus?: WeaponStatusBonus;
  readonly innateStatusChancePct: number;
  readonly weaponArt: WeaponArtDefinition;
  readonly priceGold: number;
  readonly craftCrystalCost: number;
  readonly originSource: 'shop' | 'enchanter' | 'master_lineage' | 'dungeon_vault';
  readonly description: string;
}

export const RUNE_DEFINITIONS: readonly RuneDefinition[] = [
  {
    id: 'rune:ember_sigil',
    name: 'Rune of Searing Embers',
    element: 'Fire',
    rarity: 'Uncommon',
    bonusAttack: 5,
    bonusMagicPower: 8,
    bonusCritChancePct: 2,
    bonusElementalDamage: 12,
    grantedStatus: 'Burn',
    statusChancePct: 22,
    priceGold: 95,
    description: 'Inscribes flickering hearth-fire onto steel, inflicting Burn on strikes.',
  },
  {
    id: 'rune:glacial_edge',
    name: 'Rune of Glacial Edge',
    element: 'WaterIce',
    rarity: 'Uncommon',
    bonusAttack: 4,
    bonusMagicPower: 9,
    bonusCritChancePct: 3,
    bonusElementalDamage: 11,
    grantedStatus: 'Freeze',
    statusChancePct: 20,
    priceGold: 100,
    description: 'Coats the weapon with rime crystals that chill and Freeze foes.',
  },
  {
    id: 'rune:storm_conduit',
    name: 'Rune of Storm Conduit',
    element: 'WindLightning',
    rarity: 'Rare',
    bonusAttack: 7,
    bonusMagicPower: 12,
    bonusCritChancePct: 6,
    bonusElementalDamage: 16,
    grantedStatus: 'Shock',
    statusChancePct: 26,
    priceGold: 165,
    description: 'Crackles with high-altitude static, unleashing Shock procs and sharper crits.',
  },
  {
    id: 'rune:marsh_venom',
    name: 'Rune of Briar Venom',
    element: 'Nature',
    rarity: 'Uncommon',
    bonusAttack: 6,
    bonusMagicPower: 6,
    bonusCritChancePct: 4,
    bonusElementalDamage: 10,
    grantedStatus: 'Poison',
    statusChancePct: 28,
    priceGold: 90,
    description: 'Infuses a deep emerald toxin into weapon grooves that steadily saps foes.',
  },
  {
    id: 'rune:crimson_siphon',
    name: 'Rune of Crimson Siphon',
    element: 'Shadow',
    rarity: 'Epic',
    bonusAttack: 10,
    bonusMagicPower: 14,
    bonusCritChancePct: 5,
    bonusElementalDamage: 18,
    grantedStatus: 'Lifesteal',
    statusChancePct: 32,
    priceGold: 280,
    description: 'Etched in twilight silver; grants Lifesteal to restore vitality on hit.',
  },
  {
    id: 'rune:sundering_anvil',
    name: 'Rune of the Sundering Anvil',
    element: 'Earth',
    rarity: 'Rare',
    bonusAttack: 14,
    bonusMagicPower: 4,
    bonusCritChancePct: 4,
    bonusElementalDamage: 12,
    grantedStatus: 'ArmorPierce',
    statusChancePct: 35,
    priceGold: 180,
    description: 'Dwarven forge-rune granting heavy ArmorPierce through shields and stone hide.',
  },
  {
    id: 'rune:aether_prism',
    name: 'Rune of the Aether Prism',
    element: 'Arcane',
    rarity: 'Rare',
    bonusAttack: 4,
    bonusMagicPower: 18,
    bonusCritChancePct: 5,
    bonusElementalDamage: 15,
    statusChancePct: 0,
    priceGold: 175,
    description: 'Focuses raw ley-energy to amplify Spell Power and Weapon Art potency.',
  },
  {
    id: 'rune:dawnstar_seal',
    name: 'Rune of the Dawnstar',
    element: 'Light',
    rarity: 'Epic',
    bonusAttack: 9,
    bonusMagicPower: 17,
    bonusCritChancePct: 6,
    bonusElementalDamage: 20,
    grantedStatus: 'Burn',
    statusChancePct: 24,
    priceGold: 290,
    description: 'Radiates consecrated light that sears dark creatures and elevates Arcane strikes.',
  },
  {
    id: 'rune:spatial_rift',
    name: 'Rune of the Spatial Seam',
    element: 'Spatial',
    rarity: 'Epic',
    bonusAttack: 11,
    bonusMagicPower: 15,
    bonusCritChancePct: 9,
    bonusElementalDamage: 17,
    grantedStatus: 'ArmorPierce',
    statusChancePct: 30,
    priceGold: 310,
    description: 'Bends weapon edges across space, boosting critical precision and ArmorPierce.',
  },
  {
    id: 'rune:archon_sovereign',
    name: 'Archon Sovereign Relic Rune',
    element: 'Ancient',
    rarity: 'MythicRelic',
    bonusAttack: 20,
    bonusMagicPower: 28,
    bonusCritChancePct: 12,
    bonusElementalDamage: 32,
    grantedStatus: 'Lifesteal',
    statusChancePct: 40,
    priceGold: 620,
    description: 'Ancient First-Era keystone pulsing with balanced Lifesteal and primordial arcane might.',
  },
];

export const RUNE_BY_ID: ReadonlyMap<string, RuneDefinition> = new Map(
  RUNE_DEFINITIONS.map((r) => [r.id, r])
);

/**
 * Complete Magic Weapon Catalog spanning ALL 10 Weapon Types & ALL 6 Rarity Tiers
 * (Common, Uncommon, Rare, Epic, Legendary, MythicRelic) with real Weapon Arts and Rune Sockets.
 */
export const MAGIC_WEAPON_DEFINITIONS: readonly MagicWeaponDefinition[] = [
  // 1. SWORD (Common -> Legendary)
  {
    key: 'hearthsteel_sword',
    name: 'Hearthsteel Runed Sword',
    weaponType: 'Sword',
    rarity: 'Common',
    baseAttack: 18,
    baseMagicPower: 8,
    critChancePct: 8,
    attackSpeed: 1.3,
    maxDurability: 100,
    maxRuneSockets: 1,
    innateElement: 'Arcane',
    innateStatusChancePct: 0,
    weaponArt: {
      id: 'art:crescent_arc',
      name: 'Crescent Aether Slash',
      manaCost: 12,
      energyCost: 8,
      cooldownSec: 4.5,
      damageMultiplier: 1.75,
      rangeTiles: 4,
      element: 'Arcane',
      vfxColor: '#a78bfa',
      description: 'Projects a swift silver-violet sword wave across four tiles.',
    },
    priceGold: 110,
    craftCrystalCost: 1,
    originSource: 'shop',
    description: 'Balanced village-forged sword etched with a single beginner rune socket.',
  },
  {
    key: 'sunfire_longsword',
    name: 'Sunfire Covenant Blade',
    weaponType: 'Sword',
    rarity: 'Legendary',
    baseAttack: 58,
    baseMagicPower: 42,
    critChancePct: 16,
    attackSpeed: 1.4,
    maxDurability: 180,
    maxRuneSockets: 3,
    innateElement: 'Light',
    innateStatus: 'Burn',
    innateStatusChancePct: 32,
    weaponArt: {
      id: 'art:solstice_cleave',
      name: 'Solstice Radiance Cleave',
      manaCost: 28,
      energyCost: 14,
      cooldownSec: 7.0,
      damageMultiplier: 2.65,
      rangeTiles: 6,
      element: 'Light',
      statusEffect: 'Burn',
      vfxColor: '#fbbf24',
      description: 'Unleashes a wide arc of burning noonlight that sears undead and heavy plate.',
    },
    priceGold: 820,
    craftCrystalCost: 5,
    originSource: 'master_lineage',
    description: 'Forged by royal swordmasters in dawn-tempered steel with three deep rune channels.',
  },

  // 2. GREATSWORD (Uncommon -> MythicRelic)
  {
    key: 'basalt_greatsword',
    name: 'Basalt Breaker Greatsword',
    weaponType: 'Greatsword',
    rarity: 'Uncommon',
    baseAttack: 30,
    baseMagicPower: 10,
    critChancePct: 9,
    attackSpeed: 0.85,
    maxDurability: 120,
    maxRuneSockets: 1,
    innateElement: 'Earth',
    innateStatus: 'ArmorPierce',
    innateStatusChancePct: 22,
    weaponArt: {
      id: 'art:stone_rend',
      name: 'Tectonic Cleave',
      manaCost: 16,
      energyCost: 12,
      cooldownSec: 6.0,
      damageMultiplier: 2.1,
      rangeTiles: 3.5,
      element: 'Earth',
      statusEffect: 'ArmorPierce',
      vfxColor: '#d97706',
      description: 'Slams the heavy blade down to crack shields and send a stone tremor ahead.',
    },
    priceGold: 185,
    craftCrystalCost: 1,
    originSource: 'shop',
    description: 'Heavy mountain-iron greatsword built to shatter rocky hides and armored guards.',
  },
  {
    key: 'ashen_sovereign_greatsword',
    name: 'Cinderfall, Relic of the First Flame',
    weaponType: 'Greatsword',
    rarity: 'MythicRelic',
    baseAttack: 86,
    baseMagicPower: 58,
    critChancePct: 18,
    attackSpeed: 0.95,
    maxDurability: 240,
    maxRuneSockets: 4,
    innateElement: 'Fire',
    innateStatus: 'Burn',
    innateStatusChancePct: 45,
    weaponArt: {
      id: 'art:pyre_cataclysm',
      name: 'Sovereign Flame Sundering',
      manaCost: 38,
      energyCost: 16,
      cooldownSec: 9.0,
      damageMultiplier: 3.2,
      rangeTiles: 7,
      element: 'Fire',
      statusEffect: 'Burn',
      vfxColor: '#f43f5e',
      description: 'Splits the battlefield with a towering wave of mythic dragonfire.',
    },
    priceGold: 1450,
    craftCrystalCost: 8,
    originSource: 'dungeon_vault',
    description: 'An ancient volcano-forged Mythic Relic greatsword housing four primal rune sockets.',
  },

  // 3. DUAL DAGGERS (Rare -> Epic)
  {
    key: 'nightfang_daggers',
    name: 'Nightfang Twin Daggers',
    weaponType: 'DualDaggers',
    rarity: 'Rare',
    baseAttack: 34,
    baseMagicPower: 22,
    critChancePct: 22,
    attackSpeed: 1.95,
    maxDurability: 115,
    maxRuneSockets: 2,
    innateElement: 'Shadow',
    innateStatus: 'Poison',
    innateStatusChancePct: 30,
    weaponArt: {
      id: 'art:phantom_flurry',
      name: 'Phantom Shadow Flurry',
      manaCost: 18,
      energyCost: 10,
      cooldownSec: 5.0,
      damageMultiplier: 2.2,
      rangeTiles: 3.5,
      element: 'Shadow',
      statusEffect: 'Poison',
      vfxColor: '#a855f7',
      description: 'Dashes in a rapid twin-blade blur that inflicts venom and high critical pressure.',
    },
    priceGold: 310,
    craftCrystalCost: 2,
    originSource: 'enchanter',
    description: 'Twin dusk-iron daggers balanced for rapid Poison combos and swift shadow dashes.',
  },
  {
    key: 'crimson_eclipse_daggers',
    name: 'Bloodmoon Twin Fangs',
    weaponType: 'DualDaggers',
    rarity: 'Epic',
    baseAttack: 48,
    baseMagicPower: 34,
    critChancePct: 27,
    attackSpeed: 2.05,
    maxDurability: 145,
    maxRuneSockets: 3,
    innateElement: 'Shadow',
    innateStatus: 'Lifesteal',
    innateStatusChancePct: 36,
    weaponArt: {
      id: 'art:crimson_waltz',
      name: 'Crimson Leech Waltz',
      manaCost: 24,
      energyCost: 12,
      cooldownSec: 6.5,
      damageMultiplier: 2.55,
      rangeTiles: 4.5,
      element: 'Shadow',
      statusEffect: 'Lifesteal',
      vfxColor: '#e11d48',
      description: 'Carves a scarlet cross-slash that siphons enemy health back to the wielder.',
    },
    priceGold: 520,
    craftCrystalCost: 3,
    originSource: 'dungeon_vault',
    description: 'Paired crimson daggers thirsting for battle; every rapid slash restores vitality.',
  },

  // 4. SPEAR (Uncommon -> Legendary)
  {
    key: 'stormpike_spear',
    name: 'Tempest Pike',
    weaponType: 'Spear',
    rarity: 'Rare',
    baseAttack: 38,
    baseMagicPower: 26,
    critChancePct: 14,
    attackSpeed: 1.25,
    maxDurability: 135,
    maxRuneSockets: 2,
    innateElement: 'WindLightning',
    innateStatus: 'Shock',
    innateStatusChancePct: 28,
    weaponArt: {
      id: 'art:lightning_lunge',
      name: 'Thunderbolt Lunge',
      manaCost: 20,
      energyCost: 10,
      cooldownSec: 5.5,
      damageMultiplier: 2.25,
      rangeTiles: 6,
      element: 'WindLightning',
      statusEffect: 'Shock',
      vfxColor: '#facc15',
      description: 'Vaults forward in a crackling line of lightning, piercing multiple enemies.',
    },
    priceGold: 325,
    craftCrystalCost: 2,
    originSource: 'shop',
    description: 'Long silver-ash spear tipped with stormglass that conducts arcing lightning.',
  },

  // 5. BATTLE AXE (Rare -> Epic)
  {
    key: 'frostpeak_battleaxe',
    name: 'Frostpeak Cleaver',
    weaponType: 'BattleAxe',
    rarity: 'Epic',
    baseAttack: 56,
    baseMagicPower: 24,
    critChancePct: 15,
    attackSpeed: 0.95,
    maxDurability: 160,
    maxRuneSockets: 3,
    innateElement: 'WaterIce',
    innateStatus: 'Freeze',
    innateStatusChancePct: 32,
    weaponArt: {
      id: 'art:glacial_whirlwind',
      name: 'Glacial Cyclone',
      manaCost: 24,
      energyCost: 14,
      cooldownSec: 6.5,
      damageMultiplier: 2.45,
      rangeTiles: 4,
      element: 'WaterIce',
      statusEffect: 'Freeze',
      vfxColor: '#38bdf8',
      description: 'Spins the frost-rimmed axe in a 360-degree vortex that freezes surrounding attackers.',
    },
    priceGold: 490,
    craftCrystalCost: 3,
    originSource: 'enchanter',
    description: 'Carved from glacial permafrost iron by northern smiths to freeze armor brittle.',
  },

  // 6. RUNIC HAMMER (Epic -> Legendary)
  {
    key: 'forgeheart_runic_hammer',
    name: 'Forgeheart Runic Warhammer',
    weaponType: 'RunicHammer',
    rarity: 'Legendary',
    baseAttack: 66,
    baseMagicPower: 40,
    critChancePct: 14,
    attackSpeed: 0.85,
    maxDurability: 210,
    maxRuneSockets: 3,
    innateElement: 'Earth',
    innateStatus: 'ArmorPierce',
    innateStatusChancePct: 42,
    weaponArt: {
      id: 'art:runic_anvil_drop',
      name: 'Runic Anvil Shatter',
      manaCost: 30,
      energyCost: 15,
      cooldownSec: 7.5,
      damageMultiplier: 2.8,
      rangeTiles: 5,
      element: 'Earth',
      statusEffect: 'ArmorPierce',
      vfxColor: '#f59e0b',
      description: 'Ignites dwarven head-runes and slams the ground, obliterating armor in a shockwave.',
    },
    priceGold: 790,
    craftCrystalCost: 5,
    originSource: 'master_lineage',
    description: 'A legendary dwarven warhammer pulsing with molten forge runes.',
  },

  // 7. MAGIC BOW (Rare -> Legendary)
  {
    key: 'sylvan_starbow',
    name: 'Sylvan Starlight Bow',
    weaponType: 'MagicBow',
    rarity: 'Epic',
    baseAttack: 46,
    baseMagicPower: 44,
    critChancePct: 24,
    attackSpeed: 1.35,
    maxDurability: 140,
    maxRuneSockets: 3,
    innateElement: 'Nature',
    innateStatus: 'Poison',
    innateStatusChancePct: 28,
    weaponArt: {
      id: 'art:starleaf_rain',
      name: 'Starleaf Arrow Rain',
      manaCost: 24,
      energyCost: 10,
      cooldownSec: 6.0,
      damageMultiplier: 2.4,
      rangeTiles: 10,
      element: 'Nature',
      statusEffect: 'Poison',
      vfxColor: '#22c55e',
      description: 'Draws a luminous emerald string to loose a volley of homing star-arrows.',
    },
    priceGold: 510,
    craftCrystalCost: 3,
    originSource: 'master_lineage',
    description: 'Shaped from living moon-yew that weaves mana directly into feathered arrows.',
  },

  // 8. STAFF (Uncommon -> MythicRelic)
  {
    key: 'apprentice_oak_staff',
    name: 'Ley-Carved Oak Staff',
    weaponType: 'Staff',
    rarity: 'Uncommon',
    baseAttack: 14,
    baseMagicPower: 32,
    critChancePct: 10,
    attackSpeed: 1.1,
    maxDurability: 115,
    maxRuneSockets: 1,
    innateElement: 'Arcane',
    innateStatusChancePct: 0,
    weaponArt: {
      id: 'art:ley_nova',
      name: 'Leyline Focus Burst',
      manaCost: 15,
      energyCost: 6,
      cooldownSec: 5.0,
      damageMultiplier: 2.0,
      rangeTiles: 7,
      element: 'Arcane',
      vfxColor: '#8b5cf6',
      description: 'Taps the crystal ferrule to release a rippling wave of pure arcane force.',
    },
    priceGold: 165,
    craftCrystalCost: 1,
    originSource: 'shop',
    description: 'Dependable travel staff crowned with a glowing Greenvale mana crystal.',
  },
  {
    key: 'archmage_astral_staff',
    name: 'Aurelia, Staff of the Seven Leys',
    weaponType: 'Staff',
    rarity: 'MythicRelic',
    baseAttack: 36,
    baseMagicPower: 110,
    critChancePct: 22,
    attackSpeed: 1.2,
    maxDurability: 220,
    maxRuneSockets: 4,
    innateElement: 'Ancient',
    innateStatus: 'Shock',
    innateStatusChancePct: 40,
    weaponArt: {
      id: 'art:astral_crown_beam',
      name: 'Seven-Ley Convergence Ray',
      manaCost: 42,
      energyCost: 12,
      cooldownSec: 9.5,
      damageMultiplier: 3.35,
      rangeTiles: 12,
      element: 'Ancient',
      statusEffect: 'Shock',
      vfxColor: '#e879f9',
      description: 'Aligns four mythic rune sockets into a dazzling starlight ray across twelve tiles.',
    },
    priceGold: 1550,
    craftCrystalCost: 8,
    originSource: 'dungeon_vault',
    description: 'Recovered from S-Rank astral vaults; amplifies every arcane discipline simultaneously.',
  },

  // 9. WAND (Common -> Rare)
  {
    key: 'silverleaf_wand',
    name: 'Silverleaf Channeling Wand',
    weaponType: 'Wand',
    rarity: 'Rare',
    baseAttack: 12,
    baseMagicPower: 44,
    critChancePct: 18,
    attackSpeed: 1.75,
    maxDurability: 110,
    maxRuneSockets: 2,
    innateElement: 'Light',
    innateStatus: 'Burn',
    innateStatusChancePct: 20,
    weaponArt: {
      id: 'art:spark_cascade',
      name: 'Prismatic Spark Cascade',
      manaCost: 14,
      energyCost: 5,
      cooldownSec: 3.8,
      damageMultiplier: 1.9,
      rangeTiles: 9,
      element: 'Light',
      statusEffect: 'Burn',
      vfxColor: '#fde047',
      description: 'Flicks three rapid starlight ribbons with minimal casting delay.',
    },
    priceGold: 275,
    craftCrystalCost: 2,
    originSource: 'enchanter',
    description: 'Feather-light wand prized by swift duelists and academy scholars.',
  },

  // 10. SPELLBLADE (Rare -> MythicRelic)
  {
    key: 'aether_spellblade',
    name: 'Astral Conduit Spellblade',
    weaponType: 'Spellblade',
    rarity: 'Epic',
    baseAttack: 48,
    baseMagicPower: 52,
    critChancePct: 19,
    attackSpeed: 1.5,
    maxDurability: 155,
    maxRuneSockets: 3,
    innateElement: 'Spatial',
    innateStatus: 'ArmorPierce',
    innateStatusChancePct: 30,
    weaponArt: {
      id: 'art:rift_flurry',
      name: 'Dimensional Spell-Slash',
      manaCost: 24,
      energyCost: 10,
      cooldownSec: 5.5,
      damageMultiplier: 2.55,
      rangeTiles: 6,
      element: 'Spatial',
      statusEffect: 'ArmorPierce',
      vfxColor: '#22d3ee',
      description: 'Weaves melee bladework and spatial rift magic into a piercing twin arc.',
    },
    priceGold: 560,
    craftCrystalCost: 4,
    originSource: 'master_lineage',
    description: 'Hybrid curved blade forged specifically to channel spells directly through steel.',
  },
];

export const MAGIC_WEAPON_BY_KEY: ReadonlyMap<string, MagicWeaponDefinition> = new Map(
  MAGIC_WEAPON_DEFINITIONS.map((w) => [w.key, w])
);
