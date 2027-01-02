import { z } from 'zod';
import { DAYS_PER_SEASON, SEASONS } from '@/core/clock/SimulationClock';
import { LIFE_STAGES, RACE_IDS } from '@/data/definitions/races';
import { OCCUPATION_IDS } from '@/data/definitions/occupations';
import {
  NpcEmotionStateSchema,
  NpcPersonalGoalSchema,
  NpcPersonalitySchema,
  NpcTastesSchema,
  UtilityActionIdSchema,
} from '@/data/schemas/npcPhase3Schema';
import { TileCoordSchema } from '@/data/schemas/worldSchema';

export const RaceIdSchema = z.enum(RACE_IDS);
export const LifeStageSchema = z.enum(LIFE_STAGES);
export const OccupationIdSchema = z.enum(OCCUPATION_IDS);

export const NpcNeedsSchema = z.object({
  energy: z.number().min(0).max(100),
  hunger: z.number().min(0).max(100), // 100 = full, 0 = starving
  social: z.number().min(0).max(100),
  mood: z.number().min(0).max(100),
});

export const NpcBirthdaySchema = z.object({
  day: z.number().int().min(1).max(DAYS_PER_SEASON),
  season: z.enum(SEASONS),
});

export const NpcAppearanceSchema = z.object({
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

export const NpcRosterDescriptorSchema = z.object({
  id: z.string().min(1),
  givenName: z.string().min(1),
  familyName: z.string().min(1),
  fullName: z.string().min(1),
  raceId: RaceIdSchema,
  ageYears: z.number().int().min(0),
  lifeStage: LifeStageSchema,
  birthday: NpcBirthdaySchema,
  occupationId: OccupationIdSchema,
  socialTier: z.number().int().min(1).max(7),
  shift: z.enum(['day', 'night']),
  settlementRoleTitle: z.string().min(1),
  homeSettlementId: z.string().min(1),
  homeLocationId: z.string().min(1),
  workplaceLocationId: z.string().min(1),
  currentSettlementId: z.string().min(1),
  currentLocationId: z.string().min(1),
  tilePosition: TileCoordSchema,
  equipment: z.array(z.string().min(1)),
  appearance: NpcAppearanceSchema,
  needs: NpcNeedsSchema,
  personality: NpcPersonalitySchema.optional(),
  tastes: NpcTastesSchema.optional(),
  emotions: NpcEmotionStateSchema.optional(),
  goals: z.array(NpcPersonalGoalSchema).optional(),
  currentUtilityAction: UtilityActionIdSchema.optional(),
  currentActivity: z.enum([
    'sleeping',
    'waking',
    'commuting',
    'working',
    'patrolling',
    'traveling_route',
    'dining',
    'socializing',
    'resting',
    'market_errand',
  ]),
  lodTier: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
});
