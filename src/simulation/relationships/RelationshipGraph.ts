import { ClockSnapshot, NpcId, SeededRNG, SettlementId } from '@/core';
import { OCCUPATION_DEFINITIONS } from '@/data/definitions/occupations';
import {
  NpcEmotionState,
  NpcPersonality,
  NpcRelationshipEdge,
  NpcTastes,
  RelationshipTag,
} from '@/data/schemas/npcPhase3Schema';
import {
  GiftReactionTier,
  applyEmotionDelta,
  evaluateGiftPreference,
} from '@/simulation/npc/PersonalitySystem';
import { NpcMemoryBank, recordNpcMemory } from '@/simulation/npc/MemorySystem';

export const PLAYER_SUBJECT_ID = 'player' as const;

export interface RelationshipDelta {
  readonly friendship?: number;
  readonly trust?: number;
  readonly respect?: number;
  readonly romance?: number;
  readonly rivalry?: number;
  readonly addTags?: readonly RelationshipTag[];
}

export interface RelationshipUpdateResult {
  readonly edge: NpcRelationshipEdge;
  readonly previousHeartTier: number;
  readonly milestoneReached: boolean;
}

export interface GiftInteractionResult {
  readonly itemName: string;
  readonly reactionTier: GiftReactionTier;
  readonly relationship: RelationshipUpdateResult;
  readonly memorySummary: string;
}

export interface SocialSeedCandidate {
  readonly id: NpcId;
  readonly familyName: string;
  readonly homeSettlementId: SettlementId;
  readonly homeLocationId: string;
  readonly workplaceLocationId: string;
  readonly occupationId: keyof typeof OCCUPATION_DEFINITIONS;
  readonly ageYears: number;
  readonly personality: NpcPersonality;
}

function clampSigned(val: number): number {
  return Math.max(-100, Math.min(100, Math.round(val)));
}

function clampUnsigned(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

/**
 * Computes Heart/Bond Tier (0..10) from the 5 relationship axes.
 */
export function computeHeartTier(
  edge: Pick<NpcRelationshipEdge, 'friendship' | 'trust' | 'respect' | 'romance' | 'rivalry'>
): number {
  const weighted =
    Math.max(0, edge.friendship) * 0.45 +
    Math.max(0, edge.trust) * 0.25 +
    Math.max(0, edge.respect) * 0.2 +
    edge.romance * 0.2 -
    edge.rivalry * 0.35 +
    Math.min(0, edge.friendship) * 0.3;
  return Math.max(0, Math.min(10, Math.floor(weighted / 9.5)));
}

export function createNeutralRelationshipEdge(targetId: string): NpcRelationshipEdge {
  return {
    targetId,
    friendship: 0,
    trust: 0,
    respect: 0,
    romance: 0,
    rivalry: 0,
    heartTier: 0,
    tags: [],
    lastInteractionDay: 0,
    interactionCount: 0,
  };
}

function syncDerivedTags(edge: NpcRelationshipEdge): RelationshipTag[] {
  const structuralTags: RelationshipTag[] = edge.tags.filter(
    (t) => t === 'Family' || t === 'Colleague' || t === 'Master' || t === 'Disciple'
  );
  const tagSet = new Set<RelationshipTag>(structuralTags);

  if (edge.romance >= 72 && edge.heartTier >= 7) {
    tagSet.add('Partner');
  }
  if (edge.heartTier >= 6 || edge.friendship >= 62) {
    tagSet.add('CloseFriend');
    tagSet.add('Friend');
  } else if (edge.heartTier >= 3 || edge.friendship >= 26) {
    tagSet.add('Friend');
  }
  if (edge.rivalry >= 48 || edge.friendship <= -35) {
    tagSet.add('Rival');
  }

  return Array.from(tagSet);
}

/**
 * Multi-axis Relationship Graph tracking both Player <-> NPC bonds and NPC <-> NPC social circles
 * across 5 numeric axes (friendship, trust, respect, romance, rivalry) + Heart Tier (0-10) + Relationship Tags.
 */
export class RelationshipGraph {
  private readonly playerEdges = new Map<NpcId, NpcRelationshipEdge>();
  private readonly npcEdges = new Map<NpcId, NpcRelationshipEdge[]>();
  private readonly dirtyPlayerNpcIds = new Set<NpcId>();

  /**
   * Deterministically seeds authentic village social webs (Family, Colleague, Master/Disciple, Friend, Rival)
   * per settlement so every NPC can naturally talk about real neighbors.
   */
  seedSettlementSocialWebs(
    residentsBySettlement: ReadonlyMap<SettlementId, readonly SocialSeedCandidate[]>,
    seed: string
  ): void {
    const rootRng = new SeededRNG(`${seed}::relationship-graph-v3`);

    for (const [settlementId, residents] of residentsBySettlement.entries()) {
      const sRng = rootRng.fork(`social:${settlementId}`);
      const addNpcEdge = (fromId: NpcId, edge: NpcRelationshipEdge): void => {
        let list = this.npcEdges.get(fromId);
        if (list === undefined) {
          list = [];
          this.npcEdges.set(fromId, list);
        }
        const existingIdx = list.findIndex((e) => e.targetId === edge.targetId);
        if (existingIdx >= 0) {
          list[existingIdx] = edge;
        } else {
          list.push(edge);
        }
      };

      const linkPair = (
        a: SocialSeedCandidate,
        b: SocialSeedCandidate,
        base: {
          friendship: number;
          trust: number;
          respect: number;
          romance?: number;
          rivalry?: number;
          tagsA: RelationshipTag[];
          tagsB: RelationshipTag[];
        }
      ): void => {
        const edgeA: NpcRelationshipEdge = {
          targetId: b.id,
          friendship: clampSigned(base.friendship),
          trust: clampSigned(base.trust),
          respect: clampSigned(base.respect),
          romance: clampUnsigned(base.romance ?? 0),
          rivalry: clampUnsigned(base.rivalry ?? 0),
          heartTier: 0,
          tags: [...base.tagsA],
          lastInteractionDay: 0,
          interactionCount: 1,
        };
        edgeA.heartTier = computeHeartTier(edgeA);
        edgeA.tags = syncDerivedTags(edgeA);

        const edgeB: NpcRelationshipEdge = {
          targetId: a.id,
          friendship: clampSigned(base.friendship + sRng.nextInt(-5, 5)),
          trust: clampSigned(base.trust + sRng.nextInt(-5, 5)),
          respect: clampSigned(base.respect + sRng.nextInt(-5, 5)),
          romance: clampUnsigned(base.romance ?? 0),
          rivalry: clampUnsigned(base.rivalry ?? 0),
          heartTier: 0,
          tags: [...base.tagsB],
          lastInteractionDay: 0,
          interactionCount: 1,
        };
        edgeB.heartTier = computeHeartTier(edgeB);
        edgeB.tags = syncDerivedTags(edgeB);

        addNpcEdge(a.id, edgeA);
        addNpcEdge(b.id, edgeB);
      };

      // 1. Family bonds (same familyName in same settlement)
      const byFamily = new Map<string, SocialSeedCandidate[]>();
      for (const r of residents) {
        let group = byFamily.get(r.familyName);
        if (group === undefined) {
          group = [];
          byFamily.set(r.familyName, group);
        }
        group.push(r);
      }
      for (const members of byFamily.values()) {
        for (let i = 0; i < members.length; i += 1) {
          for (let j = i + 1; j < members.length && j < i + 4; j += 1) {
            const a = members[i];
            const b = members[j];
            if (a === undefined || b === undefined) continue;
            linkPair(a, b, {
              friendship: sRng.nextInt(58, 86),
              trust: sRng.nextInt(60, 88),
              respect: sRng.nextInt(52, 82),
              tagsA: ['Family'],
              tagsB: ['Family'],
            });
          }
        }
      }

      // 2. Workplace Colleagues & Master/Disciple bonds
      const byWorkplace = new Map<string, SocialSeedCandidate[]>();
      for (const r of residents) {
        let group = byWorkplace.get(r.workplaceLocationId);
        if (group === undefined) {
          group = [];
          byWorkplace.set(r.workplaceLocationId, group);
        }
        group.push(r);
      }
      for (const coworkers of byWorkplace.values()) {
        for (let i = 0; i < coworkers.length; i += 1) {
          const a = coworkers[i];
          const b = coworkers[(i + 1) % coworkers.length];
          if (a === undefined || b === undefined || a.id === b.id) continue;
          const sameJob = a.occupationId === b.occupationId;
          const ageGap = Math.abs(a.ageYears - b.ageYears);
          if (sameJob && ageGap >= 12) {
            const elder = a.ageYears > b.ageYears ? a : b;
            const younger = elder.id === a.id ? b : a;
            linkPair(elder, younger, {
              friendship: sRng.nextInt(38, 68),
              trust: sRng.nextInt(45, 76),
              respect: sRng.nextInt(55, 85),
              tagsA: ['Colleague', 'Disciple'],
              tagsB: ['Colleague', 'Master'],
            });
          } else {
            linkPair(a, b, {
              friendship: sRng.nextInt(22, 58),
              trust: sRng.nextInt(25, 62),
              respect: sRng.nextInt(30, 68),
              tagsA: ['Colleague'],
              tagsB: ['Colleague'],
            });
          }
        }
      }

      // 3. Community Friends & occasional Rivals (keep compact: ~2-4 edges per NPC)
      for (let i = 0; i < residents.length; i += 1) {
        const a = residents[i];
        if (a === undefined) continue;
        const currentEdges = this.npcEdges.get(a.id) ?? [];
        if (currentEdges.length >= 4) continue;

        const candidate = residents[(i + sRng.nextInt(1, Math.max(1, residents.length - 1))) % residents.length];
        if (candidate === undefined || candidate.id === a.id) continue;
        if (currentEdges.some((e) => e.targetId === candidate.id)) continue;

        const empathyAvg = (a.personality.empathy + candidate.personality.empathy) * 0.5;
        const greedClash = a.personality.greed >= 65 && candidate.personality.greed >= 65;
        const ambitionClash =
          a.personality.ambition >= 70 && candidate.personality.ambition >= 70 && empathyAvg < 52;

        if (greedClash || ambitionClash) {
          linkPair(a, candidate, {
            friendship: sRng.nextInt(-42, -10),
            trust: sRng.nextInt(-38, -8),
            respect: sRng.nextInt(15, 58),
            rivalry: sRng.nextInt(54, 82),
            tagsA: ['Rival'],
            tagsB: ['Rival'],
          });
        } else {
          linkPair(a, candidate, {
            friendship: sRng.nextInt(28, 72),
            trust: sRng.nextInt(24, 66),
            respect: sRng.nextInt(22, 64),
            tagsA: ['Friend'],
            tagsB: ['Friend'],
          });
        }
      }
    }
  }

  getPlayerRelationship(npcId: NpcId): NpcRelationshipEdge {
    const existing = this.playerEdges.get(npcId);
    if (existing !== undefined) {
      return existing;
    }
    return createNeutralRelationshipEdge(PLAYER_SUBJECT_ID);
  }

  hasModifiedPlayerRelationship(npcId: NpcId): boolean {
    return this.dirtyPlayerNpcIds.has(npcId);
  }

  getNpcSocialCircle(npcId: NpcId): readonly NpcRelationshipEdge[] {
    return this.npcEdges.get(npcId) ?? [];
  }

  applyPlayerInteraction(
    npcId: NpcId,
    delta: RelationshipDelta,
    currentTotalDay: number
  ): RelationshipUpdateResult {
    const current = this.playerEdges.get(npcId) ?? createNeutralRelationshipEdge(PLAYER_SUBJECT_ID);
    const previousHeartTier = current.heartTier;

    const updated: NpcRelationshipEdge = {
      targetId: PLAYER_SUBJECT_ID,
      friendship: clampSigned(current.friendship + (delta.friendship ?? 0)),
      trust: clampSigned(current.trust + (delta.trust ?? 0)),
      respect: clampSigned(current.respect + (delta.respect ?? 0)),
      romance: clampUnsigned(current.romance + (delta.romance ?? 0)),
      rivalry: clampUnsigned(current.rivalry + (delta.rivalry ?? 0)),
      heartTier: 0,
      tags: Array.from(new Set([...current.tags, ...(delta.addTags ?? [])])),
      lastInteractionDay: currentTotalDay,
      interactionCount: current.interactionCount + 1,
    };

    updated.heartTier = computeHeartTier(updated);
    updated.tags = syncDerivedTags(updated);

    this.playerEdges.set(npcId, updated);
    this.dirtyPlayerNpcIds.add(npcId);

    return {
      edge: updated,
      previousHeartTier,
      milestoneReached: updated.heartTier > previousHeartTier,
    };
  }

  /**
   * Processes a gift from the player: evaluates NPC Tastes, mutates Relationship axes,
   * updates Emotions, and records a Two-Tier Memory (loved gifts promote overnight to Long-Term).
   */
  applyPlayerGift(params: {
    readonly npcId: NpcId;
    readonly npcName: string;
    readonly tastes: NpcTastes;
    readonly memory: NpcMemoryBank;
    readonly emotions: NpcEmotionState;
    readonly itemName: string;
    readonly clock: ClockSnapshot;
  }): GiftInteractionResult {
    const { npcId, tastes, memory, emotions, itemName, clock } = params;
    const reactionTier = evaluateGiftPreference(tastes, itemName);

    let delta: RelationshipDelta;
    let importance: number;
    let valence: number;
    let emotionTag: NpcEmotionState['dominant'];
    let memorySummary: string;

    switch (reactionTier) {
      case 'loved':
        delta = { friendship: 18, trust: 12, respect: 8, romance: 6, rivalry: -10 };
        importance = 8; // Promotes to Long-Term Memory overnight!
        valence = 85;
        emotionTag = 'joy';
        memorySummary = `The traveler gifted me ${itemName} — truly one of my favorite things in the realm!`;
        applyEmotionDelta(emotions, { joy: 24, contentment: 14, stress: -12, anger: -10 });
        break;
      case 'liked':
        delta = { friendship: 10, trust: 6, respect: 4, romance: 2, rivalry: -4 };
        importance = 5;
        valence = 45;
        emotionTag = 'contentment';
        memorySummary = `Received a thoughtful gift of ${itemName} from the traveler.`;
        applyEmotionDelta(emotions, { joy: 12, contentment: 10, stress: -6 });
        break;
      case 'disliked':
        delta = { friendship: -12, trust: -6, respect: -5, rivalry: 10 };
        importance = 6;
        valence = -60;
        emotionTag = 'anger';
        memorySummary = `The traveler handed me ${itemName}... I really cannot stand that.`;
        applyEmotionDelta(emotions, { anger: 18, stress: 10, joy: -12 });
        break;
      case 'neutral':
        delta = { friendship: 4, trust: 2, respect: 1 };
        importance = 3;
        valence = 15;
        emotionTag = 'contentment';
        memorySummary = `The traveler kindly offered me ${itemName}.`;
        applyEmotionDelta(emotions, { contentment: 5 });
        break;
    }

    const relationship = this.applyPlayerInteraction(npcId, delta, clock.totalDaysElapsed);

    recordNpcMemory(
      memory,
      npcId,
      {
        day: clock.day,
        season: clock.season,
        year: clock.year,
        totalDayStamp: clock.totalDaysElapsed,
        category: 'gift',
        summary: memorySummary,
        subjectId: PLAYER_SUBJECT_ID,
        importance,
        emotionalValence: valence,
        emotionTag,
      },
      emotions
    );

    if (relationship.milestoneReached) {
      recordNpcMemory(
        memory,
        npcId,
        {
          day: clock.day,
          season: clock.season,
          year: clock.year,
          totalDayStamp: clock.totalDaysElapsed,
          category: 'social_chat',
          summary: `Reached Heart Tier ${relationship.edge.heartTier}/10 with the traveler.`,
          subjectId: PLAYER_SUBJECT_ID,
          importance: 8,
          emotionalValence: 72,
          emotionTag: 'joy',
        },
        emotions
      );
    }

    return {
      itemName,
      reactionTier,
      relationship,
      memorySummary,
    };
  }

  exportPlayerEdgeIfDirty(npcId: NpcId): NpcRelationshipEdge | undefined {
    if (!this.dirtyPlayerNpcIds.has(npcId)) {
      return undefined;
    }
    return this.playerEdges.get(npcId);
  }

  restorePlayerEdge(npcId: NpcId, edge: NpcRelationshipEdge): void {
    this.playerEdges.set(npcId, { ...edge, tags: [...edge.tags] });
    this.dirtyPlayerNpcIds.add(npcId);
  }

  getDirtyPlayerNpcIds(): readonly NpcId[] {
    return Array.from(this.dirtyPlayerNpcIds);
  }

  getNpcToNpcEdge(fromNpcId: NpcId, toNpcId: NpcId): NpcRelationshipEdge {
    const list = this.npcEdges.get(fromNpcId);
    const found = list?.find((e) => e.targetId === toNpcId);
    return found ?? createNeutralRelationshipEdge(toNpcId);
  }

  /**
   * Updates bidirectional NPC <-> NPC relationship axes and structural tags (courtship, marriage, kinship, apprenticeship).
   */
  applyNpcToNpcInteraction(params: {
    readonly npcAId: NpcId;
    readonly npcBId: NpcId;
    readonly delta: RelationshipDelta;
    readonly tagsForA?: readonly RelationshipTag[];
    readonly tagsForB?: readonly RelationshipTag[];
    readonly removeTags?: readonly RelationshipTag[];
    readonly currentTotalDay: number;
  }): { readonly edgeAtoB: NpcRelationshipEdge; readonly edgeBtoA: NpcRelationshipEdge } {
    const { npcAId, npcBId, delta, tagsForA, tagsForB, removeTags, currentTotalDay } = params;
    const removeSet = new Set<RelationshipTag>(removeTags ?? []);

    const upsertOneWay = (
      fromId: NpcId,
      toId: NpcId,
      extraTags: readonly RelationshipTag[]
    ): NpcRelationshipEdge => {
      let list = this.npcEdges.get(fromId);
      if (list === undefined) {
        list = [];
        this.npcEdges.set(fromId, list);
      }
      const existingIdx = list.findIndex((e) => e.targetId === toId);
      const current = existingIdx >= 0 ? list[existingIdx]! : createNeutralRelationshipEdge(toId);
      const mergedTags = Array.from(
        new Set([
          ...current.tags.filter((t) => !removeSet.has(t)),
          ...(delta.addTags ?? []),
          ...extraTags,
        ])
      );

      const updated: NpcRelationshipEdge = {
        targetId: toId,
        friendship: clampSigned(current.friendship + (delta.friendship ?? 0)),
        trust: clampSigned(current.trust + (delta.trust ?? 0)),
        respect: clampSigned(current.respect + (delta.respect ?? 0)),
        romance: clampUnsigned(current.romance + (delta.romance ?? 0)),
        rivalry: clampUnsigned(current.rivalry + (delta.rivalry ?? 0)),
        heartTier: 0,
        tags: mergedTags,
        lastInteractionDay: currentTotalDay,
        interactionCount: current.interactionCount + 1,
      };
      updated.heartTier = computeHeartTier(updated);
      updated.tags = Array.from(
        new Set([
          ...syncDerivedTags(updated).filter((t) => !removeSet.has(t)),
          ...extraTags.filter((t) => !removeSet.has(t)),
        ])
      );

      if (existingIdx >= 0) {
        list[existingIdx] = updated;
      } else {
        list.push(updated);
      }
      return updated;
    };

    const edgeAtoB = upsertOneWay(npcAId, npcBId, tagsForA ?? []);
    const edgeBtoA = upsertOneWay(npcBId, npcAId, tagsForB ?? []);
    return { edgeAtoB, edgeBtoA };
  }

  /**
   * Purges all active relationship edges referencing a deceased NPC so zero orphan targetIds remain.
   */
  removeDeceasedNpcReferences(deceasedNpcId: NpcId): void {
    this.playerEdges.delete(deceasedNpcId);
    this.dirtyPlayerNpcIds.delete(deceasedNpcId);
    this.npcEdges.delete(deceasedNpcId);

    for (const [ownerId, edges] of this.npcEdges.entries()) {
      if (edges.some((e) => e.targetId === deceasedNpcId)) {
        const filtered = edges.filter((e) => e.targetId !== deceasedNpcId);
        if (filtered.length === 0) {
          this.npcEdges.delete(ownerId);
        } else {
          this.npcEdges.set(ownerId, filtered);
        }
      }
    }
  }
}
