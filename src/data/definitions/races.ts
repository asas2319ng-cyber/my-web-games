import { SeededRNG } from '@/core';

export const RACE_IDS = [
  'Human',
  'Elf',
  'Dwarf',
  'Beastfolk',
  'Orc',
  'AncientBloodline',
] as const;

export type RaceId = (typeof RACE_IDS)[number];

export const LIFE_STAGES = [
  'Infant',
  'Child',
  'Youth',
  'Adult',
  'Elder',
] as const;

export type LifeStage = (typeof LIFE_STAGES)[number];

export type BodyBuild =
  | 'balanced'
  | 'slender'
  | 'stout'
  | 'nimble'
  | 'broad'
  | 'luminous';

export type DistinctVisualFeature =
  | 'none'
  | 'pointed_ears'
  | 'braided_beard'
  | 'beast_ears_tail'
  | 'tusks'
  | 'arcane_crest';

export type HairStyle =
  | 'cropped'
  | 'wavy'
  | 'braided'
  | 'long'
  | 'topknot'
  | 'curly'
  | 'mane'
  | 'regal';

export interface RaceAptitudes {
  readonly magic: number; // 1..10
  readonly physical: number; // 1..10
  readonly craft: number; // 1..10
  readonly agility: number; // 1..10
  readonly social: number; // 1..10
}

export interface RaceStageThresholds {
  readonly child: number;
  readonly youth: number;
  readonly adult: number;
  readonly elder: number;
}

export interface RaceAppearancePalette {
  readonly codePrefix: string;
  readonly skinTones: readonly string[];
  readonly hairColors: readonly string[];
  readonly hairStyles: readonly HairStyle[];
  readonly eyeColors: readonly string[];
  readonly bodyBuild: BodyBuild;
  readonly distinctFeature: DistinctVisualFeature;
}

export interface RaceNameCulture {
  readonly givenNames: readonly string[];
  readonly familyNames: readonly string[];
  readonly surnameConnector: string; // e.g. ' ' or ' of Clan '
}

export interface RaceDefinition {
  readonly id: RaceId;
  readonly displayName: string;
  readonly description: string;
  readonly lifespanRange: readonly [number, number];
  readonly stageThresholds: RaceStageThresholds;
  readonly aptitudes: RaceAptitudes;
  readonly nameCulture: RaceNameCulture;
  readonly appearance: RaceAppearancePalette;
}

export interface NpcAppearance {
  readonly code: string;
  readonly skinTone: string;
  readonly hairColor: string;
  readonly hairStyle: HairStyle;
  readonly eyeColor: string;
  readonly bodyBuild: BodyBuild;
  readonly distinctFeature: DistinctVisualFeature;
  readonly outfitPrimary: string;
  readonly outfitSecondary: string;
  readonly outfitAccent: string;
  readonly headgear: string;
}

export const RACE_DEFINITIONS: Readonly<Record<RaceId, RaceDefinition>> = {
  Human: {
    id: 'Human',
    displayName: 'Human',
    description:
      'Adaptable hearth-builders, traders, and pioneers found across every valley, port, and crown road.',
    lifespanRange: [65, 88],
    stageThresholds: { child: 4, youth: 13, adult: 19, elder: 58 },
    aptitudes: { magic: 6, physical: 6, craft: 7, agility: 6, social: 8 },
    nameCulture: {
      givenNames: [
        'Alden', 'Bram', 'Clara', 'Dorian', 'Elena', 'Rowan', 'Maren', 'Gavin',
        'Tessa', 'Cedric', 'Nora', 'Lukas', 'Sylvie', 'Owen', 'Freya', 'Henrik',
        'Lydia', 'Tomas', 'Isla', 'Corin', 'Wren', 'Milo', 'Hannah', 'Jorah',
      ],
      familyNames: [
        'Miller', 'Ashford', 'Briarwood', 'Thornton', 'Hearthwell', 'brookfield',
        'Fairweather', 'Alder', 'Vance', 'Oakley', 'Harrow', 'Linden',
        'Redfield', 'Mercer', 'Cromwell', 'Whitmore', 'Fletcher', 'Bramble',
      ],
      surnameConnector: ' ',
    },
    appearance: {
      codePrefix: 'HUM',
      skinTones: ['#f6d5b8', '#eac09c', '#d8a378', '#b87d52', '#8c5838', '#683f28'],
      hairColors: ['#2c221e', '#5a3921', '#9c6631', '#d6a85c', '#8c3723', '#a8adb8'],
      hairStyles: ['cropped', 'wavy', 'braided', 'long', 'curly', 'topknot'],
      eyeColors: ['#3b6ea5', '#4b7a47', '#6c4930', '#4f5d6b'],
      bodyBuild: 'balanced',
      distinctFeature: 'none',
    },
  },
  Elf: {
    id: 'Elf',
    displayName: 'Elf',
    description:
      'Long-lived sylvan artisans, archers, and arcane scholars attuned to ancient forests and starlight.',
    lifespanRange: [220, 360],
    stageThresholds: { child: 12, youth: 32, adult: 55, elder: 200 },
    aptitudes: { magic: 9, physical: 5, craft: 8, agility: 9, social: 7 },
    nameCulture: {
      givenNames: [
        'Aelindra', 'Caelum', 'Elowen', 'Faelar', 'Galen', 'Ilyana', 'Lirael', 'Naeris',
        'Orin', 'Sylvara', 'Theren', 'Vaela', 'Aeris', 'Calen', 'Elenya', 'Kaelen',
        'Lyra', 'Myrren', 'Seraphine', 'Tahlion', 'Vaelis', 'Yllara', 'Soren', 'Aranel',
      ],
      familyNames: [
        'Moonwhisper', 'Starbough', 'Silverleaf', 'Dewglade', 'Windrunner', 'Dawnbloom',
        'Lothriel', 'Sunspire', 'Mistveil', 'Fernshade', 'Glimmerbrook', 'Aetherbranch',
        'Nightbreeze', 'Sylvanor', 'Oakhymn', 'Brightdew',
      ],
      surnameConnector: ' ',
    },
    appearance: {
      codePrefix: 'ELF',
      skinTones: ['#f7e3d0', '#eed0b8', '#dfbc9c', '#c9a080', '#e5d4c5'],
      hairColors: ['#e7e2c8', '#d4b86a', '#c9d6e4', '#4e3c2f', '#7a5233', '#96b39d'],
      hairStyles: ['long', 'braided', 'wavy', 'regal', 'topknot'],
      eyeColors: ['#2dd4bf', '#38bdf8', '#a3e635', '#c084fc'],
      bodyBuild: 'slender',
      distinctFeature: 'pointed_ears',
    },
  },
  Dwarf: {
    id: 'Dwarf',
    displayName: 'Dwarf',
    description:
      'Stout mountain smiths, stone-carvers, and brewers renowned for unbreakable craft and deep kinship.',
    lifespanRange: [160, 245],
    stageThresholds: { child: 10, youth: 24, adult: 40, elder: 145 },
    aptitudes: { magic: 4, physical: 8, craft: 10, agility: 5, social: 7 },
    nameCulture: {
      givenNames: [
        'Bardin', 'Dagna', 'Thorek', 'Helga', 'Krag', 'Brynja', 'Gimli', 'Orla',
        'Torin', 'Sigrid', 'Durin', 'Marga', 'Fargrim', 'Astrid', 'Borin', 'Freydis',
        'Kazrik', 'Nora', 'Rurik', 'Valka', 'Ulfgar', 'Ingrid', 'Dain', 'Keldra',
      ],
      familyNames: [
        'Ironfoot', 'Stonehelm', 'Coppervein', 'Deepdelve', 'Anvilborn', 'Frostbeard',
        'Goldpick', 'Granitebrow', 'Forgeheart', 'Runehammer', 'Coalbraid', 'Cragshield',
        'Mithrilhand', 'Ambercask', 'Oathstone', 'Flintlock',
      ],
      surnameConnector: ' ',
    },
    appearance: {
      codePrefix: 'DWF',
      skinTones: ['#ecc4a6', '#dba985', '#c48d68', '#a66e4c', '#e2b699'],
      hairColors: ['#8c3219', '#b85021', '#3b281d', '#c9a66b', '#cbd5e1', '#5c3a21'],
      hairStyles: ['braided', 'cropped', 'curly', 'wavy', 'topknot'],
      eyeColors: ['#b45309', '#475569', '#2563eb', '#3f6212'],
      bodyBuild: 'stout',
      distinctFeature: 'braided_beard',
    },
  },
  Beastfolk: {
    id: 'Beastfolk',
    displayName: 'Beastfolk',
    description:
      'Keen-sensed hunters, sailors, and wanderers blessed with feline, lupine, vulpine, or avian heritage.',
    lifespanRange: [55, 80],
    stageThresholds: { child: 3, youth: 11, adult: 16, elder: 50 },
    aptitudes: { magic: 5, physical: 8, craft: 6, agility: 10, social: 7 },
    nameCulture: {
      givenNames: [
        'Kiba', 'Nala', 'Fenris', 'Sora', 'Reko', 'Tala', 'Vex', 'Lyca',
        'Bramble', 'Kestrel', 'Zuri', 'Orso', 'Pipa', 'Riven', 'Kora', 'Jago',
        'Mina', 'Talon', 'Sable', 'Cinder', 'Rusk', 'Veya', 'Lupa', 'Flint',
      ],
      familyNames: [
        'Swiftpaw', 'Redtail', 'Cloudwing', 'Sunmane', 'Nightclaw', 'Tidefur',
        'Mossstep', 'Brightfang', 'Amberpelt', 'Windear', 'Reedstalker', 'Frostwhisker',
        'Goldcrest', 'Thornhide', 'Briarhound', 'Starfeather',
      ],
      surnameConnector: ' ',
    },
    appearance: {
      codePrefix: 'BST',
      skinTones: ['#d6a674', '#b57b4a', '#8c5a37', '#c7b8a1', '#e0c4a0', '#6d5041'],
      hairColors: ['#c25e28', '#e6c28b', '#332b29', '#7d5b44', '#d8dee9', '#944329'],
      hairStyles: ['mane', 'cropped', 'wavy', 'braided', 'curly'],
      eyeColors: ['#f59e0b', '#10b981', '#eab308', '#38bdf8'],
      bodyBuild: 'nimble',
      distinctFeature: 'beast_ears_tail',
    },
  },
  Orc: {
    id: 'Orc',
    displayName: 'Orc',
    description:
      'Resilient frontier warriors, volcanic smiths, and proud clan-wardens who value strength, honor, and craft.',
    lifespanRange: [52, 76],
    stageThresholds: { child: 3, youth: 11, adult: 16, elder: 48 },
    aptitudes: { magic: 4, physical: 10, craft: 8, agility: 6, social: 6 },
    nameCulture: {
      givenNames: [
        'Grom', 'Shura', 'Karg', 'Mogra', 'Durok', 'Baga', 'Torg', 'Urzul',
        'Ruk', 'Zogra', 'Brak', 'Yasha', 'Vorg', 'Narga', 'Korr', 'Sura',
        'Draz', 'Ghorza', 'Malk', 'Thrum', 'Kragga', 'Ogrum', 'Vexra', 'Brug',
      ],
      familyNames: [
        'Ironjaw', 'Ashfist', 'Stonebreaker', 'Emberhorn', 'Redtusk', 'Basaltblood',
        'Forgefang', 'Thunderstep', 'Cinderback', 'Warbanner', 'Cragborn', 'Slaghammer',
        'Bloodoak', 'Stormaxe', 'Duskhide', 'Bonecarver',
      ],
      surnameConnector: ' ',
    },
    appearance: {
      codePrefix: 'ORC',
      skinTones: ['#6d8c5a', '#5b7a4b', '#7c9463', '#4f6b47', '#86946b'],
      hairColors: ['#1c1917', '#3a2a22', '#522920', '#9ca3af', '#2b303a'],
      hairStyles: ['topknot', 'braided', 'cropped', 'mane', 'long'],
      eyeColors: ['#f97316', '#eab308', '#ef4444', '#84cc16'],
      bodyBuild: 'broad',
      distinctFeature: 'tusks',
    },
  },
  AncientBloodline: {
    id: 'AncientBloodline',
    displayName: 'Ancient Bloodline',
    description:
      'Heirs of primordial ley-line dynasties bearing luminous eyes, arcane resonance, and mythic memory.',
    lifespanRange: [150, 260],
    stageThresholds: { child: 9, youth: 24, adult: 42, elder: 150 },
    aptitudes: { magic: 10, physical: 6, craft: 8, agility: 7, social: 9 },
    nameCulture: {
      givenNames: [
        'Aurelion', 'Celestia', 'Vespera', 'Lucian', 'Seren', 'Zephyrus', 'Nyx', 'Valerius',
        'Astrid', 'Orion', 'Cassiope', 'Evander', 'Solene', 'Thalios', 'Ariadne', 'Caelestis',
        'Isolde', 'Draconis', 'Lyris', 'Sovereign', 'Vaelen', 'Eos', 'Hyperion', 'Selene',
      ],
      familyNames: [
        'Aetherion', 'Starcrest', 'Leyweaver', 'Dawnspire', 'Chronos', 'Lumenhart',
        'Voidwatcher', 'Solarix', 'Astralborn', 'Runekeeper', 'Vesperwind', 'Crystalkin',
        'Suncrown', 'Arcanor', 'Mythveil', 'Celestiar',
      ],
      surnameConnector: ' ',
    },
    appearance: {
      codePrefix: 'ANC',
      skinTones: ['#efe4f7', '#e5d4ec', '#d8c4e0', '#f3e5d8', '#c8b8d6'],
      hairColors: ['#e2e8f0', '#c4b5fd', '#7dd3fc', '#fde68a', '#312e81', '#f5d0fe'],
      hairStyles: ['regal', 'long', 'wavy', 'braided', 'topknot'],
      eyeColors: ['#a855f7', '#38bdf8', '#facc15', '#ec4899'],
      bodyBuild: 'luminous',
      distinctFeature: 'arcane_crest',
    },
  },
};

export function getRaceDefinition(raceId: RaceId): RaceDefinition {
  return RACE_DEFINITIONS[raceId];
}

export function resolveLifeStage(raceId: RaceId, ageYears: number): LifeStage {
  const { stageThresholds } = RACE_DEFINITIONS[raceId];
  if (ageYears < stageThresholds.child) return 'Infant';
  if (ageYears < stageThresholds.youth) return 'Child';
  if (ageYears < stageThresholds.adult) return 'Youth';
  if (ageYears < stageThresholds.elder) return 'Adult';
  return 'Elder';
}

export function sampleAgeForStage(
  raceId: RaceId,
  stage: LifeStage,
  rng: SeededRNG
): number {
  const def = RACE_DEFINITIONS[raceId];
  const t = def.stageThresholds;
  switch (stage) {
    case 'Infant':
      return rng.nextInt(0, Math.max(0, t.child - 1));
    case 'Child':
      return rng.nextInt(t.child, Math.max(t.child, t.youth - 1));
    case 'Youth':
      return rng.nextInt(t.youth, Math.max(t.youth, t.adult - 1));
    case 'Adult':
      return rng.nextInt(t.adult, Math.max(t.adult, t.elder - 1));
    case 'Elder':
      return rng.nextInt(t.elder, Math.max(t.elder, def.lifespanRange[0] + 6));
  }
}

function capitalizeWord(word: string): string {
  if (word.length === 0) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function generateCulturalName(
  raceId: RaceId,
  rng: SeededRNG,
  familyNameOverride?: string
): { readonly givenName: string; readonly familyName: string; readonly fullName: string } {
  const culture = RACE_DEFINITIONS[raceId].nameCulture;
  const givenName = capitalizeWord(rng.pick(culture.givenNames));
  const familyName = capitalizeWord(familyNameOverride ?? rng.pick(culture.familyNames));
  return {
    givenName,
    familyName,
    fullName: `${givenName}${culture.surnameConnector}${familyName}`,
  };
}

export function generateNpcAppearance(params: {
  readonly raceId: RaceId;
  readonly socialTier: number;
  readonly outfitPrimary: string;
  readonly outfitSecondary: string;
  readonly outfitAccent: string;
  readonly headgear: string;
  readonly rng: SeededRNG;
}): NpcAppearance {
  const { raceId, socialTier, outfitPrimary, outfitSecondary, outfitAccent, headgear, rng } =
    params;
  const palette = RACE_DEFINITIONS[raceId].appearance;

  const skinIdx = rng.nextInt(0, palette.skinTones.length - 1);
  const hairColorIdx = rng.nextInt(0, palette.hairColors.length - 1);
  const hairStyleIdx = rng.nextInt(0, palette.hairStyles.length - 1);
  const eyeIdx = rng.nextInt(0, palette.eyeColors.length - 1);
  const variantTag = rng.nextInt(10, 99);

  const skinTone = palette.skinTones[skinIdx] ?? '#eac09c';
  const hairColor = palette.hairColors[hairColorIdx] ?? '#5a3921';
  const hairStyle = palette.hairStyles[hairStyleIdx] ?? 'cropped';
  const eyeColor = palette.eyeColors[eyeIdx] ?? '#3b6ea5';

  const code = `${palette.codePrefix}-S${skinIdx}-H${hairStyleIdx}C${hairColorIdx}-E${eyeIdx}-T${socialTier}-${variantTag}`;

  return {
    code,
    skinTone,
    hairColor,
    hairStyle,
    eyeColor,
    bodyBuild: palette.bodyBuild,
    distinctFeature: palette.distinctFeature,
    outfitPrimary,
    outfitSecondary,
    outfitAccent,
    headgear,
  };
}
