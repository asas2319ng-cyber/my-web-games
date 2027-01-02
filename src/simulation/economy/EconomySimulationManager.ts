import {
  ClockSnapshot,
  GAME_MINUTES_PER_REAL_SECOND,
  OvernightPassPayload,
  SeededRNG,
  SettlementId,
} from '@/core';
import { ITEM_BY_KEY, ItemQuality } from '@/data/definitions/items';
import { EconomySaveDelta } from '@/data/schemas/economySchema';
import {
  MarketSystem,
  OvernightMarketReport,
  ShopTradeResult,
} from '@/simulation/economy/MarketSystem';
import {
  BankOperationResult,
  BusinessEntity,
  BusinessKind,
  OvernightRegionalReport,
  RegionalEconomy,
} from '@/simulation/economy/RegionalEconomy';
import {
  OvernightCaravanReport,
  TradeRouteSystem,
} from '@/simulation/economy/TradeRouteSystem';
import { HierarchicalPathfinder } from '@/simulation/navigation/HierarchicalPathfinder';
import { PopulationWorldState } from '@/simulation/population/types';
import { MacroWorld } from '@/world/types';

export interface PlayerSatchelSlot {
  readonly itemKey: string;
  readonly quality: ItemQuality;
  quantity: number;
}

export interface OvernightEconomySummary {
  readonly market: OvernightMarketReport;
  readonly caravans: OvernightCaravanReport;
  readonly regional: OvernightRegionalReport;
  readonly totalPlayerGoldEarned: number;
}

export interface EconomyActionFeedback {
  readonly ok: boolean;
  readonly message: string;
}

const DEFAULT_STARTING_PLAYER_GOLD = 650;

/**
 * Pure headless orchestrator unifying Phase 4 Economy systems:
 * - ProductionChain (5-stage, 47 occupations)
 * - MarketSystem (78+ settlement markets, bounded elasticity, shop hours, overnight consignment)
 * - TradeRouteSystem (inter-city arbitrage caravans on road/sea graph + hazard hooks)
 * - RegionalEconomy (NPC & Player businesses, Banker deposits & vault, City Treasuries & indices)
 * Zero React/DOM/Canvas imports.
 */
export class EconomySimulationManager {
  readonly world: MacroWorld;
  readonly population: PopulationWorldState;
  readonly markets: MarketSystem;
  readonly tradeRoutes: TradeRouteSystem;
  readonly regional: RegionalEconomy;

  private playerGold: number = DEFAULT_STARTING_PLAYER_GOLD;
  private readonly playerSatchel: PlayerSatchelSlot[] = [
    { itemKey: 'wheat_grain', quality: 'Normal', quantity: 6 },
    { itemKey: 'wildflower_honey', quality: 'Silver', quantity: 3 },
    { itemKey: 'hearth_bread', quality: 'Normal', quantity: 4 },
    { itemKey: 'silverleaf_herb', quality: 'Normal', quantity: 4 },
    { itemKey: 'iron_ore', quality: 'Normal', quantity: 3 },
  ];

  private lastOvernightSummary: OvernightEconomySummary | null = null;
  private accumulatedCaravanMinutes = 0;

  constructor(params: {
    readonly world: MacroWorld;
    readonly population: PopulationWorldState;
    readonly pathfinder?: HierarchicalPathfinder;
  }) {
    this.world = params.world;
    this.population = params.population;
    this.markets = new MarketSystem(params.world);
    this.tradeRoutes = new TradeRouteSystem({
      world: params.world,
      population: params.population,
      marketSystem: this.markets,
      pathfinder: params.pathfinder,
    });
    this.regional = new RegionalEconomy({
      world: params.world,
      population: params.population,
      marketSystem: this.markets,
    });
  }

  getPlayerGold(): number {
    return this.playerGold;
  }

  creditPlayerGold(amountGold: number): void {
    const clean = Math.round(amountGold);
    if (!Number.isFinite(clean) || clean <= 0) return;
    this.playerGold = Math.min(100_000_000, this.playerGold + clean);
  }

  debitPlayerGold(amountGold: number): boolean {
    const clean = Math.round(amountGold);
    if (!Number.isFinite(clean) || clean < 0) return false;
    if (clean === 0) return true;
    if (this.playerGold < clean) return false;
    this.playerGold -= clean;
    return true;
  }

  getPlayerSatchel(): readonly PlayerSatchelSlot[] {
    return this.playerSatchel;
  }

  getLastOvernightSummary(): OvernightEconomySummary | null {
    return this.lastOvernightSummary;
  }

  /**
   * Advances daytime inter-city caravans smoothly at fixed 1x pace.
   */
  tick(deltaRealSeconds: number, clock: ClockSnapshot, rng: SeededRNG): void {
    if (!Number.isFinite(deltaRealSeconds) || deltaRealSeconds <= 0) return;
    const deltaGameMinutes = deltaRealSeconds * GAME_MINUTES_PER_REAL_SECOND;
    this.accumulatedCaravanMinutes += deltaGameMinutes;
    if (this.accumulatedCaravanMinutes >= 0.5) {
      const stepMinutes = this.accumulatedCaravanMinutes;
      this.accumulatedCaravanMinutes = 0;
      this.tradeRoutes.tickCaravans(stepMinutes, clock.day, rng.fork(`caravan-tick:${clock.totalDaysElapsed}:${Math.floor(clock.minuteOfDay)}`));
    }
  }

  /**
   * Executes the complete Overnight Economy Pass in strict causal order:
   * 1. Market Pass (settle overnight consignments -> 5-stage production -> spoilage -> bounded prices)
   * 2. Inter-city Caravan Pass (road/sea travel, deliveries, shortage dispatches, hazard rolls)
   * 3. Regional Economy Pass (business P&L, city treasury taxes, bank weekly interest, wealth indices)
   */
  onOvernightPass(
    transition: OvernightPassPayload,
    rng: SeededRNG
  ): OvernightEconomySummary {
    const marketReport = this.markets.runOvernightMarketPass({
      population: this.population,
      transition,
      rng: rng.fork(`econ-market:${transition.totalDaysElapsed}`),
    });

    const caravanReport = this.tradeRoutes.runOvernightCaravanPass(
      transition,
      rng.fork(`econ-caravans:${transition.totalDaysElapsed}`)
    );

    const regionalReport = this.regional.runOvernightRegionalPass(
      transition,
      rng.fork(`econ-regional:${transition.totalDaysElapsed}`)
    );

    const totalPlayerGoldEarned =
      marketReport.totalPlayerConsignmentGold + regionalReport.playerBusinessDividendGold;
    this.playerGold += totalPlayerGoldEarned;

    const summary: OvernightEconomySummary = {
      market: marketReport,
      caravans: caravanReport,
      regional: regionalReport,
      totalPlayerGoldEarned,
    };
    this.lastOvernightSummary = summary;
    return summary;
  }

  /**
   * Player buys item directly from a settlement's shop (enforces real Shop Hours & Player Gold).
   */
  buyItemFromSettlement(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly quantity: number;
    readonly quality?: ItemQuality;
    readonly minuteOfDay: number;
  }): ShopTradeResult {
    const quality = params.quality ?? 'Normal';
    const market = this.markets.getMarket(params.settlementId);
    const entry = market?.items.get(params.itemKey);
    const def = ITEM_BY_KEY.get(params.itemKey);
    if (market === undefined || entry === undefined || def === undefined) {
      return {
        ok: false,
        reason: 'Unknown settlement or item.',
        shopType: 'general_store',
        itemKey: params.itemKey,
        quality,
        quantity: 0,
        unitPrice: 0,
        grossGold: 0,
        taxGold: 0,
        netGold: 0,
      };
    }

    const estUnit = this.markets.getItemPrice(params.settlementId, params.itemKey, quality);
    const estTotal = Math.round(estUnit * params.quantity * (1 + market.taxRate));
    if (this.playerGold < estTotal) {
      return {
        ok: false,
        reason: `Need ${estTotal}g (you have ${this.playerGold}g).`,
        shopType: def.primaryShopType,
        itemKey: params.itemKey,
        quality,
        quantity: 0,
        unitPrice: estUnit,
        grossGold: 0,
        taxGold: 0,
        netGold: 0,
      };
    }

    const res = this.markets.executeShopTrade({
      settlementId: params.settlementId,
      itemKey: params.itemKey,
      side: 'buy',
      quantity: params.quantity,
      quality,
      minuteOfDay: params.minuteOfDay,
    });

    if (res.ok) {
      this.playerGold = Math.max(0, this.playerGold - res.netGold);
      this.addToPlayerSatchel(params.itemKey, quality, res.quantity);
    }
    return res;
  }

  /**
   * Player sells item from satchel to a settlement's shop (enforces real Shop Hours).
   */
  sellItemToSettlement(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly quantity: number;
    readonly quality?: ItemQuality;
    readonly minuteOfDay: number;
  }): ShopTradeResult {
    const quality = params.quality ?? 'Normal';
    const def = ITEM_BY_KEY.get(params.itemKey);
    const owned = this.getSatchelItemCount(params.itemKey, quality);
    if (owned < params.quantity) {
      return {
        ok: false,
        reason: `Only ${owned}x ${def?.name ?? params.itemKey} (${quality}) in your satchel.`,
        shopType: def?.primaryShopType ?? 'general_store',
        itemKey: params.itemKey,
        quality,
        quantity: 0,
        unitPrice: 0,
        grossGold: 0,
        taxGold: 0,
        netGold: 0,
      };
    }

    const res = this.markets.executeShopTrade({
      settlementId: params.settlementId,
      itemKey: params.itemKey,
      side: 'sell',
      quantity: params.quantity,
      quality,
      minuteOfDay: params.minuteOfDay,
    });

    if (res.ok) {
      this.removeFromPlayerSatchel(params.itemKey, quality, res.quantity);
      this.playerGold += res.netGold;
    }
    return res;
  }

  /**
   * Player drops an item from satchel into the settlement's Overnight Consignment / Shipping Bin.
   * Works any time of day; settles cleanly during ON_OVERNIGHT_PASS.
   */
  consignPlayerItem(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
    readonly currentDay: number;
  }): EconomyActionFeedback {
    const owned = this.getSatchelItemCount(params.itemKey, params.quality);
    const def = ITEM_BY_KEY.get(params.itemKey);
    if (owned < params.quantity || params.quantity <= 0) {
      return {
        ok: false,
        message: `Not enough ${def?.name ?? params.itemKey} (${params.quality}) in satchel to consign.`,
      };
    }

    const order = this.markets.queueConsignment({
      settlementId: params.settlementId,
      consignorId: 'player',
      itemKey: params.itemKey,
      quality: params.quality,
      quantity: params.quantity,
      queuedDay: params.currentDay,
    });
    if (order === null) {
      return { ok: false, message: 'Could not queue consignment order.' };
    }

    this.removeFromPlayerSatchel(params.itemKey, params.quality, params.quantity);
    const marketName =
      this.markets.getMarket(params.settlementId)?.settlementName ?? params.settlementId;
    return {
      ok: true,
      message: `Queued ${params.quantity}x ${def?.name ?? params.itemKey} (${params.quality}) in ${marketName} Shipping Bin for Overnight Settlement.`,
    };
  }

  depositPlayerGoldToBank(params: {
    readonly settlementId: SettlementId;
    readonly amountGold: number;
    readonly minuteOfDay: number;
  }): BankOperationResult {
    const amount = Math.floor(params.amountGold);
    if (amount <= 0 || this.playerGold < amount) {
      return {
        ok: false,
        reason: `Insufficient wallet gold (${this.playerGold}g on hand).`,
        goldDelta: 0,
        newBankBalance: this.regional.getBankAccount().goldBalance,
      };
    }
    const res = this.regional.depositGold({
      settlementId: params.settlementId,
      amountGold: amount,
      minuteOfDay: params.minuteOfDay,
      enforceBankHours: true,
    });
    if (res.ok) {
      this.playerGold = Math.max(0, this.playerGold - amount);
    }
    return res;
  }

  withdrawPlayerGoldFromBank(params: {
    readonly settlementId: SettlementId;
    readonly amountGold: number;
    readonly minuteOfDay: number;
  }): BankOperationResult {
    const res = this.regional.withdrawGold({
      settlementId: params.settlementId,
      amountGold: params.amountGold,
      minuteOfDay: params.minuteOfDay,
      enforceBankHours: true,
    });
    if (res.ok) {
      this.playerGold += res.goldDelta;
    }
    return res;
  }

  depositSatchelItemToVault(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
    readonly minuteOfDay: number;
  }): EconomyActionFeedback {
    const owned = this.getSatchelItemCount(params.itemKey, params.quality);
    if (owned < params.quantity || params.quantity <= 0) {
      return { ok: false, message: 'Not enough items in satchel to store in Safe Vault.' };
    }
    const res = this.regional.depositItemToVault({
      settlementId: params.settlementId,
      itemKey: params.itemKey,
      quality: params.quality,
      quantity: params.quantity,
      minuteOfDay: params.minuteOfDay,
      enforceBankHours: true,
    });
    if (!res.ok) {
      return { ok: false, message: res.reason ?? 'Vault deposit failed.' };
    }
    this.removeFromPlayerSatchel(params.itemKey, params.quality, params.quantity);
    const name = ITEM_BY_KEY.get(params.itemKey)?.name ?? params.itemKey;
    return { ok: true, message: `Stored ${params.quantity}x ${name} (${params.quality}) in Safe Vault.` };
  }

  withdrawVaultItemToSatchel(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
    readonly minuteOfDay: number;
  }): EconomyActionFeedback {
    const res = this.regional.withdrawItemFromVault({
      settlementId: params.settlementId,
      itemKey: params.itemKey,
      quality: params.quality,
      quantity: params.quantity,
      minuteOfDay: params.minuteOfDay,
      enforceBankHours: true,
    });
    if (!res.ok) {
      return { ok: false, message: res.reason ?? 'Vault withdrawal failed.' };
    }
    this.addToPlayerSatchel(params.itemKey, params.quality, params.quantity);
    const name = ITEM_BY_KEY.get(params.itemKey)?.name ?? params.itemKey;
    return { ok: true, message: `Withdrew ${params.quantity}x ${name} (${params.quality}) to satchel.` };
  }

  foundPlayerBusinessWithGold(params: {
    readonly settlementId: SettlementId;
    readonly name: string;
    readonly kind: BusinessKind;
    readonly initialCapitalGold: number;
    readonly currentDay: number;
  }): { readonly ok: boolean; readonly message: string; readonly business?: BusinessEntity } {
    const cost = Math.max(200, Math.round(params.initialCapitalGold));
    if (this.playerGold < cost) {
      return {
        ok: false,
        message: `Need ${cost}g startup capital (you have ${this.playerGold}g).`,
      };
    }
    const created = this.regional.foundPlayerBusiness({
      settlementId: params.settlementId,
      name: params.name,
      kind: params.kind,
      initialCapitalGold: cost,
      foundedDay: params.currentDay,
    });
    if (created === null) {
      return { ok: false, message: 'Could not establish business in this settlement.' };
    }
    this.playerGold -= cost;
    return {
      ok: true,
      message: `Founded "${created.name}" in ${created.settlementName} with ${cost}g capital & ${created.employeeNpcIds.length} local staff.`,
      business: created,
    };
  }

  /**
   * Exports a compact EconomySaveDelta for Schema v2 IndexedDB saves.
   */
  exportEconomyDelta(): EconomySaveDelta {
    const bank = this.regional.getBankAccount();
    return {
      playerGold: this.playerGold,
      playerSatchel: this.playerSatchel.map((s) => ({ ...s })),
      bankGoldBalance: bank.goldBalance,
      bankInterestEarnedTotal: bank.interestEarnedTotal,
      bankLastInterestDay: bank.lastInterestDay,
      vaultSlots: bank.vaultSlots.map((v) => ({ ...v })),
      pendingConsignments: this.markets.getPendingConsignments().map((c) => ({ ...c })),
      playerBusinesses: this.regional.getPlayerBusinesses().map((b) => ({
        id: b.id,
        name: b.name,
        settlementId: b.settlementId,
        kind: b.kind,
        capitalGold: b.capitalGold,
        cumulativeProfitGold: b.cumulativeProfitGold,
        foundedDay: b.foundedDay,
      })),
    };
  }

  /**
   * Restores a saved EconomySaveDelta cleanly onto the deterministic economy engine.
   */
  applyEconomyDelta(delta?: EconomySaveDelta): void {
    if (delta === undefined) return;
    this.playerGold = Math.max(0, Math.round(delta.playerGold));
    this.playerSatchel.length = 0;
    for (const s of delta.playerSatchel) {
      if (ITEM_BY_KEY.has(s.itemKey) && s.quantity > 0) {
        this.playerSatchel.push({ ...s });
      }
    }
    this.markets.restorePendingConsignments(
      delta.pendingConsignments.map((c) => ({
        ...c,
        settlementId: c.settlementId as SettlementId,
      }))
    );
    this.regional.restorePlayerEconomyState({
      bankGoldBalance: delta.bankGoldBalance,
      interestEarnedTotal: delta.bankInterestEarnedTotal,
      lastInterestDay: delta.bankLastInterestDay,
      vaultSlots: delta.vaultSlots,
      playerBusinesses: delta.playerBusinesses.map((b) => ({
        ...b,
        settlementId: b.settlementId as SettlementId,
      })),
    });
  }

  addToPlayerSatchel(itemKey: string, quality: ItemQuality, quantity: number): void {
    const qty = Math.floor(quantity);
    if (qty <= 0 || !ITEM_BY_KEY.has(itemKey)) return;
    const existing = this.playerSatchel.find((s) => s.itemKey === itemKey && s.quality === quality);
    if (existing !== undefined) {
      existing.quantity += qty;
    } else {
      this.playerSatchel.push({ itemKey, quality, quantity: qty });
    }
  }

  getSatchelItemCount(itemKey: string, quality: ItemQuality): number {
    return (
      this.playerSatchel.find((s) => s.itemKey === itemKey && s.quality === quality)?.quantity ?? 0
    );
  }

  removeFromPlayerSatchel(itemKey: string, quality: ItemQuality, quantity: number): boolean {
    const qty = Math.floor(quantity);
    if (qty <= 0) return false;
    const idx = this.playerSatchel.findIndex((s) => s.itemKey === itemKey && s.quality === quality);
    if (idx === -1) return false;
    const slot = this.playerSatchel[idx]!;
    if (slot.quantity < qty) return false;
    slot.quantity -= qty;
    if (slot.quantity <= 0) {
      this.playerSatchel.splice(idx, 1);
    }
    return true;
  }
}
