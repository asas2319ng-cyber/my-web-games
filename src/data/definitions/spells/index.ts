import { SpellId } from '@/core';
import {
  SPELL_BRANCH_IDS,
  SpellBranchId,
  SpellDefinition,
  SpellTier,
} from '@/data/definitions/spells/spellTypes';
import { ELEMENTAL_SPELLS } from '@/data/definitions/spells/elementalSpells';
import { ARCANE_SPELLS } from '@/data/definitions/spells/arcaneSpells';
import { NATURE_SPELLS } from '@/data/definitions/spells/natureSpells';
import { HEALING_LIGHT_SPELLS } from '@/data/definitions/spells/healingLightSpells';
import { SHADOW_CURSE_SPELLS } from '@/data/definitions/spells/shadowCurseSpells';
import { SPATIAL_UTILITY_SPELLS } from '@/data/definitions/spells/spatialUtilitySpells';
import { ANCIENT_FORBIDDEN_SPELLS } from '@/data/definitions/spells/ancientForbiddenSpells';

export * from '@/data/definitions/spells/spellTypes';
export {
  ELEMENTAL_SPELLS,
  ARCANE_SPELLS,
  NATURE_SPELLS,
  HEALING_LIGHT_SPELLS,
  SHADOW_CURSE_SPELLS,
  SPATIAL_UTILITY_SPELLS,
  ANCIENT_FORBIDDEN_SPELLS,
};

/**
 * Complete Living World Phase 7 Spell Catalog: 112 distinct spells across 7 Arcane Branches
 * spanning Tier 1 (Novice) through Tier 7 (Grand / Forbidden).
 */
export const ALL_SPELLS: readonly SpellDefinition[] = [
  ...ELEMENTAL_SPELLS,
  ...ARCANE_SPELLS,
  ...NATURE_SPELLS,
  ...HEALING_LIGHT_SPELLS,
  ...SHADOW_CURSE_SPELLS,
  ...SPATIAL_UTILITY_SPELLS,
  ...ANCIENT_FORBIDDEN_SPELLS,
];

export const SPELL_BY_ID: ReadonlyMap<SpellId, SpellDefinition> = new Map(
  ALL_SPELLS.map((s) => [s.id, s])
);

export const SPELL_BY_KEY: ReadonlyMap<string, SpellDefinition> = new Map(
  ALL_SPELLS.map((s) => [s.key, s])
);

export const SPELLS_BY_BRANCH: Readonly<Record<SpellBranchId, readonly SpellDefinition[]>> = {
  Elemental: ELEMENTAL_SPELLS,
  Arcane: ARCANE_SPELLS,
  Nature: NATURE_SPELLS,
  HealingLight: HEALING_LIGHT_SPELLS,
  ShadowCurse: SHADOW_CURSE_SPELLS,
  SpatialUtility: SPATIAL_UTILITY_SPELLS,
  AncientForbidden: ANCIENT_FORBIDDEN_SPELLS,
};

export function getSpellsByTier(tier: SpellTier): readonly SpellDefinition[] {
  return ALL_SPELLS.filter((s) => s.tier === tier);
}

export function getSpellByKeyOrThrow(key: string): SpellDefinition {
  const found = SPELL_BY_KEY.get(key);
  if (found === undefined) {
    throw new Error(`Unknown spell key: "${key}"`);
  }
  return found;
}

export function getBranchSpellCounts(): Readonly<Record<SpellBranchId, number>> {
  const counts = {} as Record<SpellBranchId, number>;
  for (const branch of SPELL_BRANCH_IDS) {
    counts[branch] = SPELLS_BY_BRANCH[branch].length;
  }
  return counts;
}
