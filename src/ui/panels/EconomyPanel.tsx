import { useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Clock,
  Coins,
  Factory,
  Landmark,
  Minus,
  Package,
  Ship,
  ShieldAlert,
  Store,
  Truck,
  Users,
  Vault,
} from 'lucide-react';
import { SettlementId } from '@/core';
import {
  ITEM_BY_KEY,
  ITEM_DEFINITIONS,
  ITEM_SECTORS,
  ItemSector,
  OCCUPATION_ECONOMIC_PROFILES,
  PRODUCTION_STAGES,
  ProductionStage,
} from '@/data/definitions/items';
import { OCCUPATION_DEFINITIONS, OccupationId } from '@/data/definitions/occupations';
import {
  BusinessKind,
  EconomyActionFeedback,
  MarketItemState,
  getSectorChainOverview,
} from '@/simulation';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { useWorldStore } from '@/app/store/useWorldStore';

type EconomyTabId = 'market' | 'production' | 'caravans' | 'businesses';

const ECONOMY_TABS: readonly { readonly id: EconomyTabId; readonly label: string }[] = [
  { id: 'market', label: 'Market & Shop Hours' },
  { id: 'production', label: 'Production Chains & Labor' },
  { id: 'caravans', label: 'Inter-City Caravans' },
  { id: 'businesses', label: 'Businesses, Bank & Treasury' },
];

const SECTOR_LABELS: Record<ItemSector | 'all', string> = {
  all: 'All Sectors',
  agriculture: 'Agriculture',
  livestock: 'Livestock',
  forestry: 'Forestry',
  mining: 'Mining & Forge',
  fishing: 'Fishing',
  magic: 'Magic & Alchemy',
  luxury: 'Luxury & Fringe',
};

const STAGE_LABELS: Record<ProductionStage, string> = {
  raw: '1. Raw',
  processed: '2. Processed',
  finished: '3. Finished',
  market: '4. Market',
  consumer: '5. Consumer',
};

const BUSINESS_KIND_OPTIONS: readonly { readonly value: BusinessKind; readonly label: string }[] = [
  { value: 'general_store', label: 'General Provisions Store' },
  { value: 'bakery', label: 'Dawn Oven Bakery' },
  { value: 'smithy', label: 'Anvil & Tool Smithy' },
  { value: 'tavern', label: 'Hearth Tavern' },
  { value: 'apothecary', label: 'Herbal Apothecary' },
  { value: 'workshop', label: 'Timber & Craft Workshop' },
  { value: 'trading_house', label: 'Caravan Trading House' },
];

function PriceSparkline({ history }: { readonly history: readonly number[] }) {
  if (history.length < 2) {
    return (
      <span className="font-mono text-[10px] text-amber-200/50" aria-label="Steady baseline">
        —
      </span>
    );
  }
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = Math.max(1, max - min);
  const width = 56;
  const height = 18;
  const points = history
    .map((val, idx) => {
      const x = (idx / Math.max(1, history.length - 1)) * width;
      const y = height - 2 - ((val - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const rising = history[history.length - 1]! > history[0]!;
  const falling = history[history.length - 1]! < history[0]!;
  const stroke = rising ? '#fb7185' : falling ? '#34d399' : '#fbbf24';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="inline-block shrink-0"
      aria-hidden="true"
    >
      <polyline fill="none" stroke={stroke} strokeWidth="1.75" points={points} />
    </svg>
  );
}

function TrendBadge({ trendPct }: { readonly trendPct: number }) {
  if (trendPct >= 2) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-rose-300">
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />+{trendPct.toFixed(0)}%
      </span>
    );
  }
  if (trendPct <= -2) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-emerald-300">
        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
        {trendPct.toFixed(0)}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-amber-200/70">
      <Minus className="h-3 w-3" aria-hidden="true" />
      0%
    </span>
  );
}

export function EconomyPanel() {
  const baseId = useId();
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const clock = useSimulationStore((s) => s.clock);
  const world = useWorldStore((s) => s.world);
  const selectedSettlementId = useWorldStore((s) => s.selectedSettlementId);
  const economyRevision = useWorldStore((s) => s.economyRevision);
  const playerGold = useWorldStore((s) => s.playerGold);
  const getNearestSettlementNode = useWorldStore((s) => s.getNearestSettlementNode);
  const getSettlementRoster = useWorldStore((s) => s.getSettlementRoster);
  const getSettlementMarket = useWorldStore((s) => s.getSettlementMarket);
  const getSettlementTreasury = useWorldStore((s) => s.getSettlementTreasury);
  const getSettlementBusinesses = useWorldStore((s) => s.getSettlementBusinesses);
  const getSettlementShopStatuses = useWorldStore((s) => s.getSettlementShopStatuses);
  const getSettlementBankerName = useWorldStore((s) => s.getSettlementBankerName);
  const getActiveCaravans = useWorldStore((s) => s.getActiveCaravans);
  const getRecentCaravanTrades = useWorldStore((s) => s.getRecentCaravanTrades);
  const getRecentCaravanDisruptions = useWorldStore((s) => s.getRecentCaravanDisruptions);
  const getRegionalEconomySummaries = useWorldStore((s) => s.getRegionalEconomySummaries);
  const getPlayerSatchel = useWorldStore((s) => s.getPlayerSatchel);
  const getBankAccount = useWorldStore((s) => s.getBankAccount);
  const getPendingConsignments = useWorldStore((s) => s.getPendingConsignments);
  const getLastOvernightEconomySummary = useWorldStore((s) => s.getLastOvernightEconomySummary);
  const buyMarketItem = useWorldStore((s) => s.buyMarketItem);
  const sellMarketItem = useWorldStore((s) => s.sellMarketItem);
  const consignMarketItem = useWorldStore((s) => s.consignMarketItem);
  const depositBankGold = useWorldStore((s) => s.depositBankGold);
  const withdrawBankGold = useWorldStore((s) => s.withdrawBankGold);
  const depositVaultItem = useWorldStore((s) => s.depositVaultItem);
  const withdrawVaultItem = useWorldStore((s) => s.withdrawVaultItem);
  const foundPlayerBusiness = useWorldStore((s) => s.foundPlayerBusiness);

  const nearestTown = getNearestSettlementNode();
  const [activeTab, setActiveTab] = useState<EconomyTabId>('market');
  const [inspectedSettlementId, setInspectedSettlementId] = useState<SettlementId>(
    selectedSettlementId ?? nearestTown.id
  );
  const [sectorFilter, setSectorFilter] = useState<ItemSector | 'all'>('all');
  const [chainSector, setChainSector] = useState<ItemSector>('agriculture');
  const [feedback, setFeedback] = useState<EconomyActionFeedback | null>(null);
  const [newBizName, setNewBizName] = useState('Hearthside Venture');
  const [newBizKind, setNewBizKind] = useState<BusinessKind>('general_store');

  void economyRevision;

  const market = getSettlementMarket(inspectedSettlementId);
  const treasury = getSettlementTreasury(inspectedSettlementId);
  const businesses = getSettlementBusinesses(inspectedSettlementId);
  const shopStatuses = getSettlementShopStatuses(inspectedSettlementId);
  const bankerName = getSettlementBankerName(inspectedSettlementId);
  const roster = getSettlementRoster(inspectedSettlementId);
  const caravans = getActiveCaravans();
  const recentTrades = getRecentCaravanTrades();
  const recentDisruptions = getRecentCaravanDisruptions();
  const regionalSummaries = getRegionalEconomySummaries();
  const satchel = getPlayerSatchel();
  const bankAccount = getBankAccount();
  const pendingConsignments = getPendingConsignments();
  const lastOvernight = getLastOvernightEconomySummary();

  const sortedSettlements = useMemo(
    () => [...world.settlements].sort((a, b) => a.name.localeCompare(b.name)),
    [world.settlements]
  );

  const marketRows = useMemo(() => {
    if (market === undefined) return [];
    const rows: Array<{
      readonly entry: MarketItemState;
      readonly name: string;
      readonly sector: ItemSector;
      readonly stage: 'raw' | 'processed' | 'finished';
      readonly isPerishable: boolean;
      readonly spoilagePct: number;
      readonly shopLabel: string;
    }> = [];

    for (const def of ITEM_DEFINITIONS) {
      if (sectorFilter !== 'all' && def.sector !== sectorFilter) continue;
      const entry = market.items.get(def.key);
      if (entry === undefined) continue;
      rows.push({
        entry,
        name: def.name,
        sector: def.sector,
        stage: def.stage,
        isPerishable: def.isPerishable,
        spoilagePct: Math.round(def.dailySpoilageRate * 100),
        shopLabel: def.primaryShopType.replace('_', ' '),
      });
    }
    return rows;
  }, [market, sectorFilter]);

  const workforceByStage = useMemo(() => {
    const grouped: Record<
      ProductionStage,
      Array<{ readonly occupationId: OccupationId; readonly displayName: string; readonly count: number }>
    > = {
      raw: [],
      processed: [],
      finished: [],
      market: [],
      consumer: [],
    };
    if (roster === undefined) return grouped;
    for (const [occKey, count] of Object.entries(roster.occupationCounts)) {
      if (count === undefined || count <= 0) continue;
      const occId = occKey as OccupationId;
      const econProfile = OCCUPATION_ECONOMIC_PROFILES[occId];
      grouped[econProfile.stageRole].push({
        occupationId: occId,
        displayName: OCCUPATION_DEFINITIONS[occId].displayName,
        count,
      });
    }
    for (const stage of PRODUCTION_STAGES) {
      grouped[stage].sort((a, b) => b.count - a.count);
    }
    return grouped;
  }, [roster]);

  const selectTabWithFocus = (index: number) => {
    const wrapped = ((index % ECONOMY_TABS.length) + ECONOMY_TABS.length) % ECONOMY_TABS.length;
    const nextTab = ECONOMY_TABS[wrapped]!;
    setActiveTab(nextTab.id);
    const btn = tabButtonRefs.current[wrapped];
    btn?.focus();
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      selectTabWithFocus(index + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      selectTabWithFocus(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      selectTabWithFocus(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      selectTabWithFocus(ECONOMY_TABS.length - 1);
    }
  };

  const marketTableCaptionId = `${baseId}-market-caption`;
  const chainOverview = getSectorChainOverview(chainSector);

  return (
    <div className="flex flex-col gap-4" data-testid="economy-dashboard-panel">
      {/* TOP BAR: Settlement Selector + Wallet + Key Economic Indices */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-amber-700/45 bg-[#141020] p-3.5 lg:grid-cols-12">
        <div className="flex flex-col gap-1.5 lg:col-span-5">
          <label
            htmlFor={`${baseId}-settlement-select`}
            className="text-[11px] font-bold tracking-wider text-amber-200/80 uppercase"
          >
            Inspect Settlement Market ({world.settlements.length} Towns)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <select
              id={`${baseId}-settlement-select`}
              data-testid="economy-settlement-select"
              value={inspectedSettlementId}
              onChange={(e) => {
                setInspectedSettlementId(e.target.value as SettlementId);
                setFeedback(null);
              }}
              className="min-h-11 flex-1 rounded-xl border border-amber-500/45 bg-[#1d172c] px-3 py-2 text-xs font-semibold text-amber-100"
            >
              {sortedSettlements.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.type})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setInspectedSettlementId(nearestTown.id)}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-cyan-400/45 bg-cyan-950/50 px-3 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-900/60"
            >
              Here ({nearestTown.name})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:col-span-7">
          <div className="rounded-xl bg-[#1c162b] px-3 py-2">
            <div className="flex items-center gap-1 text-[10px] text-amber-200/70">
              <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Wallet / Bank
            </div>
            <div className="font-mono text-xs font-bold text-amber-200" data-testid="economy-player-gold">
              {playerGold.toLocaleString()}g / {bankAccount.goldBalance.toLocaleString()}g
            </div>
          </div>

          <div className="rounded-xl bg-[#1c162b] px-3 py-2">
            <div className="text-[10px] text-amber-200/70">Wealth Index</div>
            <div className="font-mono text-sm font-bold text-emerald-300" data-testid="economy-wealth-index">
              {treasury?.wealthIndex ?? 50} / 100
            </div>
          </div>

          <div className="rounded-xl bg-[#1c162b] px-3 py-2">
            <div className="text-[10px] text-amber-200/70">Price / Shortage</div>
            <div className="font-mono text-xs font-bold text-sky-200">
              Idx {market?.priceIndex ?? 100} ·{' '}
              <span
                className={
                  (market?.shortageIndex ?? 0) >= 35 ? 'text-rose-300' : 'text-emerald-300'
                }
              >
                {market?.shortageIndex ?? 0}%
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#1c162b] px-3 py-2">
            <div className="text-[10px] text-amber-200/70">Town Treasury</div>
            <div className="font-mono text-sm font-bold text-amber-300">
              {(treasury?.treasuryGold ?? 0).toLocaleString()}g
            </div>
          </div>
        </div>
      </div>

      {/* ACTION FEEDBACK BANNER */}
      {feedback !== null && (
        <div
          role="status"
          aria-live="polite"
          data-testid="economy-action-feedback"
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
            feedback.ok
              ? 'border-emerald-400/50 bg-emerald-950/45 text-emerald-100'
              : 'border-rose-400/50 bg-rose-950/45 text-rose-100'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="min-h-11 min-w-11 cursor-pointer rounded-lg px-2 text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ACCESSIBLE SINGLE-ROW TABLIST (Modern Web Guidance) */}
      <div role="tablist" aria-label="Economy dashboard sections" className="econ-tablist">
        {ECONOMY_TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabButtonRefs.current[idx] = el;
              }}
              id={`${baseId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              data-testid={`economy-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`econ-tab inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-t-xl px-3.5 py-2 text-xs font-bold transition ${
                isSelected
                  ? 'bg-amber-500/15 text-amber-100'
                  : 'text-amber-200/70 hover:bg-amber-500/10 hover:text-amber-100'
              }`}
            >
              {tab.id === 'market' && <Store className="h-4 w-4" aria-hidden="true" />}
              {tab.id === 'production' && <Factory className="h-4 w-4" aria-hidden="true" />}
              {tab.id === 'caravans' && <Truck className="h-4 w-4" aria-hidden="true" />}
              {tab.id === 'businesses' && <Landmark className="h-4 w-4" aria-hidden="true" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: MARKET, BOUNDED PRICES & SHOP HOURS */}
      {activeTab === 'market' && market !== undefined && (
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-market`}
          className="flex flex-col gap-3"
        >
          {/* Live Shop Hours Strip */}
          <section
            aria-label="Settlement shop operating hours"
            className="rounded-xl border border-amber-800/40 bg-[#141020] p-3"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                <Clock className="h-4 w-4 text-amber-300" aria-hidden="true" />
                Shop Operating Hours ({clock.formattedTime} · Tax {Math.round(market.taxRate * 100)}%)
              </span>
              <span className="text-[11px] text-amber-200/70">
                Overnight Shipping Bin accepts consignments 24/7 and settles on Sleep
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5" data-testid="economy-shop-hours">
              {shopStatuses
                .filter((s) => s.availableInSettlement)
                .map((shop) => (
                  <span
                    key={shop.shopType}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      shop.isOpen
                        ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200'
                        : 'border-slate-600/50 bg-slate-900/65 text-slate-300'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        shop.isOpen ? 'bg-emerald-400' : 'bg-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                    {shop.displayName}: {shop.isOpen ? 'OPEN' : 'CLOSED'} ({shop.hoursLabel})
                  </span>
                ))}
            </div>
          </section>

          {/* Sector Filter Row */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter items by sector">
            {(['all', ...ITEM_SECTORS] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                aria-pressed={sectorFilter === sec}
                onClick={() => setSectorFilter(sec)}
                className={`min-h-11 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  sectorFilter === sec
                    ? 'border-amber-400/75 bg-amber-500/20 text-amber-100'
                    : 'border-amber-900/45 bg-[#141020] text-amber-200/70 hover:bg-amber-500/10'
                }`}
              >
                {SECTOR_LABELS[sec]}
              </button>
            ))}
          </div>

          {/* Responsive Semantic Market Data Table */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={marketTableCaptionId}
            className="econ-table-wrapper"
          >
            <table className="econ-table" data-testid="economy-market-table">
              <caption
                id={marketTableCaptionId}
                className="border-b border-amber-900/40 bg-[#181326] px-3 py-2 text-left text-xs font-bold text-amber-200"
              >
                {market.settlementName} Commodity Prices, Quality Stock &amp; Trade Desk ({marketRows.length} commodities)
              </caption>
              <thead>
                <tr className="border-b border-amber-800/45 text-[11px] text-amber-200/80 uppercase">
                  <th scope="col" className="px-3 py-2.5">Commodity</th>
                  <th scope="col" className="px-3 py-2.5">Price &amp; Trend</th>
                  <th scope="col" className="px-3 py-2.5">Stock / Target</th>
                  <th scope="col" className="px-3 py-2.5">Quality (N/S/G/M)</th>
                  <th scope="col" className="px-3 py-2.5">Supply / Demand</th>
                  <th scope="col" className="px-3 py-2.5">Trade / Consign</th>
                </tr>
              </thead>
              <tbody>
                {marketRows.map((row) => {
                  const { entry } = row;
                  const ownedSlot = satchel.find((s) => s.itemKey === entry.itemKey);
                  return (
                    <tr
                      key={entry.itemKey}
                      className="border-b border-amber-900/25 hover:bg-amber-500/5"
                    >
                      <th scope="row" className="px-3 py-2 font-semibold text-amber-100">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{row.name}</span>
                          {entry.isLocalSpecialty && (
                            <span className="rounded bg-emerald-950 px-1.5 py-0.5 text-[10px] text-emerald-300">
                              Specialty
                            </span>
                          )}
                          {entry.isHighDemandNeed && (
                            <span className="rounded bg-amber-950 px-1.5 py-0.5 text-[10px] text-amber-300">
                              High Need
                            </span>
                          )}
                          {entry.shortageSeverity >= 0.5 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-rose-950 px-1.5 py-0.5 text-[10px] text-rose-300">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Shortage
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] font-normal text-amber-200/60 capitalize">
                          {row.stage} · {row.shopLabel}
                          {row.isPerishable ? ` · Spoils ${row.spoilagePct}%/d` : ' · Durable'}
                        </div>
                      </th>
                      <td data-label="Price & Trend" className="px-3 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-amber-200">
                            {entry.currentPrice}g
                          </span>
                          <TrendBadge trendPct={entry.priceTrendPct} />
                          <PriceSparkline history={entry.priceHistory} />
                        </div>
                      </td>
                      <td data-label="Stock / Target" className="px-3 py-2 font-mono whitespace-nowrap">
                        <span
                          className={
                            entry.stock <= Math.max(2, Math.floor(entry.targetStock * 0.25))
                              ? 'font-bold text-rose-300'
                              : 'text-emerald-200'
                          }
                        >
                          {entry.stock}
                        </span>
                        <span className="text-amber-200/55"> / {entry.targetStock}</span>
                      </td>
                      <td data-label="Quality (N/S/G/M)" className="px-3 py-2 font-mono text-[11px] text-amber-100/80 whitespace-nowrap">
                        {entry.qualityBreakdown.Normal}/{entry.qualityBreakdown.Silver}/
                        {entry.qualityBreakdown.Gold}/{entry.qualityBreakdown.Masterwork}
                      </td>
                      <td data-label="Supply / Demand" className="px-3 py-2 font-mono text-[11px] whitespace-nowrap">
                        <span className="text-emerald-300">+{entry.lastDailySupply}</span> /{' '}
                        <span className="text-sky-300">-{entry.lastDailyDemand}</span>
                        {entry.lastDailySpoiled > 0 && (
                          <span className="ml-1 text-rose-300">(-{entry.lastDailySpoiled} sp)</span>
                        )}
                      </td>
                      <td data-label="Trade / Consign" className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setFeedback(buyMarketItem(inspectedSettlementId, entry.itemKey, 1))
                            }
                            className="min-h-11 cursor-pointer rounded-lg border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/35"
                          >
                            Buy 1
                          </button>
                          {ownedSlot !== undefined && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setFeedback(
                                    sellMarketItem(
                                      inspectedSettlementId,
                                      ownedSlot.itemKey,
                                      1,
                                      ownedSlot.quality
                                    )
                                  )
                                }
                                className="min-h-11 cursor-pointer rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/35"
                              >
                                Sell 1 ({ownedSlot.quantity})
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setFeedback(
                                    consignMarketItem(
                                      inspectedSettlementId,
                                      ownedSlot.itemKey,
                                      ownedSlot.quality,
                                      1
                                    )
                                  )
                                }
                                className="min-h-11 cursor-pointer rounded-lg border border-indigo-400/50 bg-indigo-500/20 px-2.5 py-1 text-[11px] font-bold text-indigo-100 hover:bg-indigo-500/35"
                              >
                                Ship Night
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: 5-STAGE PRODUCTION CHAINS & WORKFORCE */}
      {activeTab === 'production' && market !== undefined && (
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-production`}
          className="flex flex-col gap-4"
        >
          {/* Sector Chain Picker */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Production chain sectors">
            {ITEM_SECTORS.map((sec) => (
              <button
                key={sec}
                type="button"
                aria-pressed={chainSector === sec}
                onClick={() => setChainSector(sec)}
                className={`min-h-11 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  chainSector === sec
                    ? 'border-emerald-400/75 bg-emerald-500/20 text-emerald-100'
                    : 'border-amber-900/45 bg-[#141020] text-amber-200/75 hover:bg-amber-500/10'
                }`}
              >
                {SECTOR_LABELS[sec]}
              </button>
            ))}
          </div>

          {/* 5-Stage Pipeline Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-amber-800/45 bg-[#141020] p-3 text-xs">
              <h2 className="font-bold text-emerald-300">Stage 1 · Raw Materials</h2>
              <ul className="mt-2 flex flex-col gap-1.5">
                {chainOverview.rawItems.map((item) => {
                  const st = market.items.get(item.key);
                  return (
                    <li
                      key={item.key}
                      className="flex items-center justify-between rounded-lg bg-[#1c162b] px-2.5 py-1.5"
                    >
                      <span>{item.name}</span>
                      <span className="font-mono text-amber-200">
                        {st?.stock ?? 0}u · {st?.currentPrice ?? item.basePrice}g
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="rounded-xl border border-amber-800/45 bg-[#141020] p-3 text-xs">
              <h2 className="font-bold text-sky-300">Stage 2 · Processed Goods</h2>
              <ul className="mt-2 flex flex-col gap-1.5">
                {chainOverview.processedItems.length === 0 ? (
                  <li className="text-amber-200/60">Direct luxury / specialty goods</li>
                ) : (
                  chainOverview.processedItems.map((item) => {
                    const st = market.items.get(item.key);
                    return (
                      <li
                        key={item.key}
                        className="flex items-center justify-between rounded-lg bg-[#1c162b] px-2.5 py-1.5"
                      >
                        <span>{item.name}</span>
                        <span className="font-mono text-amber-200">
                          {st?.stock ?? 0}u · {st?.currentPrice ?? item.basePrice}g
                        </span>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-amber-800/45 bg-[#141020] p-3 text-xs">
              <h2 className="font-bold text-amber-300">Stage 3 · Finished Products</h2>
              <ul className="mt-2 flex flex-col gap-1.5">
                {chainOverview.finishedItems.map((item) => {
                  const st = market.items.get(item.key);
                  return (
                    <li
                      key={item.key}
                      className="flex items-center justify-between rounded-lg bg-[#1c162b] px-2.5 py-1.5"
                    >
                      <span>{item.name}</span>
                      <span className="font-mono text-amber-200">
                        {st?.stock ?? 0}u · {st?.currentPrice ?? item.basePrice}g
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Active Recipes & Bottlenecks */}
          <div className="rounded-xl border border-amber-800/40 bg-[#141020] p-3.5 text-xs">
            <h3 className="font-bold text-amber-200">
              {SECTOR_LABELS[chainSector]} Recipes ({chainOverview.recipes.length})
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {chainOverview.recipes.map((r) => (
                <div key={r.id} className="rounded-lg border border-amber-900/40 bg-[#1b152a] p-2.5">
                  <div className="flex items-center justify-between font-bold text-amber-100">
                    <span>{r.name}</span>
                    <span className="rounded bg-amber-950 px-1.5 py-0.5 text-[10px] uppercase text-amber-300">
                      {r.stage}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-amber-200/80">
                    Inputs:{' '}
                    {r.inputs.length === 0
                      ? 'Natural Resource / Gathering'
                      : r.inputs
                          .map((i) => `${i.qty}x ${ITEM_BY_KEY.get(i.itemKey)?.name ?? i.itemKey}`)
                          .join(' + ')}
                  </div>
                  <div className="text-[11px] text-emerald-300">
                    Outputs:{' '}
                    {r.outputs
                      .map((o) => `${o.qty}x ${ITEM_BY_KEY.get(o.itemKey)?.name ?? o.itemKey}`)
                      .join(', ')}
                  </div>
                  <div className="mt-0.5 text-[10px] text-sky-300/85">
                    Occupations: {r.primaryOccupations.map((o) => OCCUPATION_DEFINITIONS[o].displayName).join(', ')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Settlement Workforce across all 5 Production Stages */}
          <div className="rounded-xl border border-amber-800/40 bg-[#141020] p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                <Users className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                {market.settlementName} Active Workforce by Economic Stage ({roster?.npcIds.length ?? 0} Residents)
              </h3>
              {market.lastProductionReport !== null && (
                <span className="font-mono text-[11px] text-emerald-300">
                  Last Day: +{market.lastProductionReport.stages.marketUnitsSupplied} supplied · -
                  {market.lastProductionReport.stages.consumerUnitsConsumed} consumed
                </span>
              )}
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {PRODUCTION_STAGES.map((stage) => (
                <div key={stage} className="rounded-lg bg-[#1b152a] p-2.5">
                  <div className="font-bold text-amber-300">{STAGE_LABELS[stage]}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {workforceByStage[stage].length === 0 ? (
                      <span className="text-[10px] text-amber-200/50">None locally</span>
                    ) : (
                      workforceByStage[stage].map((entry) => (
                        <span
                          key={entry.occupationId}
                          className="rounded border border-amber-800/40 bg-[#141020] px-1.5 py-0.5 text-[10px] text-amber-100"
                        >
                          {entry.displayName}: {entry.count}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: INTER-CITY CARAVANS & DISRUPTION LOG */}
      {activeTab === 'caravans' && (
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-caravans`}
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-amber-800/40 bg-[#141020] p-3 text-xs">
              <div className="text-amber-200/65">Active Caravans</div>
              <div className="font-mono text-base font-bold text-amber-200" data-testid="economy-caravan-count">
                {caravans.length} Companies
              </div>
            </div>
            <div className="rounded-xl border border-amber-800/40 bg-[#141020] p-3 text-xs">
              <div className="text-amber-200/65">In Transit</div>
              <div className="font-mono text-base font-bold text-emerald-300">
                {caravans.filter((c) => c.status === 'in_transit').length} Moving
              </div>
            </div>
            <div className="rounded-xl border border-amber-800/40 bg-[#141020] p-3 text-xs">
              <div className="text-amber-200/65">Sea-Capable Fleets</div>
              <div className="font-mono text-base font-bold text-sky-300">
                {caravans.filter((c) => c.seaCapable).length} Maritime
              </div>
            </div>
            <div className="rounded-xl border border-amber-800/40 bg-[#141020] p-3 text-xs">
              <div className="text-amber-200/65">Recent Hazards</div>
              <div className="font-mono text-base font-bold text-rose-300">
                {recentDisruptions.length} Logged
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="flex max-h-[45dvh] flex-col gap-2 overflow-y-auto pr-1 lg:col-span-7">
              {caravans.slice(0, 24).map((c) => (
                <div
                  key={c.caravanId}
                  className="rounded-xl border border-amber-800/40 bg-[#141020] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-amber-100">
                      {c.routeKind === 'sea_route' ? (
                        <Ship className="h-4 w-4 text-sky-300" aria-hidden="true" />
                      ) : (
                        <Truck className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      )}
                      <span>{c.merchantName}</span>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        c.status === 'delayed_hazard'
                          ? 'bg-rose-950 text-rose-300'
                          : 'bg-emerald-950 text-emerald-300'
                      }`}
                    >
                      {c.status.replace('_', ' ')} · {Math.round(c.progress01 * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-amber-200/80">
                    {c.originName} &rarr; {c.destinationName} ({c.totalDistanceTiles}t) · Capital{' '}
                    <span className="font-mono text-amber-200">{c.capitalGold}g</span> · Trips{' '}
                    {c.completedTrips}
                  </div>
                  {c.cargo.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {c.cargo.map((lot) => (
                        <span
                          key={`${c.caravanId}-${lot.itemKey}`}
                          className="rounded border border-amber-700/40 bg-[#1c162b] px-2 py-0.5 text-[10px] text-amber-100"
                        >
                          {lot.quantity}x {lot.itemName} ({lot.buyUnitPrice}g &rarr;{' '}
                          {lot.expectedSellUnitPrice}g)
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-[10px] text-amber-200/65">{c.lastEventSummary}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-3 lg:col-span-5">
              <div className="rounded-xl border border-amber-800/40 bg-[#141020] p-3 text-xs">
                <h3 className="font-bold text-emerald-300">Recent Completed Trade Deliveries</h3>
                <ul className="mt-2 flex max-h-44 flex-col gap-1.5 overflow-y-auto">
                  {recentTrades.length === 0 ? (
                    <li className="text-amber-200/60">
                      Caravans are en route — sleep overnight or watch them arrive along highways.
                    </li>
                  ) : (
                    recentTrades.slice(0, 10).map((t) => (
                      <li key={t.id} className="rounded-lg bg-[#1b152a] px-2.5 py-1.5 text-[11px]">
                        <strong>{t.merchantName}</strong>: {t.originName} &rarr; {t.destinationName}{' '}
                        ({t.itemsDelivered}u {t.primaryItemName}) ·{' '}
                        <span className={t.profitGold >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                          {t.profitGold >= 0 ? '+' : ''}
                          {t.profitGold}g
                        </span>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="rounded-xl border border-rose-800/40 bg-[#141020] p-3 text-xs">
                <h3 className="inline-flex items-center gap-1.5 font-bold text-rose-300">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  Road Hazards &amp; Escort Reports (Phase 8–9 Hook)
                </h3>
                <ul className="mt-2 flex max-h-44 flex-col gap-1.5 overflow-y-auto">
                  {recentDisruptions.length === 0 ? (
                    <li className="text-amber-200/60">
                      Roads have been peaceful so far today.
                    </li>
                  ) : (
                    recentDisruptions.slice(0, 8).map((d) => (
                      <li key={d.id} className="rounded-lg bg-[#1f1320] px-2.5 py-1.5 text-[11px] text-rose-100/90">
                        {d.summary}
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BUSINESSES, BANKER VAULT, CONSIGNMENT BIN & REGIONAL TREASURIES */}
      {activeTab === 'businesses' && market !== undefined && (
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-businesses`}
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Banker & Safe Deposit Vault */}
            <section className="rounded-xl border border-amber-700/45 bg-[#141020] p-3.5 text-xs lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                  <Vault className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  Realm Bank &amp; Safe Deposit Vault
                </h3>
                <span className="rounded bg-[#1c162b] px-2 py-0.5 text-[10px] text-amber-200/80">
                  {bankerName !== null ? `Banker: ${bankerName}` : 'No Branch Here'}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-[#1c162b] p-2.5">
                  <div className="text-[10px] text-amber-200/65">Gold on Hand</div>
                  <div className="font-mono text-sm font-bold text-amber-200">
                    {playerGold.toLocaleString()}g
                  </div>
                </div>
                <div className="rounded-lg bg-[#1c162b] p-2.5">
                  <div className="text-[10px] text-amber-200/65">Vault Balance (+0.25%/wk)</div>
                  <div className="font-mono text-sm font-bold text-emerald-300">
                    {bankAccount.goldBalance.toLocaleString()}g
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setFeedback(depositBankGold(inspectedSettlementId, 100))}
                  className="min-h-11 cursor-pointer rounded-xl border border-emerald-400/50 bg-emerald-600/25 px-3 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-600/35"
                >
                  Deposit 100g
                </button>
                <button
                  type="button"
                  onClick={() => setFeedback(withdrawBankGold(inspectedSettlementId, 100))}
                  className="min-h-11 cursor-pointer rounded-xl border border-amber-400/50 bg-amber-600/25 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-600/35"
                >
                  Withdraw 100g
                </button>
              </div>

              {/* Player Satchel -> Safe Vault / Overnight Shipping */}
              <div className="mt-3">
                <div className="font-bold text-amber-200/85">
                  Your Satchel ({satchel.length} stacks) &amp; Safe Vault ({bankAccount.vaultSlots.length}/{bankAccount.vaultCapacity})
                </div>
                <div className="mt-1.5 flex flex-col gap-1.5">
                  {satchel.map((slot) => {
                    const def = ITEM_BY_KEY.get(slot.itemKey);
                    return (
                      <div
                        key={`sat-${slot.itemKey}-${slot.quality}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#1c162b] px-2.5 py-1.5"
                      >
                        <span>
                          <strong>{slot.quantity}x</strong> {def?.name ?? slot.itemKey} (
                          {slot.quality})
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setFeedback(
                                depositVaultItem(inspectedSettlementId, slot.itemKey, slot.quality, 1)
                              )
                            }
                            className="min-h-11 cursor-pointer rounded-lg border border-sky-400/45 bg-sky-950/60 px-2.5 text-[11px] font-bold text-sky-100"
                          >
                            To Vault
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFeedback(
                                consignMarketItem(inspectedSettlementId, slot.itemKey, slot.quality, 1)
                              )
                            }
                            className="min-h-11 cursor-pointer rounded-lg border border-indigo-400/45 bg-indigo-950/60 px-2.5 text-[11px] font-bold text-indigo-100"
                          >
                            Ship Overnight
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {bankAccount.vaultSlots.map((slot) => {
                    const def = ITEM_BY_KEY.get(slot.itemKey);
                    return (
                      <div
                        key={`vlt-${slot.itemKey}-${slot.quality}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/35 bg-sky-950/25 px-2.5 py-1.5"
                      >
                        <span>
                          [Vault] <strong>{slot.quantity}x</strong> {def?.name ?? slot.itemKey} (
                          {slot.quality})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFeedback(
                              withdrawVaultItem(inspectedSettlementId, slot.itemKey, slot.quality, 1)
                            )
                          }
                          className="min-h-11 cursor-pointer rounded-lg border border-amber-400/45 bg-amber-950/50 px-2.5 text-[11px] font-bold text-amber-100"
                        >
                          Take 1
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Overnight Consignment Bin + Found Player Business */}
            <section className="flex flex-col gap-3 rounded-xl border border-amber-700/45 bg-[#141020] p-3.5 text-xs lg:col-span-6">
              <div>
                <h3 className="inline-flex items-center gap-1.5 font-bold text-indigo-200">
                  <Package className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                  Overnight Shipping / Consignment Queue ({pendingConsignments.length})
                </h3>
                {pendingConsignments.length === 0 ? (
                  <p className="mt-1 text-amber-200/65">
                    No goods queued yet. Use &ldquo;Ship Overnight&rdquo; on any item to settle at
                    morning market prices during Sleep.
                  </p>
                ) : (
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {pendingConsignments.map((c) => (
                      <li key={c.id} className="rounded-lg bg-[#1c162b] px-2.5 py-1 text-[11px]">
                        {c.quantity}x {ITEM_BY_KEY.get(c.itemKey)?.name ?? c.itemKey} ({c.quality})
                        in {world.settlementById.get(c.settlementId)?.name ?? c.settlementId}
                      </li>
                    ))}
                  </ul>
                )}
                {lastOvernight !== null && (
                  <p className="mt-1.5 rounded-lg border border-emerald-700/40 bg-emerald-950/30 px-2.5 py-1.5 text-[11px] text-emerald-200">
                    Last Overnight Settlement: +{lastOvernight.totalPlayerGoldEarned}g earned ·{' '}
                    {lastOvernight.market.totalUnitsProduced.toLocaleString()} realm units crafted ·{' '}
                    {lastOvernight.caravans.deliveriesCompleted} caravan deliveries.
                  </p>
                )}
              </div>

              <div className="border-t border-amber-900/40 pt-3">
                <h3 className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                  <Building2 className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  Found Player Business in {market.settlementName} (300g Capital)
                </h3>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    aria-label="New business name"
                    value={newBizName}
                    onChange={(e) => setNewBizName(e.target.value)}
                    className="min-h-11 flex-1 rounded-xl border border-amber-600/45 bg-[#1c162b] px-3 text-xs text-amber-100"
                  />
                  <select
                    aria-label="Business type"
                    value={newBizKind}
                    onChange={(e) => setNewBizKind(e.target.value as BusinessKind)}
                    className="min-h-11 rounded-xl border border-amber-600/45 bg-[#1c162b] px-2.5 text-xs text-amber-100"
                  >
                    {BUSINESS_KIND_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setFeedback(
                        foundPlayerBusiness(inspectedSettlementId, newBizName, newBizKind, 300)
                      )
                    }
                    className="min-h-11 cursor-pointer rounded-xl border border-amber-400/65 bg-amber-500/25 px-3.5 text-xs font-bold text-amber-100 hover:bg-amber-500/35"
                  >
                    Found (300g)
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Local Settlement Businesses */}
          <section className="rounded-xl border border-amber-800/40 bg-[#141020] p-3.5 text-xs">
            <h3 className="font-bold text-amber-200">
              {market.settlementName} Businesses ({businesses.length})
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {businesses.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-xl border p-2.5 ${
                    b.ownerKind === 'player'
                      ? 'border-emerald-400/55 bg-emerald-950/25'
                      : 'border-amber-900/40 bg-[#1b152a]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-amber-100">
                    <span className="truncate">{b.name}</span>
                    <span className="rounded bg-[#141020] px-1.5 py-0.5 text-[10px] uppercase text-amber-300">
                      {b.ownerKind}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-amber-200/75">
                    Owner: {b.ownerName} · Staff: {b.employeeNpcIds.length}
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono text-[11px]">
                    <span className="text-amber-200">Cap: {b.capitalGold}g</span>
                    <span className={b.dailyNetProfitGold >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      P&amp;L: {b.dailyNetProfitGold >= 0 ? '+' : ''}
                      {b.dailyNetProfitGold}g/d
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Regional Prosperity & Shortage Index Overview */}
          <section className="rounded-xl border border-amber-800/40 bg-[#141020] p-3.5 text-xs">
            <h3 className="font-bold text-amber-200">
              Continental Prosperity &amp; Shortage Indices ({regionalSummaries.length} Regions)
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {regionalSummaries.map((reg) => (
                <div key={reg.regionId} className="rounded-xl bg-[#1b152a] p-2.5">
                  <div className="font-bold text-amber-100">{reg.regionName}</div>
                  <div className="mt-0.5 text-[11px] text-amber-200/70">
                    {reg.settlementCount} Towns · {reg.totalBusinesses} Shops
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono text-[11px]">
                    <span className="text-emerald-300">Wealth {reg.averageWealthIndex}</span>
                    <span className="text-sky-300">Idx {reg.averagePriceIndex}</span>
                    <span
                      className={
                        reg.averageShortageIndex >= 30 ? 'text-rose-300' : 'text-amber-200/80'
                      }
                    >
                      Deficit {reg.averageShortageIndex}%
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-amber-300/85">
                    Treasury: {reg.totalTreasuryGold.toLocaleString()}g
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default EconomyPanel;
