import { SpellId, createSpellId } from '@/core';

export const SPELL_BRANCH_IDS = [
  'Elemental',
  'Arcane',
  'Nature',
  'HealingLight',
  'ShadowCurse',
  'SpatialUtility',
  'AncientForbidden',
] as const;

export type SpellBranchId = (typeof SPELL_BRANCH_IDS)[number];

export const SPELL_SUB_ELEMENTS = [
  'Fire',
  'WaterIce',
  'WindLightning',
  'Earth',
  'Arcane',
  'Nature',
  'Light',
  'Shadow',
  'Spatial',
  'Ancient',
] as const;

export type SpellSubElement = (typeof SPELL_SUB_ELEMENTS)[number];

export type SpellTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type SpellTierLabel =
  | 'Novice'
  | 'Apprentice'
  | 'Adept'
  | 'Expert'
  | 'Master'
  | 'Archmage'
  | 'Grand / Forbidden';

export const SPELL_TIER_LABELS: Readonly<Record<SpellTier, SpellTierLabel>> = {
  1: 'Novice',
  2: 'Apprentice',
  3: 'Adept',
  4: 'Expert',
  5: 'Master',
  6: 'Archmage',
  7: 'Grand / Forbidden',
};

export const SPELL_TARGETING_TYPES = [
  'self',
  'projectile',
  'cone',
  'aoe_ground',
  'chain',
  'beam',
  'tile_grid',
  'weapon_buff',
  'summon',
  'teleport',
] as const;

export type SpellTargetingType = (typeof SPELL_TARGETING_TYPES)[number];

export const MAGIC_STATUS_EFFECTS = [
  'Burn',
  'Freeze',
  'Shock',
  'Poison',
  'Lifesteal',
  'ArmorPierce',
  'Root',
  'Blind',
  'Silence',
  'Curse',
  'Calm',
] as const;

export type MagicStatusEffect = (typeof MAGIC_STATUS_EFFECTS)[number];

export type SpellVfxPattern =
  | 'burst'
  | 'ring'
  | 'beam'
  | 'grid'
  | 'aura'
  | 'blink'
  | 'sigil';

export interface SpellEffectPayload {
  readonly baseDamage?: number;
  readonly healHp?: number;
  readonly restoreEnergy?: number;
  readonly shieldHp?: number;
  readonly areaRadiusTiles?: number;
  readonly chainTargets?: number;
  readonly statusEffect?: MagicStatusEffect;
  readonly statusDurationSec?: number;
  readonly armorShredPct?: number;
  readonly lifestealRatio?: number;
  readonly waterFarmGrid?: 3 | 5 | 7;
  readonly growCropStages?: number;
  readonly tameBonusPct?: number;
  readonly lightRadiusTiles?: number;
  readonly lightDurationSec?: number;
  readonly invisibilitySec?: number;
  readonly blinkDistanceTiles?: number;
  readonly repairDurabilityPct?: number;
  readonly dimensionalVaultSec?: number;
  readonly warpToNearestWaystone?: boolean;
  readonly weaponInfusionElement?: SpellSubElement;
  readonly weaponBonusDamage?: number;
  readonly reflectSpellsCount?: number;
  readonly cleanseDebuffs?: boolean;
  readonly undeadDamageMultiplier?: number;
  readonly summonKind?: string;
  readonly summonDurationSec?: number;
  readonly buffAttackPct?: number;
  readonly buffDefensePct?: number;
  readonly buffSpeedPct?: number;
  readonly buffDurationSec?: number;
  readonly vfxColor: string;
  readonly vfxPattern: SpellVfxPattern;
}

export interface SpellDefinition {
  readonly id: SpellId;
  readonly key: string;
  readonly name: string;
  readonly branch: SpellBranchId;
  readonly subElement: SpellSubElement;
  readonly tier: SpellTier;
  readonly tierLabel: SpellTierLabel;
  readonly manaCost: number;
  readonly castTimeSec: number;
  readonly cooldownSec: number;
  readonly rangeTiles: number;
  readonly targetingType: SpellTargetingType;
  readonly effectPayload: SpellEffectPayload;
  /** Flag linked to Phase 11 Law & Crime: casting in lawful cities risks bounty/guard intervention. */
  readonly isForbiddenInLawfulCities: boolean;
  /** Tier 5-7 lost magic cannot be purchased in normal town shops; dungeon or Grand Master only. */
  readonly isLostAncientMagic: boolean;
  readonly requiredInt: number;
  readonly description: string;
  readonly incantation: string;
}

export interface SpellBranchMeta {
  readonly id: SpellBranchId;
  readonly displayName: string;
  readonly shortLabel: string;
  readonly accentHex: string;
  readonly sigilName: string;
  readonly description: string;
}

export const SPELL_BRANCH_METADATA: Readonly<Record<SpellBranchId, SpellBranchMeta>> = {
  Elemental: {
    id: 'Elemental',
    displayName: 'Elemental Arts',
    shortLabel: 'Elemental',
    accentHex: '#f97316',
    sigilName: 'Quad-Primal Compass',
    description:
      'Mastery of Fire, Water/Ice, Wind/Lightning, and Earth for destructive volleys, walls, and elemental shields.',
  },
  Arcane: {
    id: 'Arcane',
    displayName: 'Pure Arcane',
    shortLabel: 'Arcane',
    accentHex: '#8b5cf6',
    sigilName: 'Octagram of Aether',
    description:
      'Raw leyline geometry: arcane bolts, spell-reflecting barriers, weapon enchantments, and focused mana beams.',
  },
  Nature: {
    id: 'Nature',
    displayName: 'Nature & Verdancy',
    shortLabel: 'Nature',
    accentHex: '#22c55e',
    sigilName: 'Worldleaf Crown',
    description:
      'Life-giving harvest blessings, 3x3 & 5x5 irrigation, crop acceleration, beast calming, entangling roots, and forest sprites.',
  },
  HealingLight: {
    id: 'HealingLight',
    displayName: 'Healing & Light',
    shortLabel: 'Light',
    accentHex: '#facc15',
    sigilName: 'Dawnstar Chalice',
    description:
      'Restorative mendings, poison/curse purification, dungeon illumination, valor blessings, and undead banishment.',
  },
  ShadowCurse: {
    id: 'ShadowCurse',
    displayName: 'Shadow & Curse',
    shortLabel: 'Shadow',
    accentHex: '#a855f7',
    sigilName: 'Eclipsed Crescent',
    description:
      'Forbidden hexes, armor-rending curses, shadowstep, temporary invisibility, and life-draining siphons. Watched closely by lawful city guards.',
  },
  SpatialUtility: {
    id: 'SpatialUtility',
    displayName: 'Spatial & Utility',
    shortLabel: 'Spatial',
    accentHex: '#06b6d4',
    sigilName: 'Horizon Tesseract',
    description:
      'Practical riftcraft: Blink dashes, tool/weapon mending, pocket dimensional storage, and emergency Waystone recall.',
  },
  AncientForbidden: {
    id: 'AncientForbidden',
    displayName: 'Ancient & Forbidden',
    shortLabel: 'Ancient',
    accentHex: '#f43f5e',
    sigilName: 'Sovereign Astral Seal',
    description:
      'Lost Tier 5-7 high-arcana absent from mortal bookshops; uncovered only in deep dungeons or entrusted by hidden Grand Masters.',
  },
};

export interface SpellSpecInput {
  readonly key: string;
  readonly name: string;
  readonly branch: SpellBranchId;
  readonly subElement: SpellSubElement;
  readonly tier: SpellTier;
  readonly manaCost: number;
  readonly castTimeSec: number;
  readonly cooldownSec: number;
  readonly rangeTiles: number;
  readonly targetingType: SpellTargetingType;
  readonly effectPayload: SpellEffectPayload;
  readonly isForbiddenInLawfulCities?: boolean;
  readonly isLostAncientMagic?: boolean;
  readonly requiredInt?: number;
  readonly description: string;
  readonly incantation: string;
}

export function defineSpell(spec: SpellSpecInput): SpellDefinition {
  const defaultInt = 8 + spec.tier * 6;
  return {
    id: createSpellId(`spell:${spec.key}`),
    key: spec.key,
    name: spec.name,
    branch: spec.branch,
    subElement: spec.subElement,
    tier: spec.tier,
    tierLabel: SPELL_TIER_LABELS[spec.tier],
    manaCost: spec.manaCost,
    castTimeSec: spec.castTimeSec,
    cooldownSec: spec.cooldownSec,
    rangeTiles: spec.rangeTiles,
    targetingType: spec.targetingType,
    effectPayload: spec.effectPayload,
    isForbiddenInLawfulCities: spec.isForbiddenInLawfulCities ?? false,
    isLostAncientMagic: spec.isLostAncientMagic ?? spec.branch === 'AncientForbidden',
    requiredInt: spec.requiredInt ?? defaultInt,
    description: spec.description,
    incantation: spec.incantation,
  };
}
