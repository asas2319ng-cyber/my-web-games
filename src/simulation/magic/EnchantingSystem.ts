import {
  MAGIC_WEAPON_BY_KEY,
  MAGIC_WEAPON_DEFINITIONS,
  MagicWeaponDefinition,
  MagicWeaponType,
  RUNE_BY_ID,
  RUNE_DEFINITIONS,
  RuneDefinition,
  WEAPON_RARITY_METADATA,
  WeaponRarity,
  WeaponStatusBonus,
} from '@/data/definitions/magicWeapons';
import { SpellSubElement } from '@/data/definitions/spells';

export interface OwnedMagicWeapon {
  readonly instanceId: string;
  readonly definitionKey: string;
  readonly customName?: string;
  enhanceLevel: number; // 0..maxEnhanceLevel
  enchantedElement: SpellSubElement | null;
  enchantBonusMagic: number;
  socketedRuneIds: string[];
  durability: number;
  readonly maxDurability: number;
}

export interface ComputedWeaponStats {
  readonly instanceId: string;
  readonly definition: MagicWeaponDefinition;
  readonly displayName: string;
  readonly weaponType: MagicWeaponType;
  readonly rarity: WeaponRarity;
  readonly enhanceLevel: number;
  readonly maxEnhanceLevel: number;
  readonly totalAttack: number;
  readonly totalMagicPower: number;
  readonly totalElementalDamage: number;
  readonly totalCritChancePct: number;
  readonly activeElement: SpellSubElement;
  readonly activeStatuses: readonly {
    readonly status: WeaponStatusBonus;
    readonly chancePct: number;
  }[];
  readonly socketedRunes: readonly RuneDefinition[];
  readonly openSocketCount: number;
  readonly maxRuneSockets: number;
  readonly durability: number;
  readonly maxDurability: number;
}

export interface EnchantActionResult {
  readonly ok: boolean;
  readonly message: string;
  readonly weaponStats?: ComputedWeaponStats;
  readonly goldSpent?: number;
  readonly crystalsSpent?: number;
}

export interface WeaponArtExecutionResult {
  readonly ok: boolean;
  readonly message: string;
  readonly artName?: string;
  readonly estimatedDamage?: number;
  readonly element?: SpellSubElement;
  readonly statusEffect?: WeaponStatusBonus;
  readonly vfxColor?: string;
  readonly rangeTiles?: number;
}

export interface EnchantingSaveState {
  readonly ownedWeapons: OwnedMagicWeapon[];
  readonly equippedWeaponId: string | null;
  readonly ownedRuneIds: string[];
  readonly nextWeaponSeq: number;
}

export function computeWeaponEffectiveStats(
  weapon: OwnedMagicWeapon,
  activeSpellInfusion?: {
    readonly element: SpellSubElement | null;
    readonly bonusDamage: number;
  }
): ComputedWeaponStats {
  const def = MAGIC_WEAPON_BY_KEY.get(weapon.definitionKey);
  if (def === undefined) {
    throw new Error(`Unknown magic weapon definition key: "${weapon.definitionKey}"`);
  }

  const rarityMeta = WEAPON_RARITY_METADATA[def.rarity];
  const enhanceAttackBonus = Math.round(weapon.enhanceLevel * (3.5 * rarityMeta.statMultiplier));
  const enhanceMagicBonus = Math.round(weapon.enhanceLevel * (3.0 * rarityMeta.statMultiplier));

  let runeAttack = 0;
  let runeMagic = 0;
  let runeCrit = 0;
  let runeElemental = 0;
  const socketedRunes: RuneDefinition[] = [];
  const statusMap = new Map<WeaponStatusBonus, number>();

  if (def.innateStatus !== undefined && def.innateStatusChancePct > 0) {
    statusMap.set(def.innateStatus, def.innateStatusChancePct);
  }

  for (const runeId of weapon.socketedRuneIds) {
    const rune = RUNE_BY_ID.get(runeId);
    if (rune === undefined) continue;
    socketedRunes.push(rune);
    runeAttack += rune.bonusAttack;
    runeMagic += rune.bonusMagicPower;
    runeCrit += rune.bonusCritChancePct;
    runeElemental += rune.bonusElementalDamage;
    if (rune.grantedStatus !== undefined && rune.statusChancePct > 0) {
      const prev = statusMap.get(rune.grantedStatus) ?? 0;
      statusMap.set(rune.grantedStatus, Math.min(95, prev + rune.statusChancePct));
    }
  }

  const infusionBonus =
    activeSpellInfusion !== undefined && activeSpellInfusion.element !== null
      ? activeSpellInfusion.bonusDamage
      : 0;

  const activeElement: SpellSubElement =
    activeSpellInfusion?.element ??
    weapon.enchantedElement ??
    socketedRunes[socketedRunes.length - 1]?.element ??
    def.innateElement;

  const activeStatuses = Array.from(statusMap.entries()).map(([status, chancePct]) => ({
    status,
    chancePct,
  }));

  const prefix = weapon.enhanceLevel > 0 ? `+${weapon.enhanceLevel} ` : '';
  const displayName = `${prefix}${weapon.customName ?? def.name}`;

  return {
    instanceId: weapon.instanceId,
    definition: def,
    displayName,
    weaponType: def.weaponType,
    rarity: def.rarity,
    enhanceLevel: weapon.enhanceLevel,
    maxEnhanceLevel: rarityMeta.maxEnhanceLevel,
    totalAttack: def.baseAttack + enhanceAttackBonus + runeAttack,
    totalMagicPower:
      def.baseMagicPower + enhanceMagicBonus + runeMagic + weapon.enchantBonusMagic,
    totalElementalDamage: runeElemental + weapon.enchantBonusMagic + infusionBonus,
    totalCritChancePct: Math.min(85, def.critChancePct + runeCrit),
    activeElement,
    activeStatuses,
    socketedRunes,
    openSocketCount: Math.max(0, def.maxRuneSockets - socketedRunes.length),
    maxRuneSockets: def.maxRuneSockets,
    durability: weapon.durability,
    maxDurability: weapon.maxDurability,
  };
}

/**
 * Pure headless Phase 7 Magic Weapons, Rune Socketing & Enchanting System.
 * Zero React/DOM/Canvas imports, zero Math.random().
 */
export class EnchantingSystem {
  private readonly ownedWeapons = new Map<string, OwnedMagicWeapon>();
  private equippedWeaponId: string | null = null;
  private ownedRuneIds: string[] = [];
  private readonly artCooldownByWeaponId = new Map<string, number>();
  private nextWeaponSeq = 1;

  constructor(seedStarters = true) {
    if (seedStarters) {
      const sword = this.grantWeapon('hearthsteel_sword');
      this.grantWeapon('apprentice_oak_staff');
      this.grantWeapon('nightfang_daggers');
      if (sword !== null) {
        this.equippedWeaponId = sword.instanceId;
      }
      this.ownedRuneIds = [
        'rune:ember_sigil',
        'rune:glacial_edge',
        'rune:aether_prism',
        'rune:sundering_anvil',
      ];
    }
  }

  getAllCatalogWeapons(): readonly MagicWeaponDefinition[] {
    return MAGIC_WEAPON_DEFINITIONS;
  }

  getAllCatalogRunes(): readonly RuneDefinition[] {
    return RUNE_DEFINITIONS;
  }

  getOwnedWeapons(): readonly OwnedMagicWeapon[] {
    return Array.from(this.ownedWeapons.values());
  }

  getWeaponById(instanceId: string): OwnedMagicWeapon | undefined {
    return this.ownedWeapons.get(instanceId);
  }

  getEquippedWeapon(): OwnedMagicWeapon | null {
    if (this.equippedWeaponId === null) return null;
    return this.ownedWeapons.get(this.equippedWeaponId) ?? null;
  }

  getEquippedWeaponId(): string | null {
    return this.equippedWeaponId;
  }

  getOwnedRuneIds(): readonly string[] {
    return this.ownedRuneIds;
  }

  getOwnedRunes(): readonly RuneDefinition[] {
    const out: RuneDefinition[] = [];
    for (const id of this.ownedRuneIds) {
      const def = RUNE_BY_ID.get(id);
      if (def !== undefined) out.push(def);
    }
    return out;
  }

  getWeaponArtCooldownRemaining(instanceId: string): number {
    return Number((this.artCooldownByWeaponId.get(instanceId) ?? 0).toFixed(2));
  }

  tickCooldowns(deltaRealSeconds: number): void {
    if (!Number.isFinite(deltaRealSeconds) || deltaRealSeconds <= 0) return;
    for (const [id, rem] of this.artCooldownByWeaponId.entries()) {
      const next = rem - deltaRealSeconds;
      if (next <= 0) {
        this.artCooldownByWeaponId.delete(id);
      } else {
        this.artCooldownByWeaponId.set(id, next);
      }
    }
  }

  grantWeapon(definitionKey: string, customName?: string): OwnedMagicWeapon | null {
    const def = MAGIC_WEAPON_BY_KEY.get(definitionKey);
    if (def === undefined) return null;
    const instanceId = `wpn:${definitionKey}:${this.nextWeaponSeq}`;
    this.nextWeaponSeq += 1;
    const created: OwnedMagicWeapon = {
      instanceId,
      definitionKey: def.key,
      ...(customName !== undefined ? { customName } : {}),
      enhanceLevel: 0,
      enchantedElement: null,
      enchantBonusMagic: 0,
      socketedRuneIds: [],
      durability: def.maxDurability,
      maxDurability: def.maxDurability,
    };
    this.ownedWeapons.set(instanceId, created);
    if (this.equippedWeaponId === null) {
      this.equippedWeaponId = instanceId;
    }
    return created;
  }

  grantRune(runeId: string): boolean {
    if (!RUNE_BY_ID.has(runeId)) return false;
    this.ownedRuneIds = [...this.ownedRuneIds, runeId];
    return true;
  }

  equipWeapon(instanceId: string): EnchantActionResult {
    const wpn = this.ownedWeapons.get(instanceId);
    if (wpn === undefined) {
      return { ok: false, message: 'Weapon not found in armory.' };
    }
    this.equippedWeaponId = wpn.instanceId;
    const stats = computeWeaponEffectiveStats(wpn);
    return {
      ok: true,
      message: `Equipped ${stats.displayName} (${stats.weaponType} · ${stats.rarity}).`,
      weaponStats: stats,
    };
  }

  getComputedWeaponStats(
    instanceId: string,
    activeSpellInfusion?: { readonly element: SpellSubElement | null; readonly bonusDamage: number }
  ): ComputedWeaponStats | null {
    const wpn = this.ownedWeapons.get(instanceId);
    if (wpn === undefined) return null;
    return computeWeaponEffectiveStats(wpn, activeSpellInfusion);
  }

  /**
   * Sockets an owned Rune into an open Rune Socket on the weapon and recalculates effective stats immediately.
   */
  socketRune(instanceId: string, runeId: string): EnchantActionResult {
    const wpn = this.ownedWeapons.get(instanceId);
    if (wpn === undefined) {
      return { ok: false, message: 'Weapon not found.' };
    }
    const def = MAGIC_WEAPON_BY_KEY.get(wpn.definitionKey);
    const rune = RUNE_BY_ID.get(runeId);
    if (def === undefined || rune === undefined) {
      return { ok: false, message: 'Invalid weapon or rune.' };
    }

    const ownedIdx = this.ownedRuneIds.indexOf(runeId);
    if (ownedIdx === -1) {
      return { ok: false, message: `You do not possess ${rune.name}.` };
    }
    if (wpn.socketedRuneIds.length >= def.maxRuneSockets) {
      return {
        ok: false,
        message: `${def.name} has no open Rune Sockets (${wpn.socketedRuneIds.length}/${def.maxRuneSockets} full).`,
      };
    }

    const nextRunes = [...this.ownedRuneIds];
    nextRunes.splice(ownedIdx, 1);
    this.ownedRuneIds = nextRunes;
    wpn.socketedRuneIds = [...wpn.socketedRuneIds, runeId];

    const stats = computeWeaponEffectiveStats(wpn);
    return {
      ok: true,
      message: `Socketed ${rune.name} into ${stats.displayName} (ATK ${stats.totalAttack} · MAG ${stats.totalMagicPower}).`,
      weaponStats: stats,
    };
  }

  /**
   * Carefully extracts a socketed Rune back into the player's Rune pouch.
   */
  unsocketRune(instanceId: string, socketIndex: number): EnchantActionResult {
    const wpn = this.ownedWeapons.get(instanceId);
    if (wpn === undefined) {
      return { ok: false, message: 'Weapon not found.' };
    }
    if (socketIndex < 0 || socketIndex >= wpn.socketedRuneIds.length) {
      return { ok: false, message: 'No rune in that socket.' };
    }
    const removedId = wpn.socketedRuneIds[socketIndex]!;
    const nextSockets = [...wpn.socketedRuneIds];
    nextSockets.splice(socketIndex, 1);
    wpn.socketedRuneIds = nextSockets;
    this.ownedRuneIds = [...this.ownedRuneIds, removedId];

    const runeName = RUNE_BY_ID.get(removedId)?.name ?? removedId;
    const stats = computeWeaponEffectiveStats(wpn);
    return {
      ok: true,
      message: `Extracted ${runeName} from ${stats.displayName} back to your rune pouch.`,
      weaponStats: stats,
    };
  }

  /**
   * Computes gold + mana crystal cost to enhance a weapon by +1 (respects Apprentice discount).
   */
  getEnhanceCost(instanceId: string, discountRatio = 0): {
    readonly goldCost: number;
    readonly crystalCost: number;
    readonly canEnhance: boolean;
    readonly reason?: string;
  } {
    const wpn = this.ownedWeapons.get(instanceId);
    if (wpn === undefined) {
      return { goldCost: 0, crystalCost: 0, canEnhance: false, reason: 'Weapon not found.' };
    }
    const def = MAGIC_WEAPON_BY_KEY.get(wpn.definitionKey);
    if (def === undefined) {
      return { goldCost: 0, crystalCost: 0, canEnhance: false, reason: 'Unknown weapon.' };
    }
    const rarityMeta = WEAPON_RARITY_METADATA[def.rarity];
    if (wpn.enhanceLevel >= rarityMeta.maxEnhanceLevel) {
      return {
        goldCost: 0,
        crystalCost: 0,
        canEnhance: false,
        reason: `Already at maximum enhancement (+${rarityMeta.maxEnhanceLevel}).`,
      };
    }
    const clampedDiscount = Math.max(0, Math.min(0.5, discountRatio));
    const rawGold = Math.round(
      (55 + (wpn.enhanceLevel + 1) * 40) * rarityMeta.statMultiplier
    );
    const goldCost = Math.max(15, Math.round(rawGold * (1 - clampedDiscount)));
    const crystalCost = Math.max(1, Math.floor(wpn.enhanceLevel / 2) + 1);
    return { goldCost, crystalCost, canEnhance: true };
  }

  /**
   * Enhances a weapon (+1) using Mana Crystals and Gold (either self-forged or via Enchanter NPC).
   */
  enhanceWeapon(params: {
    readonly instanceId: string;
    readonly mode: 'enchanter' | 'self';
    readonly availableGold: number;
    readonly availableCrystals: number;
    readonly discountRatio?: number;
    readonly selfArcaneRank?: number;
    readonly spendGold: (amount: number) => boolean;
    readonly spendCrystals: (count: number) => boolean;
  }): EnchantActionResult {
    const wpn = this.ownedWeapons.get(params.instanceId);
    if (wpn === undefined) {
      return { ok: false, message: 'Weapon not found.' };
    }
    if (params.mode === 'self' && (params.selfArcaneRank ?? 1) < 2) {
      return {
        ok: false,
        message: 'Self-enchanting requires Arcane Rank 2+ (or visit a town Enchanter).',
      };
    }

    const discount = params.mode === 'self' ? 0.4 : (params.discountRatio ?? 0);
    const cost = this.getEnhanceCost(params.instanceId, discount);
    if (!cost.canEnhance) {
      return { ok: false, message: cost.reason ?? 'Cannot enhance further.' };
    }
    if (params.availableGold < cost.goldCost) {
      return {
        ok: false,
        message: `Need ${cost.goldCost}g to enhance (you have ${params.availableGold}g).`,
      };
    }
    if (params.availableCrystals < cost.crystalCost) {
      return {
        ok: false,
        message: `Need ${cost.crystalCost}x Resonant Mana Crystal (you have ${params.availableCrystals}).`,
      };
    }

    if (!params.spendCrystals(cost.crystalCost)) {
      return { ok: false, message: 'Failed to consume Resonant Mana Crystals.' };
    }
    if (!params.spendGold(cost.goldCost)) {
      return { ok: false, message: 'Insufficient gold.' };
    }

    wpn.enhanceLevel += 1;
    wpn.durability = wpn.maxDurability;
    const stats = computeWeaponEffectiveStats(wpn);
    const viaLabel = params.mode === 'self' ? 'Self-Forged' : 'Enchanter Forge';
    return {
      ok: true,
      message: `${viaLabel}: Enhanced ${stats.displayName} (ATK ${stats.totalAttack} · MAG ${stats.totalMagicPower}).`,
      weaponStats: stats,
      goldSpent: cost.goldCost,
      crystalsSpent: cost.crystalCost,
    };
  }

  /**
   * Infuses a permanent elemental enchantment onto a weapon using crystals + gold.
   */
  enchantWeaponElement(params: {
    readonly instanceId: string;
    readonly element: SpellSubElement;
    readonly availableGold: number;
    readonly availableCrystals: number;
    readonly discountRatio?: number;
    readonly spendGold: (amount: number) => boolean;
    readonly spendCrystals: (count: number) => boolean;
  }): EnchantActionResult {
    const wpn = this.ownedWeapons.get(params.instanceId);
    if (wpn === undefined) {
      return { ok: false, message: 'Weapon not found.' };
    }
    const clampedDiscount = Math.max(0, Math.min(0.5, params.discountRatio ?? 0));
    const goldCost = Math.round(90 * (1 - clampedDiscount));
    const crystalCost = 1;

    if (params.availableGold < goldCost) {
      return { ok: false, message: `Need ${goldCost}g for elemental enchanting.` };
    }
    if (params.availableCrystals < crystalCost) {
      return { ok: false, message: 'Need 1x Resonant Mana Crystal for elemental enchanting.' };
    }

    if (!params.spendCrystals(crystalCost) || !params.spendGold(goldCost)) {
      return { ok: false, message: 'Unable to deduct enchanting reagents.' };
    }

    wpn.enchantedElement = params.element;
    wpn.enchantBonusMagic = Math.max(wpn.enchantBonusMagic, 12);
    const stats = computeWeaponEffectiveStats(wpn);
    return {
      ok: true,
      message: `Enchanted ${stats.displayName} with ${params.element} resonance (+${wpn.enchantBonusMagic} Magic Power).`,
      weaponStats: stats,
      goldSpent: goldCost,
      crystalsSpent: crystalCost,
    };
  }

  damageEquippedDurability(amount: number): void {
    const wpn = this.getEquippedWeapon();
    if (wpn === null) return;
    wpn.durability = Math.max(10, wpn.durability - Math.max(1, Math.round(amount)));
  }

  repairEquippedWeapon(pct: number): { readonly ok: boolean; readonly summary: string } {
    const wpn = this.getEquippedWeapon();
    if (wpn === null) {
      return { ok: false, summary: 'No weapon equipped to repair' };
    }
    const def = MAGIC_WEAPON_BY_KEY.get(wpn.definitionKey);
    const gain = Math.round((wpn.maxDurability * Math.max(1, pct)) / 100);
    const before = wpn.durability;
    wpn.durability = Math.min(wpn.maxDurability, wpn.durability + gain);
    const restored = wpn.durability - before;
    return {
      ok: true,
      summary:
        restored > 0
          ? `Mended ${def?.name ?? 'Weapon'} (+${restored} durability -> ${wpn.durability}/${wpn.maxDurability})`
          : `${def?.name ?? 'Weapon'} already at full durability (${wpn.durability}/${wpn.maxDurability})`,
    };
  }

  /**
   * Executes the equipped magic weapon's real-time Weapon Art!
   */
  executeEquippedWeaponArt(params: {
    readonly currentMana: number;
    readonly currentEnergy: number;
    readonly spendManaAndEnergy: (mana: number, energy: number) => boolean;
    readonly activeSpellInfusion?: {
      readonly element: SpellSubElement | null;
      readonly bonusDamage: number;
    };
  }): WeaponArtExecutionResult {
    const wpn = this.getEquippedWeapon();
    if (wpn === null) {
      return { ok: false, message: 'Equip a magic weapon first to use its Weapon Art.' };
    }
    const stats = computeWeaponEffectiveStats(wpn, params.activeSpellInfusion);
    const art = stats.definition.weaponArt;
    const cd = this.artCooldownByWeaponId.get(wpn.instanceId) ?? 0;
    if (cd > 0.05) {
      return {
        ok: false,
        message: `${art.name} is recharging (${cd.toFixed(1)}s remaining).`,
      };
    }
    if (params.currentMana < art.manaCost) {
      return {
        ok: false,
        message: `Need ${art.manaCost} Mana for ${art.name} (have ${Math.floor(params.currentMana)}).`,
      };
    }
    if (params.currentEnergy < art.energyCost) {
      return {
        ok: false,
        message: `Need ${art.energyCost} Energy for ${art.name} (have ${Math.floor(params.currentEnergy)}).`,
      };
    }
    if (!params.spendManaAndEnergy(art.manaCost, art.energyCost)) {
      return { ok: false, message: 'Insufficient Mana or Energy.' };
    }

    this.artCooldownByWeaponId.set(wpn.instanceId, art.cooldownSec);
    wpn.durability = Math.max(10, wpn.durability - 2);

    const estimatedDamage = Math.round(
      (stats.totalAttack + stats.totalMagicPower * 0.75 + stats.totalElementalDamage) *
        art.damageMultiplier
    );

    return {
      ok: true,
      artName: art.name,
      estimatedDamage,
      element: stats.activeElement,
      statusEffect: art.statusEffect ?? stats.activeStatuses[0]?.status,
      vfxColor: art.vfxColor,
      rangeTiles: art.rangeTiles,
      message: `Unleashed Weapon Art [${art.name}] with ${stats.displayName} (${estimatedDamage} ${stats.activeElement} power)!`,
    };
  }

  exportSaveState(): EnchantingSaveState {
    return {
      ownedWeapons: Array.from(this.ownedWeapons.values()).map((w) => ({
        ...w,
        socketedRuneIds: [...w.socketedRuneIds],
      })),
      equippedWeaponId: this.equippedWeaponId,
      ownedRuneIds: [...this.ownedRuneIds],
      nextWeaponSeq: this.nextWeaponSeq,
    };
  }

  restoreSaveState(saved?: EnchantingSaveState): void {
    if (saved === undefined) return;
    this.ownedWeapons.clear();
    for (const w of saved.ownedWeapons) {
      if (MAGIC_WEAPON_BY_KEY.has(w.definitionKey)) {
        this.ownedWeapons.set(w.instanceId, {
          ...w,
          socketedRuneIds: w.socketedRuneIds.filter((r) => RUNE_BY_ID.has(r)),
        });
      }
    }
    this.equippedWeaponId =
      saved.equippedWeaponId !== null && this.ownedWeapons.has(saved.equippedWeaponId)
        ? saved.equippedWeaponId
        : (this.ownedWeapons.keys().next().value ?? null);
    this.ownedRuneIds = saved.ownedRuneIds.filter((r) => RUNE_BY_ID.has(r));
    this.nextWeaponSeq = Math.max(1, saved.nextWeaponSeq);
    this.artCooldownByWeaponId.clear();
  }
}
