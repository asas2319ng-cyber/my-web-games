import { z } from 'zod';
import { DAYS_PER_SEASON, SEASONS } from '@/core/clock/SimulationClock';
import { LIFE_STAGES } from '@/data/definitions/races';

export const EMOTION_KEYS = [
  'joy',
  'contentment',
  'stress',
  'anger',
  'sadness',
  'fear',
] as const;
export type EmotionKey = (typeof EMOTION_KEYS)[number];

export const PERSONALITY_DIMENSIONS = [
  'ambition',
  'empathy',
  'courage',
  'sociability',
  'discipline',
  'greed',
  'curiosity',
] as const;
export type PersonalityDimension = (typeof PERSONALITY_DIMENSIONS)[number];

export const GOAL_KINDS = [
  'master_craft',
  'grow_wealth',
  'build_friendship',
  'protect_town',
  'seek_knowledge',
  'find_romance',
  'rise_in_rank',
  'explore_wilds',
  'keep_hearth',
] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

export const UTILITY_ACTION_IDS = [
  'work_duty',
  'eat_meal',
  'rest_recover',
  'socialize',
  'pursue_goal',
  'patrol_guard',
  'errand_market',
  'travel_route',
  'sleep_night',
] as const;
export type UtilityActionId = (typeof UTILITY_ACTION_IDS)[number];

export const MEMORY_CATEGORIES = [
  'conversation',
  'gift',
  'trade',
  'combat_aid',
  'betrayal',
  'social_chat',
  'festival',
  'rumor',
  'work_milestone',
  'birthday',
  'calamity',
] as const;
export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export const RELATIONSHIP_TAGS = [
  'Family',
  'Friend',
  'CloseFriend',
  'Partner',
  'Rival',
  'Colleague',
  'Master',
  'Disciple',
] as const;
export type RelationshipTag = (typeof RELATIONSHIP_TAGS)[number];

export const GUILD_TYPES = ['Adventurer', 'Mage', 'Merchant', 'Artisan'] as const;
export type GuildType = (typeof GUILD_TYPES)[number];

export const EmotionKeySchema = z.enum(EMOTION_KEYS);
export const GoalKindSchema = z.enum(GOAL_KINDS);
export const UtilityActionIdSchema = z.enum(UTILITY_ACTION_IDS);
export const MemoryCategorySchema = z.enum(MEMORY_CATEGORIES);
export const RelationshipTagSchema = z.enum(RELATIONSHIP_TAGS);
export const GuildTypeSchema = z.enum(GUILD_TYPES);

export const NpcPersonalitySchema = z.object({
  ambition: z.number().min(0).max(100),
  empathy: z.number().min(0).max(100),
  courage: z.number().min(0).max(100),
  sociability: z.number().min(0).max(100),
  discipline: z.number().min(0).max(100),
  greed: z.number().min(0).max(100),
  curiosity: z.number().min(0).max(100),
  traitTags: z.array(z.string().min(1)).max(6),
});

export const NpcTastesSchema = z.object({
  lovedItems: z.array(z.string().min(1)).min(1),
  likedItems: z.array(z.string().min(1)).min(1),
  dislikedItems: z.array(z.string().min(1)).min(1),
});

export const NpcEmotionStateSchema = z.object({
  joy: z.number().min(0).max(100),
  contentment: z.number().min(0).max(100),
  stress: z.number().min(0).max(100),
  anger: z.number().min(0).max(100),
  sadness: z.number().min(0).max(100),
  fear: z.number().min(0).max(100),
  dominant: EmotionKeySchema,
});

export const NpcPersonalGoalSchema = z.object({
  id: z.string().min(1),
  kind: GoalKindSchema,
  title: z.string().min(1),
  progress01: z.number().min(0).max(1),
  priority: z.number().min(0).max(100),
});

export const NpcMemoryEntrySchema = z.object({
  id: z.string().min(1),
  tier: z.enum(['short_term', 'long_term']),
  day: z.number().int().min(1).max(DAYS_PER_SEASON),
  season: z.enum(SEASONS),
  year: z.number().int().min(1),
  totalDayStamp: z.number().int().min(0),
  category: MemoryCategorySchema,
  summary: z.string().min(1).max(240),
  subjectId: z.string().min(1),
  importance: z.number().int().min(1).max(10),
  emotionalValence: z.number().min(-100).max(100),
  emotionTag: EmotionKeySchema,
  decayDaysRemaining: z.number().int().min(0).max(30),
});

export const RecentDialogueRecordSchema = z.object({
  id: z.string().min(1),
  day: z.number().int().min(0),
});

export const NpcRelationshipEdgeSchema = z.object({
  targetId: z.string().min(1),
  friendship: z.number().min(-100).max(100),
  trust: z.number().min(-100).max(100),
  respect: z.number().min(-100).max(100),
  romance: z.number().min(0).max(100),
  rivalry: z.number().min(0).max(100),
  heartTier: z.number().int().min(0).max(10),
  tags: z.array(RelationshipTagSchema),
  lastInteractionDay: z.number().int().min(0),
  interactionCount: z.number().int().min(0),
});

export const NpcNeedsPatchSchema = z.object({
  energy: z.number().min(0).max(100),
  hunger: z.number().min(0).max(100),
  social: z.number().min(0).max(100),
  mood: z.number().min(0).max(100),
});

/**
 * Compact per-NPC save delta for WorldSavePayload Schema v2.
 * Only NPCs that have diverged from deterministic world generation are persisted.
 */
export const NpcSaveDeltaSchema = z.object({
  npcId: z.string().min(1),
  needs: NpcNeedsPatchSchema.optional(),
  emotions: NpcEmotionStateSchema.optional(),
  shortTermMemories: z.array(NpcMemoryEntrySchema).max(30).optional(),
  longTermMemories: z.array(NpcMemoryEntrySchema).max(32).optional(),
  recentDialogueIds: z.array(RecentDialogueRecordSchema).max(40).optional(),
  playerRelationship: NpcRelationshipEdgeSchema.optional(),
  ageYears: z.number().int().min(0).optional(),
  lifeStage: z.enum(LIFE_STAGES).optional(),
  lastUtilityAction: UtilityActionIdSchema.optional(),
  lastUpdatedDay: z.number().int().min(0).optional(),
});

export const ReputationSaveStateSchema = z.object({
  settlementReputation: z.record(z.string().min(1), z.number().min(-100).max(100)),
  guildReputation: z.object({
    Adventurer: z.number().min(-100).max(100),
    Mage: z.number().min(-100).max(100),
    Merchant: z.number().min(-100).max(100),
    Artisan: z.number().min(-100).max(100),
  }),
  kingdomReputation: z.number().min(-100).max(100),
  playerSocialTier: z.number().int().min(1).max(7),
});

export type NpcPersonality = z.infer<typeof NpcPersonalitySchema>;
export type NpcTastes = z.infer<typeof NpcTastesSchema>;
export type NpcEmotionState = z.infer<typeof NpcEmotionStateSchema>;
export type NpcPersonalGoal = z.infer<typeof NpcPersonalGoalSchema>;
export type NpcMemoryEntry = z.infer<typeof NpcMemoryEntrySchema>;
export type RecentDialogueRecord = z.infer<typeof RecentDialogueRecordSchema>;
export type NpcRelationshipEdge = z.infer<typeof NpcRelationshipEdgeSchema>;
export type NpcSaveDelta = z.infer<typeof NpcSaveDeltaSchema>;
export type ReputationSaveState = z.infer<typeof ReputationSaveStateSchema>;
