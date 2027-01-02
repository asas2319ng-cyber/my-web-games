import { ClockSnapshot, NpcId, OvernightPassPayload, SeededRNG, SettlementId } from '@/core';
import { SETTLEMENT_OCCUPATION_PROFILES } from '@/data/definitions/occupations';
import { RACE_DEFINITIONS } from '@/data/definitions/races';
import { recordNpcMemory } from '@/simulation/npc/MemorySystem';
import { applyEmotionDelta } from '@/simulation/npc/PersonalitySystem';
import { PLAYER_SUBJECT_ID } from '@/simulation/relationships/RelationshipGraph';
import {
  FamilyDynasty,
  FamilyMemberRecord,
  FamilyMutableContext,
  Household,
  IncestCheckResult,
  PlayerProposalResult,
} from '@/simulation/family/FamilyTypes';

export const MARRIAGE_THRESHOLDS = {
  minRomance: 70,
  minTrust: 55,
  minFriendship: 60,
  maxRivalry: 25,
} as const;

export const PLAYER_PROPOSAL_THRESHOLDS = {
  minCourtshipHeartTier: 6,
  minCourtshipFriendship: 52,
  minCourtshipTrust: 42,
  minMarriageHeartTier: 8,
  minMarriageRomance: 75,
  minMarriageTrust: 65,
  minMarriageFriendship: 70,
} as const;

function collectAncestorsByDepth(
  members: ReadonlyMap<NpcId, FamilyMemberRecord>,
  startId: NpcId,
  maxDepth: number
): Map<NpcId, number> {
  const visited = new Map<NpcId, number>();
  let frontier: Array<{ readonly id: NpcId; readonly depth: number }> = [
    { id: startId, depth: 0 },
  ];

  while (frontier.length > 0) {
    const nextFrontier: Array<{ readonly id: NpcId; readonly depth: number }> = [];
    for (const item of frontier) {
      const prevDepth = visited.get(item.id);
      if (prevDepth !== undefined && prevDepth <= item.depth) {
        continue;
      }
      visited.set(item.id, item.depth);
      if (item.depth >= maxDepth) {
        continue;
      }
      const record = members.get(item.id);
      if (record === undefined) continue;
      for (const parentId of record.parentIds) {
        nextFrontier.push({ id: parentId, depth: item.depth + 1 });
      }
    }
    frontier = nextFrontier;
  }

  return visited;
}

/**
 * Incest Guard: Prevents marriage between blood or lineal kin up to 3 ancestral degrees
 * (self, parent/child, grandparent/grandchild, great-grandparent, siblings, half-siblings,
 * aunts/uncles/nieces/nephews, first cousins, and same-clan close kin).
 */
export function checkIncestGuard(
  members: ReadonlyMap<NpcId, FamilyMemberRecord>,
  npcAId: NpcId,
  npcBId: NpcId
): IncestCheckResult {
  if (npcAId === npcBId) {
    return { closelyRelated: true, relationDegree: 'self' };
  }

  const memberA = members.get(npcAId);
  const memberB = members.get(npcBId);
  if (memberA === undefined || memberB === undefined) {
    return { closelyRelated: false };
  }

  const ancestorsA = collectAncestorsByDepth(members, npcAId, 3);
  const ancestorsB = collectAncestorsByDepth(members, npcBId, 3);

  // 1. Direct lineal ancestor / descendant check (up to great-grandparents)
  if (ancestorsA.has(npcBId) || ancestorsB.has(npcAId)) {
    return { closelyRelated: true, relationDegree: 'lineal_ancestor_or_descendant' };
  }

  // 2. Shared blood ancestor within 2 generations (siblings, half-siblings, aunt/uncle, first cousins)
  for (const [ancestorId, depthA] of ancestorsA.entries()) {
    if (depthA === 0) continue;
    const depthB = ancestorsB.get(ancestorId);
    if (depthB === undefined || depthB === 0) continue;

    if (depthA === 1 && depthB === 1) {
      return { closelyRelated: true, relationDegree: 'sibling' };
    }
    if ((depthA === 1 && depthB === 2) || (depthA === 2 && depthB === 1)) {
      return { closelyRelated: true, relationDegree: 'aunt_uncle_niece_nephew' };
    }
    if (depthA === 2 && depthB === 2) {
      return { closelyRelated: true, relationDegree: 'first_cousin' };
    }
    if (depthA <= 2 || depthB <= 2) {
      return { closelyRelated: true, relationDegree: 'close_blood_kin' };
    }
  }

  // 3. Seeded founder-generation clan guard: same birth dynasty without distinct external parentage
  if (
    memberA.birthFamilyId === memberB.birthFamilyId &&
    Math.abs(memberA.generationIndex - memberB.generationIndex) <= 1
  ) {
    return { closelyRelated: true, relationDegree: 'same_birth_house' };
  }

  return { closelyRelated: false };
}

export function isMarriageableLifeStage(member: FamilyMemberRecord): boolean {
  if (member.status !== 'alive') return false;
  if (member.lifeStage === 'Adult') return true;
  if (member.lifeStage === 'Elder') {
    return member.ageYears <= member.maxLifespanYears - 8;
  }
  return false;
}

export interface MarriageEligibilityResult {
  readonly eligible: boolean;
  readonly reason?: string;
}

/**
 * Evaluates whether two NPCs meet all biological, legal, kinship (Incest Guard),
 * social-tier, and Romance/Trust/Friendship thresholds to marry.
 */
export function evaluateNpcMarriageEligibility(
  ctx: FamilyMutableContext,
  npcAId: NpcId,
  npcBId: NpcId
): MarriageEligibilityResult {
  const memberA = ctx.members.get(npcAId);
  const memberB = ctx.members.get(npcBId);
  if (memberA === undefined || memberB === undefined) {
    return { eligible: false, reason: 'Unknown villager record.' };
  }
  if (memberA.status !== 'alive' || memberB.status !== 'alive') {
    return { eligible: false, reason: 'Both partners must be living.' };
  }
  if (!isMarriageableLifeStage(memberA) || !isMarriageableLifeStage(memberB)) {
    return { eligible: false, reason: 'Both partners must be of marriageable adult age.' };
  }
  if (memberA.spouseId !== null || memberB.spouseId !== null) {
    return { eligible: false, reason: 'One or both partners are already married.' };
  }

  const incest = checkIncestGuard(ctx.members, npcAId, npcBId);
  if (incest.closelyRelated) {
    return {
      eligible: false,
      reason: `Blocked by Incest Guard (${incest.relationDegree ?? 'close_kin'}).`,
    };
  }

  const edgeAB = ctx.relationships.getNpcToNpcEdge(npcAId, npcBId);
  const edgeBA = ctx.relationships.getNpcToNpcEdge(npcBId, npcAId);

  const avgRomance = (edgeAB.romance + edgeBA.romance) * 0.5;
  const minTrust = Math.min(edgeAB.trust, edgeBA.trust);
  const minFriendship = Math.min(edgeAB.friendship, edgeBA.friendship);
  const maxRivalry = Math.max(edgeAB.rivalry, edgeBA.rivalry);

  if (avgRomance < MARRIAGE_THRESHOLDS.minRomance) {
    return { eligible: false, reason: 'Insufficient romance affinity.' };
  }
  if (minTrust < MARRIAGE_THRESHOLDS.minTrust) {
    return { eligible: false, reason: 'Insufficient mutual trust.' };
  }
  if (minFriendship < MARRIAGE_THRESHOLDS.minFriendship) {
    return { eligible: false, reason: 'Insufficient friendship bond.' };
  }
  if (maxRivalry > MARRIAGE_THRESHOLDS.maxRivalry) {
    return { eligible: false, reason: 'Unresolved rivalry blocks marriage.' };
  }

  const classGap = Math.abs(memberA.socialClass - memberB.socialClass);
  if (classGap > 2 && avgRomance < 90) {
    return { eligible: false, reason: 'Social class gap too wide without extraordinary romance.' };
  }

  return { eligible: true };
}

/**
 * Executes a validated NPC-NPC wedding: unites their dynasty & shared household,
 * updates surname & home residence, synchronizes RelationshipGraph Partner/Family tags,
 * and logs permanent memories and dynasty chronicles.
 */
export function executeNpcMarriage(params: {
  readonly ctx: FamilyMutableContext;
  readonly npcAId: NpcId;
  readonly npcBId: NpcId;
  readonly day: number;
  readonly season: OvernightPassPayload['toSeason'];
  readonly year: number;
  readonly totalDaysElapsed: number;
  readonly rng: SeededRNG;
  readonly skipThresholdCheck?: boolean;
}): { readonly ok: boolean; readonly reason?: string; readonly primaryDynasty?: FamilyDynasty } {
  const { ctx, npcAId, npcBId, day, season, year, totalDaysElapsed, rng, skipThresholdCheck } =
    params;

  if (skipThresholdCheck !== true) {
    const check = evaluateNpcMarriageEligibility(ctx, npcAId, npcBId);
    if (!check.eligible) {
      return { ok: false, reason: check.reason };
    }
  } else {
    const incest = checkIncestGuard(ctx.members, npcAId, npcBId);
    if (incest.closelyRelated) {
      return { ok: false, reason: `Blocked by Incest Guard (${incest.relationDegree}).` };
    }
  }

  const memberA = ctx.members.get(npcAId);
  const memberB = ctx.members.get(npcBId);
  const npcA = ctx.population.npcById.get(npcAId);
  const npcB = ctx.population.npcById.get(npcBId);
  if (memberA === undefined || memberB === undefined || npcA === undefined || npcB === undefined) {
    return { ok: false, reason: 'Active NPC descriptors missing.' };
  }

  const dynastyA = ctx.dynasties.get(memberA.currentFamilyId);
  const dynastyB = ctx.dynasties.get(memberB.currentFamilyId);
  if (dynastyA === undefined || dynastyB === undefined) {
    return { ok: false, reason: 'Dynasty records missing.' };
  }

  // Choose primary marital house by higher social class, then higher wealth, then deterministic tie-break
  const aLeads =
    dynastyA.socialClass !== dynastyB.socialClass
      ? dynastyA.socialClass > dynastyB.socialClass
      : dynastyA.familyWealth !== dynastyB.familyWealth
        ? dynastyA.familyWealth > dynastyB.familyWealth
        : rng.nextFloat() < 0.5;

  const hostMember = aLeads ? memberA : memberB;
  const joiningMember = aLeads ? memberB : memberA;
  const hostNpc = aLeads ? npcA : npcB;
  const joiningNpc = aLeads ? npcB : npcA;
  const primaryDynasty = aLeads ? dynastyA : dynastyB;
  const secondaryDynasty = aLeads ? dynastyB : dynastyA;

  // Ensure host has an active household
  let sharedHousehold: Household | undefined =
    hostMember.householdId !== null ? ctx.households.get(hostMember.householdId) : undefined;
  if (sharedHousehold === undefined) {
    const newHouseholdId = ctx.allocateHouseholdId();
    sharedHousehold = {
      householdId: newHouseholdId,
      familyId: primaryDynasty.familyId,
      settlementId: hostMember.homeSettlementId,
      homeLocationId: hostMember.homeLocationId,
      headMemberId: hostMember.npcId,
      memberIds: [hostMember.npcId],
      includesPlayer: false,
      sharedGold: Math.round(hostMember.personalSavingsGold * 0.35) + 45,
      pantryFoodUnits: 16,
      firewoodUnits: 14,
      heirloomItems: [],
    };
    ctx.households.set(newHouseholdId, sharedHousehold);
    hostMember.householdId = newHouseholdId;
    hostNpc.householdId = newHouseholdId;
  }

  // Remove joining spouse from old household if different
  if (
    joiningMember.householdId !== null &&
    joiningMember.householdId !== sharedHousehold.householdId
  ) {
    const prevHouse = ctx.households.get(joiningMember.householdId);
    if (prevHouse !== undefined) {
      const idx = prevHouse.memberIds.indexOf(joiningMember.npcId);
      if (idx >= 0) prevHouse.memberIds.splice(idx, 1);
      if (prevHouse.memberIds.length === 0 && !prevHouse.includesPlayer) {
        ctx.households.delete(prevHouse.householdId);
      } else if (prevHouse.headMemberId === joiningMember.npcId && prevHouse.memberIds[0] !== undefined) {
        prevHouse.headMemberId = prevHouse.memberIds[0];
      }
    }
  }

  if (!sharedHousehold.memberIds.includes(joiningMember.npcId)) {
    sharedHousehold.memberIds.push(joiningMember.npcId);
  }

  // Dowry & shared hearth contribution
  const dowryGold = Math.max(15, Math.round(joiningMember.personalSavingsGold * 0.4));
  joiningMember.personalSavingsGold = Math.max(10, joiningMember.personalSavingsGold - dowryGold);
  sharedHousehold.sharedGold += dowryGold;
  sharedHousehold.pantryFoodUnits = Math.min(80, sharedHousehold.pantryFoodUnits + 8);
  primaryDynasty.familyWealth += Math.round(dowryGold * 0.5);
  primaryDynasty.reputation = Math.min(100, primaryDynasty.reputation + 3);

  // Update joining member's surname, current dynasty, and shared cottage residence
  const raceCulture = RACE_DEFINITIONS[joiningMember.raceId].nameCulture;
  joiningMember.familyName = primaryDynasty.surname;
  joiningMember.fullName = `${joiningMember.givenName}${raceCulture.surnameConnector}${primaryDynasty.surname}`;
  joiningMember.currentFamilyId = primaryDynasty.familyId;
  joiningMember.householdId = sharedHousehold.householdId;
  joiningMember.socialClass = Math.max(
    joiningMember.socialClass,
    primaryDynasty.socialClass
  ) as FamilyMemberRecord['socialClass'];

  if (joiningMember.homeSettlementId === hostMember.homeSettlementId) {
    joiningMember.homeLocationId = sharedHousehold.homeLocationId;
    joiningNpc.homeLocationId = sharedHousehold.homeLocationId;
  }

  joiningNpc.familyName = joiningMember.familyName;
  joiningNpc.fullName = joiningMember.fullName;
  joiningNpc.familyId = primaryDynasty.familyId;
  joiningNpc.householdId = sharedHousehold.householdId;
  joiningNpc.socialTier = joiningMember.socialClass;
  joiningNpc.isDeltaDirty = true;

  hostNpc.familyId = primaryDynasty.familyId;
  hostNpc.householdId = sharedHousehold.householdId;
  hostNpc.isDeltaDirty = true;

  if (!primaryDynasty.memberIds.includes(joiningMember.npcId)) {
    primaryDynasty.memberIds.push(joiningMember.npcId);
  }
  if (!primaryDynasty.ownedHouseLocationIds.includes(sharedHousehold.homeLocationId)) {
    primaryDynasty.ownedHouseLocationIds.push(sharedHousehold.homeLocationId);
  }

  // Link bidirectional spouse IDs
  memberA.spouseId = memberB.npcId;
  memberB.spouseId = memberA.npcId;

  // Synchronize RelationshipGraph Partner + Family tags
  ctx.relationships.applyNpcToNpcInteraction({
    npcAId,
    npcBId,
    delta: {
      friendship: 25,
      trust: 25,
      respect: 18,
      romance: 28,
      rivalry: -40,
    },
    tagsForA: ['Partner', 'Family'],
    tagsForB: ['Partner', 'Family'],
    removeTags: ['Rival'],
    currentTotalDay: totalDaysElapsed,
  });

  const settlementName =
    ctx.world.settlementById.get(hostMember.homeSettlementId)?.name ?? 'the village';
  const summary = `${hostMember.fullName} and ${joiningMember.fullName} were wed in ${settlementName}, uniting under House ${primaryDynasty.surname}.`;

  ctx.appendDynastyChronicle(primaryDynasty.familyId, {
    year,
    season,
    day,
    totalDayStamp: totalDaysElapsed,
    category: 'marriage',
    summary,
    primaryNpcId: hostMember.npcId,
    secondaryNpcId: joiningMember.npcId,
  });

  if (secondaryDynasty.familyId !== primaryDynasty.familyId) {
    ctx.appendDynastyChronicle(secondaryDynasty.familyId, {
      year,
      season,
      day,
      totalDayStamp: totalDaysElapsed,
      category: 'marriage',
      summary,
      primaryNpcId: joiningMember.npcId,
      secondaryNpcId: hostMember.npcId,
    });
  }

  for (const [selfNpc, partnerName, partnerId] of [
    [npcA, npcB.fullName, npcB.id],
    [npcB, npcA.fullName, npcA.id],
  ] as const) {
    applyEmotionDelta(selfNpc.emotions, { joy: 35, contentment: 28, stress: -16, sadness: -15 });
    recordNpcMemory(
      selfNpc.memory,
      selfNpc.id,
      {
        day,
        season,
        year,
        totalDayStamp: totalDaysElapsed,
        category: 'festival',
        summary: `Celebrated my wedding to ${partnerName} in ${settlementName}!`,
        subjectId: partnerId,
        importance: 9,
        emotionalValence: 92,
        emotionTag: 'joy',
      },
      selfNpc.emotions
    );
  }

  return { ok: true, primaryDynasty };
}

function computePersonalityCompatibility(
  ctx: FamilyMutableContext,
  idA: NpcId,
  idB: NpcId
): number {
  const npcA = ctx.population.npcById.get(idA);
  const npcB = ctx.population.npcById.get(idB);
  if (npcA === undefined || npcB === undefined) return 0;

  const pA = npcA.personality;
  const pB = npcB.personality;
  const empathyHarmony = 100 - Math.abs(pA.empathy - pB.empathy);
  const disciplineHarmony = 100 - Math.abs(pA.discipline - pB.discipline);
  const curiosityHarmony = 100 - Math.abs(pA.curiosity - pB.curiosity);
  const warmth = (pA.sociability + pB.sociability + pA.empathy + pB.empathy) * 0.25;

  return (empathyHarmony * 0.3 + disciplineHarmony * 0.25 + curiosityHarmony * 0.2 + warmth * 0.25) / 100;
}

/**
 * Runs overnight village courtship and celebrates weddings for eligible couples
 * who cross Romance/Trust/Friendship thresholds while respecting the Incest Guard.
 */
export function runOvernightCourtshipAndMarriagePass(
  ctx: FamilyMutableContext,
  transition: OvernightPassPayload,
  rng: SeededRNG
): { readonly marriagesCelebrated: number } {
  let marriagesCelebrated = 0;

  for (const settlement of ctx.world.settlements) {
    const roster = ctx.population.rosterBySettlement.get(settlement.id);
    if (roster === undefined || roster.npcIds.length < 2) continue;

    const profile = SETTLEMENT_OCCUPATION_PROFILES[settlement.type];
    const [minPop, maxPop] = profile.targetRosterRange;
    const targetPop = (minPop + maxPop) * 0.5;
    const scarcityBoost = roster.npcIds.length < targetPop ? 1.35 : 0.9;

    const unmarriedAdults: NpcId[] = [];
    for (const npcId of roster.npcIds) {
      const member = ctx.members.get(npcId);
      if (member !== undefined && member.spouseId === null && isMarriageableLifeStage(member)) {
        unmarriedAdults.push(npcId);
      }
    }

    if (unmarriedAdults.length < 2) continue;

    const sRng = rng.fork(`marriage:${settlement.id}:d${transition.totalDaysElapsed}`);
    const maxPairInteractions = Math.min(4, Math.floor(unmarriedAdults.length * 0.5));

    for (let attempt = 0; attempt < maxPairInteractions; attempt += 1) {
      const idxA = sRng.nextInt(0, unmarriedAdults.length - 1);
      const idxB = (idxA + sRng.nextInt(1, unmarriedAdults.length - 1)) % unmarriedAdults.length;
      const npcAId = unmarriedAdults[idxA];
      const npcBId = unmarriedAdults[idxB];
      if (npcAId === undefined || npcBId === undefined || npcAId === npcBId) continue;

      const memberA = ctx.members.get(npcAId);
      const memberB = ctx.members.get(npcBId);
      if (
        memberA === undefined ||
        memberB === undefined ||
        memberA.spouseId !== null ||
        memberB.spouseId !== null
      ) {
        continue;
      }

      // Never build romantic courtship between closely related kin
      if (checkIncestGuard(ctx.members, npcAId, npcBId).closelyRelated) {
        continue;
      }

      const classGap = Math.abs(memberA.socialClass - memberB.socialClass);
      if (classGap > 2) continue;

      const compat = computePersonalityCompatibility(ctx, npcAId, npcBId);
      if (compat < 0.42 && sRng.nextFloat() > 0.25) continue;

      // Advance organic courtship bond
      const romanceGain = Math.round((6 + compat * 11) * scarcityBoost);
      const friendshipGain = Math.round((5 + compat * 8) * scarcityBoost);
      const trustGain = Math.round((5 + compat * 8) * scarcityBoost);

      ctx.relationships.applyNpcToNpcInteraction({
        npcAId,
        npcBId,
        delta: {
          friendship: friendshipGain,
          trust: trustGain,
          respect: 4,
          romance: romanceGain,
          rivalry: -6,
        },
        currentTotalDay: transition.totalDaysElapsed,
      });

      const check = evaluateNpcMarriageEligibility(ctx, npcAId, npcBId);
      if (check.eligible && sRng.nextFloat() < Math.min(0.85, 0.38 * scarcityBoost)) {
        const res = executeNpcMarriage({
          ctx,
          npcAId,
          npcBId,
          day: transition.toDay,
          season: transition.toSeason,
          year: transition.toYear,
          totalDaysElapsed: transition.totalDaysElapsed,
          rng: sRng,
          skipThresholdCheck: true,
        });
        if (res.ok) {
          marriagesCelebrated += 1;
        }
      }
    }
  }

  return { marriagesCelebrated };
}

/**
 * Phase 10 Foundation: Evaluates & begins romantic courtship between the Player and an eligible NPC.
 */
export function startPlayerCourtship(
  ctx: FamilyMutableContext,
  npcId: NpcId,
  clock: ClockSnapshot
): PlayerProposalResult {
  const member = ctx.members.get(npcId);
  const npc = ctx.population.npcById.get(npcId);
  if (member === undefined || npc === undefined || member.status !== 'alive') {
    return { ok: false, reason: 'Villager is unavailable for courtship.' };
  }
  if (!isMarriageableLifeStage(member)) {
    return { ok: false, reason: `${member.fullName} is not of marriageable age.` };
  }
  if (member.spouseId !== null) {
    return { ok: false, reason: `${member.fullName} is already married.` };
  }

  const edge = ctx.relationships.getPlayerRelationship(npcId);
  if (
    edge.heartTier < PLAYER_PROPOSAL_THRESHOLDS.minCourtshipHeartTier ||
    edge.friendship < PLAYER_PROPOSAL_THRESHOLDS.minCourtshipFriendship ||
    edge.trust < PLAYER_PROPOSAL_THRESHOLDS.minCourtshipTrust
  ) {
    return {
      ok: false,
      reason: `Requires Heart Tier ${PLAYER_PROPOSAL_THRESHOLDS.minCourtshipHeartTier}+, Friendship ${PLAYER_PROPOSAL_THRESHOLDS.minCourtshipFriendship}+, and Trust ${PLAYER_PROPOSAL_THRESHOLDS.minCourtshipTrust}+ to begin courtship.`,
    };
  }

  if (!ctx.playerCourtship.courtingNpcIds.includes(npcId)) {
    ctx.playerCourtship.courtingNpcIds.push(npcId);
  }

  ctx.relationships.applyPlayerInteraction(
    npcId,
    { romance: 16, trust: 8, friendship: 6 },
    clock.totalDaysElapsed
  );

  recordNpcMemory(
    npc.memory,
    npc.id,
    {
      day: clock.day,
      season: clock.season,
      year: clock.year,
      totalDayStamp: clock.totalDaysElapsed,
      category: 'social_chat',
      summary: 'Began an earnest romantic courtship with the traveler.',
      subjectId: PLAYER_SUBJECT_ID,
      importance: 8,
      emotionalValence: 84,
      emotionTag: 'joy',
    },
    npc.emotions
  );

  return {
    ok: true,
    reason: `${member.fullName} warmly accepted your courtship!`,
    familyId: member.currentFamilyId,
  };
}

/**
 * Phase 10 Foundation: Executes a marriage proposal from the Player to an eligible NPC,
 * establishing a shared Household and Dynasty tie.
 */
export function proposePlayerMarriage(
  ctx: FamilyMutableContext,
  npcId: NpcId,
  clock: ClockSnapshot,
  playerSurname = 'Wayfarer'
): PlayerProposalResult {
  if (ctx.playerCourtship.spouseNpcId !== null) {
    return { ok: false, reason: 'You are already married.' };
  }

  const member = ctx.members.get(npcId);
  const npc = ctx.population.npcById.get(npcId);
  if (member === undefined || npc === undefined || member.status !== 'alive') {
    return { ok: false, reason: 'Villager is unavailable.' };
  }
  if (!isMarriageableLifeStage(member)) {
    return { ok: false, reason: `${member.fullName} is not of marriageable age.` };
  }
  if (member.spouseId !== null) {
    return { ok: false, reason: `${member.fullName} is already married.` };
  }

  const edge = ctx.relationships.getPlayerRelationship(npcId);
  if (
    edge.heartTier < PLAYER_PROPOSAL_THRESHOLDS.minMarriageHeartTier ||
    edge.romance < PLAYER_PROPOSAL_THRESHOLDS.minMarriageRomance ||
    edge.trust < PLAYER_PROPOSAL_THRESHOLDS.minMarriageTrust ||
    edge.friendship < PLAYER_PROPOSAL_THRESHOLDS.minMarriageFriendship
  ) {
    return {
      ok: false,
      reason: `Marriage requires Heart Tier ${PLAYER_PROPOSAL_THRESHOLDS.minMarriageHeartTier}+, Romance ${PLAYER_PROPOSAL_THRESHOLDS.minMarriageRomance}+, Trust ${PLAYER_PROPOSAL_THRESHOLDS.minMarriageTrust}+, and Friendship ${PLAYER_PROPOSAL_THRESHOLDS.minMarriageFriendship}+.`,
    };
  }

  const dynasty = ctx.dynasties.get(member.currentFamilyId);
  let targetDynasty: FamilyDynasty;
  if (dynasty !== undefined && dynasty.socialClass >= 5) {
    targetDynasty = dynasty;
  } else {
    const newFamilyId = ctx.allocateFamilyId();
    targetDynasty = {
      familyId: newFamilyId,
      surname: playerSurname.trim() || member.familyName,
      socialClass: member.socialClass,
      foundedYear: clock.year,
      originSettlementId: member.homeSettlementId as SettlementId,
      headOfHouseId: 'player',
      familyWealth: 250 + member.personalSavingsGold,
      reputation: 25,
      traditionOccupation: member.occupationId,
      generationCount: 1,
      memberIds: [member.npcId],
      ownedHouseLocationIds: [member.homeLocationId],
      ownedBusinessIds: [],
      landDeeds: [],
      familyGrimoires: [],
      nobleTitles: [],
      bloodlineTraits: [...member.inheritedTraits.bloodlineTraits],
      chronicleEntries: [],
    };
    ctx.dynasties.set(newFamilyId, targetDynasty);
    member.currentFamilyId = newFamilyId;
    npc.familyId = newFamilyId;
  }

  let household =
    member.householdId !== null ? ctx.households.get(member.householdId) : undefined;
  if (household === undefined) {
    const householdId = ctx.allocateHouseholdId();
    household = {
      householdId,
      familyId: targetDynasty.familyId,
      settlementId: member.homeSettlementId,
      homeLocationId: member.homeLocationId,
      headMemberId: 'player',
      memberIds: [member.npcId],
      includesPlayer: true,
      sharedGold: 150 + Math.round(member.personalSavingsGold * 0.5),
      pantryFoodUnits: 24,
      firewoodUnits: 20,
      heirloomItems: ['Wedding Hearth Ring'],
    };
    ctx.households.set(householdId, household);
    member.householdId = householdId;
    npc.householdId = householdId;
  } else {
    household.includesPlayer = true;
    household.familyId = targetDynasty.familyId;
  }

  member.spouseId = 'player';
  ctx.playerCourtship.spouseNpcId = member.npcId;
  ctx.playerCourtship.marriedSinceDay = clock.totalDaysElapsed;
  ctx.playerCourtship.familyId = targetDynasty.familyId;
  ctx.playerCourtship.householdId = household.householdId;

  ctx.relationships.applyPlayerInteraction(
    npcId,
    {
      friendship: 20,
      trust: 20,
      respect: 15,
      romance: 25,
      rivalry: -50,
      addTags: ['Partner', 'Family'],
    },
    clock.totalDaysElapsed
  );

  const settlementName =
    ctx.world.settlementById.get(member.homeSettlementId)?.name ?? 'the settlement';
  ctx.appendDynastyChronicle(targetDynasty.familyId, {
    year: clock.year,
    season: clock.season,
    day: clock.day,
    totalDayStamp: clock.totalDaysElapsed,
    category: 'marriage',
    summary: `The traveler wed ${member.fullName} in ${settlementName}, establishing a shared homestead under House ${targetDynasty.surname}.`,
    primaryNpcId: member.npcId,
  });

  recordNpcMemory(
    npc.memory,
    npc.id,
    {
      day: clock.day,
      season: clock.season,
      year: clock.year,
      totalDayStamp: clock.totalDaysElapsed,
      category: 'festival',
      summary: `Married my beloved traveler in ${settlementName}!`,
      subjectId: PLAYER_SUBJECT_ID,
      importance: 10,
      emotionalValence: 98,
      emotionTag: 'joy',
    },
    npc.emotions
  );
  npc.isDeltaDirty = true;

  return {
    ok: true,
    reason: `You and ${member.fullName} are now wed under House ${targetDynasty.surname}!`,
    familyId: targetDynasty.familyId,
    householdId: household.householdId,
  };
}
