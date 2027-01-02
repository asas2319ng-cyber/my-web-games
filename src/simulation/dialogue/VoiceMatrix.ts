import { OCCUPATION_DEFINITIONS, OccupationId } from '@/data/definitions/occupations';
import { LifeStage, RaceId } from '@/data/definitions/races';
import { NpcPersonality, NpcRelationshipEdge } from '@/data/schemas/npcPhase3Schema';

export const VOICE_REGISTERS = [
  'noble_archaic',
  'mystic_serene',
  'gruff_blunt',
  'mercantile_persuasive',
  'streetwise_guarded',
  'martial_crisp',
  'scholarly_measured',
  'youthful_bright',
  'folksy_warm',
] as const;

export type VoiceRegister = (typeof VOICE_REGISTERS)[number];

export type VoiceCadence =
  | 'formal'
  | 'direct'
  | 'lyrical'
  | 'chatty'
  | 'terse'
  | 'guarded';

export interface NpcVoiceProfile {
  readonly register: VoiceRegister;
  readonly registerLabel: string;
  readonly cadence: VoiceCadence;
  readonly raceId: RaceId;
  readonly racialIdiom: string;
  readonly playerAddress: string;
  readonly personalityFlavor: string;
}

const REGISTER_LABELS: Record<VoiceRegister, string> = {
  noble_archaic: 'Courtly & Lofty',
  mystic_serene: 'Serene & Mystical',
  gruff_blunt: 'Gruff & Direct',
  mercantile_persuasive: 'Savvy & Persuasive',
  streetwise_guarded: 'Guarded & Cryptic',
  martial_crisp: 'Crisp & Disciplined',
  scholarly_measured: 'Measured & Inquisitive',
  youthful_bright: 'Bright & Curious',
  folksy_warm: 'Warm & Folksy',
};

const RACIAL_IDIOMS: Record<RaceId, readonly string[]> = {
  Human: [
    'by hearth and harvest',
    'as surely as the sun climbs',
    'folk say hereabouts',
    'good seasons willing',
  ],
  Elf: [
    'beneath the silver boughs',
    'as the long seasons turn',
    'by starlight and leaf-song',
    'so whisper the old canopies',
  ],
  Dwarf: [
    'by stone and anvil-spark',
    'true as deep-cut mithril',
    'on my hearth-oath',
    'solid as mountain granite',
  ],
  Beastfolk: [
    'by the wind on the ridge',
    'keen eyes tell no lies',
    'as the pack remembers',
    'scent of the season says so',
  ],
  Orc: [
    'by iron and honest grit',
    'with straight spine and clear steel',
    'strength honors deeds',
    'the forge tests all metal',
  ],
  AncientBloodline: [
    'as the ley-threads align',
    'in the quiet hum of the old weave',
    'by astral memory',
    'the high spires keep record',
  ],
};

function selectVoiceRegister(params: {
  readonly raceId: RaceId;
  readonly occupationId: OccupationId;
  readonly socialTier: number;
  readonly lifeStage: LifeStage;
  readonly personality: NpcPersonality;
}): VoiceRegister {
  const { raceId, occupationId, socialTier, lifeStage, personality } = params;

  if (lifeStage === 'Infant' || lifeStage === 'Child') {
    return 'youthful_bright';
  }
  if (occupationId === 'Royalty' || occupationId === 'NobleLord' || socialTier >= 6) {
    return 'noble_archaic';
  }
  if (
    occupationId === 'Bandit' ||
    occupationId === 'BlackMarketBroker' ||
    occupationId === 'TaxCollector'
  ) {
    return 'streetwise_guarded';
  }
  if (
    occupationId === 'Knight' ||
    occupationId === 'TownGuard' ||
    occupationId === 'RoadPatrol' ||
    occupationId === 'Scout' ||
    occupationId === 'FreelanceAdventurer'
  ) {
    return 'martial_crisp';
  }
  if (
    occupationId === 'CaravanMerchant' ||
    occupationId === 'Grocer' ||
    occupationId === 'Banker' ||
    occupationId === 'Jeweler'
  ) {
    return 'mercantile_persuasive';
  }
  if (
    occupationId === 'TowerMage' ||
    occupationId === 'Alchemist' ||
    occupationId === 'Enchanter' ||
    occupationId === 'Scholar' ||
    occupationId === 'Scribe' ||
    occupationId === 'Cartographer'
  ) {
    if (raceId === 'Elf' || raceId === 'AncientBloodline') {
      return 'mystic_serene';
    }
    return 'scholarly_measured';
  }
  if (
    occupationId === 'Healer' ||
    occupationId === 'Apothecary' ||
    occupationId === 'Herbalist' ||
    (occupationId === 'VillageElder' && (raceId === 'Elf' || raceId === 'AncientBloodline'))
  ) {
    return 'mystic_serene';
  }
  if (
    occupationId === 'Blacksmith' ||
    occupationId === 'Armorsmith' ||
    occupationId === 'Miner' ||
    occupationId === 'Stonemason' ||
    occupationId === 'Lumberjack' ||
    occupationId === 'CharcoalBurner' ||
    occupationId === 'Hunter' ||
    occupationId === 'Gravedigger'
  ) {
    return 'gruff_blunt';
  }

  // Personality & Race modifiers for remaining occupations
  if (raceId === 'Dwarf' || raceId === 'Orc') {
    return personality.sociability >= 70 ? 'folksy_warm' : 'gruff_blunt';
  }
  if (raceId === 'AncientBloodline') {
    return 'mystic_serene';
  }
  if (lifeStage === 'Youth' && personality.curiosity >= 65) {
    return 'youthful_bright';
  }
  if (personality.greed >= 72) {
    return 'mercantile_persuasive';
  }
  if (personality.empathy <= 26 && personality.sociability <= 36) {
    return 'streetwise_guarded';
  }
  const occCat = OCCUPATION_DEFINITIONS[occupationId].category;
  if (occCat === 'magic_scholarship') return 'scholarly_measured';
  return 'folksy_warm';
}

function selectCadence(register: VoiceRegister, personality: NpcPersonality): VoiceCadence {
  if (personality.sociability <= 30) return 'terse';
  switch (register) {
    case 'noble_archaic':
      return 'formal';
    case 'mystic_serene':
      return 'lyrical';
    case 'gruff_blunt':
    case 'martial_crisp':
      return 'direct';
    case 'streetwise_guarded':
      return 'guarded';
    case 'mercantile_persuasive':
    case 'youthful_bright':
      return 'chatty';
    case 'scholarly_measured':
      return 'formal';
    case 'folksy_warm':
      return personality.sociability >= 60 ? 'chatty' : 'direct';
  }
}

function resolvePlayerAddress(params: {
  readonly register: VoiceRegister;
  readonly relationship: NpcRelationshipEdge;
  readonly settlementRep: number;
  readonly playerSocialTier: number;
  readonly lifeStage: LifeStage;
}): string {
  const { register, relationship, settlementRep, playerSocialTier, lifeStage } = params;

  if (relationship.tags.includes('Rival') || relationship.friendship <= -25) {
    if (register === 'noble_archaic') return 'presumptuous wanderer';
    if (register === 'streetwise_guarded') return 'troublemaker';
    return 'rival';
  }
  if (relationship.tags.includes('Partner')) {
    return register === 'noble_archaic' ? 'my dearest heart' : 'my love';
  }
  if (relationship.heartTier >= 6 || relationship.tags.includes('CloseFriend')) {
    if (register === 'gruff_blunt') return 'hearth-kin';
    if (register === 'mystic_serene') return 'cherished friend';
    if (register === 'noble_archaic') return 'most trusted confidant';
    return 'dear friend';
  }
  if (relationship.heartTier >= 3 || settlementRep >= 40) {
    if (register === 'martial_crisp') return 'ally';
    if (register === 'mercantile_persuasive') return 'valued friend';
    return 'friend';
  }
  if (playerSocialTier >= 6) {
    return register === 'gruff_blunt' ? 'highborn' : 'my lord';
  }
  if (lifeStage === 'Elder') {
    return 'young traveler';
  }
  switch (register) {
    case 'noble_archaic':
      return 'citizen';
    case 'mystic_serene':
      return 'wandering soul';
    case 'gruff_blunt':
      return 'stranger';
    case 'mercantile_persuasive':
      return 'good customer';
    case 'streetwise_guarded':
      return 'pal';
    case 'martial_crisp':
      return 'wayfarer';
    case 'scholarly_measured':
      return 'inquirer';
    case 'youthful_bright':
      return 'traveler';
    case 'folksy_warm':
      return 'neighbor';
  }
}

function resolvePersonalityFlavor(personality: NpcPersonality): string {
  if (personality.greed >= 72) {
    return 'Nothing moves in this realm without good coin behind it.';
  }
  if (personality.empathy >= 74) {
    return 'We all fare better when we look out for one another.';
  }
  if (personality.curiosity >= 74) {
    return 'There is always another riddle waiting past the next hilltop.';
  }
  if (personality.courage >= 74) {
    return 'Standing firm beats worrying about shadows every time.';
  }
  if (personality.ambition >= 74) {
    return 'A quiet life is fine for some, yet I mean to leave a lasting mark.';
  }
  if (personality.discipline >= 74) {
    return 'Steady hands and daily rhythm keep the whole town turning.';
  }
  if (personality.sociability <= 28) {
    return 'I prefer brief words and honest work.';
  }
  return 'Every day brings its own small measure of grace.';
}

/**
 * Compositional Voice Matrix resolving Race x SocialClass x Personality x Occupation x Age
 * into a deterministic, distinct linguistic voice profile.
 */
export function resolveNpcVoiceProfile(params: {
  readonly npcId: string;
  readonly raceId: RaceId;
  readonly occupationId: OccupationId;
  readonly socialTier: number;
  readonly lifeStage: LifeStage;
  readonly personality: NpcPersonality;
  readonly relationship: NpcRelationshipEdge;
  readonly settlementRep: number;
  readonly playerSocialTier: number;
}): NpcVoiceProfile {
  const register = selectVoiceRegister(params);
  const cadence = selectCadence(register, params.personality);
  const idioms = RACIAL_IDIOMS[params.raceId];
  // Stable deterministic index per NPC so each resident favors an idiom naturally
  let hash = 0;
  for (let i = 0; i < params.npcId.length; i += 1) {
    hash = (hash * 31 + params.npcId.charCodeAt(i)) >>> 0;
  }
  const racialIdiom = idioms[hash % idioms.length] ?? idioms[0] ?? 'in good faith';
  const playerAddress = resolvePlayerAddress({
    register,
    relationship: params.relationship,
    settlementRep: params.settlementRep,
    playerSocialTier: params.playerSocialTier,
    lifeStage: params.lifeStage,
  });

  return {
    register,
    registerLabel: REGISTER_LABELS[register],
    cadence,
    raceId: params.raceId,
    racialIdiom,
    playerAddress,
    personalityFlavor: resolvePersonalityFlavor(params.personality),
  };
}
