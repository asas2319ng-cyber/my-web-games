import { z } from 'zod';

/**
 * Circular-import-free Zod persistence schema for Phase 7 Magic, Weapons, Grimoires & Apprenticeships.
 * Zero imports from worldSchema.ts or populationSchema.ts.
 */
export const PlayerMagicVitalsSchema = z.object({
  mana: z.number().finite().min(0),
  maxMana: z.number().finite().positive(),
  hp: z.number().finite().min(1),
  maxHp: z.number().finite().positive(),
  energy: z.number().finite().min(0),
  maxEnergy: z.number().finite().positive(),
  intelligence: z.number().finite().min(1),
  baseManaRegenPerSec: z.number().finite().positive(),
});

export const SpellMasterySaveSchema = z.object({
  usesCount: z.number().int().min(0),
  masteryXp: z.number().int().min(0),
  masteryLevel: z.number().int().min(1).max(10),
});

export const MagicSystemSaveSchema = z.object({
  vitals: PlayerMagicVitalsSchema,
  learnedSpellIds: z.array(z.string().min(1)),
  masteryBySpellId: z.record(z.string().min(1), SpellMasterySaveSchema),
  hotbarSpellIds: z.array(z.string().min(1)),
  selectedSpellId: z.string().min(1).nullable(),
  totalSpellsCast: z.number().int().min(0),
  forbiddenCastsInLawfulCities: z.number().int().min(0),
});

export const OwnedMagicWeaponSaveSchema = z.object({
  instanceId: z.string().min(1),
  definitionKey: z.string().min(1),
  customName: z.string().min(1).optional(),
  enhanceLevel: z.number().int().min(0).max(10),
  enchantedElement: z
    .enum([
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
    ])
    .nullable(),
  enchantBonusMagic: z.number().finite().min(0),
  socketedRuneIds: z.array(z.string().min(1)),
  durability: z.number().finite().min(0),
  maxDurability: z.number().finite().positive(),
});

export const EnchantingSaveSchema = z.object({
  ownedWeapons: z.array(OwnedMagicWeaponSaveSchema),
  equippedWeaponId: z.string().min(1).nullable(),
  ownedRuneIds: z.array(z.string().min(1)),
  nextWeaponSeq: z.number().int().min(1),
});

export const GrimoireSaveSchema = z.object({
  guildRanks: z.record(z.string().min(1), z.number().int().min(0).max(6)),
  ownedBookIds: z.array(z.string().min(1)),
  borrowedBookIds: z.array(z.string().min(1)),
  discoveredDungeonBookIds: z.array(z.string().min(1)),
  scrollQuantities: z.record(z.string().min(1), z.number().int().min(0)),
  studiedChapterKeys: z.array(z.string().min(1)),
});

export const ActiveApprenticeshipSaveSchema = z.object({
  masterId: z.enum([
    'master:elemental',
    'master:arcane',
    'master:nature',
    'master:healing_light',
    'master:shadow_curse',
    'master:spatial_utility',
    'master:ancient_forbidden',
    'master:sword_arts',
    'master:heavy_arms',
    'master:blacksmith',
    'master:alchemist',
  ]),
  npcId: z.string().min(1),
  acceptedDay: z.number().int().min(0),
  discipleRank: z.number().int().min(1).max(4),
  lessonsCompleted: z.number().int().min(0),
  completedTaskIds: z.array(z.string().min(1)),
});

export const ApprenticeshipSaveSchema = z.object({
  passedTrialMasterIds: z.array(z.string().min(1)),
  apprenticeships: z.array(ActiveApprenticeshipSaveSchema),
});

export const MagicSaveDeltaSchema = z.object({
  magic: MagicSystemSaveSchema,
  enchanting: EnchantingSaveSchema,
  grimoires: GrimoireSaveSchema,
  apprenticeships: ApprenticeshipSaveSchema,
});

export type MagicSaveDelta = z.infer<typeof MagicSaveDeltaSchema>;
