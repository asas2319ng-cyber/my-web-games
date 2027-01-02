import {
  ItemId,
  OvernightPassPayload,
  Season,
  SeededRNG,
  SettlementId,
  formatMinuteOfDay,
} from '@/core';
import {
  ITEM_BY_KEY,
  ITEM_DEFINITIONS,
  ITEM_QUALITIES,
  ItemDefinition,
  ItemQuality,
  SETTLEMENT_ECONOMY_PROFILES,
  SHOP_TYPES,
  ShopType,
  computeQualityUnitPrice,
} from '@/data/definitions/items';
import { OccupationId } from '@/data/definitions/occupations';
import {
  SettlementProductionReport,
  StockLedgerPort,
  computeDailySpoilageUnits,
  executeSettlementProductionCycle,
} from '@/simulation/economy/ProductionChain';
import { PopulationWorldState } from '@/simulation/population/types';
import { BiomeType, MacroWorld, SettlementNode } from '@/world/types';

export const MIN_PRICE_MULTIPLIER = 0.4;
export const MAX_PRICE_MULTIPLIER = 2.8;
const MAX_PRICE_HISTORY_DAYS = 14;
const MAX_STOCK_MULTIPLIER = 4.5;

export interface ShopHoursSpec {
  readonly shopType: ShopType;
  readonly displayName: string;
  /** Inclusive open minute in [360..1560] (06:00..02:00). */
  readonly openMinute: number;
  /** Exclusive close minute in [360..1560] (06:00..02:00). */
  readonly closeMinute: number;
  readonly hoursLabel: string;
}

/**
 * Real daily operating hours for every shop class in the realm.
 * Note: SimulationClock minuteOfDay spans 360 (06:00) through 1560 (02:00 next morning).
 */
export const SHOP_HOURS_SCHEDULE: Readonly<Record<ShopType, ShopHoursSpec>> = {
  general_store: {
    shopType: 'general_store',
    displayName: 'General Store',
    openMinute: 8 * 60, // 08:00
    closeMinute: 18 * 60, // 18:00
    hoursLabel: '08:00–18:00',
  },
  smithy: {
    shopType: 'smithy',
    displayName: 'Blacksmith & Forge',
    openMinute: 8 * 60, // 08:00
    closeMinute: 17 * 60, // 17:00
    hoursLabel: '08:00–17:00',
  },
  tavern: {
    shopType: 'tavern',
    displayName: 'Hearth Inn & Tavern',
    openMinute: 11 * 60, // 11:00
    closeMinute: 23 * 60, // 23:00
    hoursLabel: '11:00–23:00',
  },
  bakery: {
    shopType: 'bakery',
    displayName: 'Dawn Bakery',
    openMinute: 6 * 60, // 06:00
    closeMinute: 14 * 60, // 14:00
    hoursLabel: '06:00–14:00',
  },
  apothecary: {
    shopType: 'apothecary',
    displayName: 'Apothecary & Herbs',
    openMinute: 8 * 60, // 08:00
    closeMinute: 19 * 60, // 19:00
    hoursLabel: '08:00–19:00',
  },
  arcane_shop: {
    shopType: 'arcane_shop',
    displayName: 'Arcane Emporium',
    openMinute: 9 * 60, // 09:00
    closeMinute: 20 * 60, // 20:00
    hoursLabel: '09:00–20:00',
  },
  bank: {
    shopType: 'bank',
    displayName: 'Realm Bank & Vault',
    openMinute: 9 * 60, // 09:00
    closeMinute: 16 * 60, // 16:00
    hoursLabel: '09:00–16:00',
  },
  black_market: {
    shopType: 'black_market',
    displayName: 'Nocturnal Black Market',
    openMinute: 21 * 60, // 21:00
    closeMinute: 26 * 60, // 02:00 (1560)
    hoursLabel: '21:00–02:00',
  },
};

export function isShopOpenAtMinute(shopType: ShopType, minuteOfDay: number): boolean {
  const spec = SHOP_HOURS_SCHEDULE[shopType];
  return minuteOfDay >= spec.openMinute && minuteOfDay < spec.closeMinute;
}

export interface SettlementShopStatus {
  readonly shopType: ShopType;
  readonly displayName: string;
  readonly hoursLabel: string;
  readonly availableInSettlement: boolean;
  readonly isOpen: boolean;
  readonly statusLabel: string;
}

export interface MarketItemState {
  readonly itemId: ItemId;
  readonly itemKey: string;
  readonly basePrice: number;
  readonly equilibriumPrice: number;
  readonly isLocalSpecialty: boolean;
  readonly isHighDemandNeed: boolean;
  stock: number;
  targetStock: number;
  qualityBreakdown: Record<ItemQuality, number>;
  currentPrice: number;
  previousPrice: number;
  priceTrendPct: number;
  priceHistory: number[];
  dailySupply: number;
  dailyDemand: number;
  dailySold: number;
  dailySpoiled: number;
  lastDailySupply: number;
  lastDailyDemand: number;
  lastDailySpoiled: number;
  shortageSeverity: number; // 0..1
}

export interface SettlementMarket {
  readonly settlementId: SettlementId;
  readonly settlementName: string;
  readonly settlementType: SettlementNode['type'];
  readonly biome: BiomeType;
  readonly taxRate: number;
  readonly items: Map<string, MarketItemState>;
  readonly specialtyItemKeys: readonly string[];
  readonly highDemandItemKeys: readonly string[];
  readonly availableShops: ReadonlySet<ShopType>;
  lastProductionReport: SettlementProductionReport | null;
  totalDailyTurnoverGold: number;
  totalDailyTaxCollectedGold: number;
  priceIndex: number; // 100 = world baseline
  shortageIndex: number; // 0..100
}

export interface OvernightConsignmentOrder {
  readonly id: string;
  readonly settlementId: SettlementId;
  readonly consignorId: string; // 'player' or npc/business id
  readonly itemKey: string;
  readonly quality: ItemQuality;
  readonly quantity: number;
  readonly queuedDay: number;
}

export interface SettledConsignmentReceipt {
  readonly orderId: string;
  readonly settlementId: SettlementId;
  readonly settlementName: string;
  readonly consignorId: string;
  readonly itemKey: string;
  readonly itemName: string;
  readonly quality: ItemQuality;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly grossGold: number;
  readonly taxGold: number;
  readonly netGold: number;
}

export interface ShopTradeResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly shopType: ShopType;
  readonly itemKey: string;
  readonly quality: ItemQuality;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly grossGold: number;
  readonly taxGold: number;
  readonly netGold: number;
}

export interface OvernightMarketReport {
  readonly dayNumber: number;
  readonly season: Season;
  readonly year: number;
  readonly settlementsUpdated: number;
  readonly totalUnitsProduced: number;
  readonly totalUnitsConsumed: number;
  readonly totalUnitsSpoiled: number;
  readonly consignmentReceipts: readonly SettledConsignmentReceipt[];
  readonly totalPlayerConsignmentGold: number;
  readonly totalMarketTaxGold: number;
  readonly activeShortageCount: number;
  readonly worldPriceIndex: number;
}

export interface LiveSpecialtyQuote {
  readonly itemKey: string;
  readonly itemName: string;
  readonly priceGold: number;
  readonly marketTrend: string;
  readonly stock: number;
  readonly isShortage: boolean;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function safeNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

/**
 * Pure bounded price elasticity calculation.
 * Guarantees finite integer gold prices strictly within [0.40x, 2.80x] of basePrice.
 */
export function computeBoundedMarketPrice(params: {
  readonly basePrice: number;
  readonly equilibriumPrice: number;
  readonly previousPrice: number;
  readonly stock: number;
  readonly targetStock: number;
  readonly dailySupply: number;
  readonly dailyDemand: number;
  readonly allowShockJump?: boolean;
}): number {
  const base = Math.max(1, Math.round(params.basePrice));
  const minPrice = Math.max(1, Math.round(base * MIN_PRICE_MULTIPLIER));
  const maxPrice = Math.max(minPrice + 1, Math.round(base * MAX_PRICE_MULTIPLIER));

  const target = Math.max(1, params.targetStock);
  const safeStock = Math.max(0, Number.isFinite(params.stock) ? params.stock : 0);
  const stockRatio = clampFinite(safeStock / target, 0.06, 3.8, 1.0);

  // Scarcity pushes price up smoothly; surplus pulls it down smoothly
  const stockElasticity = Math.pow(1 / stockRatio, 0.34);

  const safeDemand = Math.max(0, Number.isFinite(params.dailyDemand) ? params.dailyDemand : 0);
  const safeSupply = Math.max(0, Number.isFinite(params.dailySupply) ? params.dailySupply : 0);
  const flowRatio = clampFinite((safeDemand + 3) / (safeSupply + 3), 0.35, 3.5, 1.0);
  const flowElasticity = Math.pow(flowRatio, 0.22);

  // Combine stock signal (70%) and flow signal (30%) around local equilibrium price
  const rawSignal = params.equilibriumPrice * (stockElasticity * 0.72 + flowElasticity * 0.28);

  // Gentle mean reversion toward local equilibrium prevents secular drift over multi-year runs
  const revertedTarget = rawSignal * 0.88 + params.equilibriumPrice * 0.12;

  const prev = clampFinite(params.previousPrice, minPrice, maxPrice, params.equilibriumPrice);
  const maxStepUp = params.allowShockJump ? 1.65 : 1.2;
  const maxStepDown = params.allowShockJump ? 0.65 : 0.85;

  const damped =
    params.allowShockJump === true
      ? prev * 0.25 + revertedTarget * 0.75
      : prev * 0.55 + revertedTarget * 0.45;

  const velocityClamped = clampFinite(
    damped,
    Math.max(minPrice, prev * maxStepDown),
    Math.min(maxPrice, prev * maxStepUp),
    prev
  );

  return Math.round(clampFinite(velocityClamped, minPrice, maxPrice, base));
}

function createEmptyQualityBreakdown(): Record<ItemQuality, number> {
  return { Normal: 0, Silver: 0, Gold: 0, Masterwork: 0 };
}

function distributeInitialQualities(
  stock: number,
  isSpecialty: boolean
): Record<ItemQuality, number> {
  const total = safeNonNegativeInt(stock);
  if (total === 0) return createEmptyQualityBreakdown();
  const masterwork = isSpecialty ? Math.floor(total * 0.05) : Math.floor(total * 0.01);
  const gold = isSpecialty ? Math.floor(total * 0.16) : Math.floor(total * 0.07);
  const silver = isSpecialty ? Math.floor(total * 0.28) : Math.floor(total * 0.18);
  const normal = Math.max(0, total - masterwork - gold - silver);
  return { Normal: normal, Silver: silver, Gold: gold, Masterwork: masterwork };
}

function removeFromQualityBreakdown(
  breakdown: Record<ItemQuality, number>,
  qtyToRemove: number,
  preferredQuality?: ItemQuality
): number {
  let remaining = safeNonNegativeInt(qtyToRemove);
  let removed = 0;

  if (preferredQuality !== undefined && remaining > 0) {
    const avail = breakdown[preferredQuality];
    const take = Math.min(avail, remaining);
    breakdown[preferredQuality] = avail - take;
    remaining -= take;
    removed += take;
  }

  // Pull remaining from lowest quality upward (Normal -> Silver -> Gold -> Masterwork)
  for (const q of ITEM_QUALITIES) {
    if (remaining <= 0) break;
    const avail = breakdown[q];
    if (avail <= 0) continue;
    const take = Math.min(avail, remaining);
    breakdown[q] = avail - take;
    remaining -= take;
    removed += take;
  }
  return removed;
}

function reconcileStockFromBreakdown(entry: MarketItemState): void {
  let total = 0;
  for (const q of ITEM_QUALITIES) {
    const clean = safeNonNegativeInt(entry.qualityBreakdown[q]);
    entry.qualityBreakdown[q] = clean;
    total += clean;
  }
  entry.stock = total;
}

/**
 * Continent-wide Dynamic Market System covering all 60-100+ settlements.
 * Handles local specialties, regional needs, bounded price elasticity, real shop hours,
 * spoilage, and overnight consignment settlement.
 */
export class MarketSystem {
  readonly world: MacroWorld;
  private readonly markets = new Map<SettlementId, SettlementMarket>();
  private readonly pendingConsignments: OvernightConsignmentOrder[] = [];
  private consignmentSequence = 1;
  private lastOvernightReport: OvernightMarketReport | null = null;

  constructor(world: MacroWorld) {
    this.world = world;
    const rng = new SeededRNG(`${world.seed}::market-system-init`);

    for (const settlement of world.settlements) {
      this.markets.set(settlement.id, this.createInitialMarket(settlement, rng));
    }
  }

  getMarket(settlementId: SettlementId): SettlementMarket | undefined {
    return this.markets.get(settlementId);
  }

  getAllMarkets(): readonly SettlementMarket[] {
    return Array.from(this.markets.values());
  }

  getItemEntry(settlementId: SettlementId, itemKey: string): MarketItemState | undefined {
    return this.markets.get(settlementId)?.items.get(itemKey);
  }

  getItemPrice(settlementId: SettlementId, itemKey: string, quality: ItemQuality = 'Normal'): number {
    const entry = this.getItemEntry(settlementId, itemKey);
    if (entry === undefined) {
      const def = ITEM_BY_KEY.get(itemKey);
      return def !== undefined ? computeQualityUnitPrice(def.basePrice, quality) : 10;
    }
    return computeQualityUnitPrice(entry.currentPrice, quality);
  }

  getPendingConsignments(consignorId?: string): readonly OvernightConsignmentOrder[] {
    if (consignorId === undefined) {
      return [...this.pendingConsignments];
    }
    return this.pendingConsignments.filter((c) => c.consignorId === consignorId);
  }

  getLastOvernightReport(): OvernightMarketReport | null {
    return this.lastOvernightReport;
  }

  /**
   * Lists open/closed statuses for all shops in a settlement at the current clock minute.
   */
  getSettlementShopStatuses(
    settlementId: SettlementId,
    minuteOfDay: number
  ): readonly SettlementShopStatus[] {
    const market = this.markets.get(settlementId);
    const available = market?.availableShops ?? new Set<ShopType>(['general_store', 'tavern']);

    return SHOP_TYPES.map((shopType) => {
      const spec = SHOP_HOURS_SCHEDULE[shopType];
      const hasShop = available.has(shopType);
      const isOpen = hasShop && isShopOpenAtMinute(shopType, minuteOfDay);
      const statusLabel = !hasShop
        ? 'Not in town'
        : isOpen
          ? `Open (${spec.hoursLabel})`
          : `Closed (${spec.hoursLabel})`;
      return {
        shopType,
        displayName: spec.displayName,
        hoursLabel: spec.hoursLabel,
        availableInSettlement: hasShop,
        isOpen,
        statusLabel,
      };
    });
  }

  /**
   * Returns live market quote for DialogueEngine local rumors (replaces static price guesses).
   */
  getLiveSpecialtyQuote(settlementId: SettlementId, dayIndex: number): LiveSpecialtyQuote | null {
    const market = this.markets.get(settlementId);
    if (market === undefined) return null;

    // Prefer highlighting an active shortage if one exists; otherwise rotate local specialties
    let pickedKey: string | undefined;
    for (const needKey of market.highDemandItemKeys) {
      const entry = market.items.get(needKey);
      if (entry !== undefined && entry.shortageSeverity >= 0.45) {
        pickedKey = needKey;
        break;
      }
    }
    if (pickedKey === undefined && market.specialtyItemKeys.length > 0) {
      pickedKey = market.specialtyItemKeys[dayIndex % market.specialtyItemKeys.length];
    }
    if (pickedKey === undefined) return null;

    const entry = market.items.get(pickedKey);
    const def = ITEM_BY_KEY.get(pickedKey);
    if (entry === undefined || def === undefined) return null;

    const trendPct = Math.round(entry.priceTrendPct);
    const marketTrend =
      entry.shortageSeverity >= 0.5
        ? `in shortage (+${Math.max(1, Math.abs(trendPct))}% demand spike)`
        : trendPct >= 5
          ? `up ${trendPct}% on tight supply`
          : trendPct <= -5
            ? `down ${Math.abs(trendPct)}% on local surplus`
            : 'holding steady';

    return {
      itemKey: entry.itemKey,
      itemName: def.name,
      priceGold: entry.currentPrice,
      marketTrend,
      stock: entry.stock,
      isShortage: entry.shortageSeverity >= 0.5,
    };
  }

  /**
   * Creates a StockLedgerPort adapter for ProductionChain or Caravans to mutate a settlement market safely.
   */
  createLedgerPort(settlementId: SettlementId): StockLedgerPort {
    const market = this.markets.get(settlementId);
    if (market === undefined) {
      throw new Error(`Unknown settlement market: "${settlementId}"`);
    }

    return {
      getStock: (itemKey: string): number => market.items.get(itemKey)?.stock ?? 0,
      addStock: (itemKey: string, qty: number, quality: ItemQuality): void => {
        const entry = market.items.get(itemKey);
        const safeQty = safeNonNegativeInt(qty);
        if (entry === undefined || safeQty <= 0) return;

        const cap = Math.max(Math.round(entry.targetStock * MAX_STOCK_MULTIPLIER), 180);
        const allowed = Math.max(0, cap - entry.stock);
        const added = Math.min(safeQty, allowed);
        if (added <= 0) return;

        entry.qualityBreakdown[quality] += added;
        reconcileStockFromBreakdown(entry);
      },
      consumeStock: (itemKey: string, qty: number): number => {
        const entry = market.items.get(itemKey);
        const safeQty = safeNonNegativeInt(qty);
        if (entry === undefined || safeQty <= 0) return 0;
        const removed = removeFromQualityBreakdown(entry.qualityBreakdown, safeQty);
        reconcileStockFromBreakdown(entry);
        return removed;
      },
      recordSupply: (itemKey: string, qty: number): void => {
        const entry = market.items.get(itemKey);
        if (entry !== undefined && Number.isFinite(qty) && qty > 0) {
          entry.dailySupply += qty;
        }
      },
      recordDemand: (itemKey: string, qty: number): void => {
        const entry = market.items.get(itemKey);
        if (entry !== undefined && Number.isFinite(qty) && qty > 0) {
          entry.dailyDemand += qty;
        }
      },
    };
  }

  /**
   * Executes a direct shop purchase or sale, strictly enforcing real Shop Operating Hours.
   */
  executeShopTrade(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly side: 'buy' | 'sell';
    readonly quantity: number;
    readonly quality?: ItemQuality;
    readonly minuteOfDay: number;
    readonly ignoreShopHours?: boolean;
  }): ShopTradeResult {
    const quality = params.quality ?? 'Normal';
    const qty = safeNonNegativeInt(params.quantity);
    const def = ITEM_BY_KEY.get(params.itemKey);
    const market = this.markets.get(params.settlementId);

    if (def === undefined || market === undefined) {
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

    const shopType = def.primaryShopType;
    const shopSpec = SHOP_HOURS_SCHEDULE[shopType];

    if (qty <= 0) {
      return {
        ok: false,
        reason: 'Quantity must be at least 1.',
        shopType,
        itemKey: params.itemKey,
        quality,
        quantity: 0,
        unitPrice: 0,
        grossGold: 0,
        taxGold: 0,
        netGold: 0,
      };
    }

    if (def.isContraband && !market.availableShops.has('black_market')) {
      return {
        ok: false,
        reason: `${market.settlementName} has no Black Market network.`,
        shopType,
        itemKey: params.itemKey,
        quality,
        quantity: 0,
        unitPrice: 0,
        grossGold: 0,
        taxGold: 0,
        netGold: 0,
      };
    }

    if (params.ignoreShopHours !== true && !isShopOpenAtMinute(shopType, params.minuteOfDay)) {
      return {
        ok: false,
        reason: `${shopSpec.displayName} is closed at ${formatMinuteOfDay(params.minuteOfDay)} (Open ${shopSpec.hoursLabel}).`,
        shopType,
        itemKey: params.itemKey,
        quality,
        quantity: 0,
        unitPrice: 0,
        grossGold: 0,
        taxGold: 0,
        netGold: 0,
      };
    }

    const entry = market.items.get(params.itemKey);
    if (entry === undefined) {
      return {
        ok: false,
        reason: 'Item not listed in this settlement market.',
        shopType,
        itemKey: params.itemKey,
        quality,
        quantity: 0,
        unitPrice: 0,
        grossGold: 0,
        taxGold: 0,
        netGold: 0,
      };
    }

    if (params.side === 'buy') {
      if (entry.stock < qty) {
        return {
          ok: false,
          reason: `Only ${entry.stock} unit(s) of ${def.name} left in stock.`,
          shopType,
          itemKey: params.itemKey,
          quality,
          quantity: 0,
          unitPrice: computeQualityUnitPrice(entry.currentPrice, quality),
          grossGold: 0,
          taxGold: 0,
          netGold: 0,
        };
      }

      const unitPrice = computeQualityUnitPrice(entry.currentPrice, quality);
      const grossGold = unitPrice * qty;
      const taxGold = Math.round(grossGold * market.taxRate);
      const netGold = grossGold + taxGold;

      removeFromQualityBreakdown(entry.qualityBreakdown, qty, quality);
      reconcileStockFromBreakdown(entry);
      entry.dailyDemand += qty;
      entry.dailySold += qty;
      market.totalDailyTurnoverGold += grossGold;
      market.totalDailyTaxCollectedGold += taxGold;
      this.refreshEntryShortage(entry);

      return {
        ok: true,
        shopType,
        itemKey: params.itemKey,
        quality,
        quantity: qty,
        unitPrice,
        grossGold,
        taxGold,
        netGold,
      };
    }

    // Selling to shop (merchant wholesale spread ~92% minus local tax)
    const unitPrice = Math.max(
      1,
      Math.round(computeQualityUnitPrice(entry.currentPrice, quality) * 0.92)
    );
    const grossGold = unitPrice * qty;
    const taxGold = Math.round(grossGold * market.taxRate);
    const netGold = Math.max(1, grossGold - taxGold);

    const ledger = this.createLedgerPort(params.settlementId);
    ledger.addStock(params.itemKey, qty, quality);
    ledger.recordSupply(params.itemKey, qty);
    market.totalDailyTurnoverGold += grossGold;
    market.totalDailyTaxCollectedGold += taxGold;
    this.refreshEntryShortage(entry);

    return {
      ok: true,
      shopType,
      itemKey: params.itemKey,
      quality,
      quantity: qty,
      unitPrice,
      grossGold,
      taxGold,
      netGold,
    };
  }

  /**
   * Queues goods into a settlement's Overnight Consignment / Shipping Bin.
   * Settled automatically during onOvernightPass even if shops are already closed.
   */
  queueConsignment(params: {
    readonly settlementId: SettlementId;
    readonly consignorId: string;
    readonly itemKey: string;
    readonly quality?: ItemQuality;
    readonly quantity: number;
    readonly queuedDay: number;
  }): OvernightConsignmentOrder | null {
    const qty = safeNonNegativeInt(params.quantity);
    if (qty <= 0 || !this.markets.has(params.settlementId) || !ITEM_BY_KEY.has(params.itemKey)) {
      return null;
    }

    const order: OvernightConsignmentOrder = {
      id: `consign:${params.queuedDay}:${this.consignmentSequence}`,
      settlementId: params.settlementId,
      consignorId: params.consignorId,
      itemKey: params.itemKey,
      quality: params.quality ?? 'Normal',
      quantity: qty,
      queuedDay: params.queuedDay,
    };
    this.consignmentSequence += 1;
    this.pendingConsignments.push(order);
    return order;
  }

  /**
   * Restores pending consignments from a save snapshot.
   */
  restorePendingConsignments(orders: readonly OvernightConsignmentOrder[]): void {
    this.pendingConsignments.length = 0;
    for (const order of orders) {
      if (this.markets.has(order.settlementId) && ITEM_BY_KEY.has(order.itemKey) && order.quantity > 0) {
        this.pendingConsignments.push({ ...order });
      }
    }
    this.consignmentSequence = Math.max(this.consignmentSequence, this.pendingConsignments.length + 1);
  }

  /**
   * Applies an acute Shortage Shock (e.g. drought, mine collapse, road blockade, or test scenario):
   * drains stock, surges unmet demand, and immediately updates the settlement's bounded price.
   */
  applyShortageShock(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly drainFraction?: number;
    readonly extraDemandUnits?: number;
  }): MarketItemState | undefined {
    const market = this.markets.get(params.settlementId);
    const entry = market?.items.get(params.itemKey);
    if (market === undefined || entry === undefined) return undefined;

    const drainFraction = clampFinite(params.drainFraction ?? 0.9, 0.1, 1.0, 0.9);
    const drainUnits = Math.ceil(entry.stock * drainFraction);
    removeFromQualityBreakdown(entry.qualityBreakdown, drainUnits);
    reconcileStockFromBreakdown(entry);

    entry.dailyDemand += Math.max(12, Math.round(params.extraDemandUnits ?? entry.targetStock * 0.85));
    entry.previousPrice = entry.currentPrice;
    entry.currentPrice = computeBoundedMarketPrice({
      basePrice: entry.basePrice,
      equilibriumPrice: entry.equilibriumPrice,
      previousPrice: entry.previousPrice,
      stock: entry.stock,
      targetStock: entry.targetStock,
      dailySupply: entry.dailySupply,
      dailyDemand: entry.dailyDemand,
      allowShockJump: true,
    });
    entry.priceTrendPct = Number(
      (((entry.currentPrice - entry.previousPrice) / Math.max(1, entry.previousPrice)) * 100).toFixed(1)
    );
    this.refreshEntryShortage(entry);
    this.recomputeSettlementIndices(market);
    return entry;
  }

  /**
   * Executes the full Overnight Market & Production Pass across all settlements:
   * 1. Settle Overnight Consignments / Shipping Bins
   * 2. Run 5-Stage Production Chains using live NPC rosters
   * 3. Apply seasonal Perishable Spoilage
   * 4. Recompute Bounded Price Elasticity & Price Histories
   */
  runOvernightMarketPass(params: {
    readonly population: PopulationWorldState;
    readonly transition: OvernightPassPayload;
    readonly rng: SeededRNG;
  }): OvernightMarketReport {
    const { population, transition, rng } = params;
    const season = transition.toSeason;

    // 1. Settle queued overnight consignments
    const receipts: SettledConsignmentReceipt[] = [];
    let totalPlayerConsignmentGold = 0;

    while (this.pendingConsignments.length > 0) {
      const order = this.pendingConsignments.shift();
      if (order === undefined) break;
      const market = this.markets.get(order.settlementId);
      const entry = market?.items.get(order.itemKey);
      const def = ITEM_BY_KEY.get(order.itemKey);
      if (market === undefined || entry === undefined || def === undefined) continue;

      const unitPrice = Math.max(
        1,
        Math.round(computeQualityUnitPrice(entry.currentPrice, order.quality) * 0.95)
      );
      const grossGold = unitPrice * order.quantity;
      const taxGold = Math.round(grossGold * market.taxRate);
      const netGold = Math.max(1, grossGold - taxGold);

      const ledger = this.createLedgerPort(order.settlementId);
      ledger.addStock(order.itemKey, order.quantity, order.quality);
      ledger.recordSupply(order.itemKey, order.quantity);
      market.totalDailyTurnoverGold += grossGold;
      market.totalDailyTaxCollectedGold += taxGold;

      if (order.consignorId === 'player') {
        totalPlayerConsignmentGold += netGold;
      }

      receipts.push({
        orderId: order.id,
        settlementId: market.settlementId,
        settlementName: market.settlementName,
        consignorId: order.consignorId,
        itemKey: order.itemKey,
        itemName: def.name,
        quality: order.quality,
        quantity: order.quantity,
        unitPrice,
        grossGold,
        taxGold,
        netGold,
      });
    }

    let totalUnitsProduced = 0;
    let totalUnitsConsumed = 0;
    let totalUnitsSpoiled = 0;
    let totalMarketTaxGold = 0;
    let activeShortageCount = 0;
    let priceIndexSum = 0;

    // 2-4. Production Chains -> Spoilage -> Bounded Elasticity Pricing per settlement
    for (const market of this.markets.values()) {
      const roster = population.rosterBySettlement.get(market.settlementId);
      const occupationCounts: Readonly<Partial<Record<OccupationId, number>>> =
        roster?.occupationCounts ?? {};

      const ledger = this.createLedgerPort(market.settlementId);
      const settlementRng = rng.fork(`market:${market.settlementId}:${transition.totalDaysElapsed}`);

      const prodReport = executeSettlementProductionCycle({
        settlementType: market.settlementType,
        biome: market.biome,
        season,
        occupationCounts,
        ledger,
        rng: settlementRng,
      });

      market.lastProductionReport = prodReport;
      totalUnitsProduced += prodReport.stages.marketUnitsSupplied;
      totalUnitsConsumed += prodReport.stages.consumerUnitsConsumed;

      // Estimate local retail turnover & sales tax from internal settlement consumption
      for (const [itemKey, consumedQty] of Object.entries(prodReport.consumedByItem)) {
        const entry = market.items.get(itemKey);
        if (entry === undefined || consumedQty <= 0) continue;
        const salesGold = consumedQty * entry.currentPrice;
        const tax = Math.round(salesGold * market.taxRate);
        market.totalDailyTurnoverGold += salesGold;
        market.totalDailyTaxCollectedGold += tax;
      }

      // Apply spoilage & update bounded prices for every item
      for (const def of ITEM_DEFINITIONS) {
        const entry = market.items.get(def.key);
        if (entry === undefined) continue;

        const spoiled = computeDailySpoilageUnits(def, entry.stock, season);
        if (spoiled > 0) {
          removeFromQualityBreakdown(entry.qualityBreakdown, spoiled);
          reconcileStockFromBreakdown(entry);
          entry.dailySpoiled += spoiled;
          totalUnitsSpoiled += spoiled;
        }

        // Gentle baseline wholesale restocking floor for local specialties so isolated villages never zero-lock permanently
        if (entry.isLocalSpecialty && entry.stock < Math.max(2, Math.floor(entry.targetStock * 0.25))) {
          const cottageYield = Math.max(1, Math.round(entry.targetStock * 0.12));
          ledger.addStock(entry.itemKey, cottageYield, 'Normal');
          entry.dailySupply += cottageYield;
        }

        // Recompute bounded price
        entry.previousPrice = entry.currentPrice;
        entry.currentPrice = computeBoundedMarketPrice({
          basePrice: entry.basePrice,
          equilibriumPrice: entry.equilibriumPrice,
          previousPrice: entry.previousPrice,
          stock: entry.stock,
          targetStock: entry.targetStock,
          dailySupply: entry.dailySupply,
          dailyDemand: entry.dailyDemand,
        });
        entry.priceTrendPct = Number(
          (((entry.currentPrice - entry.previousPrice) / Math.max(1, entry.previousPrice)) * 100).toFixed(1)
        );
        entry.priceHistory.push(entry.currentPrice);
        if (entry.priceHistory.length > MAX_PRICE_HISTORY_DAYS) {
          entry.priceHistory.shift();
        }

        // Snapshot daily metrics & reset accumulators for the new day
        entry.lastDailySupply = Math.round(entry.dailySupply);
        entry.lastDailyDemand = Math.round(entry.dailyDemand);
        entry.lastDailySpoiled = Math.round(entry.dailySpoiled);
        entry.dailySupply = 0;
        entry.dailyDemand = 0;
        entry.dailySold = 0;
        entry.dailySpoiled = 0;

        this.refreshEntryShortage(entry);
        if (entry.shortageSeverity >= 0.55 && def.isEssential) {
          activeShortageCount += 1;
        }
      }

      this.recomputeSettlementIndices(market);
      priceIndexSum += market.priceIndex;
      totalMarketTaxGold += market.totalDailyTaxCollectedGold;
    }

    const worldPriceIndex =
      this.markets.size > 0 ? Number((priceIndexSum / this.markets.size).toFixed(1)) : 100;

    const report: OvernightMarketReport = {
      dayNumber: transition.toDay,
      season: transition.toSeason,
      year: transition.toYear,
      settlementsUpdated: this.markets.size,
      totalUnitsProduced,
      totalUnitsConsumed,
      totalUnitsSpoiled,
      consignmentReceipts: receipts,
      totalPlayerConsignmentGold,
      totalMarketTaxGold,
      activeShortageCount,
      worldPriceIndex,
    };

    this.lastOvernightReport = report;
    return report;
  }

  /**
   * Resets per-day tax/turnover accumulators after RegionalEconomy collects settlement treasury taxes.
   */
  resetDailySettlementTurnover(): void {
    for (const market of this.markets.values()) {
      market.totalDailyTurnoverGold = 0;
      market.totalDailyTaxCollectedGold = 0;
    }
  }

  /**
   * Recalculates a single settlement's price & shortage indices after external trade (e.g., caravan unload).
   */
  refreshSettlementAfterTrade(settlementId: SettlementId): void {
    const market = this.markets.get(settlementId);
    if (market === undefined) return;
    for (const entry of market.items.values()) {
      this.refreshEntryShortage(entry);
      // Immediate mild price adjustment when caravans inject or pull significant stock
      const updated = computeBoundedMarketPrice({
        basePrice: entry.basePrice,
        equilibriumPrice: entry.equilibriumPrice,
        previousPrice: entry.currentPrice,
        stock: entry.stock,
        targetStock: entry.targetStock,
        dailySupply: entry.dailySupply,
        dailyDemand: entry.dailyDemand,
      });
      entry.currentPrice = updated;
      entry.priceTrendPct = Number(
        (((entry.currentPrice - entry.previousPrice) / Math.max(1, entry.previousPrice)) * 100).toFixed(1)
      );
    }
    this.recomputeSettlementIndices(market);
  }

  private createInitialMarket(settlement: SettlementNode, rng: SeededRNG): SettlementMarket {
    const region = this.world.regionById.get(settlement.regionId);
    const biome: BiomeType = region?.primaryBiome ?? 'greenvale_meadow';
    const profile = SETTLEMENT_ECONOMY_PROFILES[settlement.type];
    const specialtySet = new Set(profile.specialtyItemKeys);
    const highDemandSet = new Set(profile.highDemandItemKeys);

    const availableShops = new Set<ShopType>(['general_store', 'tavern']);
    const locationKinds = new Set(settlement.locations.map((l) => l.kind));
    if (locationKinds.has('Smithy') || settlement.type === 'MiningOutpost' || settlement.type === 'BorderFort') {
      availableShops.add('smithy');
    }
    if (
      settlement.type === 'FarmingVillage' ||
      settlement.type === 'TradeTown' ||
      settlement.type === 'PortCity' ||
      settlement.type === 'RoyalCapital'
    ) {
      availableShops.add('bakery');
    }
    if (
      locationKinds.has('ArcaneTower') ||
      settlement.type === 'MageEnclave' ||
      settlement.type === 'RoyalCapital'
    ) {
      availableShops.add('arcane_shop');
      availableShops.add('apothecary');
    } else if (settlement.type === 'TradeTown' || settlement.type === 'PortCity' || settlement.type === 'FarmingVillage') {
      availableShops.add('apothecary');
    }
    if (profile.hasBankBranch) {
      availableShops.add('bank');
    }
    if (profile.hasBlackMarket) {
      availableShops.add('black_market');
    }

    const items = new Map<string, MarketItemState>();
    for (const def of ITEM_DEFINITIONS) {
      const isSpec = specialtySet.has(def.key);
      const isNeed = highDemandSet.has(def.key);
      const targetBase = def.isEssential ? 28 : def.stage === 'raw' ? 24 : 16;
      const targetStock = Math.max(
        6,
        Math.round(
          targetBase *
            profile.tradeVolumeScale *
            (isSpec ? 1.45 : isNeed ? 1.25 : 0.85)
        )
      );

      // Local specialties are abundant and cheaper; local needs are tighter and pricier
      const eqMult = isSpec
        ? 0.76 + rng.nextFloat() * 0.08
        : isNeed
          ? 1.18 + rng.nextFloat() * 0.14
          : 0.94 + rng.nextFloat() * 0.12;
      const equilibriumPrice = Math.max(
        Math.max(1, Math.round(def.basePrice * MIN_PRICE_MULTIPLIER)),
        Math.min(
          Math.round(def.basePrice * MAX_PRICE_MULTIPLIER),
          Math.round(def.basePrice * eqMult)
        )
      );

      const stockRatio = isSpec
        ? 1.35 + rng.nextFloat() * 0.45
        : isNeed
          ? 0.45 + rng.nextFloat() * 0.35
          : 0.85 + rng.nextFloat() * 0.3;
      const initialStock =
        def.isContraband && !availableShops.has('black_market')
          ? 0
          : Math.max(1, Math.round(targetStock * stockRatio));

      const qualityBreakdown = distributeInitialQualities(initialStock, isSpec);

      const entry: MarketItemState = {
        itemId: def.id,
        itemKey: def.key,
        basePrice: def.basePrice,
        equilibriumPrice,
        isLocalSpecialty: isSpec,
        isHighDemandNeed: isNeed,
        stock: initialStock,
        targetStock,
        qualityBreakdown,
        currentPrice: equilibriumPrice,
        previousPrice: equilibriumPrice,
        priceTrendPct: 0,
        priceHistory: [equilibriumPrice],
        dailySupply: 0,
        dailyDemand: 0,
        dailySold: 0,
        dailySpoiled: 0,
        lastDailySupply: 0,
        lastDailyDemand: 0,
        lastDailySpoiled: 0,
        shortageSeverity: 0,
      };
      this.refreshEntryShortage(entry);
      items.set(def.key, entry);
    }

    const market: SettlementMarket = {
      settlementId: settlement.id,
      settlementName: settlement.name,
      settlementType: settlement.type,
      biome,
      taxRate: profile.baseTaxRate,
      items,
      specialtyItemKeys: profile.specialtyItemKeys,
      highDemandItemKeys: profile.highDemandItemKeys,
      availableShops,
      lastProductionReport: null,
      totalDailyTurnoverGold: 0,
      totalDailyTaxCollectedGold: 0,
      priceIndex: 100,
      shortageIndex: 0,
    };

    this.recomputeSettlementIndices(market);
    return market;
  }

  private refreshEntryShortage(entry: MarketItemState): void {
    const ratio = entry.stock / Math.max(1, entry.targetStock);
    if (ratio >= 0.75) {
      entry.shortageSeverity = 0;
    } else {
      entry.shortageSeverity = Number(
        clampFinite((0.75 - ratio) / 0.75, 0, 1, 0).toFixed(2)
      );
    }
  }

  private recomputeSettlementIndices(market: SettlementMarket): void {
    let weightedPriceRatio = 0;
    let priceCount = 0;
    let essentialShortageSum = 0;
    let essentialCount = 0;

    for (const def of ITEM_DEFINITIONS) {
      const entry = market.items.get(def.key);
      if (entry === undefined) continue;
      if (def.isContraband) continue;

      weightedPriceRatio += entry.currentPrice / Math.max(1, def.basePrice);
      priceCount += 1;

      if (def.isEssential || entry.isHighDemandNeed) {
        essentialShortageSum += entry.shortageSeverity;
        essentialCount += 1;
      }
    }

    market.priceIndex =
      priceCount > 0 ? Number(((weightedPriceRatio / priceCount) * 100).toFixed(1)) : 100;
    market.shortageIndex =
      essentialCount > 0
        ? Math.round(clampFinite((essentialShortageSum / essentialCount) * 100, 0, 100, 0))
        : 0;
  }
}

export function getItemCatalogCount(): number {
  return ITEM_DEFINITIONS.length;
}

export function getItemDefOrThrow(itemKey: string): ItemDefinition {
  const def = ITEM_BY_KEY.get(itemKey);
  if (def === undefined) {
    throw new Error(`Item "${itemKey}" not found.`);
  }
  return def;
}
