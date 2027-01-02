import { ClockSnapshot, SeededRNG } from '@/core';
import { OCCUPATION_DEFINITIONS } from '@/data/definitions/occupations';
import {
  DialogueTemplateItem,
  EMOTION_FLAVOR_LINES,
  REGISTER_FAREWELLS,
  REGISTER_GREETINGS,
  TIME_OF_DAY_CLAUSES,
  TimeOfDayBand,
} from '@/data/definitions/dialogueBanks/greetingsBank';
import {
  APPRENTICESHIP_TEMPLATES,
  OCCUPATION_DAILY_LINES,
  PERSONAL_REQUEST_TEMPLATES,
} from '@/data/definitions/dialogueBanks/occupationBank';
import {
  ASK_ABOUT_OTHERS_TEMPLATES,
  FORECAST_CLAUSES,
  GIFT_REACTION_BY_REGISTER,
  REGION_LORE_BANK,
  RUMOR_TEMPLATES,
  SEASON_LINES,
  SETTLEMENT_TYPE_LORE,
  getWeatherCommentPool,
} from '@/data/definitions/dialogueBanks/worldContextBank';
import {
  NpcEmotionState,
  NpcPersonalGoal,
  NpcPersonality,
  NpcRelationshipEdge,
  NpcTastes,
  RelationshipTag,
} from '@/data/schemas/npcPhase3Schema';
import { GiftReactionTier } from '@/simulation/npc/PersonalitySystem';
import {
  DIALOGUE_ANTI_REPEAT_DAYS,
  NpcMemoryBank,
  getMostRelevantMemoryForSubject,
  recordDialogueSpoken,
  wasDialogueSpokenRecently,
} from '@/simulation/npc/MemorySystem';
import {
  NpcVoiceProfile,
  VoiceRegister,
  resolveNpcVoiceProfile,
} from '@/simulation/dialogue/VoiceMatrix';
import { PLAYER_SUBJECT_ID } from '@/simulation/relationships/RelationshipGraph';
import { getReputationStandingLabel } from '@/simulation/relationships/ReputationSystem';
import { NpcRosterDescriptor } from '@/simulation/population/types';
import { LiveSpecialtyQuote } from '@/simulation/economy/MarketSystem';
import { DungeonZone, MacroWorld, RegionNode, SettlementNode } from '@/world/types';

export type DialogueTopicId =
  | 'opening'
  | 'daily_chat'
  | 'local_rumors'
  | 'lore_history'
  | 'ask_about_others'
  | 'personal_request'
  | 'apprenticeship'
  | 'gift_reaction'
  | 'farewell';

export interface DialogueChoiceOption {
  readonly topic: Exclude<DialogueTopicId, 'opening' | 'gift_reaction'>;
  readonly label: string;
  readonly subtitle: string;
}

export interface OtherNpcSocialContext {
  readonly npc: NpcRosterDescriptor;
  readonly edge: NpcRelationshipEdge;
}

export interface DialogueWorldContext {
  readonly world: MacroWorld;
  readonly clock: ClockSnapshot;
  readonly weather: string;
  readonly tomorrowWeather: string;
  readonly settlement: SettlementNode;
  readonly region: RegionNode;
  readonly workplaceName: string;
  readonly settlementReputation: number;
  readonly kingdomReputation: number;
  readonly playerSocialTier: number;
  readonly recentChronicleRumor?: string;
  readonly liveMarketQuote?: LiveSpecialtyQuote | null;
}

export interface DialogueSpeakerState {
  readonly npc: NpcRosterDescriptor;
  readonly personality: NpcPersonality;
  readonly tastes: NpcTastes;
  readonly emotions: NpcEmotionState;
  readonly goals: readonly NpcPersonalGoal[];
  readonly memory: NpcMemoryBank;
  readonly playerRelationship: NpcRelationshipEdge;
  readonly socialCircle: readonly OtherNpcSocialContext[];
}

export interface DialogueTurn {
  readonly dialogueId: string;
  readonly topic: DialogueTopicId;
  readonly speakerId: NpcRosterDescriptor['id'];
  readonly speakerName: string;
  readonly speakerRole: string;
  readonly voiceRegister: VoiceRegister;
  readonly voiceLabel: string;
  readonly emotion: NpcEmotionState['dominant'];
  readonly text: string;
  readonly contextTags: readonly string[];
  readonly choices: readonly DialogueChoiceOption[];
}

export const MULTI_TURN_TOPIC_CHOICES: readonly DialogueChoiceOption[] = [
  {
    topic: 'daily_chat',
    label: 'Daily Chat',
    subtitle: 'Talk about work, weather & daily life',
  },
  {
    topic: 'local_rumors',
    label: 'Local Rumors & News',
    subtitle: 'Prices, nearby dungeons & town chatter',
  },
  {
    topic: 'lore_history',
    label: 'Lore & Village History',
    subtitle: 'Regional legends & settlement heritage',
  },
  {
    topic: 'ask_about_others',
    label: 'Ask About Others',
    subtitle: 'Hear opinions on neighbors & kin',
  },
  {
    topic: 'personal_request',
    label: 'Personal Request / Work',
    subtitle: 'Optional favors & future job leads',
  },
  {
    topic: 'apprenticeship',
    label: 'Apprenticeship / Training',
    subtitle: 'Ask about mentoring & trade skills',
  },
  {
    topic: 'farewell',
    label: 'Farewell',
    subtitle: 'End conversation & resume world',
  },
];

function getTimeOfDayBand(minuteOfDay: number): {
  readonly band: TimeOfDayBand;
  readonly label: string;
} {
  if (minuteOfDay < 8 * 60) return { band: 'dawn', label: 'Dawn' };
  if (minuteOfDay < 12 * 60) return { band: 'morning', label: 'Morning' };
  if (minuteOfDay < 17 * 60) return { band: 'midday', label: 'Midday' };
  if (minuteOfDay < 22 * 60) return { band: 'evening', label: 'Evening' };
  return { band: 'late_night', label: 'Late Night' };
}

function findNearestDungeon(world: MacroWorld, settlement: SettlementNode): {
  readonly dungeon: DungeonZone | null;
  readonly distTiles: number;
} {
  let closest: DungeonZone | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const d of world.dungeonZones) {
    const dist = Math.hypot(d.entrance.x - settlement.center.x, d.entrance.y - settlement.center.y);
    if (dist < bestDist) {
      bestDist = dist;
      closest = d;
    }
  }
  return { dungeon: closest, distTiles: Math.round(bestDist) };
}

function findNeighborSettlementName(world: MacroWorld, settlement: SettlementNode): string {
  for (const r of world.roads) {
    if (r.fromSettlementId === settlement.id) {
      const other = world.settlementById.get(r.toSettlementId);
      if (other !== undefined) return other.name;
    } else if (r.toSettlementId === settlement.id) {
      const other = world.settlementById.get(r.fromSettlementId);
      if (other !== undefined) return other.name;
    }
  }
  return 'the capital';
}

function computeLocalSpecialtyPrice(
  settlement: SettlementNode,
  totalDaysElapsed: number,
  season: ClockSnapshot['season']
): { readonly specialty: string; readonly priceGold: number; readonly marketTrend: string } {
  const specialty =
    settlement.specialties[totalDaysElapsed % settlement.specialties.length] ??
    settlement.specialties[0] ??
    'Local Grain';
  let hash = totalDaysElapsed * 17 + season.length * 31;
  for (let i = 0; i < settlement.name.length; i += 1) {
    hash = (hash * 29 + settlement.name.charCodeAt(i)) >>> 0;
  }
  const basePrice = 24 + (hash % 48);
  const swingPct = ((hash >> 4) % 35) - 15; // -15% .. +19%
  const priceGold = Math.max(8, Math.round(basePrice * (1 + swingPct / 100)));
  const marketTrend =
    swingPct >= 8
      ? `up ${swingPct}% on tight supply`
      : swingPct <= -6
        ? `down ${Math.abs(swingPct)}% on seasonal surplus`
        : 'holding steady';
  return { specialty, priceGold, marketTrend };
}

function fillSlots(template: string, vars: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => vars[key] ?? '');
}

/**
 * Selects a template avoiding any ID spoken within the last 5 in-game days.
 */
function pickFreshTemplate(
  pool: readonly DialogueTemplateItem[],
  memory: NpcMemoryBank,
  currentTotalDay: number,
  rng: SeededRNG,
  scopePrefix: string
): DialogueTemplateItem {
  const fresh = pool.filter(
    (item) =>
      !wasDialogueSpokenRecently(
        memory,
        `${scopePrefix}:${item.id}`,
        currentTotalDay,
        DIALOGUE_ANTI_REPEAT_DAYS
      )
  );
  const source = fresh.length > 0 ? fresh : pool;
  const chosen = rng.pick(source);
  recordDialogueSpoken(memory, `${scopePrefix}:${chosen.id}`, currentTotalDay);
  return chosen;
}

function buildVoiceForSpeaker(
  speaker: DialogueSpeakerState,
  worldCtx: DialogueWorldContext
): NpcVoiceProfile {
  return resolveNpcVoiceProfile({
    npcId: speaker.npc.id,
    raceId: speaker.npc.raceId,
    occupationId: speaker.npc.occupationId,
    socialTier: speaker.npc.socialTier,
    lifeStage: speaker.npc.lifeStage,
    personality: speaker.personality,
    relationship: speaker.playerRelationship,
    settlementRep: worldCtx.settlementReputation,
    playerSocialTier: worldCtx.playerSocialTier,
  });
}

function buildTemplateVars(
  speaker: DialogueSpeakerState,
  worldCtx: DialogueWorldContext,
  voice: NpcVoiceProfile,
  extra: Readonly<Record<string, string>> = {}
): Record<string, string> {
  const occDef = OCCUPATION_DEFINITIONS[speaker.npc.occupationId];
  const nearestDungeon = findNearestDungeon(worldCtx.world, worldCtx.settlement);
  const fallbackMarket = computeLocalSpecialtyPrice(
    worldCtx.settlement,
    worldCtx.clock.totalDaysElapsed,
    worldCtx.clock.season
  );
  const market =
    worldCtx.liveMarketQuote !== undefined && worldCtx.liveMarketQuote !== null
      ? {
          specialty: worldCtx.liveMarketQuote.itemName,
          priceGold: worldCtx.liveMarketQuote.priceGold,
          marketTrend: worldCtx.liveMarketQuote.marketTrend,
        }
      : fallbackMarket;

  return {
    addr: voice.playerAddress,
    idiom: voice.racialIdiom,
    town: worldCtx.settlement.name,
    region: worldCtx.region.name,
    season: worldCtx.clock.season,
    weather: worldCtx.weather,
    tomorrowWeather: worldCtx.tomorrowWeather,
    occupation: occDef.displayName,
    workplace: worldCtx.workplaceName,
    lovedGift: speaker.tastes.lovedItems[0] ?? 'Wildflower Honey',
    specialty: market.specialty,
    priceGold: String(market.priceGold),
    marketTrend: market.marketTrend,
    dungeon: nearestDungeon.dungeon?.name ?? 'the frontier ruins',
    dungeonRank: nearestDungeon.dungeon?.rank ?? 'F',
    dungeonDist: String(nearestDungeon.distTiles),
    neighborTown: findNeighborSettlementName(worldCtx.world, worldCtx.settlement),
    repLabel: getReputationStandingLabel(worldCtx.settlementReputation),
    ...extra,
  };
}

/**
 * Generates a rich, 100% offline, deterministic multi-layered DialogueTurn for any topic.
 * Automatically tracks anti-repeat IDs for 5 in-game days so NPCs never sound repetitive.
 */
export function generateDialogueTurn(params: {
  readonly topic: DialogueTopicId;
  readonly speaker: DialogueSpeakerState;
  readonly worldCtx: DialogueWorldContext;
  readonly rng: SeededRNG;
  readonly giftContext?: {
    readonly itemName: string;
    readonly reactionTier: GiftReactionTier;
    readonly milestoneReached: boolean;
    readonly newHeartTier: number;
  };
}): DialogueTurn {
  const { topic, speaker, worldCtx, rng, giftContext } = params;
  const { npc, personality, emotions, memory, playerRelationship, socialCircle } = speaker;
  const currentDay = worldCtx.clock.totalDaysElapsed;
  const occDef = OCCUPATION_DEFINITIONS[npc.occupationId];

  const voice = buildVoiceForSpeaker(speaker, worldCtx);
  const tod = getTimeOfDayBand(worldCtx.clock.minuteOfDay);
  const vars = buildTemplateVars(speaker, worldCtx, voice);
  const contextTags: string[] = [
    tod.label,
    worldCtx.clock.season,
    voice.registerLabel,
  ];

  const parts: string[] = [];
  const usedIds: string[] = [topic, voice.register];

  const isBirthdayToday =
    npc.birthday.day === worldCtx.clock.day &&
    npc.birthday.season === worldCtx.clock.season;

  if (topic === 'opening') {
    const gr = pickFreshTemplate(
      REGISTER_GREETINGS[voice.register],
      memory,
      currentDay,
      rng,
      'op'
    );
    parts.push(fillSlots(gr.text, vars));
    usedIds.push(gr.id);

    if (isBirthdayToday) {
      parts.push(`Today is actually my birthday—turning ${npc.ageYears} in ${worldCtx.settlement.name}!`);
      contextTags.push('Birthday!');
      usedIds.push('bday');
    } else {
      const todLine = pickFreshTemplate(TIME_OF_DAY_CLAUSES[tod.band], memory, currentDay, rng, 'tod');
      parts.push(fillSlots(todLine.text, vars));
      usedIds.push(todLine.id);
    }

    // Memory callback if NPC remembers the player, else weather/emotion/occupation context
    const playerMem = getMostRelevantMemoryForSubject(memory, PLAYER_SUBJECT_ID);
    if (playerMem !== null) {
      parts.push(`I still remember: "${playerMem.summary}"`);
      contextTags.push('Memory Callback');
      usedIds.push(`mem:${playerMem.id}`);
    } else if (emotions.dominant !== 'contentment' && emotions[emotions.dominant] >= 55) {
      const emoLine = pickFreshTemplate(
        EMOTION_FLAVOR_LINES[emotions.dominant],
        memory,
        currentDay,
        rng,
        'emo'
      );
      parts.push(fillSlots(emoLine.text, vars));
      contextTags.push(`Mood: ${emotions.dominant}`);
      usedIds.push(emoLine.id);
    } else {
      const wxLine = pickFreshTemplate(
        getWeatherCommentPool(worldCtx.weather),
        memory,
        currentDay,
        rng,
        'wx'
      );
      parts.push(fillSlots(wxLine.text, vars));
      contextTags.push(worldCtx.weather);
      usedIds.push(wxLine.id);
    }
  } else if (topic === 'daily_chat') {
    const occLine = pickFreshTemplate(
      OCCUPATION_DAILY_LINES[npc.occupationId],
      memory,
      currentDay,
      rng,
      'occ'
    );
    parts.push(fillSlots(occLine.text, vars));
    usedIds.push(occLine.id);

    const seasonOrWeatherPool =
      rng.nextFloat() < 0.5
        ? SEASON_LINES[worldCtx.clock.season]
        : getWeatherCommentPool(worldCtx.weather);
    const envLine = pickFreshTemplate(seasonOrWeatherPool, memory, currentDay, rng, 'env');
    parts.push(fillSlots(envLine.text, vars));
    usedIds.push(envLine.id);

    // Add personality flavor or tomorrow forecast
    if (rng.nextFloat() < 0.55) {
      const fc = pickFreshTemplate(FORECAST_CLAUSES, memory, currentDay, rng, 'fc');
      parts.push(fillSlots(fc.text, vars));
      contextTags.push(`Forecast: ${worldCtx.tomorrowWeather}`);
      usedIds.push(fc.id);
    } else {
      parts.push(voice.personalityFlavor);
      usedIds.push('pflavor');
    }
    contextTags.push(occDef.displayName);
  } else if (topic === 'local_rumors') {
    const rumor = pickFreshTemplate(RUMOR_TEMPLATES, memory, currentDay, rng, 'rum');
    parts.push(fillSlots(rumor.text, vars));
    usedIds.push(rumor.id);

    if (worldCtx.recentChronicleRumor !== undefined && worldCtx.recentChronicleRumor.length > 0) {
      parts.push(`Also heard folks buzzing: ${worldCtx.recentChronicleRumor}`);
      contextTags.push('Live World News');
    } else {
      const fc = pickFreshTemplate(FORECAST_CLAUSES, memory, currentDay, rng, 'fc');
      parts.push(fillSlots(fc.text, vars));
      usedIds.push(fc.id);
    }
    contextTags.push('Rumors & Market');
  } else if (topic === 'lore_history') {
    const regionPool =
      REGION_LORE_BANK[worldCtx.region.name] ?? REGION_LORE_BANK['Greenvale Heartland']!;
    const lore = pickFreshTemplate(regionPool, memory, currentDay, rng, 'lore');
    parts.push(fillSlots(lore.text, vars));
    usedIds.push(lore.id);

    const townLine = SETTLEMENT_TYPE_LORE[worldCtx.settlement.type];
    parts.push(fillSlots(townLine, vars));
    contextTags.push(worldCtx.region.name);
  } else if (topic === 'ask_about_others') {
    if (socialCircle.length > 0) {
      // Pick an unrepeated neighbor if possible
      const candidateItems: DialogueTemplateItem[] = socialCircle.map((entry) => ({
        id: `neighbor:${entry.npc.id}`,
        text: entry.npc.id,
      }));
      const picked = pickFreshTemplate(candidateItems, memory, currentDay, rng, 'social');
      const targetEntry =
        socialCircle.find((e) => e.npc.id === picked.text) ?? socialCircle[0]!;
      const primaryTag: RelationshipTag = targetEntry.edge.tags[0] ?? 'Friend';
      const tagTemplates =
        ASK_ABOUT_OTHERS_TEMPLATES[primaryTag] ?? ASK_ABOUT_OTHERS_TEMPLATES.Friend;
      const line = pickFreshTemplate(tagTemplates, memory, currentDay, rng, 'oth');

      const otherOcc = OCCUPATION_DEFINITIONS[targetEntry.npc.occupationId].displayName;
      const otherVars = buildTemplateVars(speaker, worldCtx, voice, {
        otherName: targetEntry.npc.fullName,
        otherOcc,
      });
      parts.push(fillSlots(line.text, otherVars));
      if (targetEntry.edge.heartTier >= 6) {
        parts.push(`Tell ${targetEntry.npc.givenName} I sent warm regards if you run into them.`);
      } else if (primaryTag === 'Rival') {
        parts.push(`Just don’t mention I was talking about them.`);
      }
      contextTags.push(`About ${targetEntry.npc.givenName} (${primaryTag})`);
      usedIds.push(picked.id, line.id);
    } else {
      parts.push(
        `Everyone in ${worldCtx.settlement.name} keeps busy with their own craft—chat around the square and you will meet plenty of characters.`
      );
      usedIds.push('oth:generic');
    }
  } else if (topic === 'personal_request') {
    const pool = PERSONAL_REQUEST_TEMPLATES[occDef.category];
    const req = pickFreshTemplate(pool, memory, currentDay, rng, 'req');
    parts.push(fillSlots(req.text, vars));
    const goal = speaker.goals[0];
    if (goal !== undefined) {
      parts.push(`Personally, my main aim right now is: "${goal.title}."`);
    }
    contextTags.push('Optional Request Hook');
    usedIds.push(req.id);
  } else if (topic === 'apprenticeship') {
    const eligible =
      playerRelationship.heartTier >= 3 ||
      playerRelationship.respect >= 25 ||
      worldCtx.settlementReputation >= 35;
    const bank = APPRENTICESHIP_TEMPLATES[occDef.category];
    const pool = eligible ? bank.ready : bank.needMoreTrust;
    const appLine = pickFreshTemplate(pool, memory, currentDay, rng, 'app');
    parts.push(fillSlots(appLine.text, vars));
    contextTags.push(eligible ? 'Mentor Ready' : 'Trust Needed (Tier 3+)');
    usedIds.push(appLine.id);
  } else if (topic === 'gift_reaction' && giftContext !== undefined) {
    const regBank = GIFT_REACTION_BY_REGISTER[voice.register][giftContext.reactionTier];
    const giftLine = pickFreshTemplate(regBank, memory, currentDay, rng, 'gift');
    const giftVars = buildTemplateVars(speaker, worldCtx, voice, {
      item: giftContext.itemName,
    });
    parts.push(fillSlots(giftLine.text, giftVars));
    if (giftContext.milestoneReached) {
      parts.push(
        `Our bond feels noticeably stronger now—we have reached Heart Tier ${giftContext.newHeartTier}/10!`
      );
      contextTags.push(`Bond Milestone: Heart ${giftContext.newHeartTier}`);
    }
    contextTags.push(`Gift: ${giftContext.reactionTier}`);
    usedIds.push(giftLine.id);
  } else {
    // farewell
    const fw = pickFreshTemplate(REGISTER_FAREWELLS[voice.register], memory, currentDay, rng, 'fw');
    parts.push(fillSlots(fw.text, vars));
    usedIds.push(fw.id);
  }

  // Personality nuance on high curiosity during non-farewell turns
  if (
    topic !== 'farewell' &&
    topic !== 'gift_reaction' &&
    personality.curiosity >= 76 &&
    parts.length < 3
  ) {
    parts.push(`Tell me, ${voice.playerAddress}—what sights caught your eye outside ${worldCtx.settlement.name}?`);
    usedIds.push('curious-q');
  }

  const dialogueId = usedIds.join('|');
  recordDialogueSpoken(memory, dialogueId, currentDay);

  return {
    dialogueId,
    topic,
    speakerId: npc.id,
    speakerName: npc.fullName,
    speakerRole: npc.settlementRoleTitle,
    voiceRegister: voice.register,
    voiceLabel: voice.registerLabel,
    emotion: emotions.dominant,
    text: parts.join(' '),
    contextTags,
    choices: MULTI_TURN_TOPIC_CHOICES,
  };
}
