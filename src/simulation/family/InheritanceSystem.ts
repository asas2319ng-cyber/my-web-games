import { DAYS_PER_SEASON, NpcId, OvernightPassPayload, SEASONS, SeededRNG } from '@/core';
import {
  OCCUPATION_DEFINITIONS,
  OccupationId,
  SETTLEMENT_OCCUPATION_PROFILES,
} from '@/data/definitions/occupations';
import {
  RACE_DEFINITIONS,
  RaceId,
  generateCulturalName,
  sampleAgeForStage,
} from '@/data/definitions/races';
import { recordNpcMemory } from '@/simulation/npc/MemorySystem';
import { applyEmotionDelta } from '@/simulation/npc/PersonalitySystem';
import {
  createLifecycleNpcDescriptor,
  registerNpcInPopulation,
  unregisterNpcFromPopulation,
  updateNpcOccupationInPopulation,
} from '@/simulation/population/PopulationGenerator';
import {
  CauseOfDeath,
  FamilyDynasty,
  FamilyMemberRecord,
  FamilyMutableContext,
  Household,
  InheritedTraitsProfile,
  SocialClassTier,
} from '@/simulation/family/FamilyTypes';
import {
  createInitialEducationForStage,
  deriveBaselineInheritedTraits,
} from '@/simulation/family/ReproductionAndGrowth';
import { SettlementNode } from '@/world/types';

export function rollMaxLifespanForMember(
  raceId: RaceId,
  traits: InheritedTraitsProfile,
  rng: SeededRNG
): number {
  const [minLife, maxLife] = RACE_DEFINITIONS[raceId].lifespanRange;
  const leyBonus = traits.bloodlineTraits.includes('ancient_ley_resonance') ? 8 : 0;
  const vitalityDelta = Math.round((traits.attributes.vitality - 50) * 0.08);
  return Math.max(minLife, rng.nextInt(minLife, maxLife) + leyBonus + vitalityDelta);
}

/**
 * Evaluates whether a living NPC has reached natural old-age mortality based on their race's lifespan.
 */
export function shouldPassAwayNaturally(member: FamilyMemberRecord, rng: SeededRNG): boolean {
  if (member.status !== 'alive') return false;
  const [minLife] = RACE_DEFINITIONS[member.raceId].lifespanRange;
  if (member.ageYears < minLife) return false;
  if (member.ageYears >= member.maxLifespanYears + 1) return true;

  const yearsFromCap = member.maxLifespanYears - member.ageYears;
  if (yearsFromCap <= 0) {
    return rng.nextFloat() < 0.055;
  }
  if (yearsFromCap <= 2) {
    return rng.nextFloat() < 0.018;
  }
  return false;
}

export interface ResolvedEstateHeirs {
  readonly primaryHeir: FamilyMemberRecord | 'player' | null;
  readonly secondaryHeirs: readonly FamilyMemberRecord[];
  readonly relationSummary: string;
}

function stageInheritanceRank(stage: FamilyMemberRecord['lifeStage']): number {
  switch (stage) {
    case 'Adult':
      return 5;
    case 'Elder':
      return 4;
    case 'Youth':
      return 3;
    case 'Child':
      return 2;
    case 'Infant':
      return 1;
  }
}

/**
 * Determines the lawful primary and secondary heirs for a deceased villager:
 * 1. Living children (preferring Adult heirs, splitting liquid gold fairly with younger siblings)
 * 2. Living spouse (NPC or Player)
 * 3. Living grandchildren
 * 4. Living siblings
 * 5. Closest living member of the same FamilyDynasty
 * 6. Null (estate reverts to the Settlement Civic Treasury)
 */
export function resolveEstateHeirs(
  ctx: FamilyMutableContext,
  deceased: FamilyMemberRecord
): ResolvedEstateHeirs {
  // 1. Direct living children
  const livingChildren = deceased.childIds
    .map((id) => ctx.members.get(id))
    .filter((m): m is FamilyMemberRecord => m !== undefined && m.status === 'alive');

  if (livingChildren.length > 0) {
    livingChildren.sort((a, b) => {
      const stageDiff = stageInheritanceRank(b.lifeStage) - stageInheritanceRank(a.lifeStage);
      if (stageDiff !== 0) return stageDiff;
      return b.ageYears - a.ageYears;
    });
    const primary = livingChildren[0]!;
    return {
      primaryHeir: primary,
      secondaryHeirs: livingChildren.slice(1),
      relationSummary: 'child',
    };
  }

  // 2. Surviving spouse
  if (deceased.spouseId === 'player') {
    return {
      primaryHeir: 'player',
      secondaryHeirs: [],
      relationSummary: 'player spouse',
    };
  }
  if (deceased.spouseId !== null) {
    const spouse = ctx.members.get(deceased.spouseId);
    if (spouse !== undefined && spouse.status === 'alive') {
      return {
        primaryHeir: spouse,
        secondaryHeirs: [],
        relationSummary: 'surviving spouse',
      };
    }
  }

  // 3. Living grandchildren
  const grandchildren: FamilyMemberRecord[] = [];
  for (const childId of deceased.childIds) {
    const childRec = ctx.members.get(childId);
    if (childRec === undefined) continue;
    for (const gId of childRec.childIds) {
      const grand = ctx.members.get(gId);
      if (grand !== undefined && grand.status === 'alive') {
        grandchildren.push(grand);
      }
    }
  }
  if (grandchildren.length > 0) {
    grandchildren.sort((a, b) => b.ageYears - a.ageYears);
    return {
      primaryHeir: grandchildren[0]!,
      secondaryHeirs: grandchildren.slice(1),
      relationSummary: 'grandchild',
    };
  }

  // 4. Living siblings
  const siblings: FamilyMemberRecord[] = [];
  for (const candidate of ctx.members.values()) {
    if (candidate.npcId === deceased.npcId || candidate.status !== 'alive') continue;
    const sharesParent =
      deceased.parentIds.length > 0 &&
      candidate.parentIds.some((pid) => deceased.parentIds.includes(pid));
    const sameBirthGen =
      deceased.parentIds.length === 0 &&
      candidate.birthFamilyId === deceased.birthFamilyId &&
      candidate.generationIndex === deceased.generationIndex;
    if (sharesParent || sameBirthGen) {
      siblings.push(candidate);
    }
  }
  if (siblings.length > 0) {
    siblings.sort((a, b) => b.ageYears - a.ageYears);
    return {
      primaryHeir: siblings[0]!,
      secondaryHeirs: [],
      relationSummary: 'sibling',
    };
  }

  // 5. Closest living kin in current dynasty
  const dynasty = ctx.dynasties.get(deceased.currentFamilyId);
  if (dynasty !== undefined) {
    const livingKin = dynasty.memberIds
      .map((id) => ctx.members.get(id))
      .filter(
        (m): m is FamilyMemberRecord =>
          m !== undefined && m.npcId !== deceased.npcId && m.status === 'alive'
      );
    if (livingKin.length > 0) {
      livingKin.sort(
        (a, b) => stageInheritanceRank(b.lifeStage) - stageInheritanceRank(a.lifeStage)
      );
      return {
        primaryHeir: livingKin[0]!,
        secondaryHeirs: [],
        relationSummary: 'dynasty kinsfolk',
      };
    }
  }

  return {
    primaryHeir: null,
    secondaryHeirs: [],
    relationSummary: 'civic treasury reversion',
  };
}

/**
 * Executes an NPC's natural passing, transfers house, businesses, gold, land deeds,
 * family grimoires, and noble titles/offices to heirs, updates dynasty headship,
 * and cleans up every active simulation reference so zero orphan pointers exist.
 */
export function executeNaturalDeathAndInheritance(params: {
  readonly ctx: FamilyMutableContext;
  readonly deceasedNpcId: NpcId;
  readonly transition: OvernightPassPayload;
  readonly rng: SeededRNG;
  readonly causeOfDeath?: CauseOfDeath;
}): { readonly inherited: boolean; readonly summary: string } | null {
  const { ctx, deceasedNpcId, transition, rng } = params;
  const deceased = ctx.members.get(deceasedNpcId);
  if (deceased === undefined || deceased.status !== 'alive') {
    return null;
  }

  const dynasty = ctx.dynasties.get(deceased.currentFamilyId);
  const settlement =
    ctx.world.settlementById.get(deceased.homeSettlementId) ?? ctx.world.settlements[0];
  const settlementName = settlement?.name ?? 'the settlement';
  const priorSpouseId = deceased.spouseId;

  // 1. Resolve heirs BEFORE mutating spouseId so surviving spouse can inherit if childless
  const estateHeirs = resolveEstateHeirs(ctx, deceased);

  // 2. Mark deceased & update widowhood cleanly
  deceased.status = 'deceased';
  deceased.deathYear = transition.toYear;
  deceased.deathSeason = transition.toSeason;
  deceased.deathDay = transition.toDay;
  deceased.causeOfDeath = params.causeOfDeath ?? 'natural_old_age';
  deceased.pregnancy = null;
  deceased.spouseId = null;

  let survivingAdultSpouse: FamilyMemberRecord | null = null;

  if (priorSpouseId === 'player') {
    if (ctx.playerCourtship.spouseNpcId === deceasedNpcId) {
      ctx.playerCourtship.spouseNpcId = null;
    }
  } else if (priorSpouseId !== null) {
    if (!deceased.formerSpouseIds.includes(priorSpouseId)) {
      deceased.formerSpouseIds.push(priorSpouseId);
    }
    const spouseRec = ctx.members.get(priorSpouseId);
    if (spouseRec !== undefined) {
      if (spouseRec.spouseId === deceasedNpcId) {
        spouseRec.spouseId = null;
      }
      if (!spouseRec.formerSpouseIds.includes(deceasedNpcId)) {
        spouseRec.formerSpouseIds.push(deceasedNpcId);
      }
      if (
        spouseRec.status === 'alive' &&
        (spouseRec.lifeStage === 'Adult' || spouseRec.lifeStage === 'Elder')
      ) {
        survivingAdultSpouse = spouseRec;
      }
      const spouseNpc = ctx.population.npcById.get(priorSpouseId);
      if (spouseNpc !== undefined) {
        applyEmotionDelta(spouseNpc.emotions, { sadness: 40, stress: 18, joy: -24 });
        recordNpcMemory(
          spouseNpc.memory,
          spouseNpc.id,
          {
            day: transition.toDay,
            season: transition.toSeason,
            year: transition.toYear,
            totalDayStamp: transition.totalDaysElapsed,
            category: 'work_milestone',
            summary: `Mourned the peaceful passing of my beloved spouse ${deceased.fullName} at age ${deceased.ageYears}.`,
            subjectId: deceased.homeSettlementId,
            importance: 9,
            emotionalValence: -80,
            emotionTag: 'sadness',
          },
          spouseNpc.emotions
        );
        spouseNpc.isDeltaDirty = true;
      }
    }
  }

  // 3. Clean deceased from Household & promote new head of household
  const oldHousehold =
    deceased.householdId !== null ? ctx.households.get(deceased.householdId) : undefined;
  deceased.householdId = null;

  if (oldHousehold !== undefined) {
    const idx = oldHousehold.memberIds.indexOf(deceasedNpcId);
    if (idx >= 0) {
      oldHousehold.memberIds.splice(idx, 1);
    }
  }

  // 4. Transfer Estate: Gold, House, Businesses, Land Deeds, Family Grimoires & Noble Titles
  const isHeadOfHouse = dynasty?.headOfHouseId === deceasedNpcId;
  const dynastyDrawGold =
    isHeadOfHouse && dynasty !== undefined ? Math.round(dynasty.familyWealth * 0.5) : 0;
  if (dynasty !== undefined && dynastyDrawGold > 0) {
    dynasty.familyWealth = Math.max(0, dynasty.familyWealth - dynastyDrawGold);
  }
  const totalLiquidEstateGold = Math.max(0, deceased.personalSavingsGold + dynastyDrawGold);
  deceased.personalSavingsGold = 0;

  const inheritedAssetParts: string[] = [];
  let inheritedFlag = false;

  const primaryHeir = estateHeirs.primaryHeir;
  const heirNpcRecord =
    primaryHeir !== null && primaryHeir !== 'player' ? primaryHeir : null;
  const heirActiveNpc =
    heirNpcRecord !== null ? ctx.population.npcById.get(heirNpcRecord.npcId) : undefined;

  // Business transfer target: adult primary heir, else surviving adult spouse, else player, else local successor
  const adultBusinessHeir =
    heirNpcRecord !== null &&
    heirActiveNpc !== undefined &&
    heirNpcRecord.lifeStage !== 'Infant' &&
    heirNpcRecord.lifeStage !== 'Child'
      ? { id: heirNpcRecord.npcId, fullName: heirNpcRecord.fullName }
      : survivingAdultSpouse !== null && ctx.population.npcById.has(survivingAdultSpouse.npcId)
        ? { id: survivingAdultSpouse.npcId, fullName: survivingAdultSpouse.fullName }
        : null;

  const transferredBizIds =
    ctx.regionalEconomy?.handleNpcDeathAndBusinessInheritance({
      deceasedNpcId,
      heirNpc: adultBusinessHeir,
      playerIsHeir: primaryHeir === 'player',
    }) ?? [];

  if (transferredBizIds.length > 0) {
    inheritedAssetParts.push(
      `${transferredBizIds.length} business${transferredBizIds.length > 1 ? 'es' : ''}`
    );
  }

  if (primaryHeir === 'player') {
    inheritedFlag = true;
    if (totalLiquidEstateGold > 0) {
      ctx.onPlayerInheritGold?.(totalLiquidEstateGold);
      inheritedAssetParts.push(`${totalLiquidEstateGold}g`);
    }
    if (oldHousehold !== undefined) {
      oldHousehold.includesPlayer = true;
      oldHousehold.headMemberId = 'player';
    }
  } else if (heirNpcRecord !== null) {
    inheritedFlag = true;
    if (estateHeirs.secondaryHeirs.length > 0 && totalLiquidEstateGold > 0) {
      const primaryShare = Math.round(totalLiquidEstateGold * 0.6);
      const remainder = totalLiquidEstateGold - primaryShare;
      const perSibling = Math.floor(remainder / estateHeirs.secondaryHeirs.length);
      heirNpcRecord.personalSavingsGold += primaryShare;
      for (const sec of estateHeirs.secondaryHeirs) {
        sec.personalSavingsGold += perSibling;
      }
      inheritedAssetParts.push(`${primaryShare}g (+${remainder}g split with siblings)`);
    } else if (totalLiquidEstateGold > 0) {
      heirNpcRecord.personalSavingsGold += totalLiquidEstateGold;
      inheritedAssetParts.push(`${totalLiquidEstateGold}g`);
    }

    // House & Household succession
    if (oldHousehold !== undefined) {
      if (oldHousehold.memberIds.length > 0) {
        const nextHead =
          survivingAdultSpouse !== null &&
          oldHousehold.memberIds.includes(survivingAdultSpouse.npcId)
            ? survivingAdultSpouse.npcId
            : oldHousehold.memberIds.includes(heirNpcRecord.npcId)
              ? heirNpcRecord.npcId
              : oldHousehold.memberIds[0]!;
        oldHousehold.headMemberId = nextHead;
        inheritedAssetParts.push('family homestead');
      } else if (
        heirNpcRecord.homeSettlementId === oldHousehold.settlementId &&
        heirActiveNpc !== undefined &&
        (heirNpcRecord.lifeStage === 'Adult' || heirNpcRecord.lifeStage === 'Elder')
      ) {
        // Adult heir moves into inherited ancestral house if it became vacant
        if (heirNpcRecord.householdId !== null) {
          const prevHeirHouse = ctx.households.get(heirNpcRecord.householdId);
          if (prevHeirHouse !== undefined) {
            const pIdx = prevHeirHouse.memberIds.indexOf(heirNpcRecord.npcId);
            if (pIdx >= 0) prevHeirHouse.memberIds.splice(pIdx, 1);
            if (prevHeirHouse.memberIds.length === 0 && !prevHeirHouse.includesPlayer) {
              ctx.households.delete(prevHeirHouse.householdId);
            } else if (
              prevHeirHouse.headMemberId === heirNpcRecord.npcId &&
              prevHeirHouse.memberIds[0] !== undefined
            ) {
              prevHeirHouse.headMemberId = prevHeirHouse.memberIds[0];
            }
          }
        }
        oldHousehold.memberIds.push(heirNpcRecord.npcId);
        oldHousehold.headMemberId = heirNpcRecord.npcId;
        heirNpcRecord.householdId = oldHousehold.householdId;
        heirNpcRecord.homeLocationId = oldHousehold.homeLocationId;
        heirActiveNpc.householdId = oldHousehold.householdId;
        heirActiveNpc.homeLocationId = oldHousehold.homeLocationId;
        inheritedAssetParts.push('ancestral house');
      } else if (!oldHousehold.includesPlayer) {
        ctx.households.delete(oldHousehold.householdId);
      } else {
        oldHousehold.headMemberId = 'player';
      }
    }

    // Transfer Dynasty Heirlooms (Land Deeds, Family Grimoires, Noble Titles) if head of house passed
    const heirDynasty = ctx.dynasties.get(heirNpcRecord.currentFamilyId);
    if (dynasty !== undefined && (isHeadOfHouse || dynasty.memberIds.every((id) => ctx.members.get(id)?.status !== 'alive'))) {
      if (dynasty.landDeeds.length > 0) {
        inheritedAssetParts.push(
          `${dynasty.landDeeds.length} land deed${dynasty.landDeeds.length > 1 ? 's' : ''}`
        );
        if (heirDynasty !== undefined && heirDynasty.familyId !== dynasty.familyId) {
          for (const deed of dynasty.landDeeds) {
            if (!heirDynasty.landDeeds.some((d) => d.deedId === deed.deedId)) {
              heirDynasty.landDeeds.push(deed);
            }
          }
          dynasty.landDeeds.length = 0;
        }
      }

      if (dynasty.familyGrimoires.length > 0) {
        for (const grim of dynasty.familyGrimoires) {
          grim.passedDownCount += 1;
        }
        heirNpcRecord.inheritedTraits.magicAffinity.score = Math.min(
          100,
          heirNpcRecord.inheritedTraits.magicAffinity.score + 6
        );
        inheritedAssetParts.push(
          `grimoire "${dynasty.familyGrimoires[0]!.title}"`
        );
        if (heirDynasty !== undefined && heirDynasty.familyId !== dynasty.familyId) {
          for (const grim of dynasty.familyGrimoires) {
            if (!heirDynasty.familyGrimoires.some((g) => g.grimoireId === grim.grimoireId)) {
              heirDynasty.familyGrimoires.push(grim);
            }
          }
          dynasty.familyGrimoires.length = 0;
        }
      }

      if (dynasty.nobleTitles.length > 0) {
        const highestTitle = [...dynasty.nobleTitles].sort((a, b) => b.tier - a.tier)[0]!;
        inheritedAssetParts.push(`title "${highestTitle.titleName}"`);
        if (highestTitle.tier > heirNpcRecord.socialClass) {
          heirNpcRecord.socialClass = highestTitle.tier;
          if (heirActiveNpc !== undefined) {
            heirActiveNpc.socialTier = highestTitle.tier;
          }
        }
        if (heirDynasty !== undefined) {
          heirDynasty.socialClass = Math.max(
            heirDynasty.socialClass,
            highestTitle.tier
          ) as SocialClassTier;
          if (heirDynasty.familyId !== dynasty.familyId) {
            for (const title of dynasty.nobleTitles) {
              if (!heirDynasty.nobleTitles.some((t) => t.titleId === title.titleId)) {
                heirDynasty.nobleTitles.push(title);
              }
            }
            dynasty.nobleTitles.length = 0;
          }
        }
      }

      if (heirDynasty !== undefined && heirDynasty.familyId !== dynasty.familyId) {
        for (const bizId of transferredBizIds) {
          if (!heirDynasty.ownedBusinessIds.includes(bizId)) {
            heirDynasty.ownedBusinessIds.push(bizId);
          }
        }
        for (const locId of dynasty.ownedHouseLocationIds) {
          if (!heirDynasty.ownedHouseLocationIds.includes(locId)) {
            heirDynasty.ownedHouseLocationIds.push(locId);
          }
        }
      }
    }

    // Noble / Civic Office Succession when heir is an adult in the same settlement
    if (
      settlement !== undefined &&
      heirActiveNpc !== undefined &&
      heirNpcRecord.homeSettlementId === deceased.homeSettlementId &&
      (heirNpcRecord.lifeStage === 'Adult' || heirNpcRecord.lifeStage === 'Elder') &&
      (deceased.occupationId === 'Royalty' ||
        deceased.occupationId === 'NobleLord' ||
        deceased.occupationId === 'VillageElder')
    ) {
      if (
        deceased.occupationId !== 'VillageElder' ||
        heirNpcRecord.lifeStage === 'Elder' ||
        heirNpcRecord.ageYears >= 35
      ) {
        updateNpcOccupationInPopulation({
          population: ctx.population,
          npc: heirActiveNpc,
          newOccupationId: deceased.occupationId,
          settlement,
          newSocialTier: Math.max(heirNpcRecord.socialClass, deceased.socialClass) as SocialClassTier,
          rng,
        });
        heirNpcRecord.occupationId = deceased.occupationId;
        heirNpcRecord.socialClass = heirActiveNpc.socialTier;
        inheritedAssetParts.push(`office of ${OCCUPATION_DEFINITIONS[deceased.occupationId].displayName}`);
      }
    }

    const estateDesc =
      inheritedAssetParts.length > 0 ? inheritedAssetParts.join(', ') : 'family keepsakes';
    heirNpcRecord.inheritedEstateSummary = `Inherited ${estateDesc} from ${deceased.fullName} (Y${transition.toYear})`;

    if (heirActiveNpc !== undefined) {
      recordNpcMemory(
        heirActiveNpc.memory,
        heirActiveNpc.id,
        {
          day: transition.toDay,
          season: transition.toSeason,
          year: transition.toYear,
          totalDayStamp: transition.totalDaysElapsed,
          category: 'work_milestone',
          summary: `Inherited ${estateDesc} upon the passing of ${deceased.fullName}.`,
          subjectId: settlement?.id ?? deceased.homeSettlementId,
          importance: 9,
          emotionalValence: -25,
          emotionTag: 'sadness',
        },
        heirActiveNpc.emotions
      );
      heirActiveNpc.isDeltaDirty = true;
    }
  } else {
    // Extinct lineage -> revert liquid estate + remaining dynasty treasury to Settlement Civic Treasury
    if (oldHousehold !== undefined) {
      if (oldHousehold.memberIds.length === 0 && !oldHousehold.includesPlayer) {
        ctx.households.delete(oldHousehold.householdId);
      } else if (oldHousehold.headMemberId === deceasedNpcId) {
        oldHousehold.headMemberId = oldHousehold.memberIds[0] ?? 'player';
      }
    }
    const revertedGold = totalLiquidEstateGold + (dynasty?.familyWealth ?? 0);
    if (dynasty !== undefined) {
      dynasty.familyWealth = 0;
    }
    if (revertedGold > 0) {
      ctx.regionalEconomy?.creditSettlementTreasury(deceased.homeSettlementId, revertedGold);
    }
  }

  // 5. Update Dynasty Head of House (guarantee headOfHouseId NEVER points to a deceased NPC!)
  if (dynasty !== undefined) {
    // Prune businesses no longer owned by living members of this dynasty
    if (ctx.regionalEconomy !== undefined) {
      const stillOwned = dynasty.ownedBusinessIds.filter((bid) => {
        const biz = ctx.regionalEconomy?.getBusinessById(bid);
        return (
          biz !== undefined &&
          biz.ownerNpcId !== undefined &&
          biz.ownerNpcId !== deceasedNpcId &&
          dynasty.memberIds.includes(biz.ownerNpcId)
        );
      });
      dynasty.ownedBusinessIds.length = 0;
      dynasty.ownedBusinessIds.push(...stillOwned);
    }

    if (dynasty.headOfHouseId === deceasedNpcId) {
      const livingInDynasty = dynasty.memberIds
        .map((id) => ctx.members.get(id))
        .filter(
          (m): m is FamilyMemberRecord =>
            m !== undefined && m.npcId !== deceasedNpcId && m.status === 'alive'
        );
      livingInDynasty.sort((a, b) => {
        const stageDiff = stageInheritanceRank(b.lifeStage) - stageInheritanceRank(a.lifeStage);
        if (stageDiff !== 0) return stageDiff;
        return b.ageYears - a.ageYears;
      });
      if (
        heirNpcRecord !== null &&
        heirNpcRecord.currentFamilyId === dynasty.familyId &&
        heirNpcRecord.status === 'alive'
      ) {
        dynasty.headOfHouseId = heirNpcRecord.npcId;
      } else if (livingInDynasty[0] !== undefined) {
        dynasty.headOfHouseId = livingInDynasty[0].npcId;
      } else if (primaryHeir === 'player' && ctx.playerCourtship.familyId === dynasty.familyId) {
        dynasty.headOfHouseId = 'player';
      } else {
        dynasty.headOfHouseId = null;
      }
    }
  }

  // 6. Clean up all active world references (Population, LOD, Relationships, Caravans, Pupil Mentors)
  const merchantReplacement =
    heirNpcRecord !== null &&
    heirActiveNpc !== undefined &&
    heirActiveNpc.occupationId === 'CaravanMerchant'
      ? { id: heirActiveNpc.id, fullName: heirActiveNpc.fullName }
      : null;

  ctx.tradeRoutes?.handleMerchantDeathOrReplacement(deceasedNpcId, merchantReplacement);
  unregisterNpcFromPopulation(ctx.population, deceasedNpcId);
  ctx.relationships.removeDeceasedNpcReferences(deceasedNpcId);
  ctx.onNpcRetired?.(deceasedNpcId);

  for (const pupil of ctx.members.values()) {
    if (pupil.status === 'alive' && pupil.education.mentorNpcId === deceasedNpcId) {
      pupil.education.mentorNpcId = null;
    }
  }

  // 7. Record Dynasty Death & Inheritance Chronicles
  const heirName =
    primaryHeir === 'player'
      ? 'Player Spouse'
      : heirNpcRecord !== null
        ? heirNpcRecord.fullName
        : `${settlementName} Civic Treasury`;
  const assetSummary =
    inheritedAssetParts.length > 0 ? inheritedAssetParts.join(', ') : 'homestead effects';
  const summary = `${deceased.fullName} passed peacefully at age ${deceased.ageYears} in ${settlementName}; ${assetSummary} passed to ${heirName} (${estateHeirs.relationSummary}).`;

  if (dynasty !== undefined) {
    ctx.appendDynastyChronicle(dynasty.familyId, {
      year: transition.toYear,
      season: transition.toSeason,
      day: transition.toDay,
      totalDayStamp: transition.totalDaysElapsed,
      category: 'death',
      summary: `${deceased.fullName} passed away peacefully at age ${deceased.ageYears} (${RACE_DEFINITIONS[deceased.raceId].displayName}).`,
      primaryNpcId: deceasedNpcId,
    });
    ctx.appendDynastyChronicle(dynasty.familyId, {
      year: transition.toYear,
      season: transition.toSeason,
      day: transition.toDay,
      totalDayStamp: transition.totalDaysElapsed,
      category: 'inheritance',
      summary,
      primaryNpcId: heirNpcRecord?.npcId ?? deceasedNpcId,
      secondaryNpcId: deceasedNpcId,
    });
  }

  return {
    inherited: inheritedFlag,
    summary,
  };
}

/**
 * Evaluates natural lifespan mortality across all living NPCs during ON_OVERNIGHT_PASS
 * and executes estate inheritance transfers cleanly.
 */
export function runOvernightMortalityAndInheritancePass(
  ctx: FamilyMutableContext,
  transition: OvernightPassPayload,
  rng: SeededRNG
): { readonly naturalDeaths: number; readonly inheritancesExecuted: number } {
  let naturalDeaths = 0;
  let inheritancesExecuted = 0;

  const snapshotIds = ctx.population.allNpcs.map((n) => n.id);
  for (const npcId of snapshotIds) {
    const member = ctx.members.get(npcId);
    if (member === undefined || member.status !== 'alive') continue;

    const mRng = rng.fork(`mortality:${npcId}:d${transition.totalDaysElapsed}`);
    if (shouldPassAwayNaturally(member, mRng)) {
      const result = executeNaturalDeathAndInheritance({
        ctx,
        deceasedNpcId: npcId,
        transition,
        rng: mRng,
      });
      if (result !== null) {
        naturalDeaths += 1;
        if (result.inherited) {
          inheritancesExecuted += 1;
        }
      }
    }
  }

  return { naturalDeaths, inheritancesExecuted };
}

function immigratePioneerSettler(params: {
  readonly ctx: FamilyMutableContext;
  readonly settlement: SettlementNode;
  readonly transition: OvernightPassPayload;
  readonly rng: SeededRNG;
  readonly forcedOccupation?: OccupationId;
}): FamilyMemberRecord {
  const { ctx, settlement, transition, rng } = params;
  const raceId: RaceId = settlement.culture;
  const profile = SETTLEMENT_OCCUPATION_PROFILES[settlement.type];
  const roster = ctx.population.rosterBySettlement.get(settlement.id);

  let occupationId: OccupationId = params.forcedOccupation ?? 'Farmer';
  if (params.forcedOccupation === undefined) {
    const pool = profile.weightedPool
      .map((w) => w.occupation)
      .filter((occ) => {
        if (occ === 'GuildReceptionist' && !settlement.hasGuildHall) return false;
        if (occ === 'Royalty' && settlement.type !== 'RoyalCapital') return false;
        const max = OCCUPATION_DEFINITIONS[occ].maxPerSettlement;
        if (max !== undefined && (roster?.occupationCounts[occ] ?? 0) >= max) return false;
        return true;
      });
    if (pool.length > 0) {
      occupationId = rng.pick(pool);
    }
  }

  const npcId = ctx.allocateNpcId();
  const existingNames = new Set<string>(
    (roster?.npcIds ?? [])
      .map((id) => ctx.population.npcById.get(id)?.fullName)
      .filter((n): n is string => n !== undefined)
  );
  let nameObj = generateCulturalName(raceId, rng);
  for (let retry = 0; retry < 12 && existingNames.has(nameObj.fullName); retry += 1) {
    nameObj = generateCulturalName(raceId, rng);
  }

  const ageYears = sampleAgeForStage(raceId, 'Adult', rng);
  const birthday = {
    day: rng.nextInt(1, DAYS_PER_SEASON),
    season: rng.pick(SEASONS),
  };

  const descriptor = createLifecycleNpcDescriptor({
    npcId,
    givenName: nameObj.givenName,
    familyName: nameObj.familyName,
    fullName: nameObj.fullName,
    raceId,
    ageYears,
    birthday,
    occupationId,
    settlement,
    world: ctx.world,
    rng,
  });

  const socialClass = descriptor.socialTier as SocialClassTier;
  const familyId = ctx.allocateFamilyId();
  const householdId = ctx.allocateHouseholdId();
  descriptor.familyId = familyId;
  descriptor.householdId = householdId;

  const inheritedTraits = deriveBaselineInheritedTraits({
    npc: descriptor,
    socialClass,
    rng,
  });
  const maxLifespanYears = rollMaxLifespanForMember(raceId, inheritedTraits, rng);

  const dynasty: FamilyDynasty = {
    familyId,
    surname: descriptor.familyName,
    socialClass,
    foundedYear: transition.toYear,
    originSettlementId: settlement.id,
    headOfHouseId: npcId,
    familyWealth: 90 + socialClass * 35,
    reputation: 10,
    traditionOccupation: occupationId,
    generationCount: 1,
    memberIds: [npcId],
    ownedHouseLocationIds: [descriptor.homeLocationId],
    ownedBusinessIds: [],
    landDeeds: [],
    familyGrimoires: [],
    nobleTitles: [],
    bloodlineTraits: [...inheritedTraits.bloodlineTraits],
    chronicleEntries: [],
  };

  const household: Household = {
    householdId,
    familyId,
    settlementId: settlement.id,
    homeLocationId: descriptor.homeLocationId,
    headMemberId: npcId,
    memberIds: [npcId],
    includesPlayer: false,
    sharedGold: 55,
    pantryFoodUnits: 14,
    firewoodUnits: 12,
    heirloomItems: [],
  };

  const member: FamilyMemberRecord = {
    npcId,
    givenName: descriptor.givenName,
    familyName: descriptor.familyName,
    fullName: descriptor.fullName,
    raceId,
    appearance: descriptor.appearance,
    birthFamilyId: familyId,
    currentFamilyId: familyId,
    householdId,
    generationIndex: 1,
    parentIds: [],
    hasPlayerParent: false,
    spouseId: null,
    formerSpouseIds: [],
    childIds: [],
    status: 'alive',
    birthYear: Math.max(1, transition.toYear - ageYears),
    birthSeason: birthday.season,
    birthDay: birthday.day,
    maxLifespanYears,
    ageYears,
    lifeStage: 'Adult',
    occupationId,
    socialClass,
    homeSettlementId: settlement.id,
    homeLocationId: descriptor.homeLocationId,
    personalSavingsGold: 45 + rng.nextInt(10, 50),
    inheritedTraits,
    education: {
      curriculum: 'family_trade_apprenticeship',
      mentorNpcId: null,
      mentorName: null,
      targetOccupationId: occupationId,
      progress01: 1,
      lessonsCompleted: 50,
      graduated: true,
    },
    pregnancy: null,
  };
  member.education = createInitialEducationForStage({
    ctx,
    member,
    dynasty,
    settlement,
    rng,
  });

  ctx.dynasties.set(familyId, dynasty);
  ctx.households.set(householdId, household);
  ctx.members.set(npcId, member);
  registerNpcInPopulation(ctx.population, descriptor);

  ctx.appendDynastyChronicle(familyId, {
    year: transition.toYear,
    season: transition.toSeason,
    day: transition.toDay,
    totalDayStamp: transition.totalDaysElapsed,
    category: 'pioneer_arrival',
    summary: `${member.fullName} settled in ${settlement.name} as a ${OCCUPATION_DEFINITIONS[occupationId].displayName}, founding House ${dynasty.surname}.`,
    primaryNpcId: npcId,
  });

  return member;
}

/**
 * Demographic Balance Pass:
 * 1. Ensures essential civic roles (VillageElder, Innkeeper, Royalty in capitals) never stay permanently vacant.
 * 2. Prevents settlement depopulation / extinction by welcoming young pioneer settlers when a community drops below floor thresholds.
 */
export function runDemographicBalancePass(
  ctx: FamilyMutableContext,
  transition: OvernightPassPayload,
  rng: SeededRNG
): { readonly pioneersImmigrated: number } {
  let pioneersImmigrated = 0;

  for (const settlement of ctx.world.settlements) {
    let roster = ctx.population.rosterBySettlement.get(settlement.id);
    const profile = SETTLEMENT_OCCUPATION_PROFILES[settlement.type];
    const [minPop] = profile.targetRosterRange;
    const floorPop = Math.max(8, Math.floor(minPop * 0.72));
    const dRng = rng.fork(`demog:${settlement.id}:d${transition.totalDaysElapsed}`);

    // 1. Anti-extinction pioneer immigration if below floor or too few non-elder residents
    const currentCount = roster?.npcIds.length ?? 0;
    let nonElderCount = 0;
    for (const id of roster?.npcIds ?? []) {
      const npc = ctx.population.npcById.get(id);
      if (npc !== undefined && npc.lifeStage !== 'Elder') {
        nonElderCount += 1;
      }
    }

    if (currentCount < floorPop || nonElderCount < 4) {
      const needed = Math.min(2, Math.max(1, floorPop - currentCount));
      for (let i = 0; i < needed; i += 1) {
        immigratePioneerSettler({
          ctx,
          settlement,
          transition,
          rng: dRng.fork(`pioneer:${i}`),
        });
        pioneersImmigrated += 1;
      }
      roster = ctx.population.rosterBySettlement.get(settlement.id);
    }

    if (roster === undefined) continue;

    // 2. Essential Civic Office Succession (VillageElder, Innkeeper, Royalty)
    if ((roster.occupationCounts.VillageElder ?? 0) === 0) {
      const candidates = roster.npcIds
        .map((id) => ctx.population.npcById.get(id))
        .filter(
          (n): n is NonNullable<typeof n> =>
            n !== undefined &&
            (n.lifeStage === 'Elder' || n.lifeStage === 'Adult') &&
            n.occupationId !== 'Royalty' &&
            n.occupationId !== 'Innkeeper'
        )
        .sort((a, b) => b.ageYears - a.ageYears);
      const chosen = candidates[0];
      if (chosen !== undefined) {
        updateNpcOccupationInPopulation({
          population: ctx.population,
          npc: chosen,
          newOccupationId: 'VillageElder',
          settlement,
          rng: dRng,
        });
        const rec = ctx.members.get(chosen.id);
        if (rec !== undefined) {
          rec.occupationId = 'VillageElder';
          rec.socialClass = chosen.socialTier;
        }
      }
    }

    roster = ctx.population.rosterBySettlement.get(settlement.id);
    if (roster !== undefined && (roster.occupationCounts.Innkeeper ?? 0) === 0) {
      const candidate = roster.npcIds
        .map((id) => ctx.population.npcById.get(id))
        .find(
          (n) =>
            n !== undefined &&
            (n.lifeStage === 'Adult' || n.lifeStage === 'Elder') &&
            n.occupationId !== 'VillageElder' &&
            n.occupationId !== 'Royalty'
        );
      if (candidate !== undefined) {
        updateNpcOccupationInPopulation({
          population: ctx.population,
          npc: candidate,
          newOccupationId: 'Innkeeper',
          settlement,
          rng: dRng,
        });
        const rec = ctx.members.get(candidate.id);
        if (rec !== undefined) {
          rec.occupationId = 'Innkeeper';
          rec.socialClass = candidate.socialTier;
        }
      }
    }

    roster = ctx.population.rosterBySettlement.get(settlement.id);
    if (
      settlement.type === 'RoyalCapital' &&
      roster !== undefined &&
      (roster.occupationCounts.Royalty ?? 0) === 0
    ) {
      const royalCandidate = roster.npcIds
        .map((id) => ctx.population.npcById.get(id))
        .filter(
          (n): n is NonNullable<typeof n> =>
            n !== undefined &&
            (n.lifeStage === 'Adult' || n.lifeStage === 'Elder') &&
            n.occupationId !== 'VillageElder'
        )
        .sort((a, b) => b.socialTier - a.socialTier)[0];
      if (royalCandidate !== undefined) {
        updateNpcOccupationInPopulation({
          population: ctx.population,
          npc: royalCandidate,
          newOccupationId: 'Royalty',
          settlement,
          newSocialTier: 7,
          rng: dRng,
        });
        const rec = ctx.members.get(royalCandidate.id);
        if (rec !== undefined) {
          rec.occupationId = 'Royalty';
          rec.socialClass = 7;
        }
      }
    }
  }

  return { pioneersImmigrated };
}
