import {
  DungeonId,
  NpcId,
  OvernightPassPayload,
  SeededRNG,
  SettlementId,
} from '@/core';
import {
  ITEM_BY_KEY,
  ITEM_DEFINITIONS,
  ItemQuality,
} from '@/data/definitions/items';
import { MarketSystem } from '@/simulation/economy/MarketSystem';
import {
  HierarchicalPathfinder,
  InterSettlementRouteResult,
  samplePositionAlongWaypoints,
} from '@/simulation/navigation/HierarchicalPathfinder';
import { PopulationWorldState } from '@/simulation/population/types';
import {
  DungeonRank,
  MacroWorld,
  RoadConnection,
  TileCoord,
} from '@/world/types';

export type CaravanStatus = 'idle' | 'loading' | 'in_transit' | 'delayed_hazard' | 'arrived';

export type CaravanDisruptionKind =
  | 'bandit_ambush'
  | 'dungeon_monster_raid'
  | 'sea_squall'
  | 'patrol_escorted';

export interface CaravanCargoLot {
  readonly itemKey: string;
  readonly itemName: string;
  readonly quality: ItemQuality;
  quantity: number;
  readonly buyUnitPrice: number;
  readonly expectedSellUnitPrice: number;
}

export interface ArbitrageOpportunity {
  readonly originSettlementId: SettlementId;
  readonly destinationSettlementId: SettlementId;
  readonly routeKind: 'land_road' | 'sea_route';
  readonly distanceTiles: number;
  readonly itemKey: string;
  readonly buyUnitPrice: number;
  readonly expectedSellUnitPrice: number;
  readonly recommendedQty: number;
  readonly estimatedNetProfitGold: number;
  readonly destinationShortageSeverity: number;
  readonly score: number;
}

export interface CaravanDisruptionEvent {
  readonly id: string;
  readonly dayNumber: number;
  readonly caravanId: string;
  readonly merchantName: string;
  readonly kind: CaravanDisruptionKind;
  readonly originSettlementId: SettlementId;
  readonly destinationSettlementId: SettlementId;
  readonly position: TileCoord;
  readonly nearestDungeonId?: DungeonId;
  readonly nearestDungeonRank?: DungeonRank;
  readonly cargoLostUnits: number;
  readonly delayMinutes: number;
  readonly summary: string;
}

export interface CompletedCaravanTrade {
  readonly id: string;
  readonly dayNumber: number;
  readonly caravanId: string;
  readonly merchantName: string;
  readonly originName: string;
  readonly destinationName: string;
  readonly routeKind: 'land_road' | 'sea_route';
  readonly itemsDelivered: number;
  readonly primaryItemName: string;
  readonly revenueGold: number;
  readonly profitGold: number;
  readonly tariffGold: number;
}

export interface CaravanInstance {
  readonly caravanId: string;
  merchantNpcId: NpcId;
  merchantName: string;
  readonly homeSettlementId: SettlementId;
  readonly seaCapable: boolean;
  currentSettlementId: SettlementId;
  originSettlementId: SettlementId;
  originName: string;
  destinationSettlementId: SettlementId;
  destinationName: string;
  routeKind: 'land_road' | 'sea_route';
  settlementPath: readonly SettlementId[];
  waypoints: readonly TileCoord[];
  totalDistanceTiles: number;
  progress01: number;
  tilesPerGameMinute: number;
  position: { x: number; y: number };
  status: CaravanStatus;
  cargo: CaravanCargoLot[];
  capitalGold: number;
  cumulativeProfitGold: number;
  completedTrips: number;
  disruptionsSurvived: number;
  hazardCheckedOnLeg: boolean;
  delayMinutesRemaining: number;
  lastEventSummary: string;
}

export interface OvernightCaravanReport {
  readonly activeCaravans: number;
  readonly deliveriesCompleted: number;
  readonly unitsDelivered: number;
  readonly disruptionsTriggered: number;
  readonly totalTradeProfitGold: number;
  readonly totalTariffsPaidGold: number;
}

export type DisruptionHookListener = (event: CaravanDisruptionEvent) => void;

const DUNGEON_RANK_RISK: Readonly<Record<DungeonRank, number>> = {
  F: 0.02,
  E: 0.03,
  D: 0.05,
  C: 0.07,
  B: 0.09,
  A: 0.12,
  S: 0.15,
};

const MAX_CARAVAN_CAPACITY_UNITS = 42;
const CARAVAN_SPEED_TILES_PER_GAME_MINUTE = 0.88;
const MAX_TRADE_HISTORY = 40;
const MAX_DISRUPTION_HISTORY = 30;
const MAX_CARAVAN_CAPITAL = 50_000;
const MIN_CARAVAN_CAPITAL = 250;

/**
 * Inter-city Trade Route & Caravan System.
 * Connects real CaravanMerchant NPCs to SettlementMarkets via HierarchicalPathfinder's
 * land roads and sea lanes, executing profit-seeking arbitrage and responding to shortages
 * while emitting deterministic bandit/dungeon hazard hooks for Phase 8-9.
 */
export class TradeRouteSystem {
  readonly world: MacroWorld;
  readonly marketSystem: MarketSystem;
  readonly pathfinder: HierarchicalPathfinder;

  private readonly population: PopulationWorldState;
  private readonly caravans: CaravanInstance[] = [];
  private readonly caravanByNpcId = new Map<NpcId, CaravanInstance>();
  private readonly tradeHistory: CompletedCaravanTrade[] = [];
  private readonly disruptionHistory: CaravanDisruptionEvent[] = [];
  private readonly disruptionListeners = new Set<DisruptionHookListener>();
  private readonly seaRouteSet = new Set<string>();
  private readonly routeCache = new Map<string, InterSettlementRouteResult>();

  private eventSeq = 1;
  private totalDeliveriesAllTime = 0;
  private totalUnitsDeliveredAllTime = 0;
  private lastOvernightReport: OvernightCaravanReport | null = null;

  constructor(params: {
    readonly world: MacroWorld;
    readonly population: PopulationWorldState;
    readonly marketSystem: MarketSystem;
    readonly pathfinder?: HierarchicalPathfinder;
  }) {
    this.world = params.world;
    this.population = params.population;
    this.marketSystem = params.marketSystem;
    this.pathfinder = params.pathfinder ?? new HierarchicalPathfinder(params.world);

    for (const road of params.world.roads) {
      if (road.kind === 'sea_route') {
        this.seaRouteSet.add(this.makeEdgeKey(road.fromSettlementId, road.toSettlementId));
      }
    }

    const initRng = new SeededRNG(`${params.world.seed}::trade-route-init`);
    this.initializeCaravans(initRng);
  }

  subscribeDisruptions(listener: DisruptionHookListener): () => void {
    this.disruptionListeners.add(listener);
    return () => {
      this.disruptionListeners.delete(listener);
    };
  }

  getCaravans(): readonly CaravanInstance[] {
    return this.caravans;
  }

  getCaravanByNpcId(npcId: NpcId): CaravanInstance | undefined {
    return this.caravanByNpcId.get(npcId);
  }

  getRecentTrades(limit = 20): readonly CompletedCaravanTrade[] {
    return this.tradeHistory.slice(0, limit);
  }

  getRecentDisruptions(limit = 20): readonly CaravanDisruptionEvent[] {
    return this.disruptionHistory.slice(0, limit);
  }

  getLastOvernightReport(): OvernightCaravanReport | null {
    return this.lastOvernightReport;
  }

  getTotalDeliveriesAllTime(): number {
    return this.totalDeliveriesAllTime;
  }

  getTotalUnitsDeliveredAllTime(): number {
    return this.totalUnitsDeliveredAllTime;
  }

  /**
   * Reassigns a caravan charter to a living successor merchant or retires the caravan cleanly
   * when its CaravanMerchant passes away, preventing orphan merchantNpcId references.
   */
  handleMerchantDeathOrReplacement(
    deceasedNpcId: NpcId,
    replacementMerchant?: { readonly id: NpcId; readonly fullName: string } | null
  ): void {
    const caravan = this.caravanByNpcId.get(deceasedNpcId);
    if (caravan === undefined) return;

    this.caravanByNpcId.delete(deceasedNpcId);

    if (
      replacementMerchant !== undefined &&
      replacementMerchant !== null &&
      !this.caravanByNpcId.has(replacementMerchant.id)
    ) {
      caravan.merchantNpcId = replacementMerchant.id;
      caravan.merchantName = replacementMerchant.fullName;
      this.caravanByNpcId.set(replacementMerchant.id, caravan);
      return;
    }

    // Look for any unchartered living CaravanMerchant in the world
    const freeMerchant = this.population.allNpcs.find(
      (n) =>
        n.id !== deceasedNpcId &&
        n.occupationId === 'CaravanMerchant' &&
        n.lifeStage !== 'Infant' &&
        n.lifeStage !== 'Child' &&
        !this.caravanByNpcId.has(n.id)
    );
    if (freeMerchant !== undefined) {
      caravan.merchantNpcId = freeMerchant.id;
      caravan.merchantName = freeMerchant.fullName;
      this.caravanByNpcId.set(freeMerchant.id, caravan);
      return;
    }

    const idx = this.caravans.findIndex((c) => c.caravanId === caravan.caravanId);
    if (idx >= 0) {
      this.caravans.splice(idx, 1);
    }
  }

  private getCachedRoute(
    fromId: SettlementId,
    toId: SettlementId,
    allowSeaRoutes: boolean
  ): InterSettlementRouteResult {
    const key = `${fromId}>${toId}:${allowSeaRoutes ? '1' : '0'}`;
    const cached = this.routeCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const computed = this.pathfinder.findSettlementRoute(fromId, toId, { allowSeaRoutes });
    this.routeCache.set(key, computed);
    return computed;
  }

  /**
   * Analyzes profitable arbitrage opportunities departing from originSettlementId across
   * connected land roads and (when seaCapable) maritime sea routes.
   */
  evaluateArbitrageOpportunities(
    originSettlementId: SettlementId,
    seaCapable: boolean,
    budgetGold: number
  ): readonly ArbitrageOpportunity[] {
    const originMarket = this.marketSystem.getMarket(originSettlementId);
    if (originMarket === undefined) return [];

    // Pre-filter items with real tradeable surplus at origin once per evaluation
    const surplusDefs: Array<{
      readonly key: string;
      readonly isPerishableFast: boolean;
      readonly spareUnits: number;
      readonly buyPrice: number;
      readonly isLocalSpecialty: boolean;
    }> = [];
    for (const def of ITEM_DEFINITIONS) {
      if (def.isContraband) continue;
      const originEntry = originMarket.items.get(def.key);
      if (originEntry === undefined) continue;
      const spareUnits = Math.max(
        0,
        originEntry.stock - Math.max(3, Math.floor(originEntry.targetStock * 0.25))
      );
      if (spareUnits < 3) continue;
      surplusDefs.push({
        key: def.key,
        isPerishableFast: def.isPerishable && def.dailySpoilageRate >= 0.22,
        spareUnits,
        buyPrice: originEntry.currentPrice,
        isLocalSpecialty: originEntry.isLocalSpecialty,
      });
    }
    if (surplusDefs.length === 0) return [];

    // Gather 1-hop and 2-hop candidate destinations + up to 3 acute-shortage towns
    const candidates = new Set<SettlementId>();
    const hop1 = this.pathfinder.getNeighbors(originSettlementId, { allowSeaRoutes: seaCapable });
    for (const id1 of hop1) {
      candidates.add(id1);
      const hop2 = this.pathfinder.getNeighbors(id1, { allowSeaRoutes: seaCapable });
      for (const id2 of hop2) {
        if (id2 !== originSettlementId) {
          candidates.add(id2);
        }
      }
    }

    const shortageTowns = this.marketSystem
      .getAllMarkets()
      .filter((m) => m.settlementId !== originSettlementId && m.shortageIndex >= 22)
      .sort((a, b) => b.shortageIndex - a.shortageIndex)
      .slice(0, 3);
    for (const st of shortageTowns) {
      candidates.add(st.settlementId);
    }

    const opportunities: ArbitrageOpportunity[] = [];

    for (const destId of candidates) {
      const destMarket = this.marketSystem.getMarket(destId);
      if (destMarket === undefined) continue;

      const route = this.getCachedRoute(originSettlementId, destId, seaCapable);
      if (!route.found || route.waypoints.length < 2) continue;

      const routeKind = this.detectRouteKind(route.settlementPath);
      const distanceTiles = Math.max(20, route.totalDistanceTiles);
      const transportOverhead = Math.round(distanceTiles * (routeKind === 'sea_route' ? 0.05 : 0.07));

      for (const item of surplusDefs) {
        if (item.isPerishableFast && distanceTiles > 420) continue;

        const destEntry = destMarket.items.get(item.key);
        if (destEntry === undefined) continue;

        const buyPrice = item.buyPrice;
        const expectedSell = Math.max(1, Math.round(destEntry.currentPrice * 0.96));
        const unitSpread = expectedSell - buyPrice;
        if (unitSpread <= 1 && destEntry.shortageSeverity < 0.45) continue;

        const maxAffordable = Math.floor(Math.max(0, budgetGold * 0.72) / Math.max(1, buyPrice));
        const recommendedQty = Math.max(
          0,
          Math.min(
            MAX_CARAVAN_CAPACITY_UNITS,
            item.spareUnits,
            maxAffordable,
            Math.max(12, Math.round(destEntry.targetStock * 0.6))
          )
        );
        if (recommendedQty < 2) continue;

        const grossProfit = unitSpread * recommendedQty;
        const estimatedNetProfitGold = grossProfit - transportOverhead;

        const shortageUrgencyBonus = destEntry.shortageSeverity * 180;
        if (estimatedNetProfitGold <= 4 && destEntry.shortageSeverity < 0.5) continue;

        const score =
          estimatedNetProfitGold +
          shortageUrgencyBonus -
          distanceTiles * 0.12 +
          (item.isLocalSpecialty ? 28 : 0);

        opportunities.push({
          originSettlementId,
          destinationSettlementId: destId,
          routeKind,
          distanceTiles,
          itemKey: item.key,
          buyUnitPrice: buyPrice,
          expectedSellUnitPrice: expectedSell,
          recommendedQty,
          estimatedNetProfitGold,
          destinationShortageSeverity: destEntry.shortageSeverity,
          score,
        });
      }
    }

    opportunities.sort((a, b) => b.score - a.score);
    return opportunities;
  }

  /**
   * Dispatches a specific caravan on the best available arbitrage route from its current settlement.
   */
  dispatchCaravan(caravan: CaravanInstance, currentDay: number, rng: SeededRNG): boolean {
    const opportunities = this.evaluateArbitrageOpportunities(
      caravan.currentSettlementId,
      caravan.seaCapable,
      caravan.capitalGold
    );

    // Choose among top 3 opportunities deterministically (always top 1 if severe shortage exists)
    let chosen: ArbitrageOpportunity | undefined;
    const top = opportunities[0];
    if (top !== undefined) {
      if (top.destinationShortageSeverity >= 0.55 || opportunities.length === 1) {
        chosen = top;
      } else {
        const shortlist = opportunities.slice(0, Math.min(3, opportunities.length));
        chosen = rng.pick(shortlist);
      }
    }

    if (chosen === undefined) {
      // Fallback: patrol-style trade hop to a connected neighbor with a small staple load
      const neighbors = this.pathfinder.getNeighbors(caravan.currentSettlementId, {
        allowSeaRoutes: caravan.seaCapable,
      });
      if (neighbors.length === 0) {
        caravan.status = 'idle';
        return false;
      }
      const fallbackDest = rng.pick(neighbors);
      const route = this.getCachedRoute(
        caravan.currentSettlementId,
        fallbackDest,
        caravan.seaCapable
      );
      if (!route.found || route.waypoints.length < 2) {
        caravan.status = 'idle';
        return false;
      }
      const originNode = this.world.settlementById.get(caravan.currentSettlementId);
      const destNode = this.world.settlementById.get(fallbackDest);
      caravan.originSettlementId = caravan.currentSettlementId;
      caravan.originName = originNode?.name ?? caravan.currentSettlementId;
      caravan.destinationSettlementId = fallbackDest;
      caravan.destinationName = destNode?.name ?? fallbackDest;
      caravan.routeKind = this.detectRouteKind(route.settlementPath);
      caravan.settlementPath = route.settlementPath;
      caravan.waypoints = route.waypoints;
      caravan.totalDistanceTiles = Math.max(10, route.totalDistanceTiles);
      caravan.progress01 = 0;
      caravan.cargo = [];
      caravan.status = 'in_transit';
      caravan.hazardCheckedOnLeg = false;
      caravan.delayMinutesRemaining = 0;
      caravan.lastEventSummary = `Repositioning to ${caravan.destinationName} seeking fresh trade.`;
      this.syncMerchantNpcRoute(caravan);
      return true;
    }

    const route = this.getCachedRoute(
      chosen.originSettlementId,
      chosen.destinationSettlementId,
      caravan.seaCapable
    );
    if (!route.found || route.waypoints.length < 2) {
      caravan.status = 'idle';
      return false;
    }

    // Load primary cargo + optional secondary profitable item heading to the same destination
    const originMarket = this.marketSystem.getMarket(chosen.originSettlementId);
    const destMarket = this.marketSystem.getMarket(chosen.destinationSettlementId);
    if (originMarket === undefined || destMarket === undefined) return false;

    const cargo: CaravanCargoLot[] = [];
    let remainingCapacity = MAX_CARAVAN_CAPACITY_UNITS;

    const loadItem = (itemKey: string, maxQty: number): void => {
      if (remainingCapacity <= 0 || maxQty <= 0) return;
      const originEntry = originMarket.items.get(itemKey);
      const destEntry = destMarket.items.get(itemKey);
      const def = ITEM_BY_KEY.get(itemKey);
      if (originEntry === undefined || destEntry === undefined || def === undefined) return;

      const affordable = Math.floor(caravan.capitalGold / Math.max(1, originEntry.currentPrice));
      const qty = Math.min(maxQty, remainingCapacity, Math.max(0, originEntry.stock - 2), affordable);
      if (qty <= 0) return;

      const ledger = this.marketSystem.createLedgerPort(chosen.originSettlementId);
      const taken = ledger.consumeStock(itemKey, qty);
      if (taken <= 0) return;

      const cost = taken * originEntry.currentPrice;
      caravan.capitalGold = Math.max(0, caravan.capitalGold - cost);
      originEntry.dailyDemand += taken;
      originEntry.dailySold += taken;
      originMarket.totalDailyTurnoverGold += cost;

      cargo.push({
        itemKey,
        itemName: def.name,
        quality: originEntry.isLocalSpecialty && rng.nextFloat() < 0.35 ? 'Silver' : 'Normal',
        quantity: taken,
        buyUnitPrice: originEntry.currentPrice,
        expectedSellUnitPrice: destEntry.currentPrice,
      });
      remainingCapacity -= taken;
    };

    loadItem(chosen.itemKey, chosen.recommendedQty);

    // Secondary cargo opportunity for the same destination if capacity & budget remain
    if (remainingCapacity >= 6 && caravan.capitalGold >= 100) {
      const secondary = opportunities.find(
        (o) =>
          o.destinationSettlementId === chosen.destinationSettlementId &&
          o.itemKey !== chosen.itemKey
      );
      if (secondary !== undefined) {
        loadItem(secondary.itemKey, Math.min(secondary.recommendedQty, remainingCapacity));
      }
    }

    if (cargo.length === 0) {
      caravan.status = 'idle';
      return false;
    }

    caravan.originSettlementId = chosen.originSettlementId;
    caravan.originName = originMarket.settlementName;
    caravan.destinationSettlementId = chosen.destinationSettlementId;
    caravan.destinationName = destMarket.settlementName;
    caravan.routeKind = chosen.routeKind;
    caravan.settlementPath = route.settlementPath;
    caravan.waypoints = route.waypoints;
    caravan.totalDistanceTiles = Math.max(10, route.totalDistanceTiles);
    caravan.progress01 = 0;
    caravan.cargo = cargo;
    caravan.status = 'in_transit';
    caravan.hazardCheckedOnLeg = false;
    caravan.delayMinutesRemaining = 0;
    const primaryLot = cargo[0]!;
    caravan.lastEventSummary = `Day ${currentDay}: Loaded ${primaryLot.quantity}x ${primaryLot.itemName} -> ${caravan.destinationName} (${chosen.routeKind === 'sea_route' ? 'Sea' : 'Road'}).`;

    this.marketSystem.refreshSettlementAfterTrade(chosen.originSettlementId);
    this.syncMerchantNpcRoute(caravan);
    return true;
  }

  /**
   * Advances all caravans along road/sea waypoints during daytime simulation ticks.
   */
  tickCaravans(deltaGameMinutes: number, currentDay: number, rng: SeededRNG): void {
    if (!Number.isFinite(deltaGameMinutes) || deltaGameMinutes <= 0) return;

    for (const caravan of this.caravans) {
      if (caravan.status === 'idle' || caravan.status === 'arrived') {
        this.dispatchCaravan(caravan, currentDay, rng);
        continue;
      }

      if (caravan.status === 'delayed_hazard') {
        caravan.delayMinutesRemaining = Math.max(0, caravan.delayMinutesRemaining - deltaGameMinutes);
        if (caravan.delayMinutesRemaining <= 0) {
          caravan.status = 'in_transit';
          caravan.lastEventSummary = `Recovered from road hazard; continuing to ${caravan.destinationName}.`;
        }
        continue;
      }

      if (caravan.status !== 'in_transit') continue;

      const tilesMoved = deltaGameMinutes * caravan.tilesPerGameMinute;
      const nextProgress = caravan.progress01 + tilesMoved / Math.max(1, caravan.totalDistanceTiles);

      // Midpoint hazard check (Bandits / Dungeon Monsters / Sea Squalls)
      if (!caravan.hazardCheckedOnLeg && nextProgress >= 0.45 && nextProgress < 0.95) {
        caravan.hazardCheckedOnLeg = true;
        const sampledMid = samplePositionAlongWaypoints(caravan.waypoints, nextProgress);
        caravan.position.x = sampledMid.x;
        caravan.position.y = sampledMid.y;
        const wasDelayed = this.evaluateMidpointHazard(caravan, currentDay, rng);
        if (wasDelayed) {
          this.syncMerchantNpcPosition(caravan);
          continue;
        }
      }

      if (nextProgress >= 1) {
        this.completeCaravanArrival(caravan, currentDay);
        this.dispatchCaravan(caravan, currentDay, rng);
      } else {
        caravan.progress01 = nextProgress;
        const sampled = samplePositionAlongWaypoints(caravan.waypoints, nextProgress);
        caravan.position.x = sampled.x;
        caravan.position.y = sampled.y;
        this.syncMerchantNpcPosition(caravan);
      }
    }
  }

  /**
   * Advances inter-city caravans during Overnight Pass so long-distance routes progress
   * seamlessly day-by-day and newly shocked markets immediately attract relief caravans.
   */
  runOvernightCaravanPass(
    transition: OvernightPassPayload,
    rng: SeededRNG
  ): OvernightCaravanReport {
    const startDeliveries = this.totalDeliveriesAllTime;
    const startUnits = this.totalUnitsDeliveredAllTime;
    const startDisruptions = this.disruptionHistory.length;
    const startTradeLen = this.tradeHistory.length;

    // Simulate ~380 minutes of inter-city caravan travel across the day/evening shift
    const steps = 4;
    const minutesPerStep = 95;
    for (let i = 0; i < steps; i += 1) {
      this.tickCaravans(
        minutesPerStep,
        transition.toDay,
        rng.fork(`caravan-overnight:${transition.totalDaysElapsed}:${i}`)
      );
    }

    const deliveriesCompleted = this.totalDeliveriesAllTime - startDeliveries;
    const unitsDelivered = this.totalUnitsDeliveredAllTime - startUnits;
    const newTradesCount = Math.min(deliveriesCompleted, Math.max(0, this.tradeHistory.length - startTradeLen + deliveriesCompleted));
    let totalTradeProfitGold = 0;
    let totalTariffsPaidGold = 0;
    for (let i = 0; i < Math.min(deliveriesCompleted, this.tradeHistory.length); i += 1) {
      const tr = this.tradeHistory[i];
      if (tr !== undefined) {
        totalTradeProfitGold += tr.profitGold;
        totalTariffsPaidGold += tr.tariffGold;
      }
    }
    void newTradesCount;

    const disruptionsTriggered = Math.max(0, this.disruptionHistory.length - startDisruptions);
    const activeCaravans = this.caravans.filter(
      (c) => c.status === 'in_transit' || c.status === 'delayed_hazard'
    ).length;

    const report: OvernightCaravanReport = {
      activeCaravans,
      deliveriesCompleted,
      unitsDelivered,
      disruptionsTriggered,
      totalTradeProfitGold,
      totalTariffsPaidGold,
    };
    this.lastOvernightReport = report;
    return report;
  }

  /**
   * Forces immediate shortage-response dispatch check for idle or nearby caravans (also useful in scenarios/events).
   */
  rebalanceForShortage(settlementId: SettlementId, currentDay: number, rng: SeededRNG): number {
    let dispatched = 0;
    const neighbors = new Set(
      this.pathfinder.getNeighbors(settlementId, { allowSeaRoutes: true })
    );

    for (const caravan of this.caravans) {
      if (
        caravan.status === 'idle' ||
        (neighbors.has(caravan.currentSettlementId) && caravan.progress01 < 0.12)
      ) {
        if (this.dispatchCaravan(caravan, currentDay, rng)) {
          if (caravan.destinationSettlementId === settlementId) {
            dispatched += 1;
          }
        }
      }
    }
    return dispatched;
  }

  private initializeCaravans(rng: SeededRNG): void {
    const merchantNpcs = this.population.allNpcs.filter(
      (n) => n.occupationId === 'CaravanMerchant'
    );

    for (let i = 0; i < merchantNpcs.length; i += 1) {
      const npc = merchantNpcs[i]!;
      const home = this.world.settlementById.get(npc.homeSettlementId);
      const seaCapable =
        home?.isCoastal === true ||
        home?.type === 'PortCity' ||
        home?.type === 'RoyalCapital' ||
        i % 3 === 0;

      const caravan: CaravanInstance = {
        caravanId: `caravan:${i + 1}`,
        merchantNpcId: npc.id,
        merchantName: npc.fullName,
        homeSettlementId: npc.homeSettlementId,
        seaCapable,
        currentSettlementId: npc.currentSettlementId,
        originSettlementId: npc.currentSettlementId,
        originName: home?.name ?? npc.currentSettlementId,
        destinationSettlementId: npc.currentSettlementId,
        destinationName: home?.name ?? npc.currentSettlementId,
        routeKind: 'land_road',
        settlementPath: [npc.currentSettlementId],
        waypoints: [home?.center ?? { x: npc.tilePosition.x, y: npc.tilePosition.y }],
        totalDistanceTiles: 1,
        progress01: 0,
        tilesPerGameMinute: CARAVAN_SPEED_TILES_PER_GAME_MINUTE * (0.92 + rng.nextFloat() * 0.2),
        position: { x: npc.tilePosition.x, y: npc.tilePosition.y },
        status: 'idle',
        cargo: [],
        capitalGold: rng.nextInt(750, 1450),
        cumulativeProfitGold: 0,
        completedTrips: 0,
        disruptionsSurvived: 0,
        hazardCheckedOnLeg: false,
        delayMinutesRemaining: 0,
        lastEventSummary: 'Preparing trade manifest at origin market.',
      };

      this.caravans.push(caravan);
      this.caravanByNpcId.set(npc.id, caravan);
      this.dispatchCaravan(caravan, 1, rng);

      // Stagger starting positions smoothly along routes so the realm looks immediately alive
      if (caravan.status === 'in_transit' && caravan.waypoints.length >= 2) {
        const startT = rng.nextFloat() * 0.42;
        caravan.progress01 = startT;
        const pos = samplePositionAlongWaypoints(caravan.waypoints, startT);
        caravan.position.x = pos.x;
        caravan.position.y = pos.y;
        this.syncMerchantNpcPosition(caravan);
      }
    }
  }

  private completeCaravanArrival(caravan: CaravanInstance, currentDay: number): void {
    const destMarket = this.marketSystem.getMarket(caravan.destinationSettlementId);
    const destSettlement = this.world.settlementById.get(caravan.destinationSettlementId);

    caravan.currentSettlementId = caravan.destinationSettlementId;
    caravan.progress01 = 1;
    if (destSettlement !== undefined) {
      caravan.position.x = destSettlement.center.x;
      caravan.position.y = destSettlement.center.y;
    }

    if (destMarket !== undefined && caravan.cargo.length > 0) {
      const ledger = this.marketSystem.createLedgerPort(caravan.destinationSettlementId);
      let grossRevenue = 0;
      let purchaseCost = 0;
      let totalUnits = 0;
      const primaryItemName = caravan.cargo[0]?.itemName ?? 'Trade Goods';

      for (const lot of caravan.cargo) {
        if (lot.quantity <= 0) continue;
        const destEntry = destMarket.items.get(lot.itemKey);
        const unitSell = Math.max(
          1,
          Math.round((destEntry?.currentPrice ?? lot.expectedSellUnitPrice) * 0.96)
        );
        const lotRev = unitSell * lot.quantity;
        grossRevenue += lotRev;
        purchaseCost += lot.buyUnitPrice * lot.quantity;
        totalUnits += lot.quantity;

        ledger.addStock(lot.itemKey, lot.quantity, lot.quality);
        ledger.recordSupply(lot.itemKey, lot.quantity);
      }

      const tariffGold = Math.round(grossRevenue * destMarket.taxRate);
      const netRevenue = Math.max(0, grossRevenue - tariffGold);
      const realizedProfit = netRevenue - purchaseCost;

      destMarket.totalDailyTurnoverGold += grossRevenue;
      destMarket.totalDailyTaxCollectedGold += tariffGold;
      this.marketSystem.refreshSettlementAfterTrade(caravan.destinationSettlementId);

      // Keep caravan working capital strictly bounded (no infinite hoarding or permanent bankruptcy)
      caravan.capitalGold = Math.max(
        MIN_CARAVAN_CAPITAL,
        Math.min(MAX_CARAVAN_CAPITAL, Math.round(caravan.capitalGold + netRevenue))
      );
      caravan.cumulativeProfitGold += realizedProfit;
      caravan.completedTrips += 1;
      this.totalDeliveriesAllTime += 1;
      this.totalUnitsDeliveredAllTime += totalUnits;

      caravan.lastEventSummary = `Delivered ${totalUnits}u (${primaryItemName}) to ${destMarket.settlementName} (${realizedProfit >= 0 ? '+' : ''}${realizedProfit}g).`;

      const record: CompletedCaravanTrade = {
        id: `trade:${currentDay}:${this.eventSeq}`,
        dayNumber: currentDay,
        caravanId: caravan.caravanId,
        merchantName: caravan.merchantName,
        originName: caravan.originName,
        destinationName: destMarket.settlementName,
        routeKind: caravan.routeKind,
        itemsDelivered: totalUnits,
        primaryItemName,
        revenueGold: netRevenue,
        profitGold: realizedProfit,
        tariffGold,
      };
      this.eventSeq += 1;
      this.tradeHistory.unshift(record);
      if (this.tradeHistory.length > MAX_TRADE_HISTORY) {
        this.tradeHistory.pop();
      }
    }

    caravan.cargo = [];
    caravan.status = 'arrived';
    this.syncMerchantNpcPosition(caravan);
  }

  private evaluateMidpointHazard(
    caravan: CaravanInstance,
    currentDay: number,
    rng: SeededRNG
  ): boolean {
    // Find nearest DungeonZone and Region danger tier at midpoint
    let nearestDungeon = this.world.dungeonZones[0];
    let nearestDungeonDist = Number.POSITIVE_INFINITY;
    for (const dz of this.world.dungeonZones) {
      const dist = Math.hypot(
        dz.entrance.x - caravan.position.x,
        dz.entrance.y - caravan.position.y
      );
      if (dist < nearestDungeonDist) {
        nearestDungeonDist = dist;
        nearestDungeon = dz;
      }
    }

    const originNode = this.world.settlementById.get(caravan.originSettlementId);
    const region =
      originNode !== undefined ? this.world.regionById.get(originNode.regionId) : undefined;
    const regionDanger = region?.dangerTier ?? 1;

    // Count local bandits vs road patrols in origin & destination rosters
    const originRoster = this.population.rosterBySettlement.get(caravan.originSettlementId);
    const destRoster = this.population.rosterBySettlement.get(caravan.destinationSettlementId);
    const bandits =
      (originRoster?.occupationCounts.Bandit ?? 0) + (destRoster?.occupationCounts.Bandit ?? 0);
    const patrols =
      (originRoster?.occupationCounts.RoadPatrol ?? 0) +
      (destRoster?.occupationCounts.RoadPatrol ?? 0);

    const dungeonRisk =
      nearestDungeon !== undefined && nearestDungeonDist < 190
        ? DUNGEON_RANK_RISK[nearestDungeon.rank]
        : 0.01;
    const banditRisk = Math.max(0, (bandits * 0.018 + regionDanger * 0.012) - patrols * 0.015);
    const seaRisk = caravan.routeKind === 'sea_route' ? 0.035 : 0;

    const totalHazardChance = Math.min(0.24, dungeonRisk + banditRisk + seaRisk);
    const roll = rng.nextFloat();
    if (roll >= totalHazardChance) {
      return false;
    }

    // Road Patrol escort can neutralize bandit threats safely
    if (patrols >= 2 && rng.nextFloat() < 0.35) {
      const safeEvent: CaravanDisruptionEvent = {
        id: `hazard:${currentDay}:${this.eventSeq}`,
        dayNumber: currentDay,
        caravanId: caravan.caravanId,
        merchantName: caravan.merchantName,
        kind: 'patrol_escorted',
        originSettlementId: caravan.originSettlementId,
        destinationSettlementId: caravan.destinationSettlementId,
        position: { x: Math.round(caravan.position.x), y: Math.round(caravan.position.y) },
        cargoLostUnits: 0,
        delayMinutes: 0,
        summary: `Road Patrol escorted ${caravan.merchantName}'s caravan safely past frontier bandits toward ${caravan.destinationName}.`,
      };
      this.eventSeq += 1;
      this.recordDisruption(safeEvent);
      return false;
    }

    const kind: CaravanDisruptionKind =
      caravan.routeKind === 'sea_route'
        ? 'sea_squall'
        : dungeonRisk >= banditRisk && nearestDungeon !== undefined && nearestDungeonDist < 190
          ? 'dungeon_monster_raid'
          : 'bandit_ambush';

    // Apply bounded cargo loss (10%..30%) and transit delay (45..110 game minutes)
    const lossFraction = kind === 'sea_squall' ? 0.12 : 0.15 + rng.nextFloat() * 0.15;
    let cargoLostUnits = 0;
    for (const lot of caravan.cargo) {
      if (lot.quantity <= 1) continue;
      const lost = Math.min(lot.quantity - 1, Math.max(1, Math.floor(lot.quantity * lossFraction)));
      lot.quantity -= lost;
      cargoLostUnits += lost;
    }

    const delayMinutes = rng.nextInt(45, 110);
    caravan.status = 'delayed_hazard';
    caravan.delayMinutesRemaining = delayMinutes;
    caravan.disruptionsSurvived += 1;

    const summary =
      kind === 'dungeon_monster_raid' && nearestDungeon !== undefined
        ? `${caravan.merchantName} raided by monsters straying from ${nearestDungeon.name} (Rank ${nearestDungeon.rank}) — lost ${cargoLostUnits}u, delayed ${delayMinutes}m.`
        : kind === 'sea_squall'
          ? `Coastal squall battered ${caravan.merchantName}'s merchant vessel bound for ${caravan.destinationName} — lost ${cargoLostUnits}u, delayed ${delayMinutes}m.`
          : `Highway bandits ambushed ${caravan.merchantName} between ${caravan.originName} and ${caravan.destinationName} — lost ${cargoLostUnits}u, delayed ${delayMinutes}m.`;

    caravan.lastEventSummary = summary;

    const event: CaravanDisruptionEvent = {
      id: `hazard:${currentDay}:${this.eventSeq}`,
      dayNumber: currentDay,
      caravanId: caravan.caravanId,
      merchantName: caravan.merchantName,
      kind,
      originSettlementId: caravan.originSettlementId,
      destinationSettlementId: caravan.destinationSettlementId,
      position: { x: Math.round(caravan.position.x), y: Math.round(caravan.position.y) },
      ...(kind === 'dungeon_monster_raid' && nearestDungeon !== undefined
        ? { nearestDungeonId: nearestDungeon.id, nearestDungeonRank: nearestDungeon.rank }
        : {}),
      cargoLostUnits,
      delayMinutes,
      summary,
    };
    this.eventSeq += 1;
    this.recordDisruption(event);
    return true;
  }

  private recordDisruption(event: CaravanDisruptionEvent): void {
    this.disruptionHistory.unshift(event);
    if (this.disruptionHistory.length > MAX_DISRUPTION_HISTORY) {
      this.disruptionHistory.pop();
    }
    for (const listener of this.disruptionListeners) {
      listener(event);
    }
  }

  private syncMerchantNpcRoute(caravan: CaravanInstance): void {
    const npc = this.population.npcById.get(caravan.merchantNpcId);
    if (npc === undefined) return;
    npc.currentSettlementId = caravan.currentSettlementId;
    npc.travelRoute = {
      originSettlementId: caravan.originSettlementId,
      destinationSettlementId: caravan.destinationSettlementId,
      settlementPath: caravan.settlementPath,
      waypoints: caravan.waypoints,
      waypointIndex: 1,
      progress01: caravan.progress01,
      totalDistanceTiles: caravan.totalDistanceTiles,
      tilesPerGameMinute: caravan.tilesPerGameMinute,
      legCount: caravan.completedTrips,
    };
  }

  private syncMerchantNpcPosition(caravan: CaravanInstance): void {
    const npc = this.population.npcById.get(caravan.merchantNpcId);
    if (npc === undefined) return;
    npc.currentSettlementId = caravan.currentSettlementId;
    npc.tilePosition.x = caravan.position.x;
    npc.tilePosition.y = caravan.position.y;
    if (npc.travelRoute !== null) {
      npc.travelRoute.progress01 = caravan.progress01;
    }
  }

  private detectRouteKind(settlementPath: readonly SettlementId[]): RoadConnection['kind'] {
    for (let i = 0; i < settlementPath.length - 1; i += 1) {
      const a = settlementPath[i];
      const b = settlementPath[i + 1];
      if (a !== undefined && b !== undefined && this.seaRouteSet.has(this.makeEdgeKey(a, b))) {
        return 'sea_route';
      }
    }
    return 'land_road';
  }

  private makeEdgeKey(a: SettlementId, b: SettlementId): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }
}
