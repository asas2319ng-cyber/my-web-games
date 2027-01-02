import { create } from 'zustand';
import {
  AnimalId,
  GrimoireId,
  NpcId,
  RegionId,
  SeededRNG,
  SettlementId,
  SpellId,
  WaystoneId,
} from '@/core';
import { ItemQuality } from '@/data/definitions/items';
import {
  NpcRelationshipEdge,
} from '@/data/schemas/npcPhase3Schema';
import {
  ChunkDelta,
  ChunkKey,
  ChunkStreamManager,
  LoadedChunk,
  MacroWorld,
  StreamingMetrics,
  TileCoord,
  WaystoneNode,
  WaystoneSystem,
  generateMacroWorld,
} from '@/world';
import {
  ActiveApprenticeship,
  ActiveBuffSnapshot,
  ActivePetBonusSnapshot,
  ActiveSpellCast,
  ActiveSpellVfx,
  AnimalManager,
  ApprenticeshipActionResult,
  BankAccountState,
  BookAccessEvaluation,
  BookActionFeedback,
  BusinessEntity,
  BusinessKind,
  CROP_DEFINITIONS,
  CaravanDisruptionEvent,
  CaravanInstance,
  CompanionPet,
  CompletedCaravanTrade,
  ComputedWeaponStats,
  CropHarvestResult,
  CropId,
  DialogueTopicId,
  DialogueTurn,
  EconomyActionFeedback,
  EconomySimulationManager,
  EcosystemManager,
  EffectiveSpellMetrics,
  EnchantActionResult,
  FamilyManager,
  FamilyMemberRecord,
  FamilyTreeSnapshot,
  FarmPlotState,
  GuildMembershipId,
  GuildMembershipRecord,
  LivestockActionFeedback,
  LivestockEntity,
  LivestockSpecies,
  LodPerformanceTelemetry,
  LodSimulationManager,
  MagicWorldManager,
  MasterDisciplineId,
  MountActionFeedback,
  MountType,
  NpcRosterDescriptor,
  OtherNpcSocialContext,
  OvernightAnimalsReport,
  OvernightConsignmentOrder,
  OvernightEconomySummary,
  OvernightEcosystemReport,
  OvernightFamilyReport,
  OvernightMagicReport,
  OwnedMagicWeapon,
  PendingLivestockYield,
  PetActionFeedback,
  PetCommand,
  PetSpecies,
  PlayerCourtshipState,
  PlayerMagicVitals,
  PlayerProposalResult,
  PlayerSatchelSlot,
  RegionWeatherState,
  RegionWildlifeState,
  RegionalEconomySummary,
  RegionalResourceReserves,
  RenderableNpcSnapshot,
  ReputationSummarySnapshot,
  RidingMount,
  RuneDefinition,
  SettlementMarket,
  SettlementRosterSummary,
  SettlementShopStatus,
  SettlementTreasury,
  SpellBranchId,
  SpellCastOutcome,
  SpellDefinition,
  SpellMasteryState,
  SpellSubElement,
  SpellWorldEffectHooks,
  WEATHER_SPECS,
  WeaponArtExecutionResult,
  WeatherForecastSummary,
  WeatherType,
  WildTameEncounter,
  WildlifeSpeciesId,
  WorldGrandMaster,
  WorldMapTravelerMarker,
} from '@/simulation';
import {
  WORLD_SAVE_SCHEMA_VERSION,
  loadWorldFromIndexedDB,
  saveWorldToIndexedDB,
  serializeWorldState,
} from '@/persistence/worldSerializer';
import {
  getSimulationEngine,
  useSimulationStore,
} from '@/app/store/useSimulationStore';
import { DungeonRank } from '@/world/types';

export type ActiveModalKind =
  | 'none'
  | 'world_map'
  | 'chronicle'
  | 'npc_profile'
  | 'dialogue'
  | 'economy'
  | 'animals_mounts'
  | 'magic_grimoire'
  | 'save_load';

export type FacingDirection = 'up' | 'down' | 'left' | 'right';

export const DEFAULT_LOCAL_VIEWPORT_TILES = {
  widthTiles: 48,
  heightTiles: 30,
} as const;

export const DEFAULT_SAVE_SLOT = 'living-world-main';

type EvictionListener = (key: ChunkKey) => void;
type InvalidationListener = (key: ChunkKey) => void;

const evictionListeners = new Set<EvictionListener>();
const invalidationListeners = new Set<InvalidationListener>();

export function subscribeChunkEviction(listener: EvictionListener): () => void {
  evictionListeners.add(listener);
  return () => {
    evictionListeners.delete(listener);
  };
}

export function subscribeChunkInvalidation(listener: InvalidationListener): () => void {
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

const DEFAULT_WORLD_SEED = 'living-world-v3-hearth';

let activeWorld: MacroWorld = generateMacroWorld({
  seed: DEFAULT_WORLD_SEED,
  targetSettlementCount: 78,
});

function createStreamManager(
  world: MacroWorld,
  initialDeltas?: Readonly<Record<string, ChunkDelta>>
): ChunkStreamManager {
  return new ChunkStreamManager(world, {
    preloadMarginChunks: 1,
    directionalLookaheadChunks: 1,
    preloadBudgetPerUpdate: 2,
    maxLoadedChunks: 48,
    evictionMarginChunks: 2,
    initialDeltas,
    onChunkEvicted: (key) => {
      for (const listener of evictionListeners) {
        listener(key);
      }
    },
  });
}

let activeStreamManager: ChunkStreamManager = createStreamManager(activeWorld);
let activeWaystoneSystem: WaystoneSystem = new WaystoneSystem(activeWorld);
let currentViewportTiles: { widthTiles: number; heightTiles: number } = {
  ...DEFAULT_LOCAL_VIEWPORT_TILES,
};

const initialMetrics = activeStreamManager.ensureSightRingLoaded(
  activeWorld.spawnPoint.x,
  activeWorld.spawnPoint.y,
  currentViewportTiles
);

let activeLodManager: LodSimulationManager = new LodSimulationManager(
  activeWorld,
  activeStreamManager
);
activeLodManager.syncWithStreaming(initialMetrics, activeWorld.spawnPoint, true);

let activeEconomyManager: EconomySimulationManager = new EconomySimulationManager({
  world: activeWorld,
  population: activeLodManager.population,
  pathfinder: activeLodManager.roadPathfinder,
});

function createFamilyManager(
  world: MacroWorld,
  lodManager: LodSimulationManager,
  economyManager: EconomySimulationManager
): FamilyManager {
  return new FamilyManager({
    world,
    population: lodManager.population,
    relationships: lodManager.relationships,
    regionalEconomy: economyManager.regional,
    tradeRoutes: economyManager.tradeRoutes,
    onPlayerInheritGold: (amountGold) => {
      economyManager.creditPlayerGold(amountGold);
    },
    onNpcRetired: (npcId) => {
      lodManager.retireDeceasedNpc(npcId);
    },
  });
}

let activeFamilyManager: FamilyManager = createFamilyManager(
  activeWorld,
  activeLodManager,
  activeEconomyManager
);

let activeEcosystemManager: EcosystemManager = new EcosystemManager(
  activeWorld,
  useSimulationStore.getState().clock.season,
  useSimulationStore.getState().clock.day
);

let activeAnimalManager: AnimalManager = new AnimalManager({
  homeSettlementId: activeWorld.starterSettlementId,
  spawnPosition: activeWorld.spawnPoint,
  economy: activeEconomyManager,
  seedStarters: true,
});

let activeMagicManager: MagicWorldManager = new MagicWorldManager({
  world: activeWorld,
  population: activeLodManager.population,
  economy: activeEconomyManager,
  relationships: activeLodManager.relationships,
  reputation: activeLodManager.reputation,
  seedStarters: true,
});

let lastOutdoorPosition: TileCoord = { ...activeWorld.spawnPoint };
let playerMovedThisFrame = false;

function syncSimulationWeatherForPos(pos: TileCoord): void {
  const forecast = activeEcosystemManager.getForecastAt(pos);
  if (forecast !== null) {
    useSimulationStore
      .getState()
      .syncRegionalWeather(forecast.todaySpec.displayName, forecast.tomorrowSpec.displayName);
  }
}

syncSimulationWeatherForPos(activeWorld.spawnPoint);

const initialNearbyNpcs = activeLodManager.getNearbyNpcs(activeWorld.spawnPoint, 18);
const initialSelectedNpcId: NpcId | null = initialNearbyNpcs[0]?.id ?? null;

let dialogueTurnCounter = 0;

export interface SaveStatusInfo {
  readonly schemaVersion: number;
  readonly slotId: string;
  readonly bytes: number;
  readonly savedAtIso: string;
  readonly deltaCount: number;
  readonly npcDeltaCount: number;
}

export interface ActiveDialogueSession {
  readonly npcId: NpcId;
  readonly history: readonly DialogueTurn[];
  readonly latestTurn: DialogueTurn;
  readonly ended: boolean;
}

export interface WorldExplorerState {
  readonly world: MacroWorld;
  readonly playerPosition: TileCoord;
  readonly facing: FacingDirection;
  readonly activeModal: ActiveModalKind;
  readonly showDebugOverlay: boolean;
  readonly showRingOverlay: boolean;
  readonly showNpcLabels: boolean;
  readonly streamingMetrics: StreamingMetrics;
  readonly unlockedWaystoneIds: readonly WaystoneId[];
  readonly selectedSettlementId: SettlementId | null;
  readonly selectedWaystoneId: WaystoneId | null;
  readonly selectedNpcId: NpcId | null;
  readonly dialogueSession: ActiveDialogueSession | null;
  readonly lodTelemetry: LodPerformanceTelemetry;
  readonly nearbyNpcs: readonly NpcRosterDescriptor[];
  readonly populationRevision: number;
  readonly economyRevision: number;
  readonly familyRevision: number;
  readonly ecosystemRevision: number;
  readonly animalsRevision: number;
  readonly magicRevision: number;
  readonly playerGold: number;
  readonly playerMana: number;
  readonly playerMaxMana: number;
  readonly playerEnergy: number;
  readonly playerMaxEnergy: number;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly selectedSpellId: SpellId | null;
  readonly isMounted: boolean;
  readonly isMountSprinting: boolean;
  readonly mountStamina: number;
  readonly mountMaxStamina: number;
  readonly pendingYieldsCount: number;
  readonly selectedSeedCropId: CropId;
  readonly deltaCount: number;
  readonly npcDeltaCount: number;
  readonly lastSaveInfo: SaveStatusInfo | null;
  readonly statusBanner: string | null;

  readonly openModal: (modal: Exclude<ActiveModalKind, 'dialogue'>) => void;
  readonly closeModal: () => void;
  readonly toggleDebugOverlay: () => void;
  readonly toggleRingOverlay: () => void;
  readonly toggleNpcLabels: () => void;
  readonly updateViewportTiles: (widthTiles: number, heightTiles: number) => void;
  readonly selectSettlement: (id: SettlementId | null) => void;
  readonly selectWaystone: (id: WaystoneId | null) => void;
  readonly selectNpc: (id: NpcId | null) => void;
  readonly openNpcProfile: (id: NpcId) => void;
  readonly openDialogueWithNpc: (id: NpcId) => void;
  readonly chooseDialogueTopic: (topic: Exclude<DialogueTopicId, 'opening' | 'gift_reaction'>) => void;
  readonly giveGiftInDialogue: (itemName: string) => void;
  readonly interactNearest: () => void;
  readonly movePlayer: (dx: number, dy: number) => void;
  readonly tillCurrentTile: () => void;
  readonly teleportToWaystone: (targetId: WaystoneId) => boolean;
  readonly saveWorld: () => Promise<void>;
  readonly loadWorld: () => Promise<void>;
  readonly dismissStatusBanner: () => void;
  readonly getLoadedChunk: (cx: number, cy: number) => LoadedChunk | undefined;
  readonly isWaystoneUnlocked: (id: WaystoneId) => boolean;
  readonly getNearestSettlement: () => string;
  readonly getNearestSettlementNode: () => { readonly id: SettlementId; readonly name: string };
  readonly getCurrentRegionName: () => string;
  readonly getInteractTargetLabel: () => string;
  readonly getVisibleNpcs: () => readonly RenderableNpcSnapshot[];
  readonly getNpcDetail: (id: NpcId) => NpcRosterDescriptor | undefined;
  readonly getNpcPlayerRelationship: (id: NpcId) => NpcRelationshipEdge;
  readonly getNpcSocialCircle: (id: NpcId) => readonly OtherNpcSocialContext[];
  readonly getCurrentReputationSummary: () => ReputationSummarySnapshot;
  readonly getSettlementRoster: (id: SettlementId) => SettlementRosterSummary | undefined;
  readonly getActiveTravelerMarkers: () => readonly WorldMapTravelerMarker[];

  // Phase 4 Economy read-only snapshots & commands
  readonly getSettlementMarket: (id: SettlementId) => SettlementMarket | undefined;
  readonly getSettlementTreasury: (id: SettlementId) => SettlementTreasury | undefined;
  readonly getSettlementBusinesses: (id: SettlementId) => readonly BusinessEntity[];
  readonly getSettlementShopStatuses: (id: SettlementId) => readonly SettlementShopStatus[];
  readonly getSettlementBankerName: (id: SettlementId) => string | null;
  readonly getActiveCaravans: () => readonly CaravanInstance[];
  readonly getRecentCaravanTrades: () => readonly CompletedCaravanTrade[];
  readonly getRecentCaravanDisruptions: () => readonly CaravanDisruptionEvent[];
  readonly getRegionalEconomySummaries: () => readonly RegionalEconomySummary[];
  readonly getPlayerSatchel: () => readonly PlayerSatchelSlot[];
  readonly getBankAccount: () => BankAccountState;
  readonly getPendingConsignments: () => readonly OvernightConsignmentOrder[];
  readonly getLastOvernightEconomySummary: () => OvernightEconomySummary | null;
  readonly buyMarketItem: (settlementId: SettlementId, itemKey: string, quantity: number, quality?: ItemQuality) => EconomyActionFeedback;
  readonly sellMarketItem: (settlementId: SettlementId, itemKey: string, quantity: number, quality?: ItemQuality) => EconomyActionFeedback;
  readonly consignMarketItem: (settlementId: SettlementId, itemKey: string, quality: ItemQuality, quantity: number) => EconomyActionFeedback;
  readonly depositBankGold: (settlementId: SettlementId, amountGold: number) => EconomyActionFeedback;
  readonly withdrawBankGold: (settlementId: SettlementId, amountGold: number) => EconomyActionFeedback;
  readonly depositVaultItem: (settlementId: SettlementId, itemKey: string, quality: ItemQuality, quantity: number) => EconomyActionFeedback;
  readonly withdrawVaultItem: (settlementId: SettlementId, itemKey: string, quality: ItemQuality, quantity: number) => EconomyActionFeedback;
  readonly foundPlayerBusiness: (settlementId: SettlementId, name: string, kind: BusinessKind, initialCapitalGold: number) => EconomyActionFeedback;

  // Phase 5 Family, Dynasty & Generational read-only snapshots & commands
  readonly getFamilyTreeSnapshot: (npcId: NpcId) => FamilyTreeSnapshot | null;
  readonly getNpcFamilyMember: (npcId: NpcId) => FamilyMemberRecord | undefined;
  readonly getPlayerCourtshipState: () => Readonly<PlayerCourtshipState>;
  readonly getLastOvernightFamilyReport: () => OvernightFamilyReport | null;
  readonly beginCourtshipWithNpc: (npcId: NpcId) => PlayerProposalResult;
  readonly proposeMarriageToNpc: (npcId: NpcId, playerSurname?: string) => PlayerProposalResult;

  // Phase 6 Nature, 28-Day Seasons, Livestock, Companion Pets & Riding Mounts
  readonly getCurrentRegionForecast: () => WeatherForecastSummary | null;
  readonly getCurrentWeatherType: () => WeatherType;
  readonly getAllRegionWeather: () => readonly RegionWeatherState[];
  readonly getAllFarmPlots: () => readonly FarmPlotState[];
  readonly getAllRegionReserves: () => readonly RegionalResourceReserves[];
  readonly getCurrentRegionWildlife: () => RegionWildlifeState | undefined;
  readonly getAllRegionWildlife: () => readonly RegionWildlifeState[];
  readonly getCurrentRegionTameEncounters: () => readonly WildTameEncounter[];
  readonly getLastOvernightEcosystemReport: () => OvernightEcosystemReport | null;
  readonly setSelectedSeedCropId: (cropId: CropId) => void;
  readonly plantCropAtCurrentTile: (cropId?: CropId) => { readonly ok: boolean; readonly message: string };
  readonly waterPlotAt: (x: number, y: number) => { readonly ok: boolean; readonly message: string };
  readonly waterAllFarmPlots: () => { readonly ok: boolean; readonly message: string };
  readonly harvestPlotAt: (x: number, y: number) => CropHarvestResult;

  readonly getAllLivestock: () => readonly LivestockEntity[];
  readonly getLivestockHayStock: () => number;
  readonly getPendingLivestockYields: () => readonly PendingLivestockYield[];
  readonly getLastOvernightAnimalsReport: () => OvernightAnimalsReport | null;
  readonly buyLivestockHay: (units: number) => LivestockActionFeedback;
  readonly buyLivestockAnimal: (species: LivestockSpecies, customName?: string) => LivestockActionFeedback;
  readonly feedLivestockAnimal: (id: AnimalId) => LivestockActionFeedback;
  readonly feedAllLivestockAnimals: () => LivestockActionFeedback;
  readonly petLivestockAnimal: (id: AnimalId) => LivestockActionFeedback;
  readonly toggleLivestockGrazing: (id: AnimalId) => LivestockActionFeedback;
  readonly setAllLivestockGrazing: (grazingOutside: boolean) => LivestockActionFeedback;
  readonly collectLivestockYield: (yieldId: string) => LivestockActionFeedback;
  readonly collectAllLivestockYields: () => LivestockActionFeedback;

  readonly getAllPets: () => readonly CompanionPet[];
  readonly getActivePet: () => CompanionPet | null;
  readonly getActivePetBonuses: () => ActivePetBonusSnapshot;
  readonly getWildTamingProgress: (speciesId: WildlifeSpeciesId, kind: 'pet' | 'mount') => number;
  readonly adoptPet: (species: PetSpecies, customName?: string) => PetActionFeedback;
  readonly attemptTameWild: (
    wildSpeciesId: WildlifeSpeciesId,
    offeredItemKey: string,
    kind: 'pet' | 'mount'
  ) => { readonly ok: boolean; readonly message: string; readonly completed: boolean };
  readonly renamePet: (id: AnimalId, newName: string) => PetActionFeedback;
  readonly setPetCommand: (id: AnimalId, command: PetCommand) => PetActionFeedback;
  readonly setActivePet: (id: AnimalId) => PetActionFeedback;
  readonly feedPet: (id: AnimalId) => PetActionFeedback;
  readonly petCompanion: (id: AnimalId) => PetActionFeedback;

  readonly getAllMounts: () => readonly RidingMount[];
  readonly getActiveMount: () => RidingMount | null;
  readonly getEffectiveMoveSpeedMultiplier: (isSprinting: boolean) => number;
  readonly setMountSprinting: (sprinting: boolean) => void;
  readonly toggleMountActive: () => MountActionFeedback;
  readonly whistleSummonMount: () => MountActionFeedback;
  readonly setActiveMount: (id: AnimalId) => MountActionFeedback;
  readonly buyMount: (type: MountType, customName?: string) => MountActionFeedback;
  readonly rentDailyMount: (type: MountType) => MountActionFeedback;
  readonly sellMount: (id: AnimalId) => MountActionFeedback;
  readonly boardMountAtStable: (id: AnimalId) => MountActionFeedback;
  readonly retrieveMountFromStable: (id: AnimalId) => MountActionFeedback;
  readonly feedMountForBond: (id: AnimalId) => MountActionFeedback;
  readonly packItemToSaddlebag: (
    mountId: AnimalId,
    itemKey: string,
    quality: ItemQuality,
    quantity: number
  ) => MountActionFeedback;
  readonly unpackItemFromSaddlebag: (
    mountId: AnimalId,
    itemKey: string,
    quality: ItemQuality,
    quantity: number
  ) => MountActionFeedback;
  readonly getCurrentRegionId: () => RegionId;

  // Phase 7 Massive Magic (100+ Spells), Magic Weapons, Runes, Readable Grimoires & Masters
  readonly getMagicVitals: () => Readonly<PlayerMagicVitals>;
  readonly getMagicBuffs: () => Readonly<ActiveBuffSnapshot>;
  readonly getActiveSpellCast: () => ActiveSpellCast | null;
  readonly getActiveSpellVfx: () => readonly ActiveSpellVfx[];
  readonly getAllCatalogSpells: () => readonly SpellDefinition[];
  readonly getLearnedSpells: () => readonly SpellDefinition[];
  readonly getLearnedSpellIds: () => readonly SpellId[];
  readonly getHotbarSpellIds: () => readonly SpellId[];
  readonly getSpellMastery: (spellId: SpellId) => Readonly<SpellMasteryState>;
  readonly getEffectiveSpellMetrics: (spellId: SpellId) => EffectiveSpellMetrics | null;
  readonly getSpellCooldownRemaining: (spellId: SpellId) => number;
  readonly getBranchProficiencies: () => Readonly<Record<SpellBranchId, number>>;
  readonly getAvailableManaCrystalCount: () => number;
  readonly getLastOvernightMagicReport: () => OvernightMagicReport | null;
  readonly selectActiveSpell: (spellId: SpellId) => void;
  readonly equipSpellToHotbar: (spellId: SpellId, slotIndex?: number) => void;
  readonly castSpellNow: (spellId?: SpellId, instant?: boolean) => SpellCastOutcome;
  readonly consumeMagicSatchelItem: (itemKey: string) => { readonly ok: boolean; readonly message: string };

  readonly getOwnedWeapons: () => readonly OwnedMagicWeapon[];
  readonly getEquippedWeaponStats: () => ComputedWeaponStats | null;
  readonly getWeaponStatsById: (instanceId: string) => ComputedWeaponStats | null;
  readonly getOwnedRunes: () => readonly RuneDefinition[];
  readonly getWeaponArtCooldownRemaining: (instanceId: string) => number;
  readonly equipMagicWeapon: (instanceId: string) => EnchantActionResult;
  readonly buyMagicWeapon: (weaponKey: string) => EnchantActionResult;
  readonly buyRuneCrystal: (runeId: string) => EnchantActionResult;
  readonly socketRuneIntoWeapon: (instanceId: string, runeId: string) => EnchantActionResult;
  readonly unsocketRuneFromWeapon: (instanceId: string, socketIndex: number) => EnchantActionResult;
  readonly enhanceMagicWeapon: (instanceId: string, mode: 'enchanter' | 'self') => EnchantActionResult;
  readonly enchantMagicWeaponElement: (instanceId: string, element: SpellSubElement) => EnchantActionResult;
  readonly executeEquippedWeaponArt: () => WeaponArtExecutionResult;

  readonly getAllBookAccessEvaluations: () => readonly BookAccessEvaluation[];
  readonly getAllGuildMemberships: () => readonly GuildMembershipRecord[];
  readonly hasStudiedBookChapter: (bookId: GrimoireId, chapterNumber: number) => boolean;
  readonly joinRealmGuild: (membershipId: GuildMembershipId) => BookActionFeedback;
  readonly promoteRealmGuildRank: (membershipId: GuildMembershipId) => BookActionFeedback;
  readonly purchaseGrimoireBook: (bookId: GrimoireId) => BookActionFeedback;
  readonly borrowGuildGrimoire: (bookId: GrimoireId) => BookActionFeedback;
  readonly discoverDungeonGrimoire: (bookId: GrimoireId, dungeonRank: DungeonRank) => BookActionFeedback;
  readonly studyGrimoireChapter: (bookId: GrimoireId, chapterNumber: number) => BookActionFeedback;
  readonly invokeSpellScrollBook: (bookId: GrimoireId, mode: 'cast' | 'dissect') => BookActionFeedback;

  readonly getAllGrandMasters: () => readonly WorldGrandMaster[];
  readonly getGrandMasterByNpcId: (npcId: NpcId) => WorldGrandMaster | undefined;
  readonly getAllApprenticeships: () => readonly ActiveApprenticeship[];
  readonly getApprenticeshipForMaster: (masterId: MasterDisciplineId) => ActiveApprenticeship | undefined;
  readonly getBestApprenticeDiscountRatio: () => number;
  readonly evaluateMasterEligibility: (masterId: MasterDisciplineId) => {
    readonly eligible: boolean;
    readonly viaTrustRespect: boolean;
    readonly viaTrial: boolean;
    readonly currentTrust: number;
    readonly currentRespect: number;
    readonly reason: string;
  };
  readonly attemptMasterTrial: (masterId: MasterDisciplineId) => ApprenticeshipActionResult;
  readonly requestMasterApprenticeship: (masterId: MasterDisciplineId) => ApprenticeshipActionResult;
  readonly trainWithGrandMaster: (masterId: MasterDisciplineId) => ApprenticeshipActionResult;
  readonly completeMasterTask: (masterId: MasterDisciplineId, taskId: string) => ApprenticeshipActionResult;
}

function findNearestSettlement(world: MacroWorld, pos: TileCoord): {
  readonly id: SettlementId;
  readonly name: string;
  readonly label: string;
} {
  let closest = world.settlements[0]!;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const s of world.settlements) {
    const dist = Math.hypot(s.center.x - pos.x, s.center.y - pos.y);
    if (dist < bestDist) {
      bestDist = dist;
      closest = s;
    }
  }
  const label =
    bestDist <= closest.radius + 5
      ? `${closest.name} (${closest.type})`
      : `Near ${closest.name} (${Math.round(bestDist)}t)`;
  return { id: closest.id, name: closest.name, label };
}

function findNearestRegionName(world: MacroWorld, pos: TileCoord): string {
  let bestName = 'Open Sea';
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const r of world.regions) {
    const dSq = (r.center.x - pos.x) ** 2 + (r.center.y - pos.y) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestName = r.name;
    }
  }
  return bestName;
}

function findNearestWaystoneInRange(
  world: MacroWorld,
  pos: TileCoord,
  maxRangeTiles: number
): WaystoneNode | null {
  let best: WaystoneNode | null = null;
  let bestDist = maxRangeTiles;
  for (const ws of world.waystones) {
    const d = Math.hypot(ws.position.x - pos.x, ws.position.y - pos.y);
    if (d <= bestDist) {
      bestDist = d;
      best = ws;
    }
  }
  return best;
}

export const useWorldStore = create<WorldExplorerState>((set, get) => {
  const simEngine = getSimulationEngine();
  let uiSyncAccumulatorSec = 0;

  simEngine.registerTickSystem({
    id: 'population-lod-tick',
    priority: 20,
    onTick: ({ deltaRealSeconds, clock, rng }) => {
      const currentPos = get().playerPosition;
      activeLodManager.tick(deltaRealSeconds, clock, rng, currentPos);

      uiSyncAccumulatorSec += deltaRealSeconds;
      if (uiSyncAccumulatorSec >= 0.4) {
        uiSyncAccumulatorSec = 0;
        set((state) => ({
          lodTelemetry: activeLodManager.getPerformanceTelemetry(),
          nearbyNpcs: activeLodManager.getNearbyNpcs(state.playerPosition, 18),
          populationRevision: state.populationRevision + 1,
        }));
      }
    },
  });

  simEngine.registerTickSystem({
    id: 'animals-realtime-tick',
    priority: 25,
    onTick: ({ deltaRealSeconds }) => {
      const state = get();
      activeAnimalManager.pets.tickFollowerPosition(deltaRealSeconds, state.playerPosition);

      const forecast = activeEcosystemManager.getForecastAt(state.playerPosition);
      const staminaSnap = activeAnimalManager.mounts.tickMountStamina({
        deltaRealSeconds,
        isMoving: playerMovedThisFrame,
        isSprinting: state.isMountSprinting,
        weather: forecast?.today,
      });
      playerMovedThisFrame = false;

      if (
        Math.abs(staminaSnap.mountStamina - state.mountStamina) >= 0.8 ||
        staminaSnap.maxStamina !== state.mountMaxStamina
      ) {
        set({
          mountStamina: staminaSnap.mountStamina,
          mountMaxStamina: staminaSnap.maxStamina,
        });
      }
    },
  });

  const buildSpellWorldHooks = (): SpellWorldEffectHooks => ({
    onWaterFarmGrid: (center, gridSize) => {
      const watered = activeEcosystemManager.flora.waterPlotsInGrid(center.x, center.y, gridSize);
      if (watered > 0) {
        set((s) => ({ ecosystemRevision: s.ecosystemRevision + 1 }));
      }
      return watered;
    },
    onGrowFarmGrid: (center, gridSize, stages) => {
      const grown = activeEcosystemManager.flora.accelerateCropsInGrid(
        center.x,
        center.y,
        gridSize,
        stages
      );
      if (grown > 0) {
        set((s) => ({ ecosystemRevision: s.ecosystemRevision + 1 }));
      }
      return grown;
    },
    onBlinkPlayer: (distanceTiles) => {
      const st = get();
      const dir =
        st.facing === 'up'
          ? { dx: 0, dy: -1 }
          : st.facing === 'down'
            ? { dx: 0, dy: 1 }
            : st.facing === 'left'
              ? { dx: -1, dy: 0 }
              : { dx: 1, dy: 0 };
      let landed: TileCoord | null = null;
      for (let step = distanceTiles; step >= 1; step -= 1) {
        const tx = Math.max(4, Math.min(st.world.widthTiles - 5, st.playerPosition.x + dir.dx * step));
        const ty = Math.max(4, Math.min(st.world.heightTiles - 5, st.playerPosition.y + dir.dy * step));
        const tile = activeStreamManager.getTileAt(tx, ty);
        if (tile === undefined || tile.walkable) {
          landed = { x: tx, y: ty };
          break;
        }
      }
      if (landed !== null) {
        lastOutdoorPosition = { ...landed };
        activeAnimalManager.mounts.syncMountedPosition(landed);
        const metrics = activeStreamManager.ensureSightRingLoaded(
          landed.x,
          landed.y,
          currentViewportTiles
        );
        activeLodManager.syncWithStreaming(metrics, landed);
        set({
          playerPosition: landed,
          streamingMetrics: metrics,
          nearbyNpcs: activeLodManager.getNearbyNpcs(landed, 18),
        });
      }
      return landed;
    },
    onWarpToNearestWaystone: () => {
      const st = get();
      const unlocked = activeWaystoneSystem.getUnlockedIds();
      if (unlocked.length === 0) return { ok: false };
      let bestId = unlocked[0]!;
      let bestDist = Number.POSITIVE_INFINITY;
      let bestName = 'Waystone';
      for (const wid of unlocked) {
        const ws = st.world.waystoneById.get(wid);
        if (ws === undefined) continue;
        const d = Math.hypot(ws.position.x - st.playerPosition.x, ws.position.y - st.playerPosition.y);
        if (d < bestDist) {
          bestDist = d;
          bestId = wid;
          bestName = ws.name;
        }
      }
      const ok = get().teleportToWaystone(bestId);
      return { ok, waystoneName: bestName };
    },
    onRepairEquippedWeapon: (pct) => activeMagicManager.enchanting.repairEquippedWeapon(pct),
    onLawfulCityForbiddenCast: (spell) => {
      const nearest = findNearestSettlement(get().world, get().playerPosition);
      activeLodManager.reputation.adjustSettlementReputation(nearest.id, -4);
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Lawful City Alert (${nearest.name}): Forbidden spell "${spell.name}" sensed by watch wards (-4 settlement standing).`
        );
    },
  });

  simEngine.registerTickSystem({
    id: 'magic-realtime-tick',
    priority: 27,
    onTick: ({ deltaRealSeconds }) => {
      const state = get();
      const petBonus = activeAnimalManager.pets.getActivePetBonuses();
      const forecast = activeEcosystemManager.getForecastAt(state.playerPosition);
      const completed = activeMagicManager.tickRealtime({
        deltaRealSeconds,
        petManaRegenPerMinute: petBonus.manaRegenPerMinute,
        isArcaneMistWeather: forecast?.today === 'ArcaneMist',
        hooks: buildSpellWorldHooks(),
      });

      const v = activeMagicManager.magic.getVitals();
      if (completed !== null) {
        useSimulationStore.getState().logWorldEvent(completed.message);
        set((s) => ({
          playerMana: v.mana,
          playerMaxMana: v.maxMana,
          playerEnergy: v.energy,
          playerMaxEnergy: v.maxEnergy,
          playerHp: v.hp,
          playerMaxHp: v.maxHp,
          magicRevision: s.magicRevision + 1,
          statusBanner: completed.message,
        }));
      } else if (
        Math.abs(v.mana - state.playerMana) >= 0.9 ||
        Math.abs(v.energy - state.playerEnergy) >= 0.9 ||
        Math.abs(v.hp - state.playerHp) >= 0.9
      ) {
        set({
          playerMana: v.mana,
          playerMaxMana: v.maxMana,
          playerEnergy: v.energy,
          playerMaxEnergy: v.maxEnergy,
          playerHp: v.hp,
          playerMaxHp: v.maxHp,
        });
      }
    },
  });

  simEngine.registerTickSystem({
    id: 'economy-caravan-tick',
    priority: 30,
    onTick: ({ deltaRealSeconds, clock, rng }) => {
      activeEconomyManager.tick(deltaRealSeconds, clock, rng);
    },
  });

  simEngine.registerOvernightSystem({
    id: 'magic-overnight-pass',
    priority: 15,
    onOvernight: ({ transition }) => {
      const report = activeMagicManager.onOvernightPass(transition);
      const v = activeMagicManager.magic.getVitals();
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Overnight Arcane Rest: Mana, Energy & Vitality fully restored (${Math.round(v.mana)}/${v.maxMana} MP · ${report.learnedSpellCount} spells known · ${report.activeApprenticeshipsCount} apprenticeships).`
        );
      set((state) => ({
        playerMana: v.mana,
        playerMaxMana: v.maxMana,
        playerEnergy: v.energy,
        playerMaxEnergy: v.maxEnergy,
        playerHp: v.hp,
        playerMaxHp: v.maxHp,
        magicRevision: state.magicRevision + 1,
      }));
    },
  });

  simEngine.registerOvernightSystem({
    id: 'ecosystem-and-animals-overnight',
    priority: 10,
    onOvernight: ({ transition, rng }) => {
      const currentPos = get().playerPosition;
      const homeRegionId = activeEcosystemManager.getRegionAt(activeWorld.spawnPoint);
      const yesterdayHomeWeather =
        activeEcosystemManager.weather.getRegionWeather(homeRegionId)?.today ?? 'Sunny';

      const ecoReport = activeEcosystemManager.onOvernightPass(
        transition,
        rng.fork(`p6-eco:${transition.totalDaysElapsed}`)
      );

      const animalReport = activeAnimalManager.onOvernightPass({
        transition,
        yesterdayHomeWeather,
        rng: rng.fork(`p6-animals:${transition.totalDaysElapsed}`),
      });

      syncSimulationWeatherForPos(currentPos);

      const forecast = activeEcosystemManager.getForecastAt(currentPos);
      const weatherLine =
        forecast !== null
          ? `${forecast.todaySpec.shortLabel} (Tomorrow: ${forecast.tomorrowSpec.shortLabel})`
          : 'Clear';
      const cropBits: string[] = [];
      if (ecoReport.flora.plotsGrown > 0) cropBits.push(`${ecoReport.flora.plotsGrown} crops grew`);
      if (ecoReport.flora.plotsBecameReady > 0) {
        cropBits.push(`${ecoReport.flora.plotsBecameReady} ready to harvest`);
      }
      if (ecoReport.flora.plotsWithered > 0) {
        cropBits.push(`${ecoReport.flora.plotsWithered} out-of-season withered`);
      }
      if (ecoReport.flora.plotsAutoWatered > 0) {
        cropBits.push(`${ecoReport.flora.plotsAutoWatered} rain-watered`);
      }
      const yieldText =
        animalReport.livestock.yieldsProducedCount > 0
          ? ` · Barn yielded ${animalReport.livestock.totalUnitsProduced} produce units`
          : '';

      useSimulationStore
        .getState()
        .logWorldEvent(
          `Overnight Nature & Barn: Weather ${weatherLine}${cropBits.length > 0 ? ` · ${cropBits.join(', ')}` : ''}${yieldText} · Wildlife balanced (${ecoReport.wildlife.totalHerbivores} herbivores, ${ecoReport.wildlife.totalPredators} predators).`
        );

      const activeMount = activeAnimalManager.mounts.getActiveMount();
      set((state) => ({
        ecosystemRevision: state.ecosystemRevision + 1,
        animalsRevision: state.animalsRevision + 1,
        isMounted: activeAnimalManager.mounts.getIsMounted(),
        mountStamina: activeMount?.stamina ?? 0,
        mountMaxStamina: activeMount?.maxStamina ?? 100,
        pendingYieldsCount: activeAnimalManager.livestock.getPendingYields().length,
      }));
    },
  });

  simEngine.registerOvernightSystem({
    id: 'population-overnight-reset',
    priority: 20,
    onOvernight: ({ transition, rng }) => {
      const currentPos = get().playerPosition;
      const report = activeLodManager.onOvernightPass(transition, rng, currentPos);
      useSimulationStore
        .getState()
        .logSocialEvent(
          `Overnight Mind & Population Pass: ${report.totalNpcsUpdated.toLocaleString()} NPCs rested · ${report.memoriesPromoted} long-term memories consolidated · ${report.memoriesDecayed} short-term decayed · ${report.birthdaysCelebrated} birthdays.`
        );
      set((state) => ({
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(state.playerPosition, 18),
        npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
        populationRevision: state.populationRevision + 1,
      }));
    },
  });

  simEngine.registerOvernightSystem({
    id: 'family-overnight-pass',
    priority: 25,
    onOvernight: ({ transition, rng }) => {
      const currentPos = get().playerPosition;
      const report = activeFamilyManager.onOvernightPass(transition, rng);
      activeLodManager.resyncAfterDemographicChange(currentPos);

      const highlights: string[] = [];
      if (report.marriagesCelebrated > 0) highlights.push(`${report.marriagesCelebrated} weddings`);
      if (report.birthsDelivered > 0) highlights.push(`${report.birthsDelivered} births`);
      if (report.graduationsCompleted > 0) {
        highlights.push(`${report.graduationsCompleted} apprenticeships graduated`);
      }
      if (report.naturalDeaths > 0) {
        highlights.push(
          `${report.naturalDeaths} passings (${report.inheritancesExecuted} estates inherited)`
        );
      }
      if (report.pioneersImmigrated > 0) {
        highlights.push(`${report.pioneersImmigrated} pioneers arrived`);
      }

      const detail =
        highlights.length > 0
          ? highlights.join(' · ')
          : `${report.educationLessonsTaught} lessons taught across ${report.activeHouseholdsCount} households`;

      useSimulationStore
        .getState()
        .logSocialEvent(
          `Overnight Family & Generations: ${detail} · ${report.livingPopulationCount.toLocaleString()} living residents.`
        );

      set((state) => ({
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(state.playerPosition, 18),
        playerGold: activeEconomyManager.getPlayerGold(),
        populationRevision: state.populationRevision + 1,
        familyRevision: state.familyRevision + 1,
      }));
    },
  });

  simEngine.registerOvernightSystem({
    id: 'economy-overnight-pass',
    priority: 30,
    onOvernight: ({ transition, rng }) => {
      const summary = activeEconomyManager.onOvernightPass(transition, rng);
      const earnedText =
        summary.totalPlayerGoldEarned > 0
          ? ` · You earned +${summary.totalPlayerGoldEarned}g`
          : '';
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Overnight Economy & Caravans: ${summary.market.totalUnitsProduced.toLocaleString()} goods crafted · ${summary.caravans.deliveriesCompleted} caravan deliveries (${summary.caravans.unitsDelivered}u) · World Price Index ${summary.market.worldPriceIndex}${earnedText}.`
        );
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
    },
  });

  const starterMount = activeAnimalManager.mounts.getActiveMount();
  const initialMagicVitals = activeMagicManager.magic.getVitals();
  const isAutoPausedModal = (modal: ActiveModalKind): boolean =>
    modal === 'animals_mounts' || modal === 'magic_grimoire';

  return {
    world: activeWorld,
    playerPosition: { ...activeWorld.spawnPoint },
    facing: 'down',
    activeModal: 'none',
    showDebugOverlay: false,
    showRingOverlay: false,
    showNpcLabels: false,
    streamingMetrics: initialMetrics,
    unlockedWaystoneIds: activeWaystoneSystem.getUnlockedIds(),
    selectedSettlementId: activeWorld.starterSettlementId,
    selectedWaystoneId: null,
    selectedNpcId: initialSelectedNpcId,
    dialogueSession: null,
    lodTelemetry: activeLodManager.getPerformanceTelemetry(),
    nearbyNpcs: initialNearbyNpcs,
    populationRevision: 0,
    economyRevision: 0,
    familyRevision: 0,
    ecosystemRevision: 0,
    animalsRevision: 0,
    magicRevision: 0,
    playerGold: activeEconomyManager.getPlayerGold(),
    playerMana: initialMagicVitals.mana,
    playerMaxMana: initialMagicVitals.maxMana,
    playerEnergy: initialMagicVitals.energy,
    playerMaxEnergy: initialMagicVitals.maxEnergy,
    playerHp: initialMagicVitals.hp,
    playerMaxHp: initialMagicVitals.maxHp,
    selectedSpellId: activeMagicManager.magic.getSelectedSpellId(),
    isMounted: activeAnimalManager.mounts.getIsMounted(),
    isMountSprinting: false,
    mountStamina: starterMount?.stamina ?? 100,
    mountMaxStamina: starterMount?.maxStamina ?? 100,
    pendingYieldsCount: activeAnimalManager.livestock.getPendingYields().length,
    selectedSeedCropId: 'wheat',
    deltaCount: 0,
    npcDeltaCount: 0,
    lastSaveInfo: null,
    statusBanner: null,

    openModal: (modal) => {
      const prev = get().activeModal;
      if (prev === 'dialogue') {
        useSimulationStore.getState().resumeFromDialogue();
      } else if (isAutoPausedModal(prev) && !isAutoPausedModal(modal)) {
        useSimulationStore.getState().resumeFromModal();
      }

      if (isAutoPausedModal(modal) && !isAutoPausedModal(prev)) {
        useSimulationStore.getState().pauseForModal();
      }

      set({
        activeModal: modal,
        dialogueSession: null,
      });
    },

    closeModal: () => {
      const prev = get().activeModal;
      if (prev === 'dialogue') {
        useSimulationStore.getState().resumeFromDialogue();
      } else if (isAutoPausedModal(prev)) {
        useSimulationStore.getState().resumeFromModal();
      }
      set({
        activeModal: 'none',
        dialogueSession: null,
      });
    },

    toggleDebugOverlay: () =>
      set((s) => {
        const next = !s.showDebugOverlay;
        return {
          showDebugOverlay: next,
          showRingOverlay: next,
        };
      }),

    toggleRingOverlay: () =>
      set((s) => ({ showRingOverlay: !s.showRingOverlay })),

    toggleNpcLabels: () =>
      set((s) => ({ showNpcLabels: !s.showNpcLabels })),

    updateViewportTiles: (widthTiles, heightTiles) => {
      const clampedW = Math.max(24, Math.min(110, Math.ceil(widthTiles)));
      const clampedH = Math.max(18, Math.min(80, Math.ceil(heightTiles)));
      if (
        Math.abs(clampedW - currentViewportTiles.widthTiles) < 3 &&
        Math.abs(clampedH - currentViewportTiles.heightTiles) < 3
      ) {
        return;
      }
      currentViewportTiles = { widthTiles: clampedW, heightTiles: clampedH };
      const pos = get().playerPosition;
      const metrics = activeStreamManager.ensureSightRingLoaded(
        pos.x,
        pos.y,
        currentViewportTiles
      );
      activeLodManager.syncWithStreaming(metrics, pos);
      set({
        streamingMetrics: metrics,
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(pos, 18),
      });
    },

    selectSettlement: (id) =>
      set({ selectedSettlementId: id, selectedWaystoneId: null }),

    selectWaystone: (id) =>
      set({ selectedWaystoneId: id, selectedSettlementId: null }),

    selectNpc: (id) => set({ selectedNpcId: id }),

    openNpcProfile: (id) => {
      const prev = get().activeModal;
      if (prev === 'dialogue') {
        useSimulationStore.getState().resumeFromDialogue();
      } else if (isAutoPausedModal(prev)) {
        useSimulationStore.getState().resumeFromModal();
      }
      set({
        selectedNpcId: id,
        activeModal: 'npc_profile',
        dialogueSession: null,
      });
    },

    openDialogueWithNpc: (id) => {
      const prev = get().activeModal;
      if (isAutoPausedModal(prev)) {
        useSimulationStore.getState().resumeFromModal();
      }
      const sim = useSimulationStore.getState();
      sim.pauseForDialogue();
      dialogueTurnCounter += 1;
      const rng = new SeededRNG(
        `${activeWorld.seed}::dlg::${id}::d${sim.clock.totalDaysElapsed}::t${dialogueTurnCounter}`
      );
      const latestNews = sim.chronicle.find((c) => c.kind === 'world')?.message;
      const npcObj = activeLodManager.getNpcById(id);
      const liveMarketQuote =
        npcObj !== undefined
          ? activeEconomyManager.markets.getLiveSpecialtyQuote(
              npcObj.currentSettlementId,
              sim.clock.totalDaysElapsed
            )
          : null;
      const res = activeLodManager.converseWithNpc({
        npcId: id,
        topic: 'opening',
        clock: sim.clock,
        weather: sim.weather,
        tomorrowWeather: sim.tomorrowWeather,
        recentChronicleRumor: latestNews,
        liveMarketQuote,
        rng,
      });
      if (res === null) {
        sim.resumeFromDialogue();
        return;
      }
      sim.logSocialEvent(
        `Spoke with ${res.turn.speakerName} (${res.turn.speakerRole} · ${res.turn.voiceLabel}).`
      );
      set((state) => ({
        selectedNpcId: id,
        activeModal: 'dialogue',
        dialogueSession: {
          npcId: id,
          history: [res.turn],
          latestTurn: res.turn,
          ended: false,
        },
        npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
        populationRevision: state.populationRevision + 1,
      }));
    },

    chooseDialogueTopic: (topic) => {
      const session = get().dialogueSession;
      if (session === null) return;
      const sim = useSimulationStore.getState();
      dialogueTurnCounter += 1;
      const rng = new SeededRNG(
        `${activeWorld.seed}::dlg::${session.npcId}::${topic}::d${sim.clock.totalDaysElapsed}::t${dialogueTurnCounter}`
      );
      const latestNews = sim.chronicle.find((c) => c.kind === 'world')?.message;
      const npcObj = activeLodManager.getNpcById(session.npcId);
      const liveMarketQuote =
        npcObj !== undefined
          ? activeEconomyManager.markets.getLiveSpecialtyQuote(
              npcObj.currentSettlementId,
              sim.clock.totalDaysElapsed
            )
          : null;
      const res = activeLodManager.converseWithNpc({
        npcId: session.npcId,
        topic,
        clock: sim.clock,
        weather: sim.weather,
        tomorrowWeather: sim.tomorrowWeather,
        recentChronicleRumor: latestNews,
        liveMarketQuote,
        rng,
      });
      if (res === null) return;

      if (res.relationship?.milestoneReached) {
        sim.logSocialEvent(
          `Bond Milestone! Reached Heart Tier ${res.relationship.edge.heartTier}/10 with ${res.turn.speakerName}.`
        );
      }

      set((state) => ({
        dialogueSession: {
          npcId: session.npcId,
          history: [...session.history, res.turn],
          latestTurn: res.turn,
          ended: topic === 'farewell',
        },
        npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
        populationRevision: state.populationRevision + 1,
      }));
    },

    giveGiftInDialogue: (itemName) => {
      const session = get().dialogueSession;
      if (session === null) return;
      const sim = useSimulationStore.getState();
      dialogueTurnCounter += 1;
      const rng = new SeededRNG(
        `${activeWorld.seed}::gift::${session.npcId}::${itemName}::t${dialogueTurnCounter}`
      );
      const res = activeLodManager.giveGiftToNpc({
        npcId: session.npcId,
        itemName,
        clock: sim.clock,
        weather: sim.weather,
        tomorrowWeather: sim.tomorrowWeather,
        rng,
      });
      if (res === null) return;

      sim.logSocialEvent(
        `Gifted ${itemName} to ${res.turn.speakerName} (${res.giftResult.reactionTier.toUpperCase()} · Heart ${res.giftResult.relationship.edge.heartTier}/10).`
      );

      set((state) => ({
        dialogueSession: {
          npcId: session.npcId,
          history: [...session.history, res.turn],
          latestTurn: res.turn,
          ended: false,
        },
        npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
        populationRevision: state.populationRevision + 1,
      }));
    },

    interactNearest: () => {
      const state = get();
      const nearWaystone = findNearestWaystoneInRange(
        state.world,
        state.playerPosition,
        2.2
      );
      if (nearWaystone !== null) {
        const newlyUnlocked = activeWaystoneSystem.checkProximityUnlock(
          state.playerPosition.x,
          state.playerPosition.y
        );
        if (newlyUnlocked.length > 0) {
          set({
            unlockedWaystoneIds: activeWaystoneSystem.getUnlockedIds(),
            statusBanner: `Attuned ${nearWaystone.name}! Opening Waystone Map.`,
          });
        }
        set({
          selectedWaystoneId: nearWaystone.id,
          selectedSettlementId: null,
          activeModal: 'world_map',
        });
        return;
      }

      const closestNpc = state.nearbyNpcs[0];
      if (closestNpc !== undefined) {
        get().openDialogueWithNpc(closestNpc.id);
      } else {
        set({
          statusBanner: 'No villagers or Waystones close by — walk toward town to chat.',
        });
      }
    },

    movePlayer: (dx, dy) => {
      const state = get();
      if (dx === 0 && dy === 0) return;
      playerMovedThisFrame = true;

      const facing: FacingDirection =
        Math.abs(dx) >= Math.abs(dy)
          ? dx > 0
            ? 'right'
            : 'left'
          : dy > 0
            ? 'down'
            : 'up';

      const targetX = Math.max(
        2,
        Math.min(state.world.widthTiles - 3, state.playerPosition.x + dx)
      );
      const targetY = Math.max(
        2,
        Math.min(state.world.heightTiles - 3, state.playerPosition.y + dy)
      );

      const tile = activeStreamManager.getTileAt(targetX, targetY);
      let finalX = state.playerPosition.x;
      let finalY = state.playerPosition.y;

      if (tile === undefined || tile.walkable) {
        finalX = targetX;
        finalY = targetY;
      } else {
        const tileX = activeStreamManager.getTileAt(targetX, state.playerPosition.y);
        const tileY = activeStreamManager.getTileAt(state.playerPosition.x, targetY);
        if (dx !== 0 && tileX !== undefined && tileX.walkable) {
          finalX = targetX;
        } else if (dy !== 0 && tileY !== undefined && tileY.walkable) {
          finalY = targetY;
        }
      }

      const nextPos = { x: finalX, y: finalY };
      const landedTile = activeStreamManager.getTileAt(finalX, finalY);
      const isIndoorOrDungeon =
        landedTile !== undefined &&
        (landedTile.feature === 'building_door' || landedTile.feature === 'dungeon_entrance');

      let autoDismountBanner: string | null = null;
      if (isIndoorOrDungeon) {
        const dismounted = activeAnimalManager.mounts.enforceIndoorOrDungeonSafety(
          true,
          lastOutdoorPosition
        );
        if (dismounted) {
          autoDismountBanner = 'Mount safely parked outside building/dungeon entrance.';
        }
      } else {
        lastOutdoorPosition = { ...nextPos };
        activeAnimalManager.mounts.syncMountedPosition(nextPos);
      }

      const nextMetrics = activeStreamManager.update(
        {
          centerX: finalX,
          centerY: finalY,
          ...currentViewportTiles,
        },
        { x: Math.sign(dx), y: Math.sign(dy) }
      );

      activeLodManager.syncWithStreaming(nextMetrics, nextPos);
      syncSimulationWeatherForPos(nextPos);

      const newlyUnlocked: readonly WaystoneNode[] =
        activeWaystoneSystem.checkProximityUnlock(finalX, finalY);

      let nextBanner = autoDismountBanner ?? state.statusBanner;
      if (newlyUnlocked.length > 0) {
        const names = newlyUnlocked.map((w) => w.name).join(', ');
        nextBanner = `Attuned Arcane Waystone: ${names}!`;
        useSimulationStore
          .getState()
          .logWorldEvent(`Waystone unlocked by touch: ${names}. Fast travel enabled.`);
      }

      set({
        playerPosition: nextPos,
        facing,
        isMounted: activeAnimalManager.mounts.getIsMounted(),
        streamingMetrics: nextMetrics,
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: activeLodManager.getNearbyNpcs(nextPos, 18),
        unlockedWaystoneIds:
          newlyUnlocked.length > 0
            ? activeWaystoneSystem.getUnlockedIds()
            : state.unlockedWaystoneIds,
        statusBanner: nextBanner,
      });
    },

    tillCurrentTile: () => {
      const state = get();
      const clock = useSimulationStore.getState().clock;
      const currentDay = clock.totalDaysElapsed;
      const tx = Math.floor(state.playerPosition.x);
      const ty = Math.floor(state.playerPosition.y);
      const regionId = activeEcosystemManager.getRegionAt(state.playerPosition);
      const weather = activeEcosystemManager.weather.getRegionWeather(regionId)?.today ?? 'Sunny';
      const existingPlot = activeEcosystemManager.flora.getPlot(tx, ty);

      // 1. Harvest ready crop straight into Player Satchel
      if (existingPlot !== undefined && existingPlot.readyToHarvest) {
        const harvestRng = new SeededRNG(`${activeWorld.seed}::harvest::${tx},${ty}::d${currentDay}`);
        const res = activeEcosystemManager.flora.harvestPlot(tx, ty, harvestRng);
        if (res.ok && res.itemKey !== undefined && res.quality !== undefined && res.quantity !== undefined) {
          activeEconomyManager.addToPlayerSatchel(res.itemKey, res.quality, res.quantity);
          useSimulationStore.getState().logWorldEvent(res.message);
          set((s) => ({
            ecosystemRevision: s.ecosystemRevision + 1,
            economyRevision: s.economyRevision + 1,
            statusBanner: res.message,
          }));
          return;
        }
      }

      // 2. Clear withered stalks
      if (existingPlot !== undefined && existingPlot.withered) {
        activeEcosystemManager.flora.clearWitheredPlot(tx, ty);
        set((s) => ({
          ecosystemRevision: s.ecosystemRevision + 1,
          statusBanner: `Cleared withered stalks at (${tx}, ${ty}).`,
        }));
        return;
      }

      // 3. Water an existing unwatered crop
      if (existingPlot !== undefined && existingPlot.cropId !== null && !existingPlot.watered) {
        const wRes = activeEcosystemManager.flora.waterPlot(tx, ty);
        set((s) => ({
          ecosystemRevision: s.ecosystemRevision + 1,
          statusBanner: `${wRes.message} Sleep overnight for +1 growth stage.`,
        }));
        return;
      }

      // 4. Till & plant seasonal crop + record ChunkDelta
      const chosenCrop = state.selectedSeedCropId;
      const chosenDef = CROP_DEFINITIONS[chosenCrop];
      const fallbackCrop: CropId =
        chosenDef.isMagical || chosenDef.validSeasons.includes(clock.season)
          ? chosenCrop
          : clock.season === 'Winter'
            ? 'frostbloom'
            : 'wheat';

      const delta = activeStreamManager.applyTileDelta(
        tx,
        ty,
        {
          terrain: 'tilled_soil',
          walkable: true,
          farmable: true,
          feature: 'crop_sprout',
        },
        currentDay
      );

      const plantRes = activeEcosystemManager.flora.plantCrop({
        x: tx,
        y: ty,
        regionId,
        cropId: fallbackCrop,
        season: clock.season,
        currentDay,
        weather,
      });

      for (const listener of invalidationListeners) {
        listener(delta.chunkKey);
      }

      const totalDeltas = Object.keys(activeStreamManager.exportChunkDeltas()).length;
      useSimulationStore
        .getState()
        .logWorldEvent(
          `${plantRes.message} (ChunkDelta [${delta.chunkKey}] · ${WEATHER_SPECS[weather].autoWatersCrops ? 'Rain auto-watered' : 'Tap again to water'}).`
        );

      set((s) => ({
        deltaCount: totalDeltas,
        ecosystemRevision: s.ecosystemRevision + 1,
        streamingMetrics: activeStreamManager.getStreamingMetrics(),
        statusBanner: `${plantRes.message}${plantRes.plot?.watered ? '' : ' Tap again to water!'}`,
      }));
    },

    teleportToWaystone: (targetId) => {
      const result = activeWaystoneSystem.teleportToWaystone(
        targetId,
        activeStreamManager,
        currentViewportTiles
      );

      if (
        !result.ok ||
        result.destination === undefined ||
        result.streamingMetrics === undefined
      ) {
        set({
          statusBanner: result.error ?? 'Waystone teleport failed.',
        });
        return false;
      }

      const destPos = { ...result.destination };
      lastOutdoorPosition = { ...destPos };
      activeAnimalManager.mounts.syncMountedPosition(destPos);
      activeLodManager.syncWithStreaming(result.streamingMetrics, destPos, true);
      syncSimulationWeatherForPos(destPos);
      const refreshedNearby = activeLodManager.getNearbyNpcs(destPos, 18);

      const targetName = result.target?.name ?? targetId;
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Teleported via ${targetName} to (${destPos.x}, ${destPos.y}) — Sight Ring ${result.streamingMetrics.sightCoveragePercent}% loaded · ${activeLodManager.getPerformanceTelemetry().tier0Count} local NPCs materialized.`
        );

      set({
        playerPosition: destPos,
        activeModal: 'none',
        streamingMetrics: result.streamingMetrics,
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: refreshedNearby,
        selectedNpcId: refreshedNearby[0]?.id ?? null,
        selectedWaystoneId: targetId,
        statusBanner: `Warped to ${targetName} — Sight Ring 100% loaded.`,
      });
      return true;
    },

    saveWorld: async () => {
      const state = get();
      const npcDeltas = activeLodManager.exportNpcDeltas();
      const reputationDelta = activeLodManager.reputation.exportSaveState();
      const clockState = getSimulationEngine().clock.getState();
      const economyDelta = activeEconomyManager.exportEconomyDelta();
      const familyDelta = activeFamilyManager.exportFamilyDelta();
      const ecosystemDelta = activeEcosystemManager.exportEcosystemDelta();
      const animalDelta = activeAnimalManager.exportAnimalDelta();
      const magicDelta = activeMagicManager.exportMagicDelta();

      const payload = serializeWorldState({
        slotId: DEFAULT_SAVE_SLOT,
        world: state.world,
        playerPosition: state.playerPosition,
        streamManager: activeStreamManager,
        waystoneSystem: activeWaystoneSystem,
        npcDeltas,
        reputationDelta,
        clockState,
        economyDelta,
        familyDelta,
        ecosystemDelta,
        animalDelta,
        magicDelta,
      });

      const res = await saveWorldToIndexedDB(payload);
      const deltaCount = Object.keys(payload.chunkDeltas).length;
      const npcDeltaCount = Object.keys(payload.npcDeltas).length;
      const kb = (res.bytes / 1024).toFixed(2);
      useSimulationStore
        .getState()
        .logWorldEvent(
          `Saved World Schema v${WORLD_SAVE_SCHEMA_VERSION} to IndexedDB (${kb} KB · ${payload.unlockedWaystoneIds.length} Waystones · ${deltaCount} Chunk Deltas · ${npcDeltaCount} NPC Deltas · Magic, Grimoires, Weapons & Apprenticeships synced).`
        );

      set({
        npcDeltaCount,
        lastSaveInfo: {
          schemaVersion: payload.schemaVersion,
          slotId: res.slotId,
          bytes: res.bytes,
          savedAtIso: payload.savedAtIso,
          deltaCount,
          npcDeltaCount,
        },
        statusBanner: `Saved Schema v2 to IndexedDB (${kb} KB · Magic & Grimoires saved).`,
      });
    },

    loadWorld: async () => {
      const loaded = await loadWorldFromIndexedDB(DEFAULT_SAVE_SLOT);
      if (loaded === null) {
        set({ statusBanner: 'No saved world found in IndexedDB yet.' });
        return;
      }

      activeWorld = generateMacroWorld({
        seed: loaded.metadata.seed,
        chunksX: Math.round(loaded.metadata.widthTiles / loaded.metadata.chunkSize),
        chunksY: Math.round(loaded.metadata.heightTiles / loaded.metadata.chunkSize),
        targetSettlementCount: loaded.metadata.settlementCount,
      });
      activeStreamManager = createStreamManager(activeWorld, loaded.chunkDeltas);
      activeWaystoneSystem = new WaystoneSystem(activeWorld, loaded.unlockedWaystoneIds);

      for (const key of activeStreamManager.getStreamingMetrics().loadedKeys) {
        for (const listener of invalidationListeners) {
          listener(key);
        }
      }

      const metrics = activeStreamManager.ensureSightRingLoaded(
        loaded.playerPosition.x,
        loaded.playerPosition.y,
        currentViewportTiles
      );

      activeLodManager = new LodSimulationManager(activeWorld, activeStreamManager);
      const restoredNpcs = activeLodManager.applyNpcDeltas(
        loaded.npcDeltas,
        loaded.reputationDelta
      );

      activeEconomyManager = new EconomySimulationManager({
        world: activeWorld,
        population: activeLodManager.population,
        pathfinder: activeLodManager.roadPathfinder,
      });
      activeEconomyManager.applyEconomyDelta(loaded.economyDelta);

      activeFamilyManager = createFamilyManager(
        activeWorld,
        activeLodManager,
        activeEconomyManager
      );
      activeFamilyManager.applyFamilyDelta(loaded.familyDelta);

      const loadedSeason = loaded.clockState?.season ?? 'Spring';
      const loadedDay = loaded.clockState?.day ?? 1;
      activeEcosystemManager = new EcosystemManager(activeWorld, loadedSeason, loadedDay);
      activeEcosystemManager.applyEcosystemDelta(loaded.ecosystemDelta);

      activeAnimalManager = new AnimalManager({
        homeSettlementId: activeWorld.starterSettlementId,
        spawnPosition: loaded.playerPosition,
        economy: activeEconomyManager,
        seedStarters: loaded.animalDelta === undefined,
      });
      activeAnimalManager.applyAnimalDelta(loaded.animalDelta);

      activeMagicManager = new MagicWorldManager({
        world: activeWorld,
        population: activeLodManager.population,
        economy: activeEconomyManager,
        relationships: activeLodManager.relationships,
        reputation: activeLodManager.reputation,
        seedStarters: loaded.magicDelta === undefined,
      });
      activeMagicManager.applyMagicDelta(loaded.magicDelta);

      lastOutdoorPosition = { ...loaded.playerPosition };
      activeLodManager.syncWithStreaming(metrics, loaded.playerPosition, true);
      const refreshedNearby = activeLodManager.getNearbyNpcs(loaded.playerPosition, 18);

      if (loaded.clockState !== undefined) {
        useSimulationStore.getState().restoreClockState(loaded.clockState);
      }
      syncSimulationWeatherForPos(loaded.playerPosition);

      const restoredMount = activeAnimalManager.mounts.getActiveMount();
      const restoredMagic = activeMagicManager.magic.getVitals();

      useSimulationStore
        .getState()
        .logWorldEvent(
          `Restored Schema v${loaded.schemaVersion} world "${loaded.metadata.seed}" (${loaded.unlockedWaystoneIds.length} Waystones, ${Object.keys(loaded.chunkDeltas).length} Chunk Deltas, ${restoredNpcs} NPC Deltas, Magic & Grimoires restored).`
        );

      set({
        world: activeWorld,
        playerPosition: { ...loaded.playerPosition },
        streamingMetrics: metrics,
        lodTelemetry: activeLodManager.getPerformanceTelemetry(),
        nearbyNpcs: refreshedNearby,
        selectedNpcId: refreshedNearby[0]?.id ?? null,
        unlockedWaystoneIds: activeWaystoneSystem.getUnlockedIds(),
        deltaCount: Object.keys(loaded.chunkDeltas).length,
        npcDeltaCount: restoredNpcs,
        playerGold: activeEconomyManager.getPlayerGold(),
        playerMana: restoredMagic.mana,
        playerMaxMana: restoredMagic.maxMana,
        playerEnergy: restoredMagic.energy,
        playerMaxEnergy: restoredMagic.maxEnergy,
        playerHp: restoredMagic.hp,
        playerMaxHp: restoredMagic.maxHp,
        selectedSpellId: activeMagicManager.magic.getSelectedSpellId(),
        isMounted: activeAnimalManager.mounts.getIsMounted(),
        mountStamina: restoredMount?.stamina ?? 0,
        mountMaxStamina: restoredMount?.maxStamina ?? 100,
        pendingYieldsCount: activeAnimalManager.livestock.getPendingYields().length,
        populationRevision: get().populationRevision + 1,
        economyRevision: get().economyRevision + 1,
        familyRevision: get().familyRevision + 1,
        ecosystemRevision: get().ecosystemRevision + 1,
        animalsRevision: get().animalsRevision + 1,
        magicRevision: get().magicRevision + 1,
        statusBanner: `Restored Schema v2 save (${restoredNpcs} NPC minds, Nature, Animals, Magic & Grimoires restored).`,
      });
    },

    dismissStatusBanner: () => set({ statusBanner: null }),

    getLoadedChunk: (cx, cy) => activeStreamManager.getChunk(cx, cy),

    isWaystoneUnlocked: (id) => activeWaystoneSystem.isUnlocked(id),

    getNearestSettlement: () => {
      const { world, playerPosition } = get();
      return findNearestSettlement(world, playerPosition).label;
    },

    getNearestSettlementNode: () => {
      const { world, playerPosition } = get();
      const nearest = findNearestSettlement(world, playerPosition);
      return { id: nearest.id, name: nearest.name };
    },

    getCurrentRegionName: () => {
      const { world, playerPosition } = get();
      return findNearestRegionName(world, playerPosition);
    },

    getInteractTargetLabel: () => {
      const { world, playerPosition, nearbyNpcs } = get();
      const ws = findNearestWaystoneInRange(world, playerPosition, 2.2);
      if (ws !== null) {
        return 'Waystone';
      }
      const closest = nearbyNpcs[0];
      if (closest !== undefined) {
        return `Talk: ${closest.givenName}`;
      }
      return 'Talk / Interact';
    },

    getVisibleNpcs: () => activeLodManager.getVisibleRenderSnapshots(),

    getNpcDetail: (id) => activeLodManager.getNpcById(id),

    getNpcPlayerRelationship: (id) => activeLodManager.relationships.getPlayerRelationship(id),

    getNpcSocialCircle: (id) => activeLodManager.getNpcSocialCircleDetails(id),

    getCurrentReputationSummary: () => {
      const { world, playerPosition } = get();
      const nearest = findNearestSettlement(world, playerPosition);
      return activeLodManager.reputation.getSummaryForSettlement(nearest.id);
    },

    getSettlementRoster: (id) => activeLodManager.getSettlementRoster(id),

    getActiveTravelerMarkers: () => activeLodManager.getActiveTravelerMarkers(),

    getSettlementMarket: (id) => activeEconomyManager.markets.getMarket(id),

    getSettlementTreasury: (id) => activeEconomyManager.regional.getTreasury(id),

    getSettlementBusinesses: (id) => activeEconomyManager.regional.getSettlementBusinesses(id),

    getSettlementShopStatuses: (id) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      return activeEconomyManager.markets.getSettlementShopStatuses(id, minuteOfDay);
    },

    getSettlementBankerName: (id) => activeEconomyManager.regional.getSettlementBankerName(id),

    getActiveCaravans: () => activeEconomyManager.tradeRoutes.getCaravans(),

    getRecentCaravanTrades: () => activeEconomyManager.tradeRoutes.getRecentTrades(20),

    getRecentCaravanDisruptions: () => activeEconomyManager.tradeRoutes.getRecentDisruptions(20),

    getRegionalEconomySummaries: () => activeEconomyManager.regional.getRegionalSummaries(),

    getPlayerSatchel: () => activeEconomyManager.getPlayerSatchel(),

    getBankAccount: () => activeEconomyManager.regional.getBankAccount(),

    getPendingConsignments: () => activeEconomyManager.markets.getPendingConsignments('player'),

    getLastOvernightEconomySummary: () => activeEconomyManager.getLastOvernightSummary(),

    buyMarketItem: (settlementId, itemKey, quantity, quality = 'Normal') => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const res = activeEconomyManager.buyItemFromSettlement({
        settlementId,
        itemKey,
        quantity,
        quality,
        minuteOfDay,
      });
      if (!res.ok) {
        return { ok: false, message: res.reason ?? 'Purchase failed.' };
      }
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
      return {
        ok: true,
        message: `Bought ${res.quantity}x (${res.quality}) for ${res.netGold}g (incl. ${res.taxGold}g town tax).`,
      };
    },

    sellMarketItem: (settlementId, itemKey, quantity, quality = 'Normal') => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const res = activeEconomyManager.sellItemToSettlement({
        settlementId,
        itemKey,
        quantity,
        quality,
        minuteOfDay,
      });
      if (!res.ok) {
        return { ok: false, message: res.reason ?? 'Sale failed.' };
      }
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
      return {
        ok: true,
        message: `Sold ${res.quantity}x (${res.quality}) for +${res.netGold}g (tax ${res.taxGold}g).`,
      };
    },

    consignMarketItem: (settlementId, itemKey, quality, quantity) => {
      const currentDay = useSimulationStore.getState().clock.totalDaysElapsed;
      const feedback = activeEconomyManager.consignPlayerItem({
        settlementId,
        itemKey,
        quality,
        quantity,
        currentDay,
      });
      if (feedback.ok) {
        set((state) => ({
          economyRevision: state.economyRevision + 1,
        }));
      }
      return feedback;
    },

    depositBankGold: (settlementId, amountGold) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const res = activeEconomyManager.depositPlayerGoldToBank({
        settlementId,
        amountGold,
        minuteOfDay,
      });
      if (!res.ok) {
        return { ok: false, message: res.reason ?? 'Deposit failed.' };
      }
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
      return {
        ok: true,
        message: `Deposited ${amountGold}g into Realm Bank (Balance: ${res.newBankBalance.toLocaleString()}g).`,
      };
    },

    withdrawBankGold: (settlementId, amountGold) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const res = activeEconomyManager.withdrawPlayerGoldFromBank({
        settlementId,
        amountGold,
        minuteOfDay,
      });
      if (!res.ok) {
        return { ok: false, message: res.reason ?? 'Withdrawal failed.' };
      }
      set((state) => ({
        playerGold: activeEconomyManager.getPlayerGold(),
        economyRevision: state.economyRevision + 1,
      }));
      return {
        ok: true,
        message: `Withdrew ${amountGold}g from Realm Bank (Balance: ${res.newBankBalance.toLocaleString()}g).`,
      };
    },

    depositVaultItem: (settlementId, itemKey, quality, quantity) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const feedback = activeEconomyManager.depositSatchelItemToVault({
        settlementId,
        itemKey,
        quality,
        quantity,
        minuteOfDay,
      });
      if (feedback.ok) {
        set((state) => ({ economyRevision: state.economyRevision + 1 }));
      }
      return feedback;
    },

    withdrawVaultItem: (settlementId, itemKey, quality, quantity) => {
      const minuteOfDay = useSimulationStore.getState().clock.minuteOfDay;
      const feedback = activeEconomyManager.withdrawVaultItemToSatchel({
        settlementId,
        itemKey,
        quality,
        quantity,
        minuteOfDay,
      });
      if (feedback.ok) {
        set((state) => ({ economyRevision: state.economyRevision + 1 }));
      }
      return feedback;
    },

    foundPlayerBusiness: (settlementId, name, kind, initialCapitalGold) => {
      const currentDay = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeEconomyManager.foundPlayerBusinessWithGold({
        settlementId,
        name,
        kind,
        initialCapitalGold,
        currentDay,
      });
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((state) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          economyRevision: state.economyRevision + 1,
        }));
      }
      return { ok: res.ok, message: res.message };
    },

    getFamilyTreeSnapshot: (npcId) => activeFamilyManager.getFamilyTreeSnapshot(npcId),

    getNpcFamilyMember: (npcId) => activeFamilyManager.getMemberRecord(npcId),

    getPlayerCourtshipState: () => activeFamilyManager.getPlayerCourtshipState(),

    getLastOvernightFamilyReport: () => activeFamilyManager.getLastOvernightReport(),

    beginCourtshipWithNpc: (npcId) => {
      const clock = useSimulationStore.getState().clock;
      const res = activeFamilyManager.beginCourtshipWithNpc(npcId, clock);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.reason);
        set((state) => ({
          familyRevision: state.familyRevision + 1,
          populationRevision: state.populationRevision + 1,
          statusBanner: res.reason,
        }));
      }
      return res;
    },

    proposeMarriageToNpc: (npcId, playerSurname = 'Wayfarer') => {
      const clock = useSimulationStore.getState().clock;
      const res = activeFamilyManager.proposeMarriageToNpc(npcId, clock, playerSurname);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.reason);
        set((state) => ({
          familyRevision: state.familyRevision + 1,
          populationRevision: state.populationRevision + 1,
          statusBanner: res.reason,
        }));
      }
      return res;
    },

    // === Phase 6 Nature, 28-Day Seasons, Livestock, Companion Pets & Riding Mounts ===
    getCurrentRegionId: () => activeEcosystemManager.getRegionAt(get().playerPosition),

    getCurrentRegionForecast: () => activeEcosystemManager.getForecastAt(get().playerPosition),

    getCurrentWeatherType: () =>
      activeEcosystemManager.getForecastAt(get().playerPosition)?.today ?? 'Sunny',

    getAllRegionWeather: () => activeEcosystemManager.weather.getAllRegionWeather(),

    getAllFarmPlots: () => activeEcosystemManager.flora.getAllPlots(),

    getAllRegionReserves: () => activeEcosystemManager.flora.getAllRegionReserves(),

    getCurrentRegionWildlife: () => {
      const regId = activeEcosystemManager.getRegionAt(get().playerPosition);
      return activeEcosystemManager.wildlife.getRegionWildlife(regId);
    },

    getAllRegionWildlife: () => activeEcosystemManager.wildlife.getAllRegionWildlife(),

    getCurrentRegionTameEncounters: () => {
      const regId = activeEcosystemManager.getRegionAt(get().playerPosition);
      return activeEcosystemManager.wildlife.getTameableEncountersInRegion(regId);
    },

    getLastOvernightEcosystemReport: () => activeEcosystemManager.getLastOvernightReport(),

    setSelectedSeedCropId: (cropId) => set({ selectedSeedCropId: cropId }),

    plantCropAtCurrentTile: (cropId) => {
      const state = get();
      const clock = useSimulationStore.getState().clock;
      const tx = Math.floor(state.playerPosition.x);
      const ty = Math.floor(state.playerPosition.y);
      const regionId = activeEcosystemManager.getRegionAt(state.playerPosition);
      const weather = activeEcosystemManager.weather.getRegionWeather(regionId)?.today ?? 'Sunny';
      const targetCrop = cropId ?? state.selectedSeedCropId;

      const res = activeEcosystemManager.flora.plantCrop({
        x: tx,
        y: ty,
        regionId,
        cropId: targetCrop,
        season: clock.season,
        currentDay: clock.totalDaysElapsed,
        weather,
      });

      if (res.ok) {
        const delta = activeStreamManager.applyTileDelta(
          tx,
          ty,
          { terrain: 'tilled_soil', walkable: true, farmable: true, feature: 'crop_sprout' },
          clock.totalDaysElapsed
        );
        for (const listener of invalidationListeners) {
          listener(delta.chunkKey);
        }
        set((s) => ({
          deltaCount: Object.keys(activeStreamManager.exportChunkDeltas()).length,
          ecosystemRevision: s.ecosystemRevision + 1,
          statusBanner: res.message,
        }));
      }
      return { ok: res.ok, message: res.message };
    },

    waterPlotAt: (x, y) => {
      const res = activeEcosystemManager.flora.waterPlot(x, y);
      if (res.ok) {
        set((s) => ({ ecosystemRevision: s.ecosystemRevision + 1 }));
      }
      return res;
    },

    waterAllFarmPlots: () => {
      const count = activeEcosystemManager.flora.waterAllPlots();
      const message =
        count > 0
          ? `Watered ${count} farm plot${count === 1 ? '' : 's'} — ready to grow overnight!`
          : 'All tilled farm plots are already watered.';
      if (count > 0) {
        set((s) => ({ ecosystemRevision: s.ecosystemRevision + 1, statusBanner: message }));
      }
      return { ok: count > 0, message };
    },

    harvestPlotAt: (x, y) => {
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const rng = new SeededRNG(`${activeWorld.seed}::harvest::${x},${y}::d${day}`);
      const res = activeEcosystemManager.flora.harvestPlot(x, y, rng);
      if (res.ok && res.itemKey !== undefined && res.quality !== undefined && res.quantity !== undefined) {
        activeEconomyManager.addToPlayerSatchel(res.itemKey, res.quality, res.quantity);
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          ecosystemRevision: s.ecosystemRevision + 1,
          economyRevision: s.economyRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    getAllLivestock: () => activeAnimalManager.livestock.getAllLivestock(),

    getLivestockHayStock: () => activeAnimalManager.livestock.getHayStock(),

    getPendingLivestockYields: () => activeAnimalManager.livestock.getPendingYields(),

    getLastOvernightAnimalsReport: () => activeAnimalManager.getLastOvernightReport(),

    buyLivestockHay: (units) => {
      const res = activeAnimalManager.buyHay(units);
      if (res.ok) {
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    buyLivestockAnimal: (species, customName) => {
      const state = get();
      const nearest = findNearestSettlement(state.world, state.playerPosition);
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeAnimalManager.buyLivestock({
        species,
        name: customName,
        settlementId: nearest.id,
        currentDay: day,
      });
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    feedLivestockAnimal: (id) => {
      const res = activeAnimalManager.livestock.feedAnimal(id);
      if (res.ok) {
        set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      }
      return res;
    },

    feedAllLivestockAnimals: () => {
      const res = activeAnimalManager.livestock.feedAllAnimals();
      if (res.ok) {
        set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      }
      return res;
    },

    petLivestockAnimal: (id) => {
      const res = activeAnimalManager.livestock.petOrBrushAnimal(id);
      if (res.ok) {
        set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      }
      return res;
    },

    toggleLivestockGrazing: (id) => {
      const animal = activeAnimalManager.livestock.getLivestockById(id);
      if (animal === undefined) return { ok: false, message: 'Livestock not found.' };
      const weather = get().getCurrentWeatherType();
      const season = useSimulationStore.getState().clock.season;
      const res = activeAnimalManager.livestock.setOutdoorGrazing(
        id,
        !animal.grazingOutside,
        weather,
        season
      );
      if (res.ok) {
        set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      }
      return res;
    },

    setAllLivestockGrazing: (grazingOutside) => {
      const res = activeAnimalManager.livestock.setAllOutdoorGrazing(grazingOutside);
      set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      return res;
    },

    collectLivestockYield: (yieldId) => {
      const res = activeAnimalManager.collectSingleLivestockYieldToSatchel(yieldId);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
          pendingYieldsCount: activeAnimalManager.livestock.getPendingYields().length,
        }));
      }
      return res;
    },

    collectAllLivestockYields: () => {
      const res = activeAnimalManager.collectAllLivestockYieldsToSatchel();
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
          pendingYieldsCount: activeAnimalManager.livestock.getPendingYields().length,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    getAllPets: () => activeAnimalManager.pets.getAllPets(),

    getActivePet: () => activeAnimalManager.pets.getActivePet(),

    getActivePetBonuses: () => activeAnimalManager.pets.getActivePetBonuses(),

    getWildTamingProgress: (speciesId, kind) =>
      kind === 'pet'
        ? activeAnimalManager.pets.getTamingProgress(speciesId)
        : activeAnimalManager.mounts.getWildMountTamingProgress(speciesId),

    adoptPet: (species, customName) => {
      const state = get();
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeAnimalManager.adoptCompanionPet({
        species,
        name: customName,
        spawnPos: state.playerPosition,
        currentDay: day,
      });
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    attemptTameWild: (wildSpeciesId, offeredItemKey, kind) => {
      const state = get();
      const clock = useSimulationStore.getState().clock;
      const regId = activeEcosystemManager.getRegionAt(state.playerPosition);
      const rng = new SeededRNG(
        `${activeWorld.seed}::tame::${wildSpeciesId}::d${clock.totalDaysElapsed}::r${state.animalsRevision}`
      );
      const res = activeAnimalManager.tameWildCreatureWithFood({
        wildSpeciesId,
        offeredItemKey,
        spawnPos: state.playerPosition,
        currentDay: clock.totalDaysElapsed,
        rng,
        kind,
        consumeFromSatchel: false,
      });
      if (res.ok) {
        if (res.completed) {
          activeEcosystemManager.wildlife.recordCreatureTamed(regId, wildSpeciesId);
          useSimulationStore.getState().logWorldEvent(res.message);
        }
        set((s) => ({
          animalsRevision: s.animalsRevision + 1,
          ecosystemRevision: s.ecosystemRevision + 1,
        }));
      }
      return res;
    },

    renamePet: (id, newName) => {
      const res = activeAnimalManager.pets.renamePet(id, newName);
      if (res.ok) set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      return res;
    },

    setPetCommand: (id, command) => {
      const res = activeAnimalManager.pets.setPetCommand(id, command);
      if (res.ok) set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      return res;
    },

    setActivePet: (id) => {
      const res = activeAnimalManager.pets.setActivePet(id);
      if (res.ok) set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      return res;
    },

    feedPet: (id) => {
      const res = activeAnimalManager.pets.feedPet(id, true);
      if (res.ok) set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      return res;
    },

    petCompanion: (id) => {
      const res = activeAnimalManager.pets.petCompanion(id);
      if (res.ok) set((s) => ({ animalsRevision: s.animalsRevision + 1 }));
      return res;
    },

    getAllMounts: () => activeAnimalManager.mounts.getAllMounts(),

    getActiveMount: () => activeAnimalManager.mounts.getActiveMount(),

    getEffectiveMoveSpeedMultiplier: (isSprinting) => {
      const pos = get().playerPosition;
      const tile = activeStreamManager.getTileAt(pos.x, pos.y);
      const weather = activeEcosystemManager.getForecastAt(pos)?.today;
      return activeAnimalManager.mounts.getEffectiveSpeedMultiplier({
        terrain: tile?.terrain,
        weather,
        isSprinting,
      });
    },

    setMountSprinting: (sprinting) => {
      if (get().isMountSprinting !== sprinting) {
        set({ isMountSprinting: sprinting });
      }
    },

    toggleMountActive: () => {
      const state = get();
      const tile = activeStreamManager.getTileAt(state.playerPosition.x, state.playerPosition.y);
      const isIndoorOrDungeon =
        tile !== undefined &&
        (tile.feature === 'building_door' || tile.feature === 'dungeon_entrance');

      const res = activeAnimalManager.mounts.getIsMounted()
        ? activeAnimalManager.mounts.dismount(state.playerPosition)
        : activeAnimalManager.mounts.mountActive({
            playerPosition: state.playerPosition,
            isInsideBuildingOrDungeon: isIndoorOrDungeon,
          });

      const activeMount = activeAnimalManager.mounts.getActiveMount();
      set((s) => ({
        isMounted: activeAnimalManager.mounts.getIsMounted(),
        isMountSprinting: activeAnimalManager.mounts.getIsMounted() ? s.isMountSprinting : false,
        mountStamina: activeMount?.stamina ?? 0,
        mountMaxStamina: activeMount?.maxStamina ?? 100,
        animalsRevision: s.animalsRevision + 1,
        statusBanner: res.message,
      }));
      return res;
    },

    whistleSummonMount: () => {
      const state = get();
      const tile = activeStreamManager.getTileAt(state.playerPosition.x, state.playerPosition.y);
      const isIndoorOrDungeon =
        tile !== undefined &&
        (tile.feature === 'building_door' || tile.feature === 'dungeon_entrance');
      const res = activeAnimalManager.mounts.whistleSummon({
        playerPosition: state.playerPosition,
        isInsideBuildingOrDungeon: isIndoorOrDungeon,
      });
      set((s) => ({
        animalsRevision: s.animalsRevision + 1,
        statusBanner: res.message,
      }));
      return res;
    },

    setActiveMount: (id) => {
      const res = activeAnimalManager.mounts.setActiveMount(id);
      const activeMount = activeAnimalManager.mounts.getActiveMount();
      if (res.ok) {
        set((s) => ({
          mountStamina: activeMount?.stamina ?? 0,
          mountMaxStamina: activeMount?.maxStamina ?? 100,
          animalsRevision: s.animalsRevision + 1,
        }));
      }
      return res;
    },

    buyMount: (type, customName) => {
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeAnimalManager.buyMountFromStable({
        type,
        name: customName,
        outdoorPosition: lastOutdoorPosition,
        currentDay: day,
      });
      if (res.ok) {
        const activeMount = activeAnimalManager.mounts.getActiveMount();
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          mountStamina: activeMount?.stamina ?? 0,
          mountMaxStamina: activeMount?.maxStamina ?? 100,
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    rentDailyMount: (type) => {
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeAnimalManager.rentDailyMountFromStable({
        type,
        outdoorPosition: lastOutdoorPosition,
        currentDay: day,
      });
      if (res.ok) {
        const activeMount = activeAnimalManager.mounts.getActiveMount();
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          mountStamina: activeMount?.stamina ?? 0,
          mountMaxStamina: activeMount?.maxStamina ?? 100,
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    sellMount: (id) => {
      const res = activeAnimalManager.sellMountToStable(id);
      if (res.ok) {
        const activeMount = activeAnimalManager.mounts.getActiveMount();
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          isMounted: activeAnimalManager.mounts.getIsMounted(),
          mountStamina: activeMount?.stamina ?? 0,
          mountMaxStamina: activeMount?.maxStamina ?? 100,
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    boardMountAtStable: (id) => {
      const state = get();
      const nearest = findNearestSettlement(state.world, state.playerPosition);
      const res = activeAnimalManager.boardMountWithFee(id, nearest.id);
      if (res.ok) {
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          isMounted: activeAnimalManager.mounts.getIsMounted(),
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    retrieveMountFromStable: (id) => {
      const res = activeAnimalManager.mounts.retrieveMountFromStable(id, lastOutdoorPosition);
      const activeMount = activeAnimalManager.mounts.getActiveMount();
      if (res.ok) {
        set((s) => ({
          mountStamina: activeMount?.stamina ?? 0,
          mountMaxStamina: activeMount?.maxStamina ?? 100,
          animalsRevision: s.animalsRevision + 1,
        }));
      }
      return res;
    },

    feedMountForBond: (id) => {
      const res = activeAnimalManager.mounts.feedMountForBond(id);
      const activeMount = activeAnimalManager.mounts.getActiveMount();
      if (res.ok) {
        set((s) => ({
          mountStamina: activeMount?.stamina ?? 0,
          mountMaxStamina: activeMount?.maxStamina ?? 100,
          animalsRevision: s.animalsRevision + 1,
        }));
      }
      return res;
    },

    packItemToSaddlebag: (mountId, itemKey, quality, quantity) => {
      const res = activeAnimalManager.transferSatchelToSaddlebag({
        mountId,
        itemKey,
        quality,
        quantity,
      });
      if (res.ok) {
        set((s) => ({
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    unpackItemFromSaddlebag: (mountId, itemKey, quality, quantity) => {
      const res = activeAnimalManager.transferSaddlebagToSatchel({
        mountId,
        itemKey,
        quality,
        quantity,
      });
      if (res.ok) {
        set((s) => ({
          animalsRevision: s.animalsRevision + 1,
          economyRevision: s.economyRevision + 1,
        }));
      }
      return res;
    },

    // =========================================================================
    // PHASE 7: MASSIVE MAGIC (100+ SPELLS), WEAPONS, GRIMOIRES & MASTERS
    // =========================================================================
    getMagicVitals: () => activeMagicManager.magic.getVitals(),
    getMagicBuffs: () => activeMagicManager.magic.getBuffs(),
    getActiveSpellCast: () => activeMagicManager.magic.getActiveCast(),
    getActiveSpellVfx: () => activeMagicManager.magic.getActiveVfx(),
    getAllCatalogSpells: () => activeMagicManager.magic.getAllCatalogSpells(),
    getLearnedSpells: () => activeMagicManager.magic.getLearnedSpells(),
    getLearnedSpellIds: () => activeMagicManager.magic.getLearnedSpellIds(),
    getHotbarSpellIds: () => activeMagicManager.magic.getHotbarSpellIds(),
    getSpellMastery: (spellId) => activeMagicManager.magic.getSpellMastery(spellId),
    getEffectiveSpellMetrics: (spellId) => activeMagicManager.magic.getEffectiveSpellMetrics(spellId),
    getSpellCooldownRemaining: (spellId) => activeMagicManager.magic.getSpellCooldownRemaining(spellId),
    getBranchProficiencies: () => activeMagicManager.magic.getAllBranchProficiencies(),
    getAvailableManaCrystalCount: () => activeMagicManager.getAvailableManaCrystalCount(),
    getLastOvernightMagicReport: () => activeMagicManager.getLastOvernightReport(),

    selectActiveSpell: (spellId) => {
      if (activeMagicManager.magic.selectSpell(spellId)) {
        set((s) => ({
          selectedSpellId: activeMagicManager.magic.getSelectedSpellId(),
          magicRevision: s.magicRevision + 1,
        }));
      }
    },

    equipSpellToHotbar: (spellId, slotIndex) => {
      if (activeMagicManager.magic.equipSpellToHotbar(spellId, slotIndex)) {
        set((s) => ({
          selectedSpellId: activeMagicManager.magic.getSelectedSpellId(),
          magicRevision: s.magicRevision + 1,
        }));
      }
    },

    castSpellNow: (spellId, instant = true) => {
      const state = get();
      const targetSpellId = spellId ?? state.selectedSpellId;
      if (targetSpellId === null) {
        return { ok: false, message: 'No spell selected on hotbar.' };
      }
      const dir =
        state.facing === 'up'
          ? { dx: 0, dy: -4 }
          : state.facing === 'down'
            ? { dx: 0, dy: 4 }
            : state.facing === 'left'
              ? { dx: -4, dy: 0 }
              : { dx: 4, dy: 0 };
      const nearest = findNearestSettlement(state.world, state.playerPosition);
      const settlement = state.world.settlementById.get(nearest.id);
      const isInLawfulCity =
        settlement !== undefined &&
        Math.hypot(
          settlement.center.x - state.playerPosition.x,
          settlement.center.y - state.playerPosition.y
        ) <= settlement.radius + 4;

      const outcome = activeMagicManager.magic.castSpell({
        spellId: targetSpellId,
        origin: state.playerPosition,
        targetPos: {
          x: state.playerPosition.x + dir.dx,
          y: state.playerPosition.y + dir.dy,
        },
        isInLawfulCity,
        instantResolve: instant,
        hooks: buildSpellWorldHooks(),
      });

      const v = activeMagicManager.magic.getVitals();
      if (outcome.ok) {
        useSimulationStore.getState().logWorldEvent(outcome.message);
      }
      set((s) => ({
        playerMana: v.mana,
        playerMaxMana: v.maxMana,
        playerEnergy: v.energy,
        playerMaxEnergy: v.maxEnergy,
        playerHp: v.hp,
        playerMaxHp: v.maxHp,
        magicRevision: s.magicRevision + 1,
        statusBanner: outcome.message,
      }));
      return outcome;
    },

    consumeMagicSatchelItem: (itemKey) => {
      const res = activeMagicManager.drinkOrEatConsumableFromSatchel(itemKey);
      const v = activeMagicManager.magic.getVitals();
      set((s) => ({
        playerMana: v.mana,
        playerMaxMana: v.maxMana,
        playerEnergy: v.energy,
        playerMaxEnergy: v.maxEnergy,
        playerHp: v.hp,
        playerMaxHp: v.maxHp,
        magicRevision: s.magicRevision + 1,
        economyRevision: s.economyRevision + 1,
        statusBanner: res.message,
      }));
      return res;
    },

    getOwnedWeapons: () => activeMagicManager.enchanting.getOwnedWeapons(),
    getEquippedWeaponStats: () => {
      const equipped = activeMagicManager.enchanting.getEquippedWeapon();
      if (equipped === null) return null;
      const buffs = activeMagicManager.magic.getBuffs();
      return activeMagicManager.enchanting.getComputedWeaponStats(equipped.instanceId, {
        element: buffs.weaponInfusionElement,
        bonusDamage: buffs.weaponInfusionBonusDamage,
      });
    },
    getWeaponStatsById: (instanceId) => {
      const buffs = activeMagicManager.magic.getBuffs();
      return activeMagicManager.enchanting.getComputedWeaponStats(instanceId, {
        element: buffs.weaponInfusionElement,
        bonusDamage: buffs.weaponInfusionBonusDamage,
      });
    },
    getOwnedRunes: () => activeMagicManager.enchanting.getOwnedRunes(),
    getWeaponArtCooldownRemaining: (instanceId) =>
      activeMagicManager.enchanting.getWeaponArtCooldownRemaining(instanceId),

    equipMagicWeapon: (instanceId) => {
      const res = activeMagicManager.enchanting.equipWeapon(instanceId);
      if (res.ok) {
        set((s) => ({ magicRevision: s.magicRevision + 1, statusBanner: res.message }));
      }
      return res;
    },

    buyMagicWeapon: (weaponKey) => {
      const res = activeMagicManager.buyMagicWeapon(weaponKey);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    buyRuneCrystal: (runeId) => {
      const res = activeMagicManager.buyRune(runeId);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    socketRuneIntoWeapon: (instanceId, runeId) => {
      const res = activeMagicManager.enchanting.socketRune(instanceId, runeId);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({ magicRevision: s.magicRevision + 1, statusBanner: res.message }));
      }
      return res;
    },

    unsocketRuneFromWeapon: (instanceId, socketIndex) => {
      const res = activeMagicManager.enchanting.unsocketRune(instanceId, socketIndex);
      if (res.ok) {
        set((s) => ({ magicRevision: s.magicRevision + 1, statusBanner: res.message }));
      }
      return res;
    },

    enhanceMagicWeapon: (instanceId, mode) => {
      const res = activeMagicManager.enhanceWeapon(instanceId, mode);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    enchantMagicWeaponElement: (instanceId, element) => {
      const res = activeMagicManager.enchantWeaponElement(instanceId, element);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    executeEquippedWeaponArt: () => {
      const res = activeMagicManager.executeEquippedWeaponArt();
      const v = activeMagicManager.magic.getVitals();
      if (res.ok) {
        activeMagicManager.magic.emitCustomVfx({
          label: res.artName ?? 'Weapon Art',
          origin: get().playerPosition,
          radiusTiles: Math.min(5, res.rangeTiles ?? 3.5),
          color: res.vfxColor ?? '#f59e0b',
          pattern: 'ring',
        });
        useSimulationStore.getState().logWorldEvent(res.message);
      }
      set((s) => ({
        playerMana: v.mana,
        playerMaxMana: v.maxMana,
        playerEnergy: v.energy,
        playerMaxEnergy: v.maxEnergy,
        magicRevision: s.magicRevision + 1,
        statusBanner: res.message,
      }));
      return res;
    },

    getAllBookAccessEvaluations: () => activeMagicManager.getAllBookAccessEvaluations(),
    getAllGuildMemberships: () => activeMagicManager.grimoires.getAllGuildMemberships(),
    hasStudiedBookChapter: (bookId, chapterNumber) =>
      activeMagicManager.grimoires.hasStudiedChapter(bookId, chapterNumber),

    joinRealmGuild: (membershipId) => {
      const res = activeMagicManager.joinGuild(membershipId);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          populationRevision: s.populationRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    promoteRealmGuildRank: (membershipId) => {
      const res = activeMagicManager.promoteGuildRank(membershipId);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          populationRevision: s.populationRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    purchaseGrimoireBook: (bookId) => {
      const res = activeMagicManager.purchaseBook(bookId);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    borrowGuildGrimoire: (bookId) => {
      const res = activeMagicManager.borrowBookFromGuildLibrary(bookId);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          magicRevision: s.magicRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    discoverDungeonGrimoire: (bookId, dungeonRank) => {
      const res = activeMagicManager.discoverDungeonRelic(bookId, dungeonRank);
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
        set((s) => ({
          magicRevision: s.magicRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    studyGrimoireChapter: (bookId, chapterNumber) => {
      const res = activeMagicManager.studyBookChapter(bookId, chapterNumber);
      const v = activeMagicManager.magic.getVitals();
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
      }
      set((s) => ({
        playerMana: v.mana,
        playerMaxMana: v.maxMana,
        playerEnergy: v.energy,
        playerMaxEnergy: v.maxEnergy,
        magicRevision: s.magicRevision + 1,
        statusBanner: res.message,
      }));
      return res;
    },

    invokeSpellScrollBook: (bookId, mode) => {
      const state = get();
      const nearest = findNearestSettlement(state.world, state.playerPosition);
      const settlement = state.world.settlementById.get(nearest.id);
      const isInLawfulCity =
        settlement !== undefined &&
        Math.hypot(
          settlement.center.x - state.playerPosition.x,
          settlement.center.y - state.playerPosition.y
        ) <= settlement.radius + 4;
      const res = activeMagicManager.useScroll({
        bookId,
        mode,
        origin: state.playerPosition,
        isInLawfulCity,
        hooks: buildSpellWorldHooks(),
      });
      const v = activeMagicManager.magic.getVitals();
      if (res.ok) {
        useSimulationStore.getState().logWorldEvent(res.message);
      }
      set((s) => ({
        playerMana: v.mana,
        playerMaxMana: v.maxMana,
        playerEnergy: v.energy,
        playerMaxEnergy: v.maxEnergy,
        playerHp: v.hp,
        playerMaxHp: v.maxHp,
        magicRevision: s.magicRevision + 1,
        statusBanner: res.message,
      }));
      return res;
    },

    getAllGrandMasters: () => activeMagicManager.apprenticeships.getAllMasters(),
    getGrandMasterByNpcId: (npcId) => activeMagicManager.apprenticeships.getMasterByNpcId(npcId),
    getAllApprenticeships: () => activeMagicManager.apprenticeships.getAllApprenticeships(),
    getApprenticeshipForMaster: (masterId) =>
      activeMagicManager.apprenticeships.getApprenticeship(masterId),
    getBestApprenticeDiscountRatio: () =>
      activeMagicManager.apprenticeships.getBestDiscountRatio(),
    evaluateMasterEligibility: (masterId) =>
      activeMagicManager.evaluateMasterEligibility(masterId),

    attemptMasterTrial: (masterId) => {
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeMagicManager.attemptMasterInitiationTrial(masterId, day);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          populationRevision: s.populationRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    requestMasterApprenticeship: (masterId) => {
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeMagicManager.requestMasterApprenticeship(masterId, day);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.message);
        set((s) => ({
          magicRevision: s.magicRevision + 1,
          populationRevision: s.populationRevision + 1,
          npcDeltaCount: Object.keys(activeLodManager.exportNpcDeltas()).length,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    trainWithGrandMaster: (masterId) => {
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeMagicManager.trainWithMaster(masterId, day);
      const v = activeMagicManager.magic.getVitals();
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          playerMana: v.mana,
          playerMaxMana: v.maxMana,
          playerEnergy: v.energy,
          playerMaxEnergy: v.maxEnergy,
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          populationRevision: s.populationRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },

    completeMasterTask: (masterId, taskId) => {
      const day = useSimulationStore.getState().clock.totalDaysElapsed;
      const res = activeMagicManager.completeMasterSuccessionTask(masterId, taskId, day);
      if (res.ok) {
        useSimulationStore.getState().logSocialEvent(res.message);
        set((s) => ({
          playerGold: activeEconomyManager.getPlayerGold(),
          magicRevision: s.magicRevision + 1,
          economyRevision: s.economyRevision + 1,
          populationRevision: s.populationRevision + 1,
          statusBanner: res.message,
        }));
      }
      return res;
    },
  };
});
