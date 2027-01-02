import { z } from 'zod';
import { DAYS_PER_SEASON, SEASONS } from '@/core/clock/SimulationClock';
import { OCCUPATION_IDS } from '@/data/definitions/occupations';
import { LIFE_STAGES, RACE_IDS } from '@/data/definitions/races';
import {
  NpcPersonalitySchema,
  PERSONALITY_DIMENSIONS,
} from '@/data/schemas/npcPhase3Schema';
import {
  BLOODLINE_TRAIT_IDS,
  MAGIC_SCHOOL_IDS,
} from '@/simulation/family/FamilyTypes';

const FamilyNpcAppearanceSchema = z.object({
  code: z.string().min(4),
  skinTone: z.string().min(4),
  hairColor: z.string().min(4),
  hairStyle: z.enum([
    'cropped',
    'wavy',
    'braided',
    'long',
    'topknot',
    'curly',
    'mane',
    'regal',
  ]),
  eyeColor: z.string().min(4),
  bodyBuild: z.enum(['balanced', 'slender', 'stout', 'nimble', 'broad', 'luminous']),
  distinctFeature: z.enum([
    'none',
    'pointed_ears',
    'braided_beard',
    'beast_ears_tail',
    'tusks',
    'arcane_crest',
  ]),
  outfitPrimary: z.string().min(4),
  outfitSecondary: z.string().min(4),
  outfitAccent: z.string().min(4),
  headgear: z.string().min(1),
});

export const SocialClassTierSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
]);

export const MagicSchoolIdSchema = z.enum(MAGIC_SCHOOL_IDS);
export const BloodlineTraitIdSchema = z.enum(BLOODLINE_TRAIT_IDS);

export const InheritedTraitsProfileSchema = z.object({
  attributes: z.object({
    strength: z.number().int().min(1).max(100),
    dexterity: z.number().int().min(1).max(100),
    intelligence: z.number().int().min(1).max(100),
    vitality: z.number().int().min(1).max(100),
    charisma: z.number().int().min(1).max(100),
    craftsmanship: z.number().int().min(1).max(100),
  }),
  magicAffinity: z.object({
    score: z.number().min(0).max(100),
    primarySchool: MagicSchoolIdSchema,
    secondarySchool: MagicSchoolIdSchema.optional(),
  }),
  personalityTendencies: z.array(z.enum(PERSONALITY_DIMENSIONS)),
  bloodlineTraits: z.array(BloodlineTraitIdSchema),
});

export const EducationProgressSchema = z.object({
  curriculum: z.enum([
    'early_childhood',
    'scholar_academics',
    'family_trade_apprenticeship',
    'arcane_tutelage',
    'martial_squire',
  ]),
  mentorNpcId: z.string().min(1).nullable(),
  mentorName: z.string().min(1).nullable(),
  targetOccupationId: z.enum(OCCUPATION_IDS),
  progress01: z.number().min(0).max(1),
  lessonsCompleted: z.number().int().min(0),
  graduated: z.boolean(),
});

export const PregnancyStateSchema = z.object({
  partnerId: z.string().min(1),
  conceivedTotalDay: z.number().int().min(0),
  dueTotalDay: z.number().int().min(0),
  expectedTermDays: z.number().int().min(1),
});

export const FamilyChronicleEntrySchema = z.object({
  id: z.string().min(1),
  year: z.number().int().min(-500),
  season: z.enum(SEASONS),
  day: z.number().int().min(1).max(DAYS_PER_SEASON),
  totalDayStamp: z.number().int().min(0),
  category: z.enum([
    'founding',
    'marriage',
    'birth',
    'education',
    'graduation',
    'death',
    'inheritance',
    'pioneer_arrival',
  ]),
  summary: z.string().min(1),
  primaryNpcId: z.string().min(1).optional(),
  secondaryNpcId: z.string().min(1).optional(),
});

export const LandDeedRecordSchema = z.object({
  deedId: z.string().min(1),
  settlementId: z.string().min(1),
  plotName: z.string().min(1),
  acres: z.number().positive(),
  estimatedValueGold: z.number().int().min(0),
});

export const FamilyGrimoireHeirloomSchema = z.object({
  grimoireId: z.string().min(1),
  title: z.string().min(1),
  school: MagicSchoolIdSchema,
  tier: z.enum(['Apprentice', 'Adept', 'Archmage', 'Mythic']),
  passedDownCount: z.number().int().min(0),
});

export const NobleTitleRecordSchema = z.object({
  titleId: z.string().min(1),
  titleName: z.string().min(1),
  tier: z.union([z.literal(5), z.literal(6), z.literal(7)]),
  seatSettlementId: z.string().min(1),
  grantedYear: z.number().int(),
});

export const SavedFamilyDynastySchema = z.object({
  familyId: z.string().min(1),
  surname: z.string().min(1),
  socialClass: SocialClassTierSchema,
  foundedYear: z.number().int(),
  originSettlementId: z.string().min(1),
  headOfHouseId: z.string().min(1).nullable(),
  familyWealth: z.number().int().min(0),
  reputation: z.number().min(-100).max(100),
  traditionOccupation: z.enum(OCCUPATION_IDS),
  generationCount: z.number().int().min(1),
  memberIds: z.array(z.string().min(1)),
  ownedHouseLocationIds: z.array(z.string().min(1)),
  ownedBusinessIds: z.array(z.string().min(1)),
  landDeeds: z.array(LandDeedRecordSchema),
  familyGrimoires: z.array(FamilyGrimoireHeirloomSchema),
  nobleTitles: z.array(NobleTitleRecordSchema),
  bloodlineTraits: z.array(BloodlineTraitIdSchema),
  chronicleEntries: z.array(FamilyChronicleEntrySchema),
});

export const SavedHouseholdSchema = z.object({
  householdId: z.string().min(1),
  familyId: z.string().min(1),
  settlementId: z.string().min(1),
  homeLocationId: z.string().min(1),
  headMemberId: z.string().min(1),
  memberIds: z.array(z.string().min(1)),
  includesPlayer: z.boolean(),
  sharedGold: z.number().int().min(0),
  pantryFoodUnits: z.number().int().min(0),
  firewoodUnits: z.number().int().min(0),
  heirloomItems: z.array(z.string().min(1)),
});

export const SavedFamilyMemberSchema = z.object({
  npcId: z.string().min(1),
  givenName: z.string().min(1),
  familyName: z.string().min(1),
  fullName: z.string().min(1),
  raceId: z.enum(RACE_IDS),
  appearance: FamilyNpcAppearanceSchema,
  birthFamilyId: z.string().min(1),
  currentFamilyId: z.string().min(1),
  householdId: z.string().min(1).nullable(),
  generationIndex: z.number().int().min(1),
  parentIds: z.array(z.string().min(1)),
  hasPlayerParent: z.boolean(),
  spouseId: z.string().min(1).nullable(),
  formerSpouseIds: z.array(z.string().min(1)),
  childIds: z.array(z.string().min(1)),
  status: z.enum(['alive', 'deceased']),
  birthYear: z.number().int(),
  birthSeason: z.enum(SEASONS),
  birthDay: z.number().int().min(1).max(DAYS_PER_SEASON),
  deathYear: z.number().int().optional(),
  deathSeason: z.enum(SEASONS).optional(),
  deathDay: z.number().int().min(1).max(DAYS_PER_SEASON).optional(),
  causeOfDeath: z.enum(['natural_old_age', 'illness', 'calamity']).optional(),
  maxLifespanYears: z.number().int().min(1),
  ageYears: z.number().int().min(0),
  lifeStage: z.enum(LIFE_STAGES),
  occupationId: z.enum(OCCUPATION_IDS),
  socialClass: SocialClassTierSchema,
  homeSettlementId: z.string().min(1),
  homeLocationId: z.string().min(1),
  personalSavingsGold: z.number().int().min(0),
  inheritedTraits: InheritedTraitsProfileSchema,
  education: EducationProgressSchema,
  pregnancy: PregnancyStateSchema.nullable(),
  inheritedEstateSummary: z.string().optional(),
});

export const DynamicSpawnedNpcSaveSchema = z.object({
  npcId: z.string().min(1),
  givenName: z.string().min(1),
  familyName: z.string().min(1),
  fullName: z.string().min(1),
  raceId: z.enum(RACE_IDS),
  ageYears: z.number().int().min(0),
  birthday: z.object({
    day: z.number().int().min(1).max(DAYS_PER_SEASON),
    season: z.enum(SEASONS),
  }),
  occupationId: z.enum(OCCUPATION_IDS),
  socialTier: SocialClassTierSchema,
  homeSettlementId: z.string().min(1),
  homeLocationId: z.string().min(1),
  workplaceLocationId: z.string().min(1),
  personality: NpcPersonalitySchema,
});

export const PlayerCourtshipSaveSchema = z.object({
  spouseNpcId: z.string().min(1).nullable(),
  marriedSinceDay: z.number().int().nullable(),
  courtingNpcIds: z.array(z.string().min(1)),
  familyId: z.string().min(1).nullable(),
  householdId: z.string().min(1).nullable(),
});

export const FamilySaveDeltaSchema = z.object({
  hasGenerationalDivergence: z.boolean(),
  nextFamilySeq: z.number().int().min(1),
  nextHouseholdSeq: z.number().int().min(1),
  nextDynamicNpcSeq: z.number().int().min(1),
  nextChronicleSeq: z.number().int().min(1),
  nextDeedSeq: z.number().int().min(1),
  nextTitleSeq: z.number().int().min(1),
  nextGrimoireSeq: z.number().int().min(1),
  playerCourtship: PlayerCourtshipSaveSchema,
  deceasedSeededNpcIds: z.array(z.string().min(1)),
  dynamicSpawnedNpcs: z.array(DynamicSpawnedNpcSaveSchema),
  dynasties: z.array(SavedFamilyDynastySchema),
  households: z.array(SavedHouseholdSchema),
  members: z.array(SavedFamilyMemberSchema),
});

export type FamilySaveDelta = z.infer<typeof FamilySaveDeltaSchema>;
