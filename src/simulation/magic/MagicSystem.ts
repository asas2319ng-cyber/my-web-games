import { SpellId } from '@/core';
import {
  ALL_SPELLS,
  SPELL_BRANCH_IDS,
  SPELL_BY_ID,
  SPELL_BY_KEY,
  SpellBranchId,
  SpellDefinition,
  SpellSubElement,
  SpellVfxPattern,
} from '@/data/definitions/spells';
import { TileCoord } from '@/world/types';

export const MAX_SPELL_MASTERY_LEVEL = 10;
export const MAX_HOTBAR_SPELLS = 6;

export interface SpellMasteryState {
  readonly spellId: SpellId;
  usesCount: number;
  masteryXp: number;
  masteryLevel: number; // 1..10
}

export interface EffectiveSpellMetrics {
  readonly spell: SpellDefinition;
  readonly masteryLevel: number;
  readonly effectiveManaCost: number;
  readonly effectiveCastTimeSec: number;
  readonly effectiveCooldownSec: number;
  readonly potencyMultiplier: number;
  readonly manaReductionPct: number;
  readonly castSpeedBonusPct: number;
}

export interface ActiveSpellCast {
  readonly spellId: SpellId;
  readonly spellName: string;
  readonly elapsedSec: number;
  readonly totalCastSec: number;
  readonly origin: TileCoord;
  readonly targetPos: TileCoord;
  readonly isInLawfulCity: boolean;
  readonly fromScroll: boolean;
}

export interface ActiveSpellVfx {
  readonly id: string;
  readonly spellId: SpellId;
  readonly spellName: string;
  readonly origin: TileCoord;
  readonly target: TileCoord;
  readonly radiusTiles: number;
  readonly color: string;
  readonly pattern: SpellVfxPattern;
  remainingSec: number;
  readonly totalSec: number;
}

export interface ActiveBuffSnapshot {
  shieldHp: number;
  reflectSpellsRemaining: number;
  lightRadiusTiles: number;
  lightRemainingSec: number;
  invisibilityRemainingSec: number;
  dimensionalVaultRemainingSec: number;
  weaponInfusionElement: SpellSubElement | null;
  weaponInfusionBonusDamage: number;
  weaponInfusionRemainingSec: number;
  attackBonusPct: number;
  defenseBonusPct: number;
  speedBonusPct: number;
  statBuffRemainingSec: number;
  activeSummonKind: string | null;
  summonRemainingSec: number;
  tameBonusPct: number;
  tameBonusRemainingSec: number;
}

export interface PlayerMagicVitals {
  mana: number;
  maxMana: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  intelligence: number;
  baseManaRegenPerSec: number;
}

export interface SpellWorldEffectHooks {
  readonly onWaterFarmGrid?: (center: TileCoord, gridSize: 3 | 5 | 7) => number;
  readonly onGrowFarmGrid?: (center: TileCoord, gridSize: 3 | 5 | 7, stages: number) => number;
  readonly onBlinkPlayer?: (distanceTiles: number) => TileCoord | null;
  readonly onWarpToNearestWaystone?: () => { readonly ok: boolean; readonly waystoneName?: string };
  readonly onRepairEquippedWeapon?: (pct: number) => { readonly ok: boolean; readonly summary: string };
  readonly onLawfulCityForbiddenCast?: (spell: SpellDefinition) => void;
}

export interface SpellCastOutcome {
  readonly ok: boolean;
  readonly message: string;
  readonly spell?: SpellDefinition;
  readonly castingStarted?: boolean;
  readonly executedImmediately?: boolean;
  readonly manaSpent?: number;
  readonly masteryLeveledUp?: boolean;
  readonly newMasteryLevel?: number;
  readonly lawfulCityWarning?: boolean;
  readonly worldSummary?: string;
}

export interface ManaConsumableSpec {
  readonly itemKey: string;
  readonly displayName: string;
  readonly restoreMana: number;
  readonly restoreHp: number;
  readonly restoreEnergy: number;
}

export const MANA_CONSUMABLES: readonly ManaConsumableSpec[] = [
  {
    itemKey: 'mana_potion',
    displayName: 'Azure Mana Elixir',
    restoreMana: 65,
    restoreHp: 0,
    restoreEnergy: 5,
  },
  {
    itemKey: 'mana_dew',
    displayName: 'Distilled Mana Dew',
    restoreMana: 35,
    restoreHp: 5,
    restoreEnergy: 5,
  },
  {
    itemKey: 'health_potion',
    displayName: 'Crimson Vitality Potion',
    restoreMana: 10,
    restoreHp: 60,
    restoreEnergy: 10,
  },
  {
    itemKey: 'energy_tonic',
    displayName: 'Golden Stamina Tonic',
    restoreMana: 15,
    restoreHp: 10,
    restoreEnergy: 50,
  },
  {
    itemKey: 'wildflower_honey',
    displayName: 'Wildflower Honey',
    restoreMana: 22,
    restoreHp: 12,
    restoreEnergy: 18,
  },
  {
    itemKey: 'hearth_bread',
    displayName: 'Warm Honeyed Loaf',
    restoreMana: 18,
    restoreHp: 18,
    restoreEnergy: 28,
  },
];

export const MANA_CONSUMABLE_BY_KEY: ReadonlyMap<string, ManaConsumableSpec> = new Map(
  MANA_CONSUMABLES.map((c) => [c.itemKey, c])
);

const DEFAULT_STARTER_SPELL_KEYS = [
  'ember_spark',
  'arcane_bolt',
  'dew_spray_3x3',
  'minor_mend',
  'blink_dash',
  'dungeon_lantern_orb',
] as const;

export function xpRequiredForNextMastery(level: number): number {
  return 20 + (Math.max(1, level) - 1) * 18;
}

export function computeEffectiveSpellMetrics(
  spell: SpellDefinition,
  masteryLevel: number
): EffectiveSpellMetrics {
  const clampedLevel = Math.max(1, Math.min(MAX_SPELL_MASTERY_LEVEL, Math.round(masteryLevel)));
  const rankAboveOne = clampedLevel - 1; // 0..9
  // Up to -30% mana cost and -36% cast time at Mastery 10
  const manaReductionRatio = Math.min(0.3, rankAboveOne * 0.0334);
  const castReductionRatio = Math.min(0.36, rankAboveOne * 0.04);
  const cooldownReductionRatio = Math.min(0.25, rankAboveOne * 0.0278);
  const potencyMultiplier = Number((1 + rankAboveOne * 0.065).toFixed(3));

  const effectiveManaCost = Math.max(1, Math.round(spell.manaCost * (1 - manaReductionRatio)));
  const effectiveCastTimeSec = Number(
    Math.max(0.05, spell.castTimeSec * (1 - castReductionRatio)).toFixed(2)
  );
  const effectiveCooldownSec = Number(
    Math.max(0.4, spell.cooldownSec * (1 - cooldownReductionRatio)).toFixed(2)
  );

  return {
    spell,
    masteryLevel: clampedLevel,
    effectiveManaCost,
    effectiveCastTimeSec,
    effectiveCooldownSec,
    potencyMultiplier,
    manaReductionPct: Math.round(manaReductionRatio * 100),
    castSpeedBonusPct: Math.round(castReductionRatio * 100),
  };
}

function createEmptyBuffs(): ActiveBuffSnapshot {
  return {
    shieldHp: 0,
    reflectSpellsRemaining: 0,
    lightRadiusTiles: 0,
    lightRemainingSec: 0,
    invisibilityRemainingSec: 0,
    dimensionalVaultRemainingSec: 0,
    weaponInfusionElement: null,
    weaponInfusionBonusDamage: 0,
    weaponInfusionRemainingSec: 0,
    attackBonusPct: 0,
    defenseBonusPct: 0,
    speedBonusPct: 0,
    statBuffRemainingSec: 0,
    activeSummonKind: null,
    summonRemainingSec: 0,
    tameBonusPct: 0,
    tameBonusRemainingSec: 0,
  };
}

export interface MagicSystemSaveState {
  readonly vitals: PlayerMagicVitals;
  readonly learnedSpellIds: string[];
  readonly masteryBySpellId: Record<
    string,
    { readonly usesCount: number; readonly masteryXp: number; readonly masteryLevel: number }
  >;
  readonly hotbarSpellIds: string[];
  readonly selectedSpellId: string | null;
  readonly totalSpellsCast: number;
  readonly forbiddenCastsInLawfulCities: number;
}

/**
 * Pure headless Phase 7 Magic System managing:
 * - 112-spell real-time casting (cast timer, cooldowns, mana cost, no turn-based queues)
 * - Player Mana, HP, Energy (passive regen + pet/weather bonus + food/potion restore + full overnight sleep recovery)
 * - Spell Mastery (1..10): frequent casting lowers mana cost and cast time while boosting potency
 * - Active spell buffs, real-world Nature/Spatial/Light/Shadow effects, and Canvas VFX snapshots.
 * Zero React/DOM/Canvas imports, zero Math.random().
 */
export class MagicSystem {
  private readonly vitals: PlayerMagicVitals = {
    mana: 140,
    maxMana: 140,
    hp: 120,
    maxHp: 120,
    energy: 100,
    maxEnergy: 100,
    intelligence: 24,
    baseManaRegenPerSec: 1.6,
  };

  private readonly learnedSpells = new Set<SpellId>();
  private readonly masteryBySpellId = new Map<SpellId, SpellMasteryState>();
  private readonly cooldownRemainingBySpellId = new Map<SpellId, number>();
  private hotbarSpellIds: SpellId[] = [];
  private selectedSpellId: SpellId | null = null;

  private activeCast: ActiveSpellCast | null = null;
  private readonly activeVfx: ActiveSpellVfx[] = [];
  private buffs: ActiveBuffSnapshot = createEmptyBuffs();
  private vfxCounter = 0;
  private totalSpellsCast = 0;
  private forbiddenCastsInLawfulCities = 0;

  constructor(seedStarters = true) {
    if (seedStarters) {
      for (const key of DEFAULT_STARTER_SPELL_KEYS) {
        const spell = SPELL_BY_KEY.get(key);
        if (spell !== undefined) {
          this.learnSpell(spell.id);
        }
      }
      this.selectedSpellId = this.hotbarSpellIds[0] ?? null;
    }
  }

  getVitals(): Readonly<PlayerMagicVitals> {
    return { ...this.vitals };
  }

  getBuffs(): Readonly<ActiveBuffSnapshot> {
    return { ...this.buffs };
  }

  getActiveCast(): ActiveSpellCast | null {
    return this.activeCast;
  }

  getActiveVfx(): readonly ActiveSpellVfx[] {
    return this.activeVfx;
  }

  getTotalSpellsCast(): number {
    return this.totalSpellsCast;
  }

  getForbiddenCastsInLawfulCities(): number {
    return this.forbiddenCastsInLawfulCities;
  }

  hasLearnedSpell(spellId: SpellId): boolean {
    return this.learnedSpells.has(spellId);
  }

  getLearnedSpellIds(): readonly SpellId[] {
    return Array.from(this.learnedSpells);
  }

  getLearnedSpells(): readonly SpellDefinition[] {
    const list: SpellDefinition[] = [];
    for (const id of this.learnedSpells) {
      const def = SPELL_BY_ID.get(id);
      if (def !== undefined) list.push(def);
    }
    return list;
  }

  getHotbarSpellIds(): readonly SpellId[] {
    return this.hotbarSpellIds;
  }

  getSelectedSpellId(): SpellId | null {
    return this.selectedSpellId;
  }

  selectSpell(spellId: SpellId): boolean {
    if (!this.learnedSpells.has(spellId)) return false;
    this.selectedSpellId = spellId;
    return true;
  }

  equipSpellToHotbar(spellId: SpellId, slotIndex?: number): boolean {
    if (!this.learnedSpells.has(spellId)) return false;
    const existingIdx = this.hotbarSpellIds.indexOf(spellId);
    if (existingIdx !== -1 && slotIndex === undefined) {
      this.selectedSpellId = spellId;
      return true;
    }

    const filtered = this.hotbarSpellIds.filter((id) => id !== spellId);
    if (slotIndex !== undefined && slotIndex >= 0 && slotIndex < MAX_HOTBAR_SPELLS) {
      const next = [...filtered];
      next.splice(slotIndex, 0, spellId);
      this.hotbarSpellIds = next.slice(0, MAX_HOTBAR_SPELLS);
    } else if (filtered.length < MAX_HOTBAR_SPELLS) {
      this.hotbarSpellIds = [...filtered, spellId];
    } else {
      this.hotbarSpellIds = [...filtered.slice(0, MAX_HOTBAR_SPELLS - 1), spellId];
    }
    this.selectedSpellId = spellId;
    return true;
  }

  learnSpell(spellId: SpellId): { readonly ok: boolean; readonly alreadyKnown: boolean } {
    const def = SPELL_BY_ID.get(spellId);
    if (def === undefined) {
      return { ok: false, alreadyKnown: false };
    }
    if (this.learnedSpells.has(spellId)) {
      return { ok: true, alreadyKnown: true };
    }
    this.learnedSpells.add(spellId);
    if (!this.masteryBySpellId.has(spellId)) {
      this.masteryBySpellId.set(spellId, {
        spellId,
        usesCount: 0,
        masteryXp: 0,
        masteryLevel: 1,
      });
    }
    if (this.hotbarSpellIds.length < MAX_HOTBAR_SPELLS) {
      this.hotbarSpellIds = [...this.hotbarSpellIds, spellId];
    }
    if (this.selectedSpellId === null) {
      this.selectedSpellId = spellId;
    }
    // Learning new spells subtly expands arcane reservoir
    this.vitals.maxMana = Math.min(480, 140 + Math.max(0, this.learnedSpells.size - 6) * 4);
    this.vitals.intelligence = Math.min(100, 24 + Math.floor(this.learnedSpells.size * 1.2));
    return { ok: true, alreadyKnown: false };
  }

  getSpellMastery(spellId: SpellId): Readonly<SpellMasteryState> {
    const existing = this.masteryBySpellId.get(spellId);
    if (existing !== undefined) return existing;
    return {
      spellId,
      usesCount: 0,
      masteryXp: 0,
      masteryLevel: 1,
    };
  }

  getBranchProficiencyLevel(branch: SpellBranchId): number {
    let totalScore = 0;
    for (const id of this.learnedSpells) {
      const def = SPELL_BY_ID.get(id);
      if (def !== undefined && def.branch === branch) {
        const mastery = this.masteryBySpellId.get(id)?.masteryLevel ?? 1;
        totalScore += def.tier + mastery * 0.6;
      }
    }
    return Math.min(10, Math.floor(totalScore / 3));
  }

  getAllBranchProficiencies(): Readonly<Record<SpellBranchId, number>> {
    const result = {} as Record<SpellBranchId, number>;
    for (const b of SPELL_BRANCH_IDS) {
      result[b] = this.getBranchProficiencyLevel(b);
    }
    return result;
  }

  getOverallArcaneRank(): number {
    let sum = 0;
    for (const m of this.masteryBySpellId.values()) {
      sum += m.masteryLevel;
    }
    return Math.max(1, Math.min(10, Math.floor((this.learnedSpells.size + sum) / 10)));
  }

  getEffectiveSpellMetrics(spellId: SpellId): EffectiveSpellMetrics | null {
    const spell = SPELL_BY_ID.get(spellId);
    if (spell === undefined) return null;
    const mastery = this.getSpellMastery(spellId);
    return computeEffectiveSpellMetrics(spell, mastery.masteryLevel);
  }

  getSpellCooldownRemaining(spellId: SpellId): number {
    return Number((this.cooldownRemainingBySpellId.get(spellId) ?? 0).toFixed(2));
  }

  addSpellMasteryXp(
    spellId: SpellId,
    xpAmount: number,
    incrementUses = false
  ): { readonly leveledUp: boolean; readonly masteryLevel: number } {
    let state = this.masteryBySpellId.get(spellId);
    if (state === undefined) {
      state = {
        spellId,
        usesCount: 0,
        masteryXp: 0,
        masteryLevel: 1,
      };
      this.masteryBySpellId.set(spellId, state);
    }
    if (incrementUses) {
      state.usesCount += 1;
    }
    state.masteryXp += Math.max(1, Math.round(xpAmount));

    let leveledUp = false;
    while (state.masteryLevel < MAX_SPELL_MASTERY_LEVEL) {
      const needed = xpRequiredForNextMastery(state.masteryLevel);
      if (state.masteryXp < needed) break;
      state.masteryXp -= needed;
      state.masteryLevel += 1;
      leveledUp = true;
    }
    return { leveledUp, masteryLevel: state.masteryLevel };
  }

  spendMana(amount: number): boolean {
    const clean = Math.max(0, Math.round(amount));
    if (this.vitals.mana < clean) return false;
    this.vitals.mana -= clean;
    return true;
  }

  spendEnergy(amount: number): boolean {
    const clean = Math.max(0, Math.round(amount));
    if (this.vitals.energy < clean) return false;
    this.vitals.energy -= clean;
    return true;
  }

  emitCustomVfx(params: {
    readonly label: string;
    readonly origin: TileCoord;
    readonly radiusTiles: number;
    readonly color: string;
    readonly pattern: SpellVfxPattern;
    readonly durationSec?: number;
  }): void {
    this.vfxCounter += 1;
    const dur = params.durationSec ?? 0.9;
    this.activeVfx.push({
      id: `vfx:art:${this.vfxCounter}`,
      spellId: (this.selectedSpellId ?? ALL_SPELLS[0]!.id),
      spellName: params.label,
      origin: { ...params.origin },
      target: { ...params.origin },
      radiusTiles: params.radiusTiles,
      color: params.color,
      pattern: params.pattern,
      remainingSec: dur,
      totalSec: dur,
    });
    if (this.activeVfx.length > 18) {
      this.activeVfx.shift();
    }
  }

  applyDamageToPlayer(amount: number): number {
    const clean = Math.max(0, Math.round(amount));
    let remaining = clean;
    if (this.buffs.shieldHp > 0) {
      const absorbed = Math.min(this.buffs.shieldHp, remaining);
      this.buffs.shieldHp -= absorbed;
      remaining -= absorbed;
    }
    this.vitals.hp = Math.max(1, this.vitals.hp - remaining);
    return remaining;
  }

  consumeManaItem(itemKey: string): {
    readonly ok: boolean;
    readonly message: string;
    readonly restoredMana: number;
    readonly restoredHp: number;
    readonly restoredEnergy: number;
  } {
    const spec = MANA_CONSUMABLE_BY_KEY.get(itemKey);
    if (spec === undefined) {
      return {
        ok: false,
        message: 'That item cannot restore mana or vitality.',
        restoredMana: 0,
        restoredHp: 0,
        restoredEnergy: 0,
      };
    }

    const prevMana = this.vitals.mana;
    const prevHp = this.vitals.hp;
    const prevEnergy = this.vitals.energy;

    this.vitals.mana = Math.min(this.vitals.maxMana, this.vitals.mana + spec.restoreMana);
    this.vitals.hp = Math.min(this.vitals.maxHp, this.vitals.hp + spec.restoreHp);
    this.vitals.energy = Math.min(this.vitals.maxEnergy, this.vitals.energy + spec.restoreEnergy);

    const gainedMana = Math.round(this.vitals.mana - prevMana);
    const gainedHp = Math.round(this.vitals.hp - prevHp);
    const gainedEnergy = Math.round(this.vitals.energy - prevEnergy);

    const parts: string[] = [];
    if (gainedMana > 0) parts.push(`+${gainedMana} Mana`);
    if (gainedHp > 0) parts.push(`+${gainedHp} HP`);
    if (gainedEnergy > 0) parts.push(`+${gainedEnergy} Energy`);

    return {
      ok: true,
      message:
        parts.length > 0
          ? `Consumed ${spec.displayName}: ${parts.join(', ')}.`
          : `Consumed ${spec.displayName} (already at full reserves).`,
      restoredMana: gainedMana,
      restoredHp: gainedHp,
      restoredEnergy: gainedEnergy,
    };
  }

  /**
   * Real-time spell casting entry point (never turn-based).
   * Supports instant execution when `instantResolve` is true (e.g., scrolls or quick-cast completion)
   * or begins a real-time cast timer completed by `tickRealtime()`.
   */
  castSpell(params: {
    readonly spellId: SpellId;
    readonly origin: TileCoord;
    readonly targetPos?: TileCoord;
    readonly isInLawfulCity?: boolean;
    readonly fromScroll?: boolean;
    readonly instantResolve?: boolean;
    readonly hooks?: SpellWorldEffectHooks;
  }): SpellCastOutcome {
    const spell = SPELL_BY_ID.get(params.spellId);
    if (spell === undefined) {
      return { ok: false, message: 'Unknown spell.' };
    }

    const fromScroll = params.fromScroll ?? false;
    if (!fromScroll && !this.learnedSpells.has(spell.id)) {
      return {
        ok: false,
        message: `You have not learned ${spell.name} yet. Study a Tome, Grimoire, or train with a Master.`,
      };
    }

    if (this.activeCast !== null && !fromScroll) {
      return {
        ok: false,
        message: `Already channeling ${this.activeCast.spellName}...`,
      };
    }

    const cdRemaining = this.cooldownRemainingBySpellId.get(spell.id) ?? 0;
    if (!fromScroll && cdRemaining > 0.05) {
      return {
        ok: false,
        message: `${spell.name} is on cooldown (${cdRemaining.toFixed(1)}s remaining).`,
      };
    }

    const metrics = this.getEffectiveSpellMetrics(spell.id);
    if (metrics === null) {
      return { ok: false, message: 'Failed to resolve spell parameters.' };
    }

    const manaNeeded = fromScroll ? 0 : metrics.effectiveManaCost;
    if (this.vitals.mana < manaNeeded) {
      return {
        ok: false,
        message: `Not enough Mana for ${spell.name} (need ${manaNeeded}, have ${Math.floor(this.vitals.mana)}).`,
      };
    }

    const targetPos = params.targetPos ?? params.origin;
    const isInLawfulCity = params.isInLawfulCity ?? false;

    if (params.instantResolve || fromScroll || metrics.effectiveCastTimeSec <= 0.15) {
      return this.resolveSpellExecution({
        spell,
        metrics,
        manaNeeded,
        origin: params.origin,
        targetPos,
        isInLawfulCity,
        fromScroll,
        hooks: params.hooks,
      });
    }

    this.activeCast = {
      spellId: spell.id,
      spellName: spell.name,
      elapsedSec: 0,
      totalCastSec: metrics.effectiveCastTimeSec,
      origin: { ...params.origin },
      targetPos: { ...targetPos },
      isInLawfulCity,
      fromScroll: false,
    };

    return {
      ok: true,
      spell,
      castingStarted: true,
      executedImmediately: false,
      message: `Channeling ${spell.name} (${metrics.effectiveCastTimeSec.toFixed(2)}s)... "${spell.incantation}"`,
    };
  }

  private resolveSpellExecution(params: {
    readonly spell: SpellDefinition;
    readonly metrics: EffectiveSpellMetrics;
    readonly manaNeeded: number;
    readonly origin: TileCoord;
    readonly targetPos: TileCoord;
    readonly isInLawfulCity: boolean;
    readonly fromScroll: boolean;
    readonly hooks?: SpellWorldEffectHooks;
  }): SpellCastOutcome {
    const { spell, metrics, manaNeeded, origin, targetPos, isInLawfulCity, fromScroll, hooks } =
      params;

    if (this.vitals.mana < manaNeeded) {
      return {
        ok: false,
        message: `Mana depleted before ${spell.name} completed.`,
      };
    }

    this.vitals.mana = Math.max(0, this.vitals.mana - manaNeeded);
    if (!fromScroll) {
      this.cooldownRemainingBySpellId.set(spell.id, metrics.effectiveCooldownSec);
    }

    this.totalSpellsCast += 1;
    const masteryResult = this.addSpellMasteryXp(spell.id, 10 + spell.tier * 4, true);

    const p = spell.effectPayload;
    const potency = metrics.potencyMultiplier;
    const effectsSummary: string[] = [];

    if (p.healHp !== undefined && p.healHp > 0) {
      const healAmt = Math.round(p.healHp * potency);
      this.vitals.hp = Math.min(this.vitals.maxHp, this.vitals.hp + healAmt);
      effectsSummary.push(`+${healAmt} HP`);
    }
    if (p.restoreEnergy !== undefined && p.restoreEnergy > 0) {
      const eAmt = Math.round(p.restoreEnergy * potency);
      this.vitals.energy = Math.min(this.vitals.maxEnergy, this.vitals.energy + eAmt);
      effectsSummary.push(`+${eAmt} Energy`);
    }
    if (p.shieldHp !== undefined && p.shieldHp > 0) {
      const shieldAmt = Math.round(p.shieldHp * potency);
      this.buffs.shieldHp = Math.max(this.buffs.shieldHp, shieldAmt);
      effectsSummary.push(`${shieldAmt} Ward Shield`);
    }
    if (p.reflectSpellsCount !== undefined && p.reflectSpellsCount > 0) {
      this.buffs.reflectSpellsRemaining = Math.max(
        this.buffs.reflectSpellsRemaining,
        p.reflectSpellsCount
      );
      effectsSummary.push(`Reflect ${p.reflectSpellsCount} spells`);
    }
    if (p.lightRadiusTiles !== undefined && p.lightDurationSec !== undefined) {
      this.buffs.lightRadiusTiles = Math.max(this.buffs.lightRadiusTiles, p.lightRadiusTiles);
      this.buffs.lightRemainingSec = Math.max(this.buffs.lightRemainingSec, p.lightDurationSec);
      effectsSummary.push(`Light ${p.lightRadiusTiles}t`);
    }
    if (p.invisibilitySec !== undefined && p.invisibilitySec > 0) {
      this.buffs.invisibilityRemainingSec = Math.max(
        this.buffs.invisibilityRemainingSec,
        p.invisibilitySec
      );
      effectsSummary.push(`Invisible ${p.invisibilitySec}s`);
    }
    if (p.dimensionalVaultSec !== undefined && p.dimensionalVaultSec > 0) {
      this.buffs.dimensionalVaultRemainingSec = Math.max(
        this.buffs.dimensionalVaultRemainingSec,
        p.dimensionalVaultSec
      );
      effectsSummary.push(`Dimensional Vault ${p.dimensionalVaultSec}s`);
    }
    if (p.weaponInfusionElement !== undefined && p.weaponBonusDamage !== undefined) {
      const bonus = Math.round(p.weaponBonusDamage * potency);
      this.buffs.weaponInfusionElement = p.weaponInfusionElement;
      this.buffs.weaponInfusionBonusDamage = bonus;
      this.buffs.weaponInfusionRemainingSec = p.buffDurationSec ?? 45;
      effectsSummary.push(`Weapon +${bonus} ${p.weaponInfusionElement}`);
    }
    if (p.buffDurationSec !== undefined && (p.buffAttackPct || p.buffDefensePct || p.buffSpeedPct)) {
      this.buffs.attackBonusPct = Math.max(this.buffs.attackBonusPct, p.buffAttackPct ?? 0);
      this.buffs.defenseBonusPct = Math.max(this.buffs.defenseBonusPct, p.buffDefensePct ?? 0);
      this.buffs.speedBonusPct = Math.max(this.buffs.speedBonusPct, p.buffSpeedPct ?? 0);
      this.buffs.statBuffRemainingSec = Math.max(
        this.buffs.statBuffRemainingSec,
        p.buffDurationSec
      );
      effectsSummary.push(`Buff ${p.buffDurationSec}s`);
    }
    if (p.summonKind !== undefined && p.summonDurationSec !== undefined) {
      this.buffs.activeSummonKind = p.summonKind;
      this.buffs.summonRemainingSec = p.summonDurationSec;
      effectsSummary.push(`Summoned ${p.summonKind}`);
    }
    if (p.tameBonusPct !== undefined && p.tameBonusPct > 0) {
      this.buffs.tameBonusPct = Math.max(this.buffs.tameBonusPct, p.tameBonusPct);
      this.buffs.tameBonusRemainingSec = Math.max(this.buffs.tameBonusRemainingSec, 60);
      effectsSummary.push(`+${p.tameBonusPct}% Beast Harmony`);
    }
    if (p.cleanseDebuffs) {
      effectsSummary.push('Cleansed Toxins & Curses');
    }
    if (p.waterFarmGrid !== undefined && hooks?.onWaterFarmGrid !== undefined) {
      const wateredCount = hooks.onWaterFarmGrid(origin, p.waterFarmGrid);
      effectsSummary.push(`Watered ${wateredCount} plots (${p.waterFarmGrid}×${p.waterFarmGrid})`);
    }
    if (p.growCropStages !== undefined && hooks?.onGrowFarmGrid !== undefined) {
      const grownCount = hooks.onGrowFarmGrid(origin, p.waterFarmGrid ?? 3, p.growCropStages);
      effectsSummary.push(`Accelerated ${grownCount} crops (+${p.growCropStages} stage)`);
    }
    if (p.blinkDistanceTiles !== undefined && hooks?.onBlinkPlayer !== undefined) {
      const landed = hooks.onBlinkPlayer(p.blinkDistanceTiles);
      if (landed !== null) {
        effectsSummary.push(`Blinked to (${Math.round(landed.x)}, ${Math.round(landed.y)})`);
      }
    }
    if (p.repairDurabilityPct !== undefined && hooks?.onRepairEquippedWeapon !== undefined) {
      const rep = hooks.onRepairEquippedWeapon(p.repairDurabilityPct);
      effectsSummary.push(rep.summary);
    }
    if (p.warpToNearestWaystone && hooks?.onWarpToNearestWaystone !== undefined) {
      const warp = hooks.onWarpToNearestWaystone();
      effectsSummary.push(
        warp.ok
          ? `Recalled to ${warp.waystoneName ?? 'Waystone'}`
          : 'No unlocked Waystone available'
      );
    }
    if (p.baseDamage !== undefined && p.baseDamage > 0) {
      const dmg = Math.round(p.baseDamage * potency);
      effectsSummary.push(`${dmg} ${spell.subElement} power`);
    }

    let lawfulCityWarning = false;
    if (spell.isForbiddenInLawfulCities && isInLawfulCity) {
      lawfulCityWarning = true;
      this.forbiddenCastsInLawfulCities += 1;
      hooks?.onLawfulCityForbiddenCast?.(spell);
    }

    // Emit live visual effect snapshot for HTML5 Canvas 2D renderer
    this.vfxCounter += 1;
    const vfxDuration = p.vfxPattern === 'sigil' || p.vfxPattern === 'grid' ? 1.4 : 0.95;
    this.activeVfx.push({
      id: `vfx:${this.vfxCounter}`,
      spellId: spell.id,
      spellName: spell.name,
      origin: { ...origin },
      target: { ...targetPos },
      radiusTiles: p.areaRadiusTiles ?? (p.waterFarmGrid !== undefined ? p.waterFarmGrid * 0.55 : 2.2),
      color: p.vfxColor,
      pattern: p.vfxPattern,
      remainingSec: vfxDuration,
      totalSec: vfxDuration,
    });
    if (this.activeVfx.length > 18) {
      this.activeVfx.shift();
    }

    const detail = effectsSummary.length > 0 ? ` (${effectsSummary.join(' · ')})` : '';
    const masteryNote = masteryResult.leveledUp
      ? ` ★ Mastery Lv.${masteryResult.masteryLevel}!`
      : '';
    const lawNote = lawfulCityWarning
      ? ' [Law Warning: Forbidden magic sensed inside lawful settlement!]'
      : '';

    return {
      ok: true,
      spell,
      castingStarted: false,
      executedImmediately: true,
      manaSpent: manaNeeded,
      masteryLeveledUp: masteryResult.leveledUp,
      newMasteryLevel: masteryResult.masteryLevel,
      lawfulCityWarning,
      worldSummary: effectsSummary.join(' · '),
      message: `Cast ${spell.name}${detail}.${masteryNote}${lawNote}`,
    };
  }

  /**
   * Advances real-time mana regeneration, spell cast channeling, cooldowns, active buffs, and Canvas VFX.
   */
  tickRealtime(params: {
    readonly deltaRealSeconds: number;
    readonly petManaRegenPerMinute?: number;
    readonly isArcaneMistWeather?: boolean;
    readonly hooks?: SpellWorldEffectHooks;
  }): SpellCastOutcome | null {
    const dt = params.deltaRealSeconds;
    if (!Number.isFinite(dt) || dt <= 0) return null;

    // 1. Slow passive Mana regen + Pet companion bonus + Arcane Mist bonus
    const petPerSec = (params.petManaRegenPerMinute ?? 0) / 14;
    const weatherMult = params.isArcaneMistWeather ? 1.45 : 1.0;
    const manaGain = (this.vitals.baseManaRegenPerSec + petPerSec) * weatherMult * dt;
    this.vitals.mana = Math.min(this.vitals.maxMana, this.vitals.mana + manaGain);

    // 2. Cooldown timers
    for (const [spellId, remaining] of this.cooldownRemainingBySpellId.entries()) {
      const next = remaining - dt;
      if (next <= 0) {
        this.cooldownRemainingBySpellId.delete(spellId);
      } else {
        this.cooldownRemainingBySpellId.set(spellId, next);
      }
    }

    // 3. Active buffs decay
    if (this.buffs.lightRemainingSec > 0) {
      this.buffs.lightRemainingSec = Math.max(0, this.buffs.lightRemainingSec - dt);
      if (this.buffs.lightRemainingSec === 0) this.buffs.lightRadiusTiles = 0;
    }
    if (this.buffs.invisibilityRemainingSec > 0) {
      this.buffs.invisibilityRemainingSec = Math.max(0, this.buffs.invisibilityRemainingSec - dt);
    }
    if (this.buffs.dimensionalVaultRemainingSec > 0) {
      this.buffs.dimensionalVaultRemainingSec = Math.max(
        0,
        this.buffs.dimensionalVaultRemainingSec - dt
      );
    }
    if (this.buffs.weaponInfusionRemainingSec > 0) {
      this.buffs.weaponInfusionRemainingSec = Math.max(
        0,
        this.buffs.weaponInfusionRemainingSec - dt
      );
      if (this.buffs.weaponInfusionRemainingSec === 0) {
        this.buffs.weaponInfusionElement = null;
        this.buffs.weaponInfusionBonusDamage = 0;
      }
    }
    if (this.buffs.statBuffRemainingSec > 0) {
      this.buffs.statBuffRemainingSec = Math.max(0, this.buffs.statBuffRemainingSec - dt);
      if (this.buffs.statBuffRemainingSec === 0) {
        this.buffs.attackBonusPct = 0;
        this.buffs.defenseBonusPct = 0;
        this.buffs.speedBonusPct = 0;
      }
    }
    if (this.buffs.summonRemainingSec > 0) {
      this.buffs.summonRemainingSec = Math.max(0, this.buffs.summonRemainingSec - dt);
      if (this.buffs.summonRemainingSec === 0) {
        this.buffs.activeSummonKind = null;
      }
    }
    if (this.buffs.tameBonusRemainingSec > 0) {
      this.buffs.tameBonusRemainingSec = Math.max(0, this.buffs.tameBonusRemainingSec - dt);
      if (this.buffs.tameBonusRemainingSec === 0) {
        this.buffs.tameBonusPct = 0;
      }
    }

    // 4. VFX lifetime decay
    for (let i = this.activeVfx.length - 1; i >= 0; i -= 1) {
      const fx = this.activeVfx[i]!;
      fx.remainingSec -= dt;
      if (fx.remainingSec <= 0) {
        this.activeVfx.splice(i, 1);
      }
    }

    // 5. Real-time active cast completion
    if (this.activeCast !== null) {
      const nextElapsed = this.activeCast.elapsedSec + dt;
      if (nextElapsed >= this.activeCast.totalCastSec) {
        const finished = this.activeCast;
        this.activeCast = null;
        const spell = SPELL_BY_ID.get(finished.spellId);
        const metrics = this.getEffectiveSpellMetrics(finished.spellId);
        if (spell !== undefined && metrics !== null) {
          return this.resolveSpellExecution({
            spell,
            metrics,
            manaNeeded: finished.fromScroll ? 0 : metrics.effectiveManaCost,
            origin: finished.origin,
            targetPos: finished.targetPos,
            isInLawfulCity: finished.isInLawfulCity,
            fromScroll: finished.fromScroll,
            hooks: params.hooks,
          });
        }
      } else {
        this.activeCast = {
          ...this.activeCast,
          elapsedSec: nextElapsed,
        };
      }
    }

    return null;
  }

  /**
   * Full Mana, Energy, and HP recovery on Sleep-to-Advance-Day (`ON_OVERNIGHT_PASS`).
   */
  onOvernightSleepRecovery(): {
    readonly manaRestored: number;
    readonly energyRestored: number;
    readonly hpRestored: number;
  } {
    const manaRestored = Math.round(this.vitals.maxMana - this.vitals.mana);
    const energyRestored = Math.round(this.vitals.maxEnergy - this.vitals.energy);
    const hpRestored = Math.round(this.vitals.maxHp - this.vitals.hp);

    this.vitals.mana = this.vitals.maxMana;
    this.vitals.energy = this.vitals.maxEnergy;
    this.vitals.hp = this.vitals.maxHp;
    this.activeCast = null;
    this.cooldownRemainingBySpellId.clear();

    return { manaRestored, energyRestored, hpRestored };
  }

  exportSaveState(): MagicSystemSaveState {
    const masteryBySpellId: MagicSystemSaveState['masteryBySpellId'] = {};
    for (const [id, m] of this.masteryBySpellId.entries()) {
      masteryBySpellId[id] = {
        usesCount: m.usesCount,
        masteryXp: m.masteryXp,
        masteryLevel: m.masteryLevel,
      };
    }
    return {
      vitals: { ...this.vitals },
      learnedSpellIds: Array.from(this.learnedSpells),
      masteryBySpellId,
      hotbarSpellIds: [...this.hotbarSpellIds],
      selectedSpellId: this.selectedSpellId,
      totalSpellsCast: this.totalSpellsCast,
      forbiddenCastsInLawfulCities: this.forbiddenCastsInLawfulCities,
    };
  }

  restoreSaveState(saved?: MagicSystemSaveState): void {
    if (saved === undefined) return;
    this.vitals.mana = saved.vitals.mana;
    this.vitals.maxMana = saved.vitals.maxMana;
    this.vitals.hp = saved.vitals.hp;
    this.vitals.maxHp = saved.vitals.maxHp;
    this.vitals.energy = saved.vitals.energy;
    this.vitals.maxEnergy = saved.vitals.maxEnergy;
    this.vitals.intelligence = saved.vitals.intelligence;
    this.vitals.baseManaRegenPerSec = saved.vitals.baseManaRegenPerSec;

    this.learnedSpells.clear();
    for (const rawId of saved.learnedSpellIds) {
      const id = rawId as SpellId;
      if (SPELL_BY_ID.has(id)) {
        this.learnedSpells.add(id);
      }
    }

    this.masteryBySpellId.clear();
    for (const [rawId, m] of Object.entries(saved.masteryBySpellId)) {
      const id = rawId as SpellId;
      if (SPELL_BY_ID.has(id)) {
        this.masteryBySpellId.set(id, {
          spellId: id,
          usesCount: m.usesCount,
          masteryXp: m.masteryXp,
          masteryLevel: Math.max(1, Math.min(MAX_SPELL_MASTERY_LEVEL, m.masteryLevel)),
        });
      }
    }

    this.hotbarSpellIds = saved.hotbarSpellIds
      .map((id) => id as SpellId)
      .filter((id) => this.learnedSpells.has(id))
      .slice(0, MAX_HOTBAR_SPELLS);
    this.selectedSpellId =
      saved.selectedSpellId !== null && this.learnedSpells.has(saved.selectedSpellId as SpellId)
        ? (saved.selectedSpellId as SpellId)
        : (this.hotbarSpellIds[0] ?? null);
    this.totalSpellsCast = saved.totalSpellsCast;
    this.forbiddenCastsInLawfulCities = saved.forbiddenCastsInLawfulCities;
    this.activeCast = null;
    this.cooldownRemainingBySpellId.clear();
    this.buffs = createEmptyBuffs();
  }

  getAllCatalogSpells(): readonly SpellDefinition[] {
    return ALL_SPELLS;
  }
}
