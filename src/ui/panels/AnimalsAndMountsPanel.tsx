import { useId, useRef, useState } from 'react';
import {
  Backpack,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
  Flame,
  Footprints,
  Heart,
  Home,
  Package,
  PawPrint,
  Shield,
  Sparkles,
  Sprout,
  Trees,
  Volume2,
  Warehouse,
  Wind,
} from 'lucide-react';
import { AnimalId } from '@/core';
import { ITEM_BY_KEY } from '@/data/definitions/items';
import {
  CROP_DEFINITIONS,
  CROP_IDS,
  HAY_PRICE_PER_UNIT_GOLD,
  LIVESTOCK_SPECIES,
  LIVESTOCK_SPECS,
  MOUNT_SPECS,
  MOUNT_TYPES,
  PET_COMMANDS,
  PET_SPECIES,
  PET_SPECS,
  STABLE_BOARDING_FEE_GOLD,
  WEATHER_SPECS,
  WILDLIFE_SPECIES,
} from '@/simulation';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { useWorldStore } from '@/app/store/useWorldStore';

type AnimalsTabId = 'livestock' | 'pets' | 'mounts' | 'nature';

const PANEL_TABS: readonly { readonly id: AnimalsTabId; readonly label: string }[] = [
  { id: 'livestock', label: 'Livestock & Barn' },
  { id: 'pets', label: 'Pets & Taming' },
  { id: 'mounts', label: 'Mounts & Saddlebag' },
  { id: 'nature', label: 'Nature, Crops & Forecast' },
];

const PET_ABILITY_LABELS: Readonly<Record<string, string>> = {
  auto_loot: 'Auto-Loot',
  detect_rare_resources: 'Herb & Ore Sense',
  dungeon_light: 'Dungeon Light',
  mana_regen: 'Mana Regen',
  combat_assist: 'Combat Assist',
};

export function AnimalsAndMountsPanel() {
  const baseId = useId();
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeTab, setActiveTab] = useState<AnimalsTabId>('livestock');
  const [feedback, setFeedback] = useState<{ readonly ok: boolean; readonly message: string } | null>(null);
  const [petNameDrafts, setPetNameDrafts] = useState<Record<string, string>>({});

  const clock = useSimulationStore((s) => s.clock);

  // Subscriptions to revision tokens ensure fresh snapshots on every action/overnight pass
  useWorldStore((s) => s.animalsRevision);
  useWorldStore((s) => s.ecosystemRevision);
  useWorldStore((s) => s.economyRevision);

  const playerGold = useWorldStore((s) => s.playerGold);
  const isMounted = useWorldStore((s) => s.isMounted);
  const mountStamina = useWorldStore((s) => s.mountStamina);
  const mountMaxStamina = useWorldStore((s) => s.mountMaxStamina);
  const selectedSeedCropId = useWorldStore((s) => s.selectedSeedCropId);

  const getCurrentRegionForecast = useWorldStore((s) => s.getCurrentRegionForecast);
  const getAllRegionWeather = useWorldStore((s) => s.getAllRegionWeather);
  const getAllFarmPlots = useWorldStore((s) => s.getAllFarmPlots);
  const getAllRegionReserves = useWorldStore((s) => s.getAllRegionReserves);
  const getCurrentRegionWildlife = useWorldStore((s) => s.getCurrentRegionWildlife);
  const getCurrentRegionTameEncounters = useWorldStore((s) => s.getCurrentRegionTameEncounters);

  const setSelectedSeedCropId = useWorldStore((s) => s.setSelectedSeedCropId);
  const plantCropAtCurrentTile = useWorldStore((s) => s.plantCropAtCurrentTile);
  const waterPlotAt = useWorldStore((s) => s.waterPlotAt);
  const waterAllFarmPlots = useWorldStore((s) => s.waterAllFarmPlots);
  const harvestPlotAt = useWorldStore((s) => s.harvestPlotAt);

  const getAllLivestock = useWorldStore((s) => s.getAllLivestock);
  const getLivestockHayStock = useWorldStore((s) => s.getLivestockHayStock);
  const getPendingLivestockYields = useWorldStore((s) => s.getPendingLivestockYields);
  const buyLivestockHay = useWorldStore((s) => s.buyLivestockHay);
  const buyLivestockAnimal = useWorldStore((s) => s.buyLivestockAnimal);
  const feedLivestockAnimal = useWorldStore((s) => s.feedLivestockAnimal);
  const feedAllLivestockAnimals = useWorldStore((s) => s.feedAllLivestockAnimals);
  const petLivestockAnimal = useWorldStore((s) => s.petLivestockAnimal);
  const toggleLivestockGrazing = useWorldStore((s) => s.toggleLivestockGrazing);
  const setAllLivestockGrazing = useWorldStore((s) => s.setAllLivestockGrazing);
  const collectLivestockYield = useWorldStore((s) => s.collectLivestockYield);
  const collectAllLivestockYields = useWorldStore((s) => s.collectAllLivestockYields);

  const getAllPets = useWorldStore((s) => s.getAllPets);
  const getActivePet = useWorldStore((s) => s.getActivePet);
  const getActivePetBonuses = useWorldStore((s) => s.getActivePetBonuses);
  const getWildTamingProgress = useWorldStore((s) => s.getWildTamingProgress);
  const adoptPet = useWorldStore((s) => s.adoptPet);
  const attemptTameWild = useWorldStore((s) => s.attemptTameWild);
  const renamePet = useWorldStore((s) => s.renamePet);
  const setPetCommand = useWorldStore((s) => s.setPetCommand);
  const setActivePet = useWorldStore((s) => s.setActivePet);
  const feedPet = useWorldStore((s) => s.feedPet);
  const petCompanion = useWorldStore((s) => s.petCompanion);

  const getAllMounts = useWorldStore((s) => s.getAllMounts);
  const getActiveMount = useWorldStore((s) => s.getActiveMount);
  const getPlayerSatchel = useWorldStore((s) => s.getPlayerSatchel);
  const toggleMountActive = useWorldStore((s) => s.toggleMountActive);
  const whistleSummonMount = useWorldStore((s) => s.whistleSummonMount);
  const setActiveMount = useWorldStore((s) => s.setActiveMount);
  const buyMount = useWorldStore((s) => s.buyMount);
  const rentDailyMount = useWorldStore((s) => s.rentDailyMount);
  const sellMount = useWorldStore((s) => s.sellMount);
  const boardMountAtStable = useWorldStore((s) => s.boardMountAtStable);
  const retrieveMountFromStable = useWorldStore((s) => s.retrieveMountFromStable);
  const feedMountForBond = useWorldStore((s) => s.feedMountForBond);
  const packItemToSaddlebag = useWorldStore((s) => s.packItemToSaddlebag);
  const unpackItemFromSaddlebag = useWorldStore((s) => s.unpackItemFromSaddlebag);

  const forecast = getCurrentRegionForecast();
  const allRegionWeather = getAllRegionWeather();
  const farmPlots = getAllFarmPlots();
  const allReserves = getAllRegionReserves();
  const localWildlife = getCurrentRegionWildlife();
  const tameEncounters = getCurrentRegionTameEncounters();

  const livestock = getAllLivestock();
  const hayStock = getLivestockHayStock();
  const pendingYields = getPendingLivestockYields();

  const pets = getAllPets();
  const activePet = getActivePet();
  const petBonuses = getActivePetBonuses();

  const mounts = getAllMounts();
  const activeMount = getActiveMount();
  const satchel = getPlayerSatchel();

  const isHarshWeather =
    (forecast !== null && forecast.todaySpec.isHarshOutdoorWeather) || clock.season === 'Winter';

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % PANEL_TABS.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + PANEL_TABS.length) % PANEL_TABS.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = PANEL_TABS.length - 1;
    else return;

    e.preventDefault();
    const target = PANEL_TABS[nextIndex];
    if (target !== undefined) {
      setActiveTab(target.id);
      const btn = tabButtonRefs.current[nextIndex];
      btn?.focus();
      btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const showResult = (res: { readonly ok: boolean; readonly message: string }) => {
    setFeedback({ ok: res.ok, message: res.message });
  };

  const handleRenameSubmit = (petId: AnimalId, fallbackName: string) => {
    const draft = (petNameDrafts[petId] ?? fallbackName).trim();
    if (draft.length === 0) return;
    showResult(renamePet(petId, draft));
  };

  return (
    <div className="flex flex-col gap-4" data-testid="animals-mounts-panel">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-700/40 bg-[#120e1e] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
            <CloudSun className="h-4 w-4 text-amber-300" aria-hidden="true" />
            {forecast !== null
              ? `${forecast.regionName}: ${forecast.todaySpec.shortLabel} (${forecast.temperatureC}°C)`
              : 'Regional Climate'}
          </span>
          {forecast !== null && (
            <span className="rounded-lg border border-sky-500/35 bg-sky-950/50 px-2 py-0.5 text-[11px] text-sky-200">
              Tomorrow: {forecast.tomorrowSpec.shortLabel}
            </span>
          )}
          <span className="rounded-lg border border-emerald-500/35 bg-emerald-950/45 px-2 py-0.5 text-[11px] font-medium text-emerald-200">
            Time Paused While Open · 28-Day Season
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs font-bold text-yellow-200">
          <span>Purse: {playerGold.toLocaleString()}g</span>
          <span>Hay: {hayStock}</span>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback !== null && (
        <div
          role="status"
          aria-live="polite"
          data-testid="animals-action-feedback"
          className={`rounded-xl border px-3.5 py-2 text-xs font-medium ${
            feedback.ok
              ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-100'
              : 'border-rose-500/45 bg-rose-950/45 text-rose-100'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Accessible Single-Row Scrollable Tablist (shape underline, not color alone) */}
      <div
        role="tablist"
        aria-label="Animals, Mounts & Nature categories"
        className="econ-tablist"
      >
        {PANEL_TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.id;
          const badgeCount =
            tab.id === 'livestock'
              ? livestock.length
              : tab.id === 'pets'
                ? pets.length
                : tab.id === 'mounts'
                  ? mounts.length
                  : farmPlots.length;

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
              data-testid={`animals-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`econ-tab inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-t-lg px-3.5 py-2 text-xs font-bold transition ${
                isSelected
                  ? 'bg-amber-500/15 text-amber-100'
                  : 'text-amber-200/70 hover:bg-amber-500/10 hover:text-amber-100'
              }`}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-amber-950/80 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                {badgeCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: LIVESTOCK & BARN ================= */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-livestock`}
        hidden={activeTab !== 'livestock'}
      >
        <div className="flex flex-col gap-4">
          {/* Barn Controls & Weather Advice */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-700/40 bg-[#141020] p-3">
            <div className="flex flex-col gap-0.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-100">
                <Warehouse className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>Homestead Barns, Coops &amp; Arcane Pens ({livestock.length} animals)</span>
              </div>
              <p className="text-[11px] text-amber-200/75">
                {isHarshWeather
                  ? 'Harsh weather or Winter detected — keep non-hardy livestock sheltered indoors!'
                  : 'Fair skies today — letting animals graze outdoors boosts Happiness & provides free pasture feeding.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="livestock-feed-all-btn"
                onClick={() => showResult(feedAllLivestockAnimals())}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-800/65"
              >
                <span>Feed All</span>
              </button>
              <button
                type="button"
                data-testid="livestock-buy-hay-btn"
                onClick={() => showResult(buyLivestockHay(10))}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-950/60 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-800/65"
              >
                <span>Buy 10 Hay ({10 * HAY_PRICE_PER_UNIT_GOLD}g)</span>
              </button>
              <button
                type="button"
                onClick={() => showResult(setAllLivestockGrazing(!isHarshWeather))}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-950/55 px-3 py-2 text-xs font-bold text-sky-100 hover:bg-sky-800/60"
              >
                <span>{isHarshWeather ? 'Shelter All Indoors' : 'Let All Graze'}</span>
              </button>
            </div>
          </div>

          {/* Pending Morning Overnight Yields */}
          {pendingYields.length > 0 && (
            <div className="rounded-xl border border-yellow-400/55 bg-yellow-950/35 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-yellow-100">
                  <Sparkles className="h-4 w-4 text-yellow-300" aria-hidden="true" />
                  <span>Morning Overnight Yields Ready ({pendingYields.length})</span>
                </div>
                <button
                  type="button"
                  data-testid="collect-all-yields-btn"
                  onClick={() => showResult(collectAllLivestockYields())}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-yellow-400/60 bg-yellow-500/25 px-3.5 py-2 text-xs font-bold text-yellow-100 hover:bg-yellow-500/35"
                >
                  <Package className="h-4 w-4" aria-hidden="true" />
                  <span>Collect All to Economy Satchel</span>
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {pendingYields.map((y) => (
                  <div
                    key={y.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-yellow-500/30 bg-[#181226]/90 px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-yellow-100">
                        {y.quantity}x {y.produceLabel} ({y.quality})
                      </div>
                      <div className="text-[11px] text-amber-200/70">From {y.animalName}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => showResult(collectLivestockYield(y.id))}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-yellow-400/45 bg-yellow-900/45 px-3 text-xs font-bold text-yellow-100"
                    >
                      Take
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Owned Livestock Roster */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {livestock.map((animal) => {
              const spec = LIVESTOCK_SPECS[animal.species];
              return (
                <article
                  key={animal.id}
                  data-testid={`livestock-card-${animal.species}`}
                  className="flex flex-col gap-2.5 rounded-xl border border-amber-700/40 bg-[#141020] p-3.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-amber-100">
                        {animal.name}{' '}
                        <span className="font-normal text-amber-200/75">· {spec.displayName}</span>
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-200/70">
                        <span className="rounded bg-amber-950/80 px-1.5 py-0.5">{animal.housing}</span>
                        <span>Yield: {spec.produceLabel}</span>
                        {spec.isFantasy && (
                          <span className="rounded bg-violet-950/80 px-1.5 py-0.5 text-violet-200">
                            Fantasy Breed
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                        animal.grazingOutside
                          ? 'bg-emerald-950/80 text-emerald-200'
                          : 'bg-slate-800/90 text-slate-200'
                      }`}
                    >
                      {animal.grazingOutside ? 'Grazing Outside' : `Inside ${animal.housing}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="flex justify-between text-[11px] text-amber-200/80">
                        <span>Affection</span>
                        <span className="font-mono font-bold">{animal.affection}/100</span>
                      </span>
                      <progress
                        className="npc-need-bar"
                        max={100}
                        value={animal.affection}
                        style={{ ['--need-bar-fill' as string]: '#f472b6' }}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="flex justify-between text-[11px] text-amber-200/80">
                        <span>Happiness</span>
                        <span className="font-mono font-bold">{animal.happiness}/100</span>
                      </span>
                      <progress
                        className="npc-need-bar"
                        max={100}
                        value={animal.happiness}
                        style={{ ['--need-bar-fill' as string]: '#34d399' }}
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={animal.fedToday}
                      onClick={() => showResult(feedLivestockAnimal(animal.id))}
                      className="inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3 py-2 text-xs font-bold text-emerald-100 disabled:cursor-default disabled:opacity-50"
                    >
                      {animal.fedToday ? 'Fed Today' : `Feed (${spec.dailyHayUnits} Hay)`}
                    </button>
                    <button
                      type="button"
                      disabled={animal.pettedToday}
                      onClick={() => showResult(petLivestockAnimal(animal.id))}
                      className="inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-pink-400/50 bg-pink-950/50 px-3 py-2 text-xs font-bold text-pink-100 disabled:cursor-default disabled:opacity-50"
                    >
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{animal.pettedToday ? 'Brushed' : 'Pet / Brush'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => showResult(toggleLivestockGrazing(animal.id))}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-sky-400/45 bg-sky-950/55 px-3 py-2 text-xs font-bold text-sky-100"
                    >
                      {animal.grazingOutside ? 'Bring In' : 'Let Out'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Buy New Livestock Breeds (All 8 Breeds) */}
          <section className="rounded-xl border border-amber-700/40 bg-[#120e1e] p-3.5">
            <h2 className="text-xs font-bold tracking-wider text-amber-200 uppercase">
              Rancher Livestock Market (Standard &amp; Fantasy Breeds)
            </h2>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {LIVESTOCK_SPECIES.map((species) => {
                const spec = LIVESTOCK_SPECS[species];
                return (
                  <div
                    key={species}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-amber-800/40 bg-[#181226] p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-amber-100">{spec.species}</span>
                        <span className="font-mono text-[11px] font-bold text-yellow-300">
                          {spec.purchasePriceGold}g
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-emerald-300">
                        Yield: {spec.produceLabel} · {spec.housing}
                      </div>
                      <p className="mt-1 text-[11px] text-amber-200/70">{spec.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={playerGold < spec.purchasePriceGold}
                      data-testid={`buy-livestock-${species}`}
                      onClick={() => showResult(buyLivestockAnimal(species))}
                      className="inline-flex min-h-11 min-w-11 w-full cursor-pointer items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Buy {spec.species}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* ================= TAB 2: PETS & WILD TAMING ================= */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-pets`}
        hidden={activeTab !== 'pets'}
      >
        <div className="flex flex-col gap-4">
          {/* Active Companion Ability Summary */}
          <div className="rounded-xl border border-cyan-500/40 bg-[#121626] p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-cyan-100">
                <PawPrint className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                <span>
                  Active Companion:{' '}
                  {activePet !== null
                    ? `${activePet.name} (${PET_SPECS[activePet.species].displayName} · Bond Lv.${activePet.bondLevel}/10)`
                    : 'None'}
                </span>
              </div>
              {activePet !== null && (
                <span className="rounded-lg bg-cyan-950 px-2.5 py-1 font-mono text-[11px] text-cyan-200">
                  Order: {activePet.command === 'StayAtHome' ? 'Stay at Home' : activePet.command}
                </span>
              )}
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-lg bg-[#1a2035] p-2">
                <div className="text-[10px] text-cyan-200/70">Auto-Loot</div>
                <div className="font-mono font-bold text-emerald-300">
                  {petBonuses.autoLootRadiusTiles > 0 ? `${petBonuses.autoLootRadiusTiles}t` : '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[#1a2035] p-2">
                <div className="text-[10px] text-cyan-200/70">Rare Herb/Ore Sense</div>
                <div className="font-mono font-bold text-amber-300">
                  {petBonuses.rareResourceDetectRadiusTiles > 0
                    ? `${petBonuses.rareResourceDetectRadiusTiles}t`
                    : '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[#1a2035] p-2">
                <div className="text-[10px] text-cyan-200/70">Dungeon Light</div>
                <div className="font-mono font-bold text-sky-300">
                  {petBonuses.dungeonLightRadiusTiles > 0
                    ? `${petBonuses.dungeonLightRadiusTiles}t`
                    : '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[#1a2035] p-2">
                <div className="text-[10px] text-cyan-200/70">Mana Regen</div>
                <div className="font-mono font-bold text-violet-300">
                  {petBonuses.manaRegenPerMinute > 0 ? `+${petBonuses.manaRegenPerMinute}/m` : '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[#1a2035] p-2">
                <div className="text-[10px] text-cyan-200/70">Combat Assist</div>
                <div className="font-mono font-bold text-rose-300">
                  {petBonuses.combatAssistPower > 0 ? `${petBonuses.combatAssistPower} PWR` : '—'}
                </div>
              </div>
            </div>
          </div>

          {/* Owned Companion Pets */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pets.map((pet) => {
              const spec = PET_SPECS[pet.species];
              const isCurrent = activePet?.id === pet.id;
              const draftName = petNameDrafts[pet.id] ?? pet.name;

              return (
                <article
                  key={pet.id}
                  data-testid={`pet-card-${pet.species}`}
                  className={`flex flex-col gap-2.5 rounded-xl border p-3.5 text-xs ${
                    isCurrent
                      ? 'border-cyan-400/65 bg-[#151a2e]'
                      : 'border-amber-700/40 bg-[#141020]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-amber-100">
                        {pet.name}{' '}
                        <span className="font-normal text-amber-200/70">· {spec.displayName}</span>
                      </h2>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {spec.abilities.map((ab) => (
                          <span
                            key={ab}
                            className="rounded bg-cyan-950/75 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200"
                          >
                            {PET_ABILITY_LABELS[ab] ?? ab}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => showResult(setActivePet(pet.id))}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-950/60 px-3 text-xs font-bold text-cyan-100 disabled:opacity-55"
                    >
                      {isCurrent ? 'Active' : 'Set Active'}
                    </button>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-amber-200/80">
                      <span>Bond Level {pet.bondLevel}/10</span>
                      <span className="font-mono">{pet.bondXp}/100 XP</span>
                    </div>
                    <progress
                      className="npc-need-bar mt-1"
                      max={100}
                      value={pet.bondXp}
                      style={{ ['--need-bar-fill' as string]: '#38bdf8' }}
                    />
                  </div>

                  {/* Behavior Orders: Follow / Stay at Home / Guard */}
                  <div className="flex flex-wrap gap-1.5">
                    {PET_COMMANDS.map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        aria-pressed={pet.command === cmd}
                        onClick={() => showResult(setPetCommand(pet.id, cmd))}
                        className={`inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                          pet.command === cmd
                            ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                            : 'border-amber-800/45 bg-[#1b152b] text-amber-200/75'
                        }`}
                      >
                        {cmd === 'Follow' && <Footprints className="h-3.5 w-3.5" aria-hidden="true" />}
                        {cmd === 'StayAtHome' && <Home className="h-3.5 w-3.5" aria-hidden="true" />}
                        {cmd === 'Guard' && <Shield className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>{cmd === 'StayAtHome' ? 'Stay Home' : cmd}</span>
                      </button>
                    ))}
                  </div>

                  {/* Care + Custom Rename */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={pet.fedToday}
                      onClick={() => showResult(feedPet(pet.id))}
                      className="inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3 text-xs font-bold text-emerald-100 disabled:opacity-50"
                    >
                      {pet.fedToday ? 'Fed' : 'Feed Treat'}
                    </button>
                    <button
                      type="button"
                      disabled={pet.pettedToday}
                      onClick={() => showResult(petCompanion(pet.id))}
                      className="inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-pink-400/50 bg-pink-950/50 px-3 text-xs font-bold text-pink-100 disabled:opacity-50"
                    >
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{pet.pettedToday ? 'Petted' : 'Pet (+Bond)'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draftName}
                      aria-label={`Rename ${pet.name}`}
                      maxLength={28}
                      onChange={(e) =>
                        setPetNameDrafts((prev) => ({ ...prev, [pet.id]: e.target.value }))
                      }
                      className="min-h-11 min-w-0 flex-1 rounded-xl border border-amber-700/45 bg-[#100c1b] px-3 text-xs text-amber-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(pet.id, pet.name)}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-500/50 bg-amber-950/60 px-3 text-xs font-bold text-amber-100"
                    >
                      Rename
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Wild Taming Encounters in Current Region */}
          <section className="rounded-xl border border-emerald-600/40 bg-[#111920] p-3.5">
            <h2 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-emerald-200 uppercase">
              <Trees className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              <span>
                Wild Taming in {forecast?.regionName ?? 'Current Region'} (Favorite Food + Nature Patience)
              </span>
            </h2>
            {tameEncounters.length === 0 ? (
              <p className="mt-2 text-xs text-emerald-200/70">
                Explore forests, meadows, highlands, or tundra to spot tameable rare fauna.
              </p>
            ) : (
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {tameEncounters.map((enc) => {
                  const targetKind = enc.spec.tameableAs?.kind ?? 'pet';
                  const progress = getWildTamingProgress(enc.speciesId, targetKind);
                  const favItemName =
                    ITEM_BY_KEY.get(enc.spec.favoriteFoodItemKey)?.name ??
                    enc.spec.favoriteFoodItemKey;
                  return (
                    <div
                      key={enc.speciesId}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-700/40 bg-[#162129] p-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-emerald-100">{enc.spec.name}</span>
                          <span className="rounded bg-emerald-950 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                            {targetKind === 'mount' ? 'Wild Mount' : 'Wild Pet'} · {enc.populationCount} wild
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-emerald-100/75">{enc.spec.description}</p>
                        <div className="mt-1.5 text-[11px] text-amber-200">
                          Favorite Treat: <strong>{favItemName}</strong>
                        </div>
                        <div className="mt-1.5">
                          <div className="flex justify-between text-[10px] text-emerald-200/80">
                            <span>Taming Trust</span>
                            <span className="font-mono">{progress}%</span>
                          </div>
                          <progress
                            className="npc-need-bar mt-0.5"
                            max={100}
                            value={progress}
                            style={{ ['--need-bar-fill' as string]: '#22c55e' }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`tame-wild-${enc.speciesId}`}
                        onClick={() =>
                          showResult(
                            attemptTameWild(
                              enc.speciesId,
                              enc.spec.favoriteFoodItemKey,
                              targetKind
                            )
                          )
                        }
                        className="inline-flex min-h-11 min-w-11 w-full cursor-pointer items-center justify-center rounded-xl border border-emerald-400/55 bg-emerald-600/25 px-3 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-600/35"
                      >
                        Offer Treat &amp; Tame
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Companion Adoption Sanctuary (All 7 Species) */}
          <section className="rounded-xl border border-amber-700/40 bg-[#120e1e] p-3.5">
            <h2 className="text-xs font-bold tracking-wider text-amber-200 uppercase">
              Town Sanctuary &amp; Arcane Companion Adoption (7 Species)
            </h2>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {PET_SPECIES.map((species) => {
                const spec = PET_SPECS[species];
                const price = spec.adoptionPriceGold ?? 250;
                return (
                  <div
                    key={species}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-amber-800/40 bg-[#181226] p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-amber-100">{spec.species}</span>
                        <span className="font-mono text-[11px] font-bold text-yellow-300">
                          {price}g
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-amber-200/70">{spec.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={playerGold < price}
                      data-testid={`adopt-pet-${species}`}
                      onClick={() => showResult(adoptPet(species))}
                      className="inline-flex min-h-11 min-w-11 w-full cursor-pointer items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-600/20 px-3 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-600/30 disabled:opacity-45"
                    >
                      Adopt {spec.species}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* ================= TAB 3: MOUNTS, SADDLEBAG & STABLES ================= */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-mounts`}
        hidden={activeTab !== 'mounts'}
      >
        <div className="flex flex-col gap-4">
          {/* Active Mount Control Banner */}
          {activeMount !== null && (
            <div className="rounded-xl border border-amber-500/50 bg-[#181328] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-amber-100">
                      Active Steed: {activeMount.name} ({MOUNT_SPECS[activeMount.type].displayName})
                    </h2>
                    <span className="rounded-lg bg-amber-950 px-2 py-0.5 font-mono text-[11px] text-amber-200">
                      Bond Lv.{activeMount.bondLevel}/10
                    </span>
                    {activeMount.isRented && (
                      <span className="rounded-lg bg-violet-950 px-2 py-0.5 text-[11px] text-violet-200">
                        Daily Rental
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-amber-200/80">
                    <span>
                      Speed: <strong>{MOUNT_SPECS[activeMount.type].baseSpeedMultiplier}x</strong>{' '}
                      (Sprint <strong>{MOUNT_SPECS[activeMount.type].sprintSpeedMultiplier}x</strong>)
                    </span>
                    <span>
                      Saddlebag:{' '}
                      <strong>
                        {activeMount.saddlebag.length}/
                        {MOUNT_SPECS[activeMount.type].saddlebagCapacitySlots}
                      </strong>{' '}
                      slots
                    </span>
                    <span>
                      Favored Terrain:{' '}
                      {MOUNT_SPECS[activeMount.type].favoredTerrains.join(', ')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="panel-toggle-mount-btn"
                    onClick={() => showResult(toggleMountActive())}
                    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-emerald-600/25 px-3.5 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-600/35"
                  >
                    <Wind className="h-4 w-4" aria-hidden="true" />
                    <span>{isMounted ? 'Dismount' : 'Mount Up'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="panel-whistle-btn"
                    onClick={() => showResult(whistleSummonMount())}
                    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-400/60 bg-cyan-600/25 px-3.5 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-600/35"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    <span>Whistle Summon</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeMount.fedToday}
                    onClick={() => showResult(feedMountForBond(activeMount.id))}
                    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-600/25 px-3.5 py-2 text-xs font-bold text-amber-100 disabled:opacity-50"
                  >
                    <Heart className="h-4 w-4" aria-hidden="true" />
                    <span>{activeMount.fedToday ? 'Fed Today' : 'Feed & Groom (+Bond)'}</span>
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="flex justify-between text-[11px] text-amber-200/80">
                    <span>Mount Stamina (Sprint uses Mount Stamina, NOT Player Energy)</span>
                    <span className="font-mono font-bold">
                      {Math.round(mountStamina)}/{mountMaxStamina}
                    </span>
                  </div>
                  <progress
                    className="npc-need-bar mt-1"
                    max={Math.max(1, mountMaxStamina)}
                    value={mountStamina}
                    style={{ ['--need-bar-fill' as string]: '#f59e0b' }}
                  />
                </div>
                <p className="rounded-lg border border-amber-800/40 bg-[#120e1e] px-3 py-2 text-[11px] text-amber-200/80">
                  Safety Rule: Mounts cannot enter buildings or inner dungeons — dismounting or stepping
                  inside safely parks your mount right outside.
                </p>
              </div>
            </div>
          )}

          {/* Saddlebag <-> Player Satchel Transfer Desk */}
          {activeMount !== null && (
            <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-amber-700/40 bg-[#141020] p-3.5 text-xs">
                <h3 className="flex items-center gap-1.5 font-bold text-amber-100">
                  <Backpack className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>
                    {activeMount.name}&apos;s Saddlebag ({activeMount.saddlebag.length}/
                    {MOUNT_SPECS[activeMount.type].saddlebagCapacitySlots} slots)
                  </span>
                </h3>
                {activeMount.saddlebag.length === 0 ? (
                  <p className="mt-2 text-[11px] text-amber-200/65">
                    Saddlebag is empty — pack trade goods or provisions from your satchel for long
                    expeditions.
                  </p>
                ) : (
                  <div className="mt-2.5 flex flex-col gap-2">
                    {activeMount.saddlebag.map((slot) => {
                      const def = ITEM_BY_KEY.get(slot.itemKey);
                      return (
                        <div
                          key={`${slot.itemKey}-${slot.quality}`}
                          data-testid={`saddlebag-item-${slot.itemKey}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-amber-800/40 bg-[#1b152c] px-3 py-2"
                        >
                          <div>
                            <div className="font-bold text-amber-100">
                              {def?.name ?? slot.itemKey} ({slot.quality})
                            </div>
                            <div className="font-mono text-[11px] text-amber-200/75">
                              Qty: {slot.quantity}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              showResult(
                                unpackItemFromSaddlebag(
                                  activeMount.id,
                                  slot.itemKey,
                                  slot.quality,
                                  1
                                )
                              )
                            }
                            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-sky-400/50 bg-sky-950/60 px-3 text-xs font-bold text-sky-100"
                          >
                            Unpack 1
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-amber-700/40 bg-[#141020] p-3.5 text-xs">
                <h3 className="flex items-center gap-1.5 font-bold text-amber-100">
                  <Package className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span>Player Satchel (Pack into Saddlebag)</span>
                </h3>
                {satchel.length === 0 ? (
                  <p className="mt-2 text-[11px] text-amber-200/65">
                    Your satchel is currently empty.
                  </p>
                ) : (
                  <div className="mt-2.5 flex max-h-60 flex-col gap-2 overflow-y-auto pr-1">
                    {satchel.map((slot) => {
                      const def = ITEM_BY_KEY.get(slot.itemKey);
                      return (
                        <div
                          key={`${slot.itemKey}-${slot.quality}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-amber-800/40 bg-[#1b152c] px-3 py-2"
                        >
                          <div>
                            <div className="font-bold text-amber-100">
                              {def?.name ?? slot.itemKey} ({slot.quality})
                            </div>
                            <div className="font-mono text-[11px] text-amber-200/75">
                              In Satchel: {slot.quantity}
                            </div>
                          </div>
                          <button
                            type="button"
                            data-testid={`pack-saddlebag-${slot.itemKey}`}
                            onClick={() =>
                              showResult(
                                packItemToSaddlebag(activeMount.id, slot.itemKey, slot.quality, 1)
                              )
                            }
                            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3 text-xs font-bold text-emerald-100"
                          >
                            Pack 1
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Owned / Rented Mounts Roster */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {mounts.map((mount) => {
              const spec = MOUNT_SPECS[mount.type];
              const isCurrent = activeMount?.id === mount.id;
              const isStabled = mount.stabledAtSettlementId !== null;
              return (
                <div
                  key={mount.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-amber-700/40 bg-[#141020] p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-amber-100">
                        {mount.name} · {spec.displayName}
                      </div>
                      <div className="text-[11px] text-amber-200/75">
                        Bond Lv.{mount.bondLevel}/10 · Stamina {Math.round(mount.stamina)}/
                        {mount.maxStamina} · {isStabled ? 'Boarded at Stable' : 'Outdoors'}
                      </div>
                    </div>
                    <span className="rounded bg-amber-950 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      {spec.rarity}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {isStabled ? (
                      <button
                        type="button"
                        onClick={() => showResult(retrieveMountFromStable(mount.id))}
                        className="inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3 text-xs font-bold text-emerald-100"
                      >
                        Retrieve from Stable
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => showResult(setActiveMount(mount.id))}
                          className="inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-950/55 px-3 text-xs font-bold text-cyan-100 disabled:opacity-50"
                        >
                          {isCurrent ? 'Active' : 'Select'}
                        </button>
                        <button
                          type="button"
                          onClick={() => showResult(boardMountAtStable(mount.id))}
                          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-indigo-400/50 bg-indigo-950/55 px-3 text-xs font-bold text-indigo-100"
                        >
                          Board ({STABLE_BOARDING_FEE_GOLD}g)
                        </button>
                      </>
                    )}
                    {!mount.isRented && (
                      <button
                        type="button"
                        onClick={() => showResult(sellMount(mount.id))}
                        className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-rose-400/45 bg-rose-950/50 px-3 text-xs font-bold text-rose-100"
                      >
                        Sell
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Stablemaster Catalog (All 8 Mount Breeds: Buy or Daily Rent) */}
          <section className="rounded-xl border border-amber-700/40 bg-[#120e1e] p-3.5">
            <h2 className="text-xs font-bold tracking-wider text-amber-200 uppercase">
              Stablemaster — Buy or Daily Rent Riding Mounts (8 Regional &amp; Magical Steeds)
            </h2>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {MOUNT_TYPES.map((type) => {
                const spec = MOUNT_SPECS[type];
                return (
                  <div
                    key={type}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-amber-800/40 bg-[#181226] p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-amber-100">{spec.type}</span>
                        <span className="rounded bg-amber-950 px-1.5 py-0.5 text-[10px] text-amber-200">
                          {spec.rarity}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-emerald-300">
                        {spec.baseSpeedMultiplier}x / {spec.sprintSpeedMultiplier}x ·{' '}
                        {spec.saddlebagCapacitySlots} bag slots
                      </div>
                      <p className="mt-1 text-[11px] text-amber-200/70">{spec.description}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={playerGold < spec.buyPriceGold}
                        data-testid={`buy-mount-${type}`}
                        onClick={() => showResult(buyMount(type))}
                        className="inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 px-2 py-2 text-[11px] font-bold text-amber-100 disabled:opacity-45"
                      >
                        Buy {spec.buyPriceGold}g
                      </button>
                      <button
                        type="button"
                        disabled={playerGold < spec.dailyRentGold}
                        data-testid={`rent-mount-${type}`}
                        onClick={() => showResult(rentDailyMount(type))}
                        className="inline-flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-violet-400/50 bg-violet-600/25 px-2 py-2 text-[11px] font-bold text-violet-100 disabled:opacity-45"
                      >
                        Rent {spec.dailyRentGold}g
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* ================= TAB 4: NATURE, CROPS & FORECAST ================= */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-nature`}
        hidden={activeTab !== 'nature'}
      >
        <div className="flex flex-col gap-4">
          {/* 28-Day Forecast & Calamity Guard Banner */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-sky-500/45 bg-[#121728] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-sky-100">
                  <CloudRain className="h-4 w-4 text-sky-300" aria-hidden="true" />
                  <span>
                    {forecast?.regionName ?? 'Realm'} · {clock.season} Day {clock.day}/
                    {clock.daysPerSeason} (Year {clock.year})
                  </span>
                </span>
                <span className="rounded bg-emerald-950 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
                  Great Calamities: 0% Locked
                </span>
              </div>
              {forecast !== null && (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-[#1a2238] p-2.5">
                    <div className="text-[10px] text-sky-200/70">Today&apos;s Weather</div>
                    <div className="font-bold text-sky-100">{forecast.todaySpec.displayName}</div>
                    <div className="mt-0.5 text-[11px] text-sky-200/75">
                      {forecast.temperatureC}°C ·{' '}
                      {forecast.todaySpec.autoWatersCrops
                        ? 'Auto-waters outdoor crops'
                        : 'Manual watering needed'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#1a2238] p-2.5">
                    <div className="text-[10px] text-amber-200/70">Tomorrow&apos;s Forecast</div>
                    <div className="font-bold text-amber-100">
                      {forecast.tomorrowSpec.displayName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-amber-200/75">
                      Pre-computed in Overnight Pass
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Wildlife Food Chain Balance */}
            <div className="rounded-xl border border-emerald-500/40 bg-[#111c20] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-100">
                  <Compass className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span>Local Wildlife Food Chain &amp; Carrying Capacity</span>
                </span>
                {localWildlife !== undefined && (
                  <span className="rounded bg-emerald-950 px-2 py-0.5 font-bold text-emerald-200">
                    {localWildlife.ecologicalBalanceLabel}
                  </span>
                )}
              </div>
              {localWildlife !== undefined && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {Object.entries(localWildlife.populations).map(([spId, count]) => {
                    const spec = WILDLIFE_SPECIES[spId as keyof typeof WILDLIFE_SPECIES];
                    return (
                      <span
                        key={spId}
                        className="rounded-lg border border-emerald-800/45 bg-[#17262b] px-2 py-1 text-[11px] text-emerald-100"
                      >
                        {spec?.name ?? spId}: <strong className="font-mono">{count}</strong>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Crop Planting & Farm Plots */}
          <section className="rounded-xl border border-amber-700/40 bg-[#141020] p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 font-bold text-amber-100">
                <Sprout className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <span>Seasonal &amp; Magical Crop Plots ({farmPlots.length} active)</span>
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="plant-selected-crop-btn"
                  onClick={() => showResult(plantCropAtCurrentTile())}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/55 bg-emerald-600/25 px-3 py-2 text-xs font-bold text-emerald-100"
                >
                  <Sprout className="h-4 w-4" aria-hidden="true" />
                  <span>Plant {CROP_DEFINITIONS[selectedSeedCropId].name} Here</span>
                </button>
                <button
                  type="button"
                  data-testid="water-all-plots-btn"
                  onClick={() => showResult(waterAllFarmPlots())}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/55 bg-sky-600/25 px-3 py-2 text-xs font-bold text-sky-100"
                >
                  <Droplets className="h-4 w-4" aria-hidden="true" />
                  <span>Water All Plots</span>
                </button>
              </div>
            </div>

            {/* Seed Selector Row */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {CROP_IDS.map((cid) => {
                const def = CROP_DEFINITIONS[cid];
                const inSeason = def.isMagical || def.validSeasons.includes(clock.season);
                const selected = selectedSeedCropId === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedSeedCropId(cid)}
                    className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold ${
                      selected
                        ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                        : inSeason
                          ? 'border-amber-800/45 bg-[#1b152b] text-amber-200/80'
                          : 'border-slate-700/45 bg-[#13101d] text-slate-400'
                    }`}
                  >
                    {def.isMagical && <Flame className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />}
                    <span>{def.name}</span>
                    <span className="font-mono text-[10px] opacity-75">
                      ({def.isMagical ? 'All Seasons' : def.validSeasons.map((s) => s.slice(0, 2)).join('/')})
                    </span>
                  </button>
                );
              })}
            </div>

            {farmPlots.length > 0 && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {farmPlots.map((plot) => {
                  const def = plot.cropId !== null ? CROP_DEFINITIONS[plot.cropId] : null;
                  return (
                    <div
                      key={plot.plotKey}
                      className="flex items-center justify-between gap-2 rounded-lg border border-amber-800/40 bg-[#1a142a] p-2.5"
                    >
                      <div>
                        <div className="font-bold text-amber-100">
                          {def?.name ?? 'Tilled Soil'} ({plot.x}, {plot.y})
                        </div>
                        <div className="text-[11px] text-amber-200/75">
                          {plot.withered
                            ? 'Withered (Out of Season)'
                            : def !== null
                              ? `Stage ${plot.growthStage}/${plot.maxGrowthStage} · ${plot.watered ? 'Watered' : 'Dry'}`
                              : 'Empty tilled soil'}
                        </div>
                      </div>
                      {plot.readyToHarvest ? (
                        <button
                          type="button"
                          onClick={() => showResult(harvestPlotAt(plot.x, plot.y))}
                          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-yellow-400/60 bg-yellow-500/25 px-3 text-xs font-bold text-yellow-100"
                        >
                          Harvest
                        </button>
                      ) : !plot.watered && !plot.withered ? (
                        <button
                          type="button"
                          onClick={() => showResult(waterPlotAt(plot.x, plot.y))}
                          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-sky-400/50 bg-sky-950/60 px-3 text-xs font-bold text-sky-100"
                        >
                          Water
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* All Regions Climate & Natural Resource Regeneration Table */}
          <section className="rounded-xl border border-amber-700/40 bg-[#120e1e] p-3.5 text-xs">
            <h2 className="font-bold tracking-wider text-amber-200 uppercase">
              Regional Forecasts &amp; Natural Reserves (Timber · Fish · Herbs · Ore)
            </h2>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {allRegionWeather.map((rw) => {
                const res = allReserves.find((r) => r.regionId === rw.regionId);
                return (
                  <div
                    key={rw.regionId}
                    className="rounded-xl border border-amber-800/40 bg-[#181226] p-3"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-amber-100">{rw.regionName}</span>
                      <span className="font-mono text-[11px] text-sky-200">
                        {WEATHER_SPECS[rw.today].shortLabel} → {WEATHER_SPECS[rw.tomorrow].shortLabel}
                      </span>
                    </div>
                    {res !== undefined && (
                      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[11px] text-amber-200/80">
                        <span>Timber: {res.timber}/{res.timberMax}</span>
                        <span>Fish: {res.fish}/{res.fishMax}</span>
                        <span>Herbs: {res.herbs}/{res.herbsMax}</span>
                        <span>Ore: {res.ore}/{res.oreMax}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default AnimalsAndMountsPanel;
