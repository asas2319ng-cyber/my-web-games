import { NpcId, OvernightPassPayload, SeededRNG } from '@/core';
import {
  OCCUPATION_DEFINITIONS,
  OccupationId,
  SETTLEMENT_OCCUPATION_PROFILES,
} from '@/data/definitions/occupations';
import {
  RACE_DEFINITIONS,
  RaceId,
  generateCulturalName,
  resolveLifeStage,
} from '@/data/definitions/races';
import {
  NpcPersonality,
  PERSONALITY_DIMENSIONS,
  PersonalityDimension,
} from '@/data/schemas/npcPhase3Schema';
import { recordNpcMemory } from '@/simulation/npc/MemorySystem';
import {
  createLifecycleNpcDescriptor,
  registerNpcInPopulation,
  updateNpcOccupationInPopulation,
} from '@/simulation/population/PopulationGenerator';
import { NpcRosterDescriptor } from '@/simulation/population/types';
import {
  BloodlineTraitId,
  EducationCurriculumId,
  EducationProgress,
  FamilyDynasty,
  FamilyMemberRecord,
  FamilyMutableContext,
  InheritedAttributes,
  InheritedTraitsProfile,
  MAGIC_SCHOOL_IDS,
  MagicSchoolId,
  SocialClassTier,
} from '@/simulation/family/FamilyTypes';
import { SettlementNode } from '@/world/types';

export const DEFAULT_PREGNANCY_TERM_DAYS = 28; // 1 full 28-day season
export const MAX_CHILDREN_PER_COUPLE = 3;

const EDUCATOR_OCCUPATIONS: readonly OccupationId[] = [
  'Scholar',
  'Scribe',
  'Healer',
  'TowerMage',
  'Cartographer',
];

const ARCANE_OCCUPATIONS: readonly OccupationId[] = [
  'TowerMage',
  'Enchanter',
  'Alchemist',
  'Apothecary',
  'Scholar',
];

function clampAttr(val: number): number {
  return Math.max(1, Math.min(100, Math.round(val)));
}

function clamp0100(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function pickPrimarySchoolForRaceAndOccupation(
  raceId: RaceId,
  occupationId: OccupationId,
  rng: SeededRNG
): MagicSchoolId {
  if (raceId === 'AncientBloodline' || occupationId === 'TowerMage') {
    return rng.pick(['Aethermancy', 'Luminomancy', 'Pyromancy'] as const);
  }
  if (raceId === 'Elf' || occupationId === 'Herbalist' || occupationId === 'Farmer') {
    return rng.pick(['Geomancy', 'Luminomancy', 'Aeromancy'] as const);
  }
  if (raceId === 'Dwarf' || raceId === 'Orc' || occupationId === 'Blacksmith') {
    return rng.pick(['Pyromancy', 'Geomancy'] as const);
  }
  if (occupationId === 'Healer' || occupationId === 'Apothecary') {
    return 'Luminomancy';
  }
  if (occupationId === 'Fisher') {
    return rng.pick(['Hydromancy', 'Aeromancy'] as const);
  }
  return rng.pick(MAGIC_SCHOOL_IDS);
}

function topPersonalityTendencies(personality: NpcPersonality): readonly PersonalityDimension[] {
  const scored = PERSONALITY_DIMENSIONS.map((dim) => ({
    dim,
    score: personality[dim],
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 2).map((s) => s.dim);
}

/**
 * Derives deterministic baseline InheritedTraitsProfile for Year-1 seeded founders and immigrating pioneers.
 */
export function deriveBaselineInheritedTraits(params: {
  readonly npc: NpcRosterDescriptor;
  readonly socialClass: SocialClassTier;
  readonly rng: SeededRNG;
}): InheritedTraitsProfile {
  const { npc, socialClass, rng } = params;
  const raceDef = RACE_DEFINITIONS[npc.raceId];
  const apt = raceDef.aptitudes;
  const occCat = OCCUPATION_DEFINITIONS[npc.occupationId].category;

  const strength = clampAttr(
    apt.physical * 8.5 +
      (occCat === 'adventure_military' || occCat === 'agriculture_resource' ? 12 : 0) +
      rng.nextInt(-8, 10)
  );
  const dexterity = clampAttr(
    apt.agility * 8.5 +
      (occCat === 'craft_processing' || occCat === 'service_commerce' ? 9 : 0) +
      rng.nextInt(-8, 10)
  );
  const intelligence = clampAttr(
    apt.magic * 4.5 +
      npc.personality.curiosity * 0.45 +
      (occCat === 'magic_scholarship' ? 16 : 0) +
      rng.nextInt(-6, 10)
  );
  const vitality = clampAttr(apt.physical * 8 + 10 + rng.nextInt(-8, 10));
  const charisma = clampAttr(
    apt.social * 8 + npc.personality.sociability * 0.15 + (socialClass >= 5 ? 10 : 0) + rng.nextInt(-7, 9)
  );
  const craftsmanship = clampAttr(
    apt.craft * 8.5 + (occCat === 'craft_processing' ? 14 : 0) + rng.nextInt(-7, 10)
  );

  const bloodlines: BloodlineTraitId[] = [];
  if (npc.raceId === 'AncientBloodline') {
    bloodlines.push('ancient_ley_resonance');
  } else if (npc.raceId === 'Elf' && rng.nextFloat() < 0.45) {
    bloodlines.push('sylvan_starlight');
  } else if ((npc.raceId === 'Dwarf' || npc.raceId === 'Orc') && craftsmanship >= 76) {
    bloodlines.push('mountain_forge_heart');
  } else if (npc.raceId === 'Beastfolk' && dexterity >= 78) {
    bloodlines.push('wild_alpha_instinct');
  }

  if (socialClass === 7) {
    bloodlines.push('sovereign_crown_blood', 'noble_crest');
  } else if (socialClass === 6) {
    bloodlines.push('noble_crest');
  } else if (craftsmanship >= 82 && occCat === 'craft_processing') {
    bloodlines.push('master_artisan_lineage');
  }

  const baseMagic =
    apt.magic * 7.8 +
    (occCat === 'magic_scholarship' ? 18 : 0) +
    (bloodlines.includes('ancient_ley_resonance') ? 14 : 0) +
    rng.nextInt(-8, 10);

  const primarySchool = pickPrimarySchoolForRaceAndOccupation(npc.raceId, npc.occupationId, rng);
  const secondaryCandidate = rng.pick(MAGIC_SCHOOL_IDS);

  return {
    attributes: {
      strength,
      dexterity,
      intelligence,
      vitality,
      charisma,
      craftsmanship,
    },
    magicAffinity: {
      score: clamp0100(baseMagic),
      primarySchool,
      ...(secondaryCandidate !== primarySchool ? { secondarySchool: secondaryCandidate } : {}),
    },
    personalityTendencies: topPersonalityTendencies(npc.personality),
    bloodlineTraits: Array.from(new Set(bloodlines)),
  };
}

/**
 * Blends 7-dimension NpcPersonality from both parents with organic individuality variance.
 */
export function blendInheritedPersonality(
  parentA: NpcPersonality,
  parentB: NpcPersonality,
  rng: SeededRNG
): NpcPersonality {
  const blendDim = (a: number, b: number): number =>
    clamp0100(a * 0.46 + b * 0.46 + 50 * 0.08 + rng.nextInt(-11, 11));

  const ambition = blendDim(parentA.ambition, parentB.ambition);
  const empathy = blendDim(parentA.empathy, parentB.empathy);
  const courage = blendDim(parentA.courage, parentB.courage);
  const sociability = blendDim(parentA.sociability, parentB.sociability);
  const discipline = blendDim(parentA.discipline, parentB.discipline);
  const greed = blendDim(parentA.greed, parentB.greed);
  const curiosity = blendDim(parentA.curiosity, parentB.curiosity);

  const combinedTags = Array.from(new Set([...parentA.traitTags, ...parentB.traitTags]));
  const inheritedTags: string[] = [];
  for (const tag of combinedTags) {
    if (inheritedTags.length >= 3) break;
    if (rng.nextFloat() < 0.65) {
      inheritedTags.push(tag);
    }
  }
  if (inheritedTags.length === 0 && combinedTags[0] !== undefined) {
    inheritedTags.push(combinedTags[0]);
  }

  return {
    ambition,
    empathy,
    courage,
    sociability,
    discipline,
    greed,
    curiosity,
    traitTags: inheritedTags,
  };
}

/**
 * Computes genetic & dynastic InheritedTraitsProfile for a newborn child from Parent A, Parent B, and Dynasty.
 * Transmits Attributes, Magic Affinity & Arcane School, Personality Tendencies, and Special Bloodlines
 * (Ancient Bloodline, Noble Crest, Sovereign Crown, Master Artisan, etc.).
 */
export function computeChildInheritedTraits(params: {
  readonly parentA: FamilyMemberRecord;
  readonly parentB: FamilyMemberRecord;
  readonly childRaceId: RaceId;
  readonly childPersonality: NpcPersonality;
  readonly dynasty: FamilyDynasty;
  readonly rng: SeededRNG;
}): InheritedTraitsProfile {
  const { parentA, parentB, childRaceId, childPersonality, dynasty, rng } = params;
  const raceApt = RACE_DEFINITIONS[childRaceId].aptitudes;
  const attrA = parentA.inheritedTraits.attributes;
  const attrB = parentB.inheritedTraits.attributes;

  const inheritBloodlines = new Set<BloodlineTraitId>();

  // 1. Special Bloodline transmission (Ancient Bloodline, Noble Houses, Master Lineages)
  if (
    childRaceId === 'AncientBloodline' ||
    parentA.raceId === 'AncientBloodline' ||
    parentB.raceId === 'AncientBloodline' ||
    parentA.inheritedTraits.bloodlineTraits.includes('ancient_ley_resonance') ||
    parentB.inheritedTraits.bloodlineTraits.includes('ancient_ley_resonance')
  ) {
    inheritBloodlines.add('ancient_ley_resonance');
  }

  if (dynasty.socialClass >= 7 || dynasty.bloodlineTraits.includes('sovereign_crown_blood')) {
    inheritBloodlines.add('sovereign_crown_blood');
    inheritBloodlines.add('noble_crest');
  } else if (
    dynasty.socialClass >= 6 ||
    parentA.inheritedTraits.bloodlineTraits.includes('noble_crest') ||
    parentB.inheritedTraits.bloodlineTraits.includes('noble_crest')
  ) {
    inheritBloodlines.add('noble_crest');
  }

  for (const trait of [
    ...parentA.inheritedTraits.bloodlineTraits,
    ...parentB.inheritedTraits.bloodlineTraits,
    ...dynasty.bloodlineTraits,
  ]) {
    if (
      trait === 'master_artisan_lineage' ||
      trait === 'sylvan_starlight' ||
      trait === 'mountain_forge_heart' ||
      trait === 'wild_alpha_instinct'
    ) {
      if (rng.nextFloat() < 0.82) {
        inheritBloodlines.add(trait);
      }
    }
  }

  const blendAttr = (valA: number, valB: number, raceBase10: number, bonus = 0): number =>
    clampAttr(valA * 0.44 + valB * 0.44 + raceBase10 * 1.1 + bonus + rng.nextInt(-7, 8));

  const attributes: InheritedAttributes = {
    strength: blendAttr(attrA.strength, attrB.strength, raceApt.physical),
    dexterity: blendAttr(
      attrA.dexterity,
      attrB.dexterity,
      raceApt.agility,
      inheritBloodlines.has('sylvan_starlight') || inheritBloodlines.has('wild_alpha_instinct') ? 6 : 0
    ),
    intelligence: blendAttr(attrA.intelligence, attrB.intelligence, raceApt.magic),
    vitality: blendAttr(
      attrA.vitality,
      attrB.vitality,
      raceApt.physical,
      inheritBloodlines.has('mountain_forge_heart') ? 7 : 0
    ),
    charisma: blendAttr(
      attrA.charisma,
      attrB.charisma,
      raceApt.social,
      inheritBloodlines.has('noble_crest') ? 6 : 0
    ),
    craftsmanship: blendAttr(
      attrA.craftsmanship,
      attrB.craftsmanship,
      raceApt.craft,
      inheritBloodlines.has('master_artisan_lineage') ? 8 : 0
    ),
  };

  if (
    attributes.craftsmanship >= 80 &&
    OCCUPATION_DEFINITIONS[dynasty.traditionOccupation].category === 'craft_processing'
  ) {
    inheritBloodlines.add('master_artisan_lineage');
  }

  // 2. Magic Affinity & School Inheritance
  const magicParentAvg =
    (parentA.inheritedTraits.magicAffinity.score + parentB.inheritedTraits.magicAffinity.score) *
    0.5;
  const grimoireBonus = Math.min(10, dynasty.familyGrimoires.length * 4);
  const leyBonus = inheritBloodlines.has('ancient_ley_resonance') ? 14 : 0;
  const magicScore = clamp0100(
    magicParentAvg * 0.76 + raceApt.magic * 2.2 + grimoireBonus + leyBonus + rng.nextInt(-8, 10)
  );

  const primarySchool =
    rng.nextFloat() < 0.5
      ? parentA.inheritedTraits.magicAffinity.primarySchool
      : parentB.inheritedTraits.magicAffinity.primarySchool;
  const otherParentSchool =
    primarySchool === parentA.inheritedTraits.magicAffinity.primarySchool
      ? parentB.inheritedTraits.magicAffinity.primarySchool
      : parentA.inheritedTraits.magicAffinity.primarySchool;

  const bloodlineList = Array.from(inheritBloodlines);
  for (const b of bloodlineList) {
    if (!dynasty.bloodlineTraits.includes(b)) {
      dynasty.bloodlineTraits.push(b);
    }
  }

  return {
    attributes,
    magicAffinity: {
      score: magicScore,
      primarySchool,
      ...(otherParentSchool !== primarySchool ? { secondarySchool: otherParentSchool } : {}),
    },
    personalityTendencies: topPersonalityTendencies(childPersonality),
    bloodlineTraits: bloodlineList,
  };
}

function findLocalScholarOrEducator(
  ctx: FamilyMutableContext,
  settlementId: SettlementNode['id'],
  excludeIds: readonly NpcId[]
): NpcRosterDescriptor | null {
  const roster = ctx.population.rosterBySettlement.get(settlementId);
  if (roster === undefined) return null;

  for (const preferredOcc of EDUCATOR_OCCUPATIONS) {
    for (const npcId of roster.npcIds) {
      if (excludeIds.includes(npcId)) continue;
      const candidate = ctx.population.npcById.get(npcId);
      if (
        candidate !== undefined &&
        candidate.occupationId === preferredOcc &&
        (candidate.lifeStage === 'Adult' || candidate.lifeStage === 'Elder')
      ) {
        return candidate;
      }
    }
  }
  return null;
}

function findLocalMasterForOccupation(
  ctx: FamilyMutableContext,
  settlementId: SettlementNode['id'],
  targetOccupationId: OccupationId,
  parentIds: readonly NpcId[]
): NpcRosterDescriptor | null {
  // Prefer apprenticing directly with a living parent who practices the craft (or any adult craft parent)
  for (const pid of parentIds) {
    const parentNpc = ctx.population.npcById.get(pid);
    if (parentNpc !== undefined && parentNpc.occupationId === targetOccupationId) {
      return parentNpc;
    }
  }

  const roster = ctx.population.rosterBySettlement.get(settlementId);
  if (roster !== undefined) {
    for (const npcId of roster.npcIds) {
      const candidate = ctx.population.npcById.get(npcId);
      if (
        candidate !== undefined &&
        candidate.occupationId === targetOccupationId &&
        (candidate.lifeStage === 'Adult' || candidate.lifeStage === 'Elder')
      ) {
        return candidate;
      }
    }
  }

  for (const pid of parentIds) {
    const parentNpc = ctx.population.npcById.get(pid);
    if (parentNpc !== undefined) {
      return parentNpc;
    }
  }

  return null;
}

function chooseApprenticeshipTarget(params: {
  readonly ctx: FamilyMutableContext;
  readonly member: FamilyMemberRecord;
  readonly dynasty: FamilyDynasty;
  readonly settlement: SettlementNode;
  readonly rng: SeededRNG;
}): {
  readonly curriculum: EducationCurriculumId;
  readonly targetOccupationId: OccupationId;
  readonly mentor: NpcRosterDescriptor | null;
} {
  const { ctx, member, dynasty, settlement, rng } = params;
  const traits = member.inheritedTraits;

  // 1. High Magic Affinity + available arcane/scholar mentor -> Arcane Tutelage
  if (traits.magicAffinity.score >= 76) {
    const scholarOrMage = findLocalScholarOrEducator(ctx, settlement.id, [member.npcId]);
    if (scholarOrMage !== null && ARCANE_OCCUPATIONS.includes(scholarOrMage.occupationId)) {
      return {
        curriculum: 'arcane_tutelage',
        targetOccupationId: scholarOrMage.occupationId,
        mentor: scholarOrMage,
      };
    }
  }

  // 2. Strong Scholar curiosity + local Scholar -> Scholar Academics
  if (
    traits.attributes.intelligence >= 78 &&
    member.parentIds.every((pid) => ctx.members.get(pid)?.occupationId !== dynasty.traditionOccupation)
  ) {
    const scholar = findLocalScholarOrEducator(ctx, settlement.id, [member.npcId]);
    if (scholar !== null && scholar.occupationId === 'Scholar') {
      return {
        curriculum: 'scholar_academics',
        targetOccupationId: 'Scholar',
        mentor: scholar,
      };
    }
  }

  // 3. Default & primary generational pillar (~75%+): Apprentice under parent/master to inherit family traditionOccupation!
  let targetOcc: OccupationId = dynasty.traditionOccupation;
  for (const pid of member.parentIds) {
    const pRec = ctx.members.get(pid);
    if (pRec !== undefined && rng.nextFloat() < 0.75) {
      targetOcc = pRec.occupationId;
      break;
    }
  }

  // Avoid queuing unique civic roles as direct graduation targets unless Royal/Noble heir
  if (targetOcc === 'VillageElder') {
    targetOcc = findLocalScholarOrEducator(ctx, settlement.id, [member.npcId]) !== null ? 'Scholar' : 'Farmer';
  } else if (targetOcc === 'Royalty' && settlement.type !== 'RoyalCapital') {
    targetOcc = 'NobleLord';
  } else if (targetOcc === 'GuildReceptionist' && !settlement.hasGuildHall) {
    targetOcc = 'Scribe';
  }

  const mentor = findLocalMasterForOccupation(ctx, settlement.id, targetOcc, member.parentIds);
  const occCategory = OCCUPATION_DEFINITIONS[targetOcc].category;
  const curriculum: EducationCurriculumId =
    occCategory === 'adventure_military'
      ? 'martial_squire'
      : occCategory === 'magic_scholarship'
        ? 'scholar_academics'
        : 'family_trade_apprenticeship';

  return {
    curriculum,
    targetOccupationId: targetOcc,
    mentor,
  };
}

export function createInitialEducationForStage(params: {
  readonly ctx: FamilyMutableContext;
  readonly member: FamilyMemberRecord;
  readonly dynasty: FamilyDynasty;
  readonly settlement: SettlementNode;
  readonly rng: SeededRNG;
}): EducationProgress {
  const { ctx, member, dynasty, settlement, rng } = params;

  if (member.lifeStage === 'Infant') {
    return {
      curriculum: 'early_childhood',
      mentorNpcId: member.parentIds[0] ?? null,
      mentorName:
        member.parentIds[0] !== undefined
          ? ctx.members.get(member.parentIds[0])?.fullName ?? null
          : null,
      targetOccupationId: dynasty.traditionOccupation,
      progress01: 0,
      lessonsCompleted: 0,
      graduated: false,
    };
  }

  if (member.lifeStage === 'Child') {
    const educator =
      findLocalScholarOrEducator(ctx, settlement.id, [member.npcId]) ??
      (member.parentIds[0] !== undefined
        ? ctx.population.npcById.get(member.parentIds[0]) ?? null
        : null);
    return {
      curriculum: 'scholar_academics',
      mentorNpcId: educator?.id ?? null,
      mentorName: educator?.fullName ?? null,
      targetOccupationId: dynasty.traditionOccupation,
      progress01: Number((0.15 + rng.nextFloat() * 0.45).toFixed(2)),
      lessonsCompleted: rng.nextInt(3, 18),
      graduated: false,
    };
  }

  if (member.lifeStage === 'Youth') {
    const chosen = chooseApprenticeshipTarget({ ctx, member, dynasty, settlement, rng });
    return {
      curriculum: chosen.curriculum,
      mentorNpcId: chosen.mentor?.id ?? null,
      mentorName: chosen.mentor?.fullName ?? null,
      targetOccupationId: chosen.targetOccupationId,
      progress01: Number((0.35 + rng.nextFloat() * 0.5).toFixed(2)),
      lessonsCompleted: rng.nextInt(14, 42),
      graduated: false,
    };
  }

  return {
    curriculum: 'family_trade_apprenticeship',
    mentorNpcId: null,
    mentorName: null,
    targetOccupationId: member.occupationId,
    progress01: 1,
    lessonsCompleted: 60,
    graduated: true,
  };
}

function resolveAvailableAdultOccupation(
  ctx: FamilyMutableContext,
  settlement: SettlementNode,
  desiredOccupation: OccupationId,
  dynastyTradition: OccupationId,
  rng: SeededRNG
): OccupationId {
  const roster = ctx.population.rosterBySettlement.get(settlement.id);
  const canTake = (occ: OccupationId): boolean => {
    if (occ === 'GuildReceptionist' && !settlement.hasGuildHall) return false;
    if (occ === 'Royalty' && settlement.type !== 'RoyalCapital') return false;
    const def = OCCUPATION_DEFINITIONS[occ];
    if (def.maxPerSettlement !== undefined) {
      const current = roster?.occupationCounts[occ] ?? 0;
      if (current >= def.maxPerSettlement) return false;
    }
    return true;
  };

  if (canTake(desiredOccupation)) return desiredOccupation;
  if (canTake(dynastyTradition)) return dynastyTradition;

  const profile = SETTLEMENT_OCCUPATION_PROFILES[settlement.type];
  const candidates = profile.weightedPool
    .map((w) => w.occupation)
    .filter((occ) => canTake(occ));
  if (candidates.length > 0) {
    return rng.pick(candidates);
  }
  return 'Farmer';
}

/**
 * Advances daily Education & Apprenticeship lessons and processes 112-day/year life-stage transitions:
 * Infant -> Child (Scholar schooling) -> Youth (Apprenticeship) -> Adult (Occupation graduation) -> Elder.
 */
export function runOvernightEducationAndGrowthPass(
  ctx: FamilyMutableContext,
  transition: OvernightPassPayload,
  rng: SeededRNG
): {
  readonly educationLessonsTaught: number;
  readonly apprenticeshipsEnrolled: number;
  readonly graduationsCompleted: number;
} {
  let educationLessonsTaught = 0;
  let apprenticeshipsEnrolled = 0;
  let graduationsCompleted = 0;

  for (const npc of ctx.population.allNpcs) {
    const member = ctx.members.get(npc.id);
    if (member === undefined || member.status !== 'alive') continue;

    const prevStage = member.lifeStage;
    member.ageYears = npc.ageYears;
    const currentStage = resolveLifeStage(npc.raceId, npc.ageYears);
    npc.lifeStage = currentStage;
    member.lifeStage = currentStage;

    const settlement =
      ctx.world.settlementById.get(member.homeSettlementId) ?? ctx.world.settlements[0];
    const dynasty = ctx.dynasties.get(member.currentFamilyId);
    if (settlement === undefined || dynasty === undefined) continue;

    // Repair mentor reference if mentor passed away
    if (
      member.education.mentorNpcId !== null &&
      !ctx.population.npcById.has(member.education.mentorNpcId)
    ) {
      member.education.mentorNpcId = null;
    }

    // 1. Transition: Infant -> Child (Enroll with Scholar or Parent)
    if (prevStage === 'Infant' && currentStage === 'Child') {
      const educator =
        findLocalScholarOrEducator(ctx, settlement.id, [member.npcId]) ??
        (member.parentIds[0] !== undefined
          ? ctx.population.npcById.get(member.parentIds[0]) ?? null
          : null);
      member.education = {
        curriculum:
          member.inheritedTraits.magicAffinity.score >= 78 ? 'arcane_tutelage' : 'scholar_academics',
        mentorNpcId: educator?.id ?? null,
        mentorName: educator?.fullName ?? null,
        targetOccupationId: dynasty.traditionOccupation,
        progress01: 0.05,
        lessonsCompleted: 1,
        graduated: false,
      };
      npc.settlementRoleTitle = `Pupil of ${settlement.name}`;
      npc.isDeltaDirty = true;

      if (educator !== null) {
        ctx.relationships.applyNpcToNpcInteraction({
          npcAId: educator.id,
          npcBId: member.npcId,
          delta: { friendship: 14, trust: 16, respect: 20 },
          tagsForA: ['Disciple'],
          tagsForB: ['Master'],
          currentTotalDay: transition.totalDaysElapsed,
        });
      }

      ctx.appendDynastyChronicle(dynasty.familyId, {
        year: transition.toYear,
        season: transition.toSeason,
        day: transition.toDay,
        totalDayStamp: transition.totalDaysElapsed,
        category: 'education',
        summary: `${member.fullName} came of school age and began studies under ${educator?.fullName ?? 'family hearth tutelage'}.`,
        primaryNpcId: member.npcId,
        ...(educator !== null ? { secondaryNpcId: educator.id } : {}),
      });
    }

    // 2. Transition: Child -> Youth (Begin Formal Apprenticeship!)
    if ((prevStage === 'Child' || prevStage === 'Infant') && currentStage === 'Youth') {
      const chosen = chooseApprenticeshipTarget({
        ctx,
        member,
        dynasty,
        settlement,
        rng: rng.fork(`apprentice:${member.npcId}:${transition.totalDaysElapsed}`),
      });

      member.education = {
        curriculum: chosen.curriculum,
        mentorNpcId: chosen.mentor?.id ?? null,
        mentorName: chosen.mentor?.fullName ?? null,
        targetOccupationId: chosen.targetOccupationId,
        progress01: Math.max(0.25, member.education.progress01 * 0.5),
        lessonsCompleted: member.education.lessonsCompleted + 1,
        graduated: false,
      };

      const targetDef = OCCUPATION_DEFINITIONS[chosen.targetOccupationId];
      npc.settlementRoleTitle = `Apprentice ${targetDef.displayName}`;
      if (chosen.mentor !== null) {
        npc.workplaceLocationId = chosen.mentor.workplaceLocationId;
        ctx.relationships.applyNpcToNpcInteraction({
          npcAId: chosen.mentor.id,
          npcBId: member.npcId,
          delta: { friendship: 16, trust: 20, respect: 26 },
          tagsForA: ['Disciple'],
          tagsForB: ['Master'],
          currentTotalDay: transition.totalDaysElapsed,
        });
      }
      npc.isDeltaDirty = true;
      apprenticeshipsEnrolled += 1;

      ctx.appendDynastyChronicle(dynasty.familyId, {
        year: transition.toYear,
        season: transition.toSeason,
        day: transition.toDay,
        totalDayStamp: transition.totalDaysElapsed,
        category: 'education',
        summary: `${member.fullName} entered youth apprenticeship as an Apprentice ${targetDef.displayName} under ${chosen.mentor?.fullName ?? 'the local guild'}.`,
        primaryNpcId: member.npcId,
        ...(chosen.mentor !== null ? { secondaryNpcId: chosen.mentor.id } : {}),
      });
    }

    // 3. Daily Overnight Study & Apprenticeship Practice for Child & Youth
    if (
      (currentStage === 'Child' || currentStage === 'Youth') &&
      !member.education.graduated
    ) {
      if (member.education.mentorNpcId === null) {
        const replacement =
          currentStage === 'Child'
            ? findLocalScholarOrEducator(ctx, settlement.id, [member.npcId])
            : findLocalMasterForOccupation(
                ctx,
                settlement.id,
                member.education.targetOccupationId,
                member.parentIds
              );
        if (replacement !== null) {
          member.education.mentorNpcId = replacement.id;
          member.education.mentorName = replacement.fullName;
        }
      }

      const artisanBonus = member.inheritedTraits.bloodlineTraits.includes('master_artisan_lineage')
        ? 0.008
        : 0;
      const step = (currentStage === 'Youth' ? 0.022 : 0.014) + artisanBonus;
      member.education.progress01 = Number(Math.min(1, member.education.progress01 + step).toFixed(3));
      member.education.lessonsCompleted += 1;
      educationLessonsTaught += 1;

      // Every 14 lessons, refine inherited attributes through real education!
      if (member.education.lessonsCompleted % 14 === 0) {
        const attrs = member.inheritedTraits.attributes;
        if (member.education.curriculum === 'scholar_academics') {
          attrs.intelligence = clampAttr(attrs.intelligence + 1);
          attrs.charisma = clampAttr(attrs.charisma + 1);
        } else if (member.education.curriculum === 'arcane_tutelage') {
          attrs.intelligence = clampAttr(attrs.intelligence + 1);
          member.inheritedTraits.magicAffinity.score = clamp0100(
            member.inheritedTraits.magicAffinity.score + 1
          );
        } else if (member.education.curriculum === 'martial_squire') {
          attrs.strength = clampAttr(attrs.strength + 1);
          attrs.vitality = clampAttr(attrs.vitality + 1);
        } else {
          attrs.craftsmanship = clampAttr(attrs.craftsmanship + 1);
          attrs.dexterity = clampAttr(attrs.dexterity + 1);
        }
      }
    }

    // 4. Transition: Youth -> Adult (Graduation into Inherited / Trained Occupation!)
    if (
      (currentStage === 'Adult' || currentStage === 'Elder') &&
      !member.education.graduated
    ) {
      const gradRng = rng.fork(`grad:${member.npcId}:${transition.totalDaysElapsed}`);
      const finalOcc = resolveAvailableAdultOccupation(
        ctx,
        settlement,
        member.education.targetOccupationId,
        dynasty.traditionOccupation,
        gradRng
      );
      const occDef = OCCUPATION_DEFINITIONS[finalOcc];
      const nextSocialTier = Math.max(
        member.socialClass,
        occDef.socialTier
      ) as SocialClassTier;

      updateNpcOccupationInPopulation({
        population: ctx.population,
        npc,
        newOccupationId: finalOcc,
        settlement,
        newSocialTier: nextSocialTier,
        rng: gradRng,
      });

      member.occupationId = finalOcc;
      member.socialClass = nextSocialTier;
      member.education.targetOccupationId = finalOcc;
      member.education.progress01 = 1;
      member.education.graduated = true;
      graduationsCompleted += 1;

      recordNpcMemory(
        npc.memory,
        npc.id,
        {
          day: transition.toDay,
          season: transition.toSeason,
          year: transition.toYear,
          totalDayStamp: transition.totalDaysElapsed,
          category: 'work_milestone',
          summary: `Came of age and completed my apprenticeship to become a full ${occDef.displayName} in ${settlement.name}!`,
          subjectId: settlement.id,
          importance: 8,
          emotionalValence: 86,
          emotionTag: 'joy',
        },
        npc.emotions
      );

      ctx.appendDynastyChronicle(dynasty.familyId, {
        year: transition.toYear,
        season: transition.toSeason,
        day: transition.toDay,
        totalDayStamp: transition.totalDaysElapsed,
        category: 'graduation',
        summary: `${member.fullName} came of age and graduated into full service as a ${occDef.displayName} of ${settlement.name}.`,
        primaryNpcId: member.npcId,
      });
    }
  }

  return {
    educationLessonsTaught,
    apprenticeshipsEnrolled,
    graduationsCompleted,
  };
}

/**
 * Initiates a deterministic pregnancy for a married couple.
 */
export function conceiveChildForCouple(params: {
  readonly memberA: FamilyMemberRecord;
  readonly memberB: FamilyMemberRecord;
  readonly currentTotalDay: number;
  readonly termDays?: number;
}): boolean {
  const { memberA, memberB, currentTotalDay } = params;
  if (memberA.status !== 'alive' || memberB.status !== 'alive') return false;
  if (memberA.pregnancy !== null || memberB.pregnancy !== null) return false;

  const term = Math.max(7, params.termDays ?? DEFAULT_PREGNANCY_TERM_DAYS);
  memberA.pregnancy = {
    partnerId: memberB.npcId,
    conceivedTotalDay: currentTotalDay,
    dueTotalDay: currentTotalDay + term,
    expectedTermDays: term,
  };
  return true;
}

/**
 * Delivers a newborn Infant for a couple, blending inherited traits & bloodlines,
 * registering the child in PopulationWorldState, Household, Dynasty, and RelationshipGraph.
 */
export function deliverNewbornChild(params: {
  readonly ctx: FamilyMutableContext;
  readonly parentAId: NpcId;
  readonly parentBId: NpcId;
  readonly transition: OvernightPassPayload;
  readonly rng: SeededRNG;
}): FamilyMemberRecord | null {
  const { ctx, parentAId, parentBId, transition, rng } = params;
  const parentA = ctx.members.get(parentAId);
  const parentB = ctx.members.get(parentBId);
  const parentANpc = ctx.population.npcById.get(parentAId);
  if (parentA === undefined || parentB === undefined || parentANpc === undefined) {
    return null;
  }

  parentA.pregnancy = null;
  parentB.pregnancy = null;

  const settlement =
    ctx.world.settlementById.get(parentA.homeSettlementId) ?? ctx.world.settlements[0];
  const dynasty = ctx.dynasties.get(parentA.currentFamilyId);
  if (settlement === undefined || dynasty === undefined) {
    return null;
  }

  // Child Race Inheritance: preserve rare AncientBloodline heritage if either parent holds it!
  const childRaceId: RaceId =
    parentA.raceId === 'AncientBloodline' || parentB.raceId === 'AncientBloodline'
      ? rng.nextFloat() < 0.72
        ? 'AncientBloodline'
        : parentA.raceId
      : rng.nextFloat() < 0.5
        ? parentA.raceId
        : parentB.raceId;

  const childNpcId = ctx.allocateNpcId();
  const roster = ctx.population.rosterBySettlement.get(settlement.id);
  const existingNames = new Set<string>(
    (roster?.npcIds ?? [])
      .map((id) => ctx.population.npcById.get(id)?.fullName)
      .filter((n): n is string => n !== undefined)
  );

  let nameObj = generateCulturalName(childRaceId, rng, dynasty.surname);
  for (let retry = 0; retry < 12 && existingNames.has(nameObj.fullName); retry += 1) {
    nameObj = generateCulturalName(childRaceId, rng, dynasty.surname);
  }

  const parentBPers =
    ctx.population.npcById.get(parentBId)?.personality ?? parentANpc.personality;
  const childPersonality = blendInheritedPersonality(parentANpc.personality, parentBPers, rng);

  const inheritedTraits = computeChildInheritedTraits({
    parentA,
    parentB,
    childRaceId,
    childPersonality,
    dynasty,
    rng,
  });

  const childDescriptor = createLifecycleNpcDescriptor({
    npcId: childNpcId,
    givenName: nameObj.givenName,
    familyName: dynasty.surname,
    fullName: nameObj.fullName,
    raceId: childRaceId,
    ageYears: 0,
    birthday: {
      day: transition.toDay,
      season: transition.toSeason,
    },
    occupationId: dynasty.traditionOccupation,
    socialTierOverride: dynasty.socialClass,
    settlement,
    world: ctx.world,
    homeLocationId: parentA.homeLocationId,
    personalityOverride: childPersonality,
    rng,
  });

  childDescriptor.familyId = dynasty.familyId;
  if (parentA.householdId !== null) {
    childDescriptor.householdId = parentA.householdId;
  }

  const raceLifespan = RACE_DEFINITIONS[childRaceId].lifespanRange;
  const leyLifespanBonus = inheritedTraits.bloodlineTraits.includes('ancient_ley_resonance') ? 8 : 0;
  const vitalityBonus = Math.round((inheritedTraits.attributes.vitality - 50) * 0.08);
  const maxLifespanYears = Math.max(
    raceLifespan[0],
    rng.nextInt(raceLifespan[0], raceLifespan[1]) + leyLifespanBonus + vitalityBonus
  );

  const childGeneration = Math.max(parentA.generationIndex, parentB.generationIndex) + 1;
  const childRecord: FamilyMemberRecord = {
    npcId: childNpcId,
    givenName: childDescriptor.givenName,
    familyName: childDescriptor.familyName,
    fullName: childDescriptor.fullName,
    raceId: childRaceId,
    appearance: childDescriptor.appearance,
    birthFamilyId: dynasty.familyId,
    currentFamilyId: dynasty.familyId,
    householdId: parentA.householdId,
    generationIndex: childGeneration,
    parentIds: [parentA.npcId, parentB.npcId],
    hasPlayerParent: false,
    spouseId: null,
    formerSpouseIds: [],
    childIds: [],
    status: 'alive',
    birthYear: transition.toYear,
    birthSeason: transition.toSeason,
    birthDay: transition.toDay,
    maxLifespanYears,
    ageYears: 0,
    lifeStage: 'Infant',
    occupationId: dynasty.traditionOccupation,
    socialClass: dynasty.socialClass,
    homeSettlementId: settlement.id,
    homeLocationId: childDescriptor.homeLocationId,
    personalSavingsGold: 0,
    inheritedTraits,
    education: {
      curriculum: 'early_childhood',
      mentorNpcId: parentA.npcId,
      mentorName: parentA.fullName,
      targetOccupationId: dynasty.traditionOccupation,
      progress01: 0,
      lessonsCompleted: 0,
      graduated: false,
    },
    pregnancy: null,
  };

  registerNpcInPopulation(ctx.population, childDescriptor);
  ctx.members.set(childNpcId, childRecord);

  if (!parentA.childIds.includes(childNpcId)) parentA.childIds.push(childNpcId);
  if (!parentB.childIds.includes(childNpcId)) parentB.childIds.push(childNpcId);
  if (!dynasty.memberIds.includes(childNpcId)) dynasty.memberIds.push(childNpcId);
  dynasty.generationCount = Math.max(dynasty.generationCount, childGeneration);

  if (parentA.householdId !== null) {
    const house = ctx.households.get(parentA.householdId);
    if (house !== undefined && !house.memberIds.includes(childNpcId)) {
      house.memberIds.push(childNpcId);
    }
  }

  // Link newborn with living parents and living siblings in RelationshipGraph
  const familyRelTargets = new Set<NpcId>();
  if (ctx.population.npcById.has(parentA.npcId)) familyRelTargets.add(parentA.npcId);
  if (ctx.population.npcById.has(parentB.npcId)) familyRelTargets.add(parentB.npcId);
  for (const sibId of [...parentA.childIds, ...parentB.childIds]) {
    if (sibId !== childNpcId && ctx.population.npcById.has(sibId)) {
      familyRelTargets.add(sibId);
    }
  }

  for (const kinId of familyRelTargets) {
    ctx.relationships.applyNpcToNpcInteraction({
      npcAId: kinId,
      npcBId: childNpcId,
      delta: { friendship: 85, trust: 88, respect: 65 },
      tagsForA: ['Family'],
      tagsForB: ['Family'],
      currentTotalDay: transition.totalDaysElapsed,
    });
  }

  for (const pId of [parentA.npcId, parentB.npcId]) {
    const pNpc = ctx.population.npcById.get(pId);
    if (pNpc !== undefined) {
      recordNpcMemory(
        pNpc.memory,
        pNpc.id,
        {
          day: transition.toDay,
          season: transition.toSeason,
          year: transition.toYear,
          totalDayStamp: transition.totalDaysElapsed,
          category: 'birthday',
          summary: `Welcomed our newborn child ${childRecord.fullName} into House ${dynasty.surname}!`,
          subjectId: childNpcId,
          importance: 10,
          emotionalValence: 96,
          emotionTag: 'joy',
        },
        pNpc.emotions
      );
      pNpc.isDeltaDirty = true;
    }
  }

  const bloodlineNote =
    inheritedTraits.bloodlineTraits.length > 0
      ? ` carrying ${inheritedTraits.bloodlineTraits.join(', ')}`
      : '';
  ctx.appendDynastyChronicle(dynasty.familyId, {
    year: transition.toYear,
    season: transition.toSeason,
    day: transition.toDay,
    totalDayStamp: transition.totalDaysElapsed,
    category: 'birth',
    summary: `${childRecord.fullName} (Gen ${childGeneration}) was born to ${parentA.fullName} and ${parentB.fullName} in ${settlement.name}${bloodlineNote}.`,
    primaryNpcId: childNpcId,
    secondaryNpcId: parentA.npcId,
  });

  return childRecord;
}

/**
 * Runs overnight conception and childbirths across all married households,
 * modulated by settlement demographic capacity so populations stay healthy without overflowing.
 */
export function runOvernightReproductionPass(
  ctx: FamilyMutableContext,
  transition: OvernightPassPayload,
  rng: SeededRNG
): { readonly pregnanciesStarted: number; readonly birthsDelivered: number } {
  let pregnanciesStarted = 0;
  let birthsDelivered = 0;

  // 1. Deliver due pregnancies first
  const activePregnantMembers = Array.from(ctx.members.values()).filter(
    (m) =>
      m.status === 'alive' &&
      m.pregnancy !== null &&
      m.pregnancy.partnerId !== 'player' &&
      transition.totalDaysElapsed >= m.pregnancy.dueTotalDay
  );

  for (const expectant of activePregnantMembers) {
    if (expectant.pregnancy === null || expectant.pregnancy.partnerId === 'player') continue;
    const partnerId = expectant.pregnancy.partnerId;
    const baby = deliverNewbornChild({
      ctx,
      parentAId: expectant.npcId,
      parentBId: partnerId,
      transition,
      rng: rng.fork(`birth:${expectant.npcId}:d${transition.totalDaysElapsed}`),
    });
    if (baby !== null) {
      birthsDelivered += 1;
    }
  }

  // 2. Roll new conceptions for eligible married Adult couples respecting settlement ceiling
  const visitedCouples = new Set<string>();
  const globalLiving = ctx.population.allNpcs.length;
  if (globalLiving >= 2900) {
    return { pregnanciesStarted, birthsDelivered };
  }

  for (const settlement of ctx.world.settlements) {
    const roster = ctx.population.rosterBySettlement.get(settlement.id);
    if (roster === undefined) continue;

    const profile = SETTLEMENT_OCCUPATION_PROFILES[settlement.type];
    const [minPop, maxPop] = profile.targetRosterRange;
    const ceilingPop = Math.ceil(maxPop * 1.24);
    const targetPop = (minPop + maxPop) * 0.5;
    const currentPop = roster.npcIds.length;

    if (currentPop >= ceilingPop) continue;

    const capacityFactor =
      currentPop < targetPop
        ? 1.45
        : Math.max(0.15, (ceilingPop - currentPop) / Math.max(1, ceilingPop - targetPop));

    const sRng = rng.fork(`conceive:${settlement.id}:d${transition.totalDaysElapsed}`);

    for (const npcId of roster.npcIds) {
      const member = ctx.members.get(npcId);
      if (
        member === undefined ||
        member.status !== 'alive' ||
        member.lifeStage !== 'Adult' ||
        member.spouseId === null ||
        member.spouseId === 'player' ||
        member.pregnancy !== null
      ) {
        continue;
      }

      const spouse = ctx.members.get(member.spouseId);
      if (
        spouse === undefined ||
        spouse.status !== 'alive' ||
        spouse.lifeStage !== 'Adult' ||
        spouse.pregnancy !== null
      ) {
        continue;
      }

      const pairKey =
        member.npcId < spouse.npcId
          ? `${member.npcId}::${spouse.npcId}`
          : `${spouse.npcId}::${member.npcId}`;
      if (visitedCouples.has(pairKey)) continue;
      visitedCouples.add(pairKey);

      const sharedLivingChildren = member.childIds.filter(
        (cid) => ctx.members.get(cid)?.status === 'alive'
      ).length;
      if (sharedLivingChildren >= MAX_CHILDREN_PER_COUPLE) continue;

      const baseDailyChance = sharedLivingChildren === 0 ? 0.028 : 0.014;
      if (sRng.nextFloat() < baseDailyChance * capacityFactor) {
        if (
          conceiveChildForCouple({
            memberA: member,
            memberB: spouse,
            currentTotalDay: transition.totalDaysElapsed,
            termDays: DEFAULT_PREGNANCY_TERM_DAYS,
          })
        ) {
          pregnanciesStarted += 1;
        }
      }
    }
  }

  return { pregnanciesStarted, birthsDelivered };
}
