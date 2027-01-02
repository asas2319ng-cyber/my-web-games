import { describe, expect, it } from 'vitest';
import {
  BOOK_BY_KEY,
  BOOK_KINDS,
  EconomySimulationManager,
  LodSimulationManager,
  MagicWorldManager,
  READABLE_BOOK_CATALOG,
  getSpellByKeyOrThrow,
} from '@/simulation';
import { WorldSavePayloadSchema } from '@/data/schemas/worldSchema';
import { serializeWorldState } from '@/persistence/worldSerializer';
import { ChunkStreamManager, WaystoneSystem, generateMacroWorld } from '@/world';

function createMagicTestHarness(seed = 'phase7-grimoire-seed') {
  const world = generateMacroWorld({ seed, targetSettlementCount: 64 });
  const stream = new ChunkStreamManager(world);
  const waystones = new WaystoneSystem(world);
  const lod = new LodSimulationManager(world, stream);
  const economy = new EconomySimulationManager({
    world,
    population: lod.population,
    pathfinder: lod.roadPathfinder,
  });
  economy.creditPlayerGold(1500);
  const manager = new MagicWorldManager({
    world,
    population: lod.population,
    economy,
    relationships: lod.relationships,
    reputation: lod.reputation,
    seedStarters: true,
  });
  return { world, stream, waystones, lod, economy, manager };
}

describe('Phase 7 — Readable Grimoires (3 Types, 4 Access Gates) & Master-Disciple System', () => {
  it('provides all 3 book types (SpellScroll, SpellTome, Grimoire) across all 4 access gates and 11 Grand Masters', () => {
    const { manager } = createMagicTestHarness();
    for (const kind of BOOK_KINDS) {
      expect(READABLE_BOOK_CATALOG.some((b) => b.bookKind === kind)).toBe(true);
    }

    const gates = new Set(READABLE_BOOK_CATALOG.map((b) => b.accessGate.kind));
    expect(gates.has('shop_purchase')).toBe(true);
    expect(gates.has('guild_membership')).toBe(true);
    expect(gates.has('master_apprenticeship')).toBe(true);
    expect(gates.has('dungeon_drop')).toBe(true);

    // All 11 living Grand Masters seeded deterministically onto real world NPCs
    const masters = manager.apprenticeships.getAllMasters();
    expect(masters).toHaveLength(11);
    const npcIds = new Set(masters.map((m) => m.npcId));
    expect(npcIds.size).toBe(11);
  });

  it('strictly blocks non-members from Guild-gated Grimoires until joining and reaching required Guild Rank', () => {
    const { manager } = createMagicTestHarness();
    const towerBook = BOOK_BY_KEY.get('tower_geometries_vol_ii')!; // Requires guild:mage_tower Rank 2

    // Non-member CANNOT read, borrow, purchase, or study!
    const evalNonMember = manager.evaluateBookAccess(towerBook.id);
    expect(evalNonMember.canRead).toBe(false);
    expect(evalNonMember.canAcquire).toBe(false);
    expect(manager.borrowBookFromGuildLibrary(towerBook.id).ok).toBe(false);
    expect(manager.purchaseBook(towerBook.id).ok).toBe(false);
    expect(manager.studyBookChapter(towerBook.id, 1).ok).toBe(false);

    // Joining at Rank 1 still blocks Rank 2 book
    expect(manager.joinGuild('guild:mage_tower').ok).toBe(true);
    expect(manager.evaluateBookAccess(towerBook.id).canAcquire).toBe(false);
    expect(manager.borrowBookFromGuildLibrary(towerBook.id).ok).toBe(false);

    // Promoting to Rank 2 authorizes Guild Library borrowing and study!
    expect(manager.promoteGuildRank('guild:mage_tower').ok).toBe(true);
    expect(manager.evaluateBookAccess(towerBook.id).canAcquire).toBe(true);
    expect(manager.borrowBookFromGuildLibrary(towerBook.id).ok).toBe(true);
    expect(manager.evaluateBookAccess(towerBook.id).canRead).toBe(true);

    // Studying Chapter 1 consumes Energy and permanently teaches Aether Barrier & Arcane Blade Coating
    const energyBefore = manager.magic.getVitals().energy;
    const studyRes = manager.studyBookChapter(towerBook.id, 1);
    expect(studyRes.ok).toBe(true);
    expect(manager.magic.getVitals().energy).toBeLessThan(energyBefore);
    expect(manager.magic.hasLearnedSpell(getSpellByKeyOrThrow('aether_barrier').id)).toBe(true);
    expect(manager.magic.hasLearnedSpell(getSpellByKeyOrThrow('arcane_weapon_infusion').id)).toBe(
      true
    );
  });

  it('strictly blocks non-disciples from Master private Grimoires until Apprenticeship is granted via Trust/Respect or Trial', () => {
    const { manager, lod } = createMagicTestHarness();
    const elemMaster = manager.apprenticeships.getMasterById('master:elemental')!;
    const masterFolio = BOOK_BY_KEY.get('master_elemental_folio')!; // Requires Disciple of master:elemental

    // Non-disciple cannot read or purchase Master's private grimoire
    expect(manager.evaluateBookAccess(masterFolio.id).canRead).toBe(false);
    expect(manager.purchaseBook(masterFolio.id).ok).toBe(false);
    expect(manager.studyBookChapter(masterFolio.id, 1).ok).toBe(false);

    // Petitioning before meeting Trust/Respect or Trial fails
    expect(manager.requestMasterApprenticeship('master:elemental', 1).ok).toBe(false);

    // Path A: Pass Initiation Trial -> Petition accepted -> Master tag set -> Private Grimoire unlocked!
    const trialRes = manager.attemptMasterInitiationTrial('master:elemental', 1);
    expect(trialRes.ok).toBe(true);

    const acceptRes = manager.requestMasterApprenticeship('master:elemental', 1);
    expect(acceptRes.ok).toBe(true);
    expect(manager.apprenticeships.isDiscipleOf('master:elemental', 1)).toBe(true);
    expect(lod.relationships.getPlayerRelationship(elemMaster.npcId).tags).toContain('Master');
    expect(manager.apprenticeships.getBestDiscountRatio('master:elemental')).toBeGreaterThanOrEqual(
      0.25
    );

    // Master's private grimoire is now readable!
    expect(manager.evaluateBookAccess(masterFolio.id).canRead).toBe(true);

    // Deeper chapter enforces branch proficiency before unlocking!
    const deepChapterTooEarly = manager.studyBookChapter(masterFolio.id, 3);
    expect(deepChapterTooEarly.ok).toBe(false);

    // Train with Master (learns signature spell & applies discount) + Study Chapter 1 (unlocks Cinder Cone & Frost Nova)
    const trainRes = manager.trainWithMaster('master:elemental', 2);
    expect(trainRes.ok).toBe(true);
    expect(manager.magic.hasLearnedSpell(elemMaster.signatureSpellId)).toBe(true);

    const ch1Res = manager.studyBookChapter(masterFolio.id, 1);
    expect(ch1Res.ok).toBe(true);
    expect(manager.magic.hasLearnedSpell(getSpellByKeyOrThrow('cinder_cone').id)).toBe(true);

    // Path B: Verify Trust/Respect admission on Nature Grandmaster without Trial
    const natureMaster = manager.apprenticeships.getMasterById('master:nature')!;
    lod.relationships.applyPlayerInteraction(
      natureMaster.npcId,
      { trust: 40, respect: 35 },
      2
    );
    expect(manager.requestMasterApprenticeship('master:nature', 2).ok).toBe(true);
    expect(manager.evaluateBookAccess(BOOK_BY_KEY.get('master_nature_chronicle')!.id).canRead).toBe(
      true
    );
  });

  it('enforces Dungeon Drop relics, SpellScroll casting/dissecting, and full Schema v2 Zod persistence round-trip', () => {
    const { world, stream, waystones, lod, economy, manager } = createMagicTestHarness();
    const sRankGrimoire = BOOK_BY_KEY.get('abyssal_cataclysm_grimoire')!;

    // Cannot buy dungeon relic in shops, and Rank C dungeon cannot drop S-Rank grimoire
    expect(manager.purchaseBook(sRankGrimoire.id).ok).toBe(false);
    expect(manager.discoverDungeonRelic(sRankGrimoire.id, 'C').ok).toBe(false);
    expect(manager.discoverDungeonRelic(sRankGrimoire.id, 'S').ok).toBe(true);
    expect(manager.studyBookChapter(sRankGrimoire.id, 1).ok).toBe(true);
    expect(manager.magic.hasLearnedSpell(getSpellByKeyOrThrow('leyline_rupture').id)).toBe(true);

    // SpellScroll: Dissect Fireball scroll for Mastery XP
    const fireScroll = BOOK_BY_KEY.get('scroll_fireball')!;
    const dissectRes = manager.useScroll({
      bookId: fireScroll.id,
      mode: 'dissect',
      origin: world.spawnPoint,
    });
    expect(dissectRes.ok).toBe(true);
    expect(
      manager.magic.getSpellMastery(getSpellByKeyOrThrow('fireball').id).masteryLevel
    ).toBeGreaterThanOrEqual(2);

    // Full Schema v2 Save & Reload round-trip
    expect(manager.joinGuild('guild:adventurers').ok).toBe(true);
    const equipped = manager.enchanting.getEquippedWeapon()!;
    expect(manager.enchanting.socketRune(equipped.instanceId, 'rune:ember_sigil').ok).toBe(true);

    const payload = serializeWorldState({
      slotId: 'phase7-magic-save',
      world,
      playerPosition: world.spawnPoint,
      streamManager: stream,
      waystoneSystem: waystones,
      npcDeltas: lod.exportNpcDeltas(),
      reputationDelta: lod.reputation.exportSaveState(),
      magicDelta: manager.exportMagicDelta(),
    });
    const parsed = WorldSavePayloadSchema.parse(payload);
    expect(parsed.magicDelta).toBeDefined();

    // Hydrate into fresh MagicWorldManager and verify state matches 100%
    const restored = new MagicWorldManager({
      world,
      population: lod.population,
      economy,
      relationships: lod.relationships,
      reputation: lod.reputation,
      seedStarters: false,
    });
    restored.applyMagicDelta(parsed.magicDelta);
    expect(restored.magic.hasLearnedSpell(getSpellByKeyOrThrow('leyline_rupture').id)).toBe(true);
    expect(restored.grimoires.getGuildRank('guild:adventurers')).toBe(1);
    expect(restored.enchanting.getEquippedWeapon()!.socketedRuneIds).toContain('rune:ember_sigil');
  });
});
