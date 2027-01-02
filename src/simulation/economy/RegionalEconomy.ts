import {
  NpcId,
  OvernightPassPayload,
  RegionId,
  SeededRNG,
  SettlementId,
  formatMinuteOfDay,
} from '@/core';
import {
  ITEM_BY_KEY,
  ItemQuality,
  OCCUPATION_ECONOMIC_PROFILES,
  SETTLEMENT_ECONOMY_PROFILES,
} from '@/data/definitions/items';
import { OccupationId } from '@/data/definitions/occupations';
import {
  MarketSystem,
  SHOP_HOURS_SCHEDULE,
  isShopOpenAtMinute,
} from '@/simulation/economy/MarketSystem';
import { PopulationWorldState } from '@/simulation/population/types';
import { MacroWorld, SettlementNode } from '@/world/types';

export type BusinessKind =
  | 'general_store'
  | 'smithy'
  | 'tavern'
  | 'bakery'
  | 'apothecary'
  | 'arcane_shop'
  | 'workshop'
  | 'farmstead'
  | 'trading_house';

export interface BusinessEntity {
  readonly id: string;
  readonly name: string;
  readonly settlementId: SettlementId;
  readonly settlementName: string;
  readonly kind: BusinessKind;
  ownerKind: 'npc' | 'player';
  ownerNpcId?: NpcId;
  ownerName: string;
  readonly employeeNpcIds: NpcId[];
  capitalGold: number;
  stockValueGold: number;
  dailyRevenueGold: number;
  dailyExpenseGold: number;
  dailyTaxPaidGold: number;
  dailyNetProfitGold: number;
  cumulativeProfitGold: number;
  readonly foundedDay: number;
}

export interface BankVaultSlot {
  readonly itemKey: string;
  readonly quality: ItemQuality;
  quantity: number;
}

export interface BankAccountState {
  goldBalance: number;
  interestEarnedTotal: number;
  lastInterestDay: number;
  readonly vaultCapacity: number;
  readonly vaultSlots: BankVaultSlot[];
}

export interface BankOperationResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly goldDelta: number;
  readonly newBankBalance: number;
}

export interface SettlementTreasury {
  readonly settlementId: SettlementId;
  readonly settlementName: string;
  readonly regionId: RegionId;
  treasuryGold: number;
  dailyTaxIncomeGold: number;
  dailyUpkeepGold: number;
  readonly taxRate: number;
  wealthIndex: number; // 0..100
  shortageIndex: number; // 0..100
  priceIndex: number;
  activeBusinessCount: number;
  totalEmployedCount: number;
}

export interface RegionalEconomySummary {
  readonly regionId: RegionId;
  readonly regionName: string;
  readonly settlementCount: number;
  readonly totalTreasuryGold: number;
  readonly totalBusinesses: number;
  readonly averageWealthIndex: number;
  readonly averageShortageIndex: number;
  readonly averagePriceIndex: number;
}

export interface OvernightRegionalReport {
  readonly totalTaxesCollectedGold: number;
  readonly totalBusinessProfitGold: number;
  readonly playerBusinessDividendGold: number;
  readonly bankInterestCreditedGold: number;
  readonly averageWorldWealthIndex: number;
}

const MAX_TREASURY_GOLD = 500_000;
const MIN_TREASURY_GOLD = 120;
const MAX_BUSINESS_CAPITAL = 250_000;
const MIN_BUSINESS_CAPITAL = 60;
const WEEKLY_BANK_INTEREST_RATE = 0.0025; // ~0.25% per 7-day week (~4% annual)
const DEFAULT_VAULT_CAPACITY = 24;

const OWNER_OCCUPATION_TO_BUSINESS: ReadonlyArray<{
  readonly occupation: OccupationId;
  readonly kind: BusinessKind;
  readonly titleSuffix: string;
  readonly employeePool: readonly OccupationId[];
}> = [
  {
    occupation: 'Grocer',
    kind: 'general_store',
    titleSuffix: 'Provisions & Market',
    employeePool: ['Courier', 'Farmer', 'Tailor', 'Cobbler'],
  },
  {
    occupation: 'Blacksmith',
    kind: 'smithy',
    titleSuffix: 'Anvil & Forge',
    employeePool: ['Armorsmith', 'Miner', 'CharcoalBurner'],
  },
  {
    occupation: 'Innkeeper',
    kind: 'tavern',
    titleSuffix: 'Hearth Inn & Tavern',
    employeePool: ['Bartender', 'Brewer', 'Baker'],
  },
  {
    occupation: 'Baker',
    kind: 'bakery',
    titleSuffix: 'Dawn Oven Bakery',
    employeePool: ['Miller', 'Farmer'],
  },
  {
    occupation: 'Apothecary',
    kind: 'apothecary',
    titleSuffix: 'Herbs & Remedies',
    employeePool: ['Herbalist', 'Healer'],
  },
  {
    occupation: 'Alchemist',
    kind: 'arcane_shop',
    titleSuffix: 'Alchemical Emporium',
    employeePool: ['Enchanter', 'Scribe', 'TowerMage'],
  },
  {
    occupation: 'Carpenter',
    kind: 'workshop',
    titleSuffix: 'Timber & Joinery',
    employeePool: ['Lumberjack', 'Stonemason'],
  },
];

function clampFinite(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

/**
 * Manages NPC & Player Businesses, Banker Deposits & Safe Vaults,
 * Settlement Treasuries, Tax Collection, and Regional Wealth/Shortage Indices.
 */
export class RegionalEconomy {
  readonly world: MacroWorld;
  readonly marketSystem: MarketSystem;
  private readonly population: PopulationWorldState;

  private readonly businesses = new Map<string, BusinessEntity>();
  private readonly businessesBySettlement = new Map<SettlementId, BusinessEntity[]>();
  private readonly treasuries = new Map<SettlementId, SettlementTreasury>();
  private readonly bankAccount: BankAccountState = {
    goldBalance: 0,
    interestEarnedTotal: 0,
    lastInterestDay: 0,
    vaultCapacity: DEFAULT_VAULT_CAPACITY,
    vaultSlots: [],
  };

  private nextBusinessSeq = 1;
  private lastOvernightReport: OvernightRegionalReport | null = null;

  constructor(params: {
    readonly world: MacroWorld;
    readonly population: PopulationWorldState;
    readonly marketSystem: MarketSystem;
  }) {
    this.world = params.world;
    this.population = params.population;
    this.marketSystem = params.marketSystem;

    const rng = new SeededRNG(`${params.world.seed}::regional-economy-init`);
    this.initializeTreasuriesAndBusinesses(rng);
  }

  getTreasury(settlementId: SettlementId): SettlementTreasury | undefined {
    return this.treasuries.get(settlementId);
  }

  getAllTreasuries(): readonly SettlementTreasury[] {
    return Array.from(this.treasuries.values());
  }

  getSettlementBusinesses(settlementId: SettlementId): readonly BusinessEntity[] {
    return this.businessesBySettlement.get(settlementId) ?? [];
  }

  getAllBusinesses(): readonly BusinessEntity[] {
    return Array.from(this.businesses.values());
  }

  getBusinessById(businessId: string): BusinessEntity | undefined {
    return this.businesses.get(businessId);
  }

  getBusinessesOwnedByNpc(npcId: NpcId): readonly BusinessEntity[] {
    return Array.from(this.businesses.values()).filter(
      (b) => b.ownerKind === 'npc' && b.ownerNpcId === npcId
    );
  }

  creditSettlementTreasury(settlementId: SettlementId, amountGold: number): void {
    const treasury = this.treasuries.get(settlementId);
    if (treasury === undefined || !Number.isFinite(amountGold) || amountGold <= 0) {
      return;
    }
    treasury.treasuryGold = Math.round(
      clampFinite(
        treasury.treasuryGold + amountGold,
        MIN_TREASURY_GOLD,
        MAX_TREASURY_GOLD,
        treasury.treasuryGold
      )
    );
  }

  /**
   * Transfers NPC-owned businesses to an heir (or promotes a living local employee/resident)
   * and removes the deceased NPC from all employee rosters so zero orphan NpcIds exist.
   */
  handleNpcDeathAndBusinessInheritance(params: {
    readonly deceasedNpcId: NpcId;
    readonly heirNpc?: { readonly id: NpcId; readonly fullName: string } | null;
    readonly playerIsHeir?: boolean;
  }): readonly string[] {
    const { deceasedNpcId, heirNpc, playerIsHeir } = params;
    const transferredIds: string[] = [];

    for (const [bizId, biz] of Array.from(this.businesses.entries())) {
      const empIdx = biz.employeeNpcIds.indexOf(deceasedNpcId);
      if (empIdx >= 0) {
        biz.employeeNpcIds.splice(empIdx, 1);
      }

      if (biz.ownerKind === 'npc' && biz.ownerNpcId === deceasedNpcId) {
        if (playerIsHeir === true) {
          biz.ownerKind = 'player';
          delete biz.ownerNpcId;
          biz.ownerName = 'Player Heir';
          transferredIds.push(bizId);
          continue;
        }

        if (heirNpc !== undefined && heirNpc !== null && heirNpc.id !== deceasedNpcId) {
          const heirEmpIdx = biz.employeeNpcIds.indexOf(heirNpc.id);
          if (heirEmpIdx >= 0) {
            biz.employeeNpcIds.splice(heirEmpIdx, 1);
          }
          biz.ownerNpcId = heirNpc.id;
          biz.ownerName = heirNpc.fullName;
          transferredIds.push(bizId);
          continue;
        }

        // Fallback 1: promote senior living employee
        const promotedId = biz.employeeNpcIds.find((id) => this.population.npcById.has(id));
        if (promotedId !== undefined) {
          const promoted = this.population.npcById.get(promotedId)!;
          const pIdx = biz.employeeNpcIds.indexOf(promotedId);
          if (pIdx >= 0) biz.employeeNpcIds.splice(pIdx, 1);
          biz.ownerNpcId = promoted.id;
          biz.ownerName = promoted.fullName;
          continue;
        }

        // Fallback 2: assign an adult local resident so town shop remains active without dead owner
        const roster = this.population.rosterBySettlement.get(biz.settlementId);
        const successorId = roster?.npcIds.find((id) => {
          if (id === deceasedNpcId) return false;
          const candidate = this.population.npcById.get(id);
          return (
            candidate !== undefined &&
            candidate.lifeStage !== 'Infant' &&
            candidate.lifeStage !== 'Child'
          );
        });
        if (successorId !== undefined) {
          const successor = this.population.npcById.get(successorId)!;
          biz.ownerNpcId = successor.id;
          biz.ownerName = successor.fullName;
        } else {
          // Dissolve business cleanly if settlement has zero adult successors
          this.businesses.delete(bizId);
          const sList = this.businessesBySettlement.get(biz.settlementId);
          if (sList !== undefined) {
            const idx = sList.findIndex((item) => item.id === bizId);
            if (idx >= 0) sList.splice(idx, 1);
          }
        }
      }
    }

    return transferredIds;
  }

  getPlayerBusinesses(): readonly BusinessEntity[] {
    return Array.from(this.businesses.values()).filter((b) => b.ownerKind === 'player');
  }

  getBankAccount(): BankAccountState {
    return this.bankAccount;
  }

  getLastOvernightReport(): OvernightRegionalReport | null {
    return this.lastOvernightReport;
  }

  hasBankerInSettlement(settlementId: SettlementId): boolean {
    const market = this.marketSystem.getMarket(settlementId);
    if (market?.availableShops.has('bank')) return true;
    const roster = this.population.rosterBySettlement.get(settlementId);
    return (roster?.occupationCounts.Banker ?? 0) > 0;
  }

  getSettlementBankerName(settlementId: SettlementId): string | null {
    const roster = this.population.rosterBySettlement.get(settlementId);
    if (roster === undefined) return null;
    for (const npcId of roster.npcIds) {
      const npc = this.population.npcById.get(npcId);
      if (npc?.occupationId === 'Banker') {
        return npc.fullName;
      }
    }
    return this.hasBankerInSettlement(settlementId) ? 'Guild Vault Clerk' : null;
  }

  /**
   * Deposits gold into the Realm Bank via a settlement's Banker (enforces bank hours 09:00-16:00 when requested).
   */
  depositGold(params: {
    readonly settlementId: SettlementId;
    readonly amountGold: number;
    readonly minuteOfDay: number;
    readonly enforceBankHours?: boolean;
  }): BankOperationResult {
    const amount = Math.floor(params.amountGold);
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        ok: false,
        reason: 'Deposit amount must be positive.',
        goldDelta: 0,
        newBankBalance: this.bankAccount.goldBalance,
      };
    }
    if (!this.hasBankerInSettlement(params.settlementId)) {
      return {
        ok: false,
        reason: 'No Banker branch in this settlement. Visit a Trade Town, Port City, Mage Enclave, or Royal Capital.',
        goldDelta: 0,
        newBankBalance: this.bankAccount.goldBalance,
      };
    }
    if (params.enforceBankHours !== false && !isShopOpenAtMinute('bank', params.minuteOfDay)) {
      const spec = SHOP_HOURS_SCHEDULE.bank;
      return {
        ok: false,
        reason: `${spec.displayName} is closed at ${formatMinuteOfDay(params.minuteOfDay)} (Open ${spec.hoursLabel}).`,
        goldDelta: 0,
        newBankBalance: this.bankAccount.goldBalance,
      };
    }

    this.bankAccount.goldBalance = Math.min(10_000_000, this.bankAccount.goldBalance + amount);
    return {
      ok: true,
      goldDelta: -amount,
      newBankBalance: this.bankAccount.goldBalance,
    };
  }

  /**
   * Withdraws gold from the Realm Bank via a settlement's Banker.
   */
  withdrawGold(params: {
    readonly settlementId: SettlementId;
    readonly amountGold: number;
    readonly minuteOfDay: number;
    readonly enforceBankHours?: boolean;
  }): BankOperationResult {
    const amount = Math.floor(params.amountGold);
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        ok: false,
        reason: 'Withdrawal amount must be positive.',
        goldDelta: 0,
        newBankBalance: this.bankAccount.goldBalance,
      };
    }
    if (!this.hasBankerInSettlement(params.settlementId)) {
      return {
        ok: false,
        reason: 'No Banker branch in this settlement.',
        goldDelta: 0,
        newBankBalance: this.bankAccount.goldBalance,
      };
    }
    if (params.enforceBankHours !== false && !isShopOpenAtMinute('bank', params.minuteOfDay)) {
      const spec = SHOP_HOURS_SCHEDULE.bank;
      return {
        ok: false,
        reason: `${spec.displayName} is closed at ${formatMinuteOfDay(params.minuteOfDay)} (Open ${spec.hoursLabel}).`,
        goldDelta: 0,
        newBankBalance: this.bankAccount.goldBalance,
      };
    }
    if (this.bankAccount.goldBalance < amount) {
      return {
        ok: false,
        reason: `Insufficient vault funds (${this.bankAccount.goldBalance}g available).`,
        goldDelta: 0,
        newBankBalance: this.bankAccount.goldBalance,
      };
    }

    this.bankAccount.goldBalance -= amount;
    return {
      ok: true,
      goldDelta: amount,
      newBankBalance: this.bankAccount.goldBalance,
    };
  }

  /**
   * Places items into the Safe Deposit Vault (protected from spoilage & loss).
   */
  depositItemToVault(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
    readonly minuteOfDay: number;
    readonly enforceBankHours?: boolean;
  }): { readonly ok: boolean; readonly reason?: string } {
    const qty = Math.floor(params.quantity);
    if (!ITEM_BY_KEY.has(params.itemKey) || qty <= 0) {
      return { ok: false, reason: 'Invalid item or quantity.' };
    }
    if (!this.hasBankerInSettlement(params.settlementId)) {
      return { ok: false, reason: 'Safe Deposit Vault requires a settlement with a Banker.' };
    }
    if (params.enforceBankHours !== false && !isShopOpenAtMinute('bank', params.minuteOfDay)) {
      return {
        ok: false,
        reason: `Realm Bank Vault is closed (Open ${SHOP_HOURS_SCHEDULE.bank.hoursLabel}).`,
      };
    }

    const existing = this.bankAccount.vaultSlots.find(
      (s) => s.itemKey === params.itemKey && s.quality === params.quality
    );
    if (existing !== undefined) {
      existing.quantity += qty;
      return { ok: true };
    }

    if (this.bankAccount.vaultSlots.length >= this.bankAccount.vaultCapacity) {
      return { ok: false, reason: 'Safe Deposit Vault is full.' };
    }

    this.bankAccount.vaultSlots.push({
      itemKey: params.itemKey,
      quality: params.quality,
      quantity: qty,
    });
    return { ok: true };
  }

  /**
   * Retrieves stored items from the Safe Deposit Vault.
   */
  withdrawItemFromVault(params: {
    readonly settlementId: SettlementId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
    readonly minuteOfDay: number;
    readonly enforceBankHours?: boolean;
  }): { readonly ok: boolean; readonly reason?: string } {
    const qty = Math.floor(params.quantity);
    if (qty <= 0) return { ok: false, reason: 'Invalid quantity.' };
    if (!this.hasBankerInSettlement(params.settlementId)) {
      return { ok: false, reason: 'Safe Deposit Vault requires a settlement with a Banker.' };
    }
    if (params.enforceBankHours !== false && !isShopOpenAtMinute('bank', params.minuteOfDay)) {
      return {
        ok: false,
        reason: `Realm Bank Vault is closed (Open ${SHOP_HOURS_SCHEDULE.bank.hoursLabel}).`,
      };
    }

    const idx = this.bankAccount.vaultSlots.findIndex(
      (s) => s.itemKey === params.itemKey && s.quality === params.quality
    );
    if (idx === -1) {
      return { ok: false, reason: 'Item not found in Safe Deposit Vault.' };
    }
    const slot = this.bankAccount.vaultSlots[idx]!;
    if (slot.quantity < qty) {
      return { ok: false, reason: `Only ${slot.quantity} stored in vault.` };
    }

    slot.quantity -= qty;
    if (slot.quantity <= 0) {
      this.bankAccount.vaultSlots.splice(idx, 1);
    }
    return { ok: true };
  }

  /**
   * Founds a new Player-owned business inside a settlement, assigning available local workers.
   */
  foundPlayerBusiness(params: {
    readonly settlementId: SettlementId;
    readonly name: string;
    readonly kind: BusinessKind;
    readonly initialCapitalGold: number;
    readonly foundedDay: number;
  }): BusinessEntity | null {
    const settlement = this.world.settlementById.get(params.settlementId);
    if (settlement === undefined || params.initialCapitalGold < 100) {
      return null;
    }

    const roster = this.population.rosterBySettlement.get(params.settlementId);
    const employees: NpcId[] = [];
    if (roster !== undefined) {
      // Pick up to 2 local adult artisans/workers as initial staff
      for (const npcId of roster.npcIds) {
        const npc = this.population.npcById.get(npcId);
        if (npc === undefined || npc.lifeStage === 'Infant' || npc.lifeStage === 'Child') {
          continue;
        }
        employees.push(npc.id);
        if (employees.length >= 2) break;
      }
    }

    const entity: BusinessEntity = {
      id: `biz:player:${this.nextBusinessSeq}`,
      name: params.name.trim() || `${settlement.name} Venture`,
      settlementId: settlement.id,
      settlementName: settlement.name,
      kind: params.kind,
      ownerKind: 'player',
      ownerName: 'Player Founder',
      employeeNpcIds: employees,
      capitalGold: Math.round(params.initialCapitalGold),
      stockValueGold: Math.round(params.initialCapitalGold * 0.45),
      dailyRevenueGold: 0,
      dailyExpenseGold: 0,
      dailyTaxPaidGold: 0,
      dailyNetProfitGold: 0,
      cumulativeProfitGold: 0,
      foundedDay: params.foundedDay,
    };
    this.nextBusinessSeq += 1;

    this.businesses.set(entity.id, entity);
    const list = this.businessesBySettlement.get(settlement.id) ?? [];
    list.push(entity);
    this.businessesBySettlement.set(settlement.id, list);

    const treasury = this.treasuries.get(settlement.id);
    if (treasury !== undefined) {
      treasury.activeBusinessCount = list.length;
    }

    return entity;
  }

  /**
   * Restores bank balance, vault slots, and player-founded businesses from a save delta.
   */
  restorePlayerEconomyState(params: {
    readonly bankGoldBalance: number;
    readonly interestEarnedTotal: number;
    readonly lastInterestDay: number;
    readonly vaultSlots: readonly BankVaultSlot[];
    readonly playerBusinesses: readonly {
      readonly id: string;
      readonly name: string;
      readonly settlementId: SettlementId;
      readonly kind: BusinessKind;
      readonly capitalGold: number;
      readonly cumulativeProfitGold: number;
      readonly foundedDay: number;
    }[];
  }): void {
    this.bankAccount.goldBalance = Math.max(0, Math.round(params.bankGoldBalance));
    this.bankAccount.interestEarnedTotal = Math.max(0, Math.round(params.interestEarnedTotal));
    this.bankAccount.lastInterestDay = Math.max(0, Math.round(params.lastInterestDay));
    this.bankAccount.vaultSlots.length = 0;
    for (const slot of params.vaultSlots) {
      if (ITEM_BY_KEY.has(slot.itemKey) && slot.quantity > 0) {
        this.bankAccount.vaultSlots.push({ ...slot });
      }
    }

    // Remove previous player businesses before restoring saved ones
    for (const [id, biz] of Array.from(this.businesses.entries())) {
      if (biz.ownerKind === 'player') {
        this.businesses.delete(id);
        const list = this.businessesBySettlement.get(biz.settlementId);
        if (list !== undefined) {
          const idx = list.findIndex((b) => b.id === id);
          if (idx >= 0) list.splice(idx, 1);
        }
      }
    }

    for (const saved of params.playerBusinesses) {
      const created = this.foundPlayerBusiness({
        settlementId: saved.settlementId,
        name: saved.name,
        kind: saved.kind,
        initialCapitalGold: Math.max(100, saved.capitalGold),
        foundedDay: saved.foundedDay,
      });
      if (created !== null) {
        created.cumulativeProfitGold = saved.cumulativeProfitGold;
      }
    }
  }

  /**
   * Executes Overnight Business P&L, City Treasury Taxation, Weekly Bank Interest,
   * and Wealth/Shortage Index updates across all settlements and regions.
   */
  runOvernightRegionalPass(
    transition: OvernightPassPayload,
    rng: SeededRNG
  ): OvernightRegionalReport {
    let totalTaxesCollectedGold = 0;
    let totalBusinessProfitGold = 0;
    let playerBusinessDividendGold = 0;
    let wealthSum = 0;

    // 1. Weekly Bank Interest (every 7 days)
    let bankInterestCreditedGold = 0;
    if (
      this.bankAccount.goldBalance >= 200 &&
      transition.totalDaysElapsed - this.bankAccount.lastInterestDay >= 7
    ) {
      bankInterestCreditedGold = Math.min(
        5000,
        Math.max(1, Math.round(this.bankAccount.goldBalance * WEEKLY_BANK_INTEREST_RATE))
      );
      this.bankAccount.goldBalance += bankInterestCreditedGold;
      this.bankAccount.interestEarnedTotal += bankInterestCreditedGold;
      this.bankAccount.lastInterestDay = transition.totalDaysElapsed;
    }

    // 2. Settlement Businesses P&L & City Treasury Settlement
    for (const settlement of this.world.settlements) {
      const market = this.marketSystem.getMarket(settlement.id);
      const treasury = this.treasuries.get(settlement.id);
      const roster = this.population.rosterBySettlement.get(settlement.id);
      if (market === undefined || treasury === undefined) continue;

      const bizList = this.businessesBySettlement.get(settlement.id) ?? [];
      let settlementBizTax = 0;
      let totalEmployed = 0;
      let profitableCount = 0;

      const demandHealth = clampFinite(1 - market.shortageIndex / 140, 0.45, 1.15, 0.9);
      const turnoverShareBase = Math.max(
        60,
        market.totalDailyTurnoverGold / Math.max(1, bizList.length + 1)
      );

      for (const biz of bizList) {
        totalEmployed += biz.employeeNpcIds.length + 1;

        let wageBill = 0;
        for (const empId of biz.employeeNpcIds) {
          const emp = this.population.npcById.get(empId);
          const dailyWage =
            emp !== undefined ? OCCUPATION_ECONOMIC_PROFILES[emp.occupationId].dailyWageGold : 16;
          wageBill += dailyWage;
        }
        const ownerDraw = 16;
        const staffFactor = 1 + biz.employeeNpcIds.length * 0.38;
        const capitalFactor = clampFinite(Math.sqrt(biz.capitalGold / 350), 0.65, 1.85, 1.0);
        const variance = 0.9 + rng.nextFloat() * 0.22;

        const revenue = Math.round(
          clampFinite(
            (turnoverShareBase * 0.42 + (wageBill + ownerDraw) * 1.42) *
              staffFactor *
              0.55 *
              capitalFactor *
              demandHealth *
              variance,
            25,
            8500,
            120
          )
        );
        const supplyCost = Math.round(revenue * 0.34);
        const totalExpenses = wageBill + supplyCost + ownerDraw;
        const preTaxProfit = revenue - totalExpenses;
        const bizTax = preTaxProfit > 0 ? Math.round(preTaxProfit * market.taxRate) : 0;
        const netProfit = preTaxProfit - bizTax;

        biz.dailyRevenueGold = revenue;
        biz.dailyExpenseGold = totalExpenses;
        biz.dailyTaxPaidGold = bizTax;
        biz.dailyNetProfitGold = netProfit;
        biz.cumulativeProfitGold += netProfit;
        biz.stockValueGold = Math.round(
          clampFinite(biz.capitalGold * 0.4 + revenue * 0.8, 30, 120_000, 150)
        );

        if (biz.ownerKind === 'player' && netProfit > 0) {
          // Player takes 40% dividend daily and retains 60% in business capital
          const dividend = Math.round(netProfit * 0.4);
          const retained = netProfit - dividend;
          playerBusinessDividendGold += dividend;
          biz.capitalGold = Math.round(
            clampFinite(biz.capitalGold + retained, MIN_BUSINESS_CAPITAL, MAX_BUSINESS_CAPITAL, 300)
          );
        } else {
          biz.capitalGold = Math.round(
            clampFinite(biz.capitalGold + netProfit, MIN_BUSINESS_CAPITAL, MAX_BUSINESS_CAPITAL, 300)
          );
        }

        // Civic guild credit stabilizes NPC businesses if capital hits minimum floor
        if (biz.ownerKind === 'npc' && biz.capitalGold <= MIN_BUSINESS_CAPITAL + 10 && treasury.treasuryGold > 400) {
          biz.capitalGold += 120;
          treasury.treasuryGold -= 120;
        }

        if (netProfit >= 0) profitableCount += 1;
        settlementBizTax += bizTax;
        totalBusinessProfitGold += netProfit;
      }

      // City Treasury collects market sales tax + caravan tariffs + business income taxes
      const marketTax = Math.max(0, Math.round(market.totalDailyTaxCollectedGold));
      const totalDayTax = marketTax + settlementBizTax;

      const guardCount =
        (roster?.occupationCounts.TownGuard ?? 0) +
        (roster?.occupationCounts.Knight ?? 0) +
        (roster?.occupationCounts.RoadPatrol ?? 0);
      const civicUpkeep = Math.round(
        28 + guardCount * 8 + (roster?.npcIds.length ?? 20) * 0.9
      );

      treasury.dailyTaxIncomeGold = totalDayTax;
      treasury.dailyUpkeepGold = civicUpkeep;
      treasury.treasuryGold = Math.round(
        clampFinite(
          treasury.treasuryGold + totalDayTax - civicUpkeep,
          MIN_TREASURY_GOLD,
          MAX_TREASURY_GOLD,
          1000
        )
      );
      treasury.activeBusinessCount = bizList.length;
      treasury.totalEmployedCount = totalEmployed;
      treasury.shortageIndex = market.shortageIndex;
      treasury.priceIndex = market.priceIndex;

      // Compute Settlement Wealth Index (0..100)
      const treasuryScore = clampFinite(Math.log10(treasury.treasuryGold + 10) * 20, 10, 95, 50);
      const profitRatioScore =
        bizList.length > 0 ? (profitableCount / bizList.length) * 100 : 50;
      const stabilityPenalty = market.shortageIndex * 0.45;
      treasury.wealthIndex = Math.round(
        clampFinite(
          treasuryScore * 0.55 + profitRatioScore * 0.45 - stabilityPenalty,
          8,
          100,
          50
        )
      );

      totalTaxesCollectedGold += totalDayTax;
      wealthSum += treasury.wealthIndex;
    }

    // Reset daily market accumulators now that taxes have been collected into treasuries
    this.marketSystem.resetDailySettlementTurnover();

    const averageWorldWealthIndex =
      this.treasuries.size > 0 ? Number((wealthSum / this.treasuries.size).toFixed(1)) : 50;

    const report: OvernightRegionalReport = {
      totalTaxesCollectedGold,
      totalBusinessProfitGold,
      playerBusinessDividendGold,
      bankInterestCreditedGold,
      averageWorldWealthIndex,
    };
    this.lastOvernightReport = report;
    return report;
  }

  /**
   * Computes aggregated economic health indices for all 7 regions on the continent.
   */
  getRegionalSummaries(): readonly RegionalEconomySummary[] {
    const grouped = new Map<
      RegionId,
      {
        count: number;
        treasurySum: number;
        bizSum: number;
        wealthSum: number;
        shortageSum: number;
        priceSum: number;
      }
    >();

    for (const treasury of this.treasuries.values()) {
      let bucket = grouped.get(treasury.regionId);
      if (bucket === undefined) {
        bucket = {
          count: 0,
          treasurySum: 0,
          bizSum: 0,
          wealthSum: 0,
          shortageSum: 0,
          priceSum: 0,
        };
        grouped.set(treasury.regionId, bucket);
      }
      bucket.count += 1;
      bucket.treasurySum += treasury.treasuryGold;
      bucket.bizSum += treasury.activeBusinessCount;
      bucket.wealthSum += treasury.wealthIndex;
      bucket.shortageSum += treasury.shortageIndex;
      bucket.priceSum += treasury.priceIndex;
    }

    return this.world.regions.map((region) => {
      const b = grouped.get(region.id);
      if (b === undefined || b.count === 0) {
        return {
          regionId: region.id,
          regionName: region.name,
          settlementCount: 0,
          totalTreasuryGold: 0,
          totalBusinesses: 0,
          averageWealthIndex: 50,
          averageShortageIndex: 0,
          averagePriceIndex: 100,
        };
      }
      return {
        regionId: region.id,
        regionName: region.name,
        settlementCount: b.count,
        totalTreasuryGold: Math.round(b.treasurySum),
        totalBusinesses: b.bizSum,
        averageWealthIndex: Math.round(b.wealthSum / b.count),
        averageShortageIndex: Math.round(b.shortageSum / b.count),
        averagePriceIndex: Number((b.priceSum / b.count).toFixed(1)),
      };
    });
  }

  private initializeTreasuriesAndBusinesses(rng: SeededRNG): void {
    for (const settlement of this.world.settlements) {
      const profile = SETTLEMENT_ECONOMY_PROFILES[settlement.type];
      const market = this.marketSystem.getMarket(settlement.id);
      const roster = this.population.rosterBySettlement.get(settlement.id);

      const bizList: BusinessEntity[] = [];
      const claimedNpcs = new Set<NpcId>();

      if (roster !== undefined) {
        const residents = roster.npcIds
          .map((id) => this.population.npcById.get(id))
          .filter((n): n is NonNullable<typeof n> => n !== undefined && n.lifeStage !== 'Infant' && n.lifeStage !== 'Child');

        for (const spec of OWNER_OCCUPATION_TO_BUSINESS) {
          const owner = residents.find(
            (n) => n.occupationId === spec.occupation && !claimedNpcs.has(n.id)
          );
          if (owner === undefined) continue;
          claimedNpcs.add(owner.id);

          const employees: NpcId[] = [];
          for (const empOcc of spec.employeePool) {
            const candidate = residents.find(
              (n) => n.occupationId === empOcc && !claimedNpcs.has(n.id)
            );
            if (candidate !== undefined) {
              claimedNpcs.add(candidate.id);
              employees.push(candidate.id);
              if (employees.length >= 2) break;
            }
          }

          const startCap = Math.round(
            rng.nextInt(320, 760) * profile.tradeVolumeScale
          );
          const biz: BusinessEntity = {
            id: `biz:${settlement.id}:${this.nextBusinessSeq}`,
            name: `${owner.familyName} ${spec.titleSuffix}`,
            settlementId: settlement.id,
            settlementName: settlement.name,
            kind: spec.kind,
            ownerKind: 'npc',
            ownerNpcId: owner.id,
            ownerName: owner.fullName,
            employeeNpcIds: employees,
            capitalGold: startCap,
            stockValueGold: Math.round(startCap * 0.45),
            dailyRevenueGold: Math.round(startCap * 0.16),
            dailyExpenseGold: Math.round(startCap * 0.12),
            dailyTaxPaidGold: Math.round(startCap * 0.01),
            dailyNetProfitGold: Math.round(startCap * 0.03),
            cumulativeProfitGold: 0,
            foundedDay: 0,
          };
          this.nextBusinessSeq += 1;
          this.businesses.set(biz.id, biz);
          bizList.push(biz);
        }
      }

      this.businessesBySettlement.set(settlement.id, bizList);

      const initialTreasury = Math.round(
        rng.nextInt(1400, 3400) * profile.tradeVolumeScale
      );
      const treasury: SettlementTreasury = {
        settlementId: settlement.id,
        settlementName: settlement.name,
        regionId: settlement.regionId,
        treasuryGold: initialTreasury,
        dailyTaxIncomeGold: 0,
        dailyUpkeepGold: 0,
        taxRate: profile.baseTaxRate,
        wealthIndex: this.computeInitialWealth(settlement, initialTreasury, market?.shortageIndex ?? 0),
        shortageIndex: market?.shortageIndex ?? 0,
        priceIndex: market?.priceIndex ?? 100,
        activeBusinessCount: bizList.length,
        totalEmployedCount: bizList.reduce((acc, b) => acc + b.employeeNpcIds.length + 1, 0),
      };
      this.treasuries.set(settlement.id, treasury);
    }
  }

  private computeInitialWealth(
    settlement: SettlementNode,
    treasuryGold: number,
    shortageIndex: number
  ): number {
    const typeBonus =
      settlement.type === 'RoyalCapital'
        ? 18
        : settlement.type === 'PortCity'
          ? 14
          : settlement.type === 'TradeTown' || settlement.type === 'MageEnclave'
            ? 10
            : 4;
    const base = Math.log10(treasuryGold + 10) * 18 + typeBonus - shortageIndex * 0.3;
    return Math.round(clampFinite(base, 20, 95, 55));
  }
}
