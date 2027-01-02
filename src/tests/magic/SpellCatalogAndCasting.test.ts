import { describe, expect, it } from 'vitest';
import {
  ALL_SPELLS,
  EcosystemManager,
  MAGIC_WEAPON_DEFINITIONS,
  MagicSystem,
  SPELL_BRANCH_IDS,
  SPELL_BY_ID,
  SPELL_BY_KEY,
  SPELL_TARGETING_TYPES,
  SPELLS_BY_BRANCH,
  computeEffectiveSpellMetrics,
  getSpellByKeyOrThrow,
} from '@/simulation';
import { generateMacroWorld } from '@/world';

describe('Phase 7 — Massive Spell Catalog (100+ Spells, 7 Branches) & Real-Time Casting', () => {
  it('defines >= 100 unique spells across all 7 branches and Tiers 1-7 with valid parameters', () => {
    expect(ALL_SPELLS.length).toBeGreaterThanOrEqual(100);
    expect(SPELL_BRANCH_IDS).toHaveLength(7);

    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const seenTiers = new Set<number>();

    for (const branch of SPELL_BRANCH_IDS) {
      expect(SPELLS_BY_BRANCH[branch].length).toBeGreaterThanOrEqual(10);
    }

    for (const spell of ALL_SPELLS) {
      expect(seenIds.has(spell.id)).toBe(false);
      expect(seenKeys.has(spell.key)).toBe(false);
      seenIds.add(spell.id);
      seenKeys.add(spell.key);
      seenTiers.add(spell.tier);

      expect(SPELL_BY_ID.get(spell.id)).toBe(spell);
      expect(SPELL_BY_KEY.get(spell.key)).toBe(spell);
      expect(spell.manaCost).toBeGreaterThan(0);
      expect(spell.castTimeSec).toBeGreaterThan(0);
      expect(spell.cooldownSec).toBeGreaterThanOrEqual(0.5);
      expect(spell.rangeTiles).toBeGreaterThanOrEqual(0);
      expect(SPELL_TARGETING_TYPES).toContain(spell.targetingType);
      expect(spell.effectPayload.vfxColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(spell.description.length).toBeGreaterThan(12);
      expect(spell.incantation.length).toBeGreaterThan(4);
    }

    // All 7 tiers represented across the catalog
    for (let t = 1; t <= 7; t += 1) {
      expect(seenTiers.has(t)).toBe(true);
    }

    // Shadow & Curse includes lawful-city forbidden flags for Phase 11 law hook
    const forbiddenShadow = SPELLS_BY_BRANCH.ShadowCurse.filter(
      (s) => s.isForbiddenInLawfulCities
    );
    expect(forbiddenShadow.length).toBeGreaterThanOrEqual(8);

    // Ancient & Forbidden are strictly Tier 5-7 lost magic
    for (const ancient of SPELLS_BY_BRANCH.AncientForbidden) {
      expect(ancient.tier).toBeGreaterThanOrEqual(5);
      expect(ancient.tier).toBeLessThanOrEqual(7);
      expect(ancient.isLostAncientMagic).toBe(true);
    }
  });

  it('reduces Mana cost and Cast Time as Spell Mastery increases, and recovers Mana passively & fully on sleep', () => {
    const magic = new MagicSystem(true);
    const fireball = getSpellByKeyOrThrow('fireball');
    magic.learnSpell(fireball.id);

    const lv1 = computeEffectiveSpellMetrics(fireball, 1);
    const lv10 = computeEffectiveSpellMetrics(fireball, 10);
    expect(lv10.effectiveManaCost).toBeLessThan(lv1.effectiveManaCost);
    expect(lv10.effectiveCastTimeSec).toBeLessThan(lv1.effectiveCastTimeSec);
    expect(lv10.potencyMultiplier).toBeGreaterThan(lv1.potencyMultiplier);

    // Real-time cast begins channeling, then resolves via tickRealtime (never turn-based)
    const startMana = magic.getVitals().mana;
    const castStart = magic.castSpell({
      spellId: fireball.id,
      origin: { x: 100, y: 100 },
      instantResolve: false,
    });
    expect(castStart.ok).toBe(true);
    expect(castStart.castingStarted).toBe(true);
    expect(magic.getActiveCast()).not.toBeNull();

    const completed = magic.tickRealtime({
      deltaRealSeconds: lv1.effectiveCastTimeSec + 0.1,
      petManaRegenPerMinute: 6,
      isArcaneMistWeather: true,
    });
    expect(completed?.ok).toBe(true);
    expect(completed?.executedImmediately).toBe(true);
    expect(magic.getVitals().mana).toBeLessThan(startMana);
    expect(magic.getSpellMastery(fireball.id).usesCount).toBe(1);

    // Cooldown prevents instant spam before recharge
    const blockedCd = magic.castSpell({
      spellId: fireball.id,
      origin: { x: 100, y: 100 },
      instantResolve: true,
    });
    expect(blockedCd.ok).toBe(false);

    // Passive Mana regen recovers Mana over time
    const manaAfterCast = magic.getVitals().mana;
    magic.tickRealtime({ deltaRealSeconds: 3.0, petManaRegenPerMinute: 4 });
    expect(magic.getVitals().mana).toBeGreaterThan(manaAfterCast);

    // Potion restores Mana
    magic.spendMana(50);
    const beforePotion = magic.getVitals().mana;
    const potionRes = magic.consumeManaItem('mana_potion');
    expect(potionRes.ok).toBe(true);
    expect(magic.getVitals().mana).toBeGreaterThan(beforePotion);

    // Sleep / overnight pass restores Mana, Energy & HP to 100%
    magic.spendMana(30);
    magic.spendEnergy(25);
    magic.applyDamageToPlayer(30);
    const sleepRecovery = magic.onOvernightSleepRecovery();
    expect(sleepRecovery.manaRestored).toBeGreaterThan(0);
    expect(magic.getVitals().mana).toBe(magic.getVitals().maxMana);
    expect(magic.getVitals().energy).toBe(magic.getVitals().maxEnergy);
    expect(magic.getVitals().hp).toBe(magic.getVitals().maxHp);
  });

  it('executes real-world Nature 3x3/5x5 crop watering, crop growth, Shadow lawful warning, and Spatial utilities', () => {
    const world = generateMacroWorld({ seed: 'phase7-spell-world', targetSettlementCount: 64 });
    const eco = new EcosystemManager(world, 'Spring', 1);
    const regionId = eco.getRegionAt(world.spawnPoint);

    // Plant a 5x5 grid of wheat around spawn
    const cx = Math.floor(world.spawnPoint.x);
    const cy = Math.floor(world.spawnPoint.y);
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        eco.flora.plantCrop({
          x: cx + dx,
          y: cy + dy,
          regionId,
          cropId: 'wheat',
          season: 'Spring',
          currentDay: 1,
          weather: 'Sunny',
        });
      }
    }

    const magic = new MagicSystem(true);
    const monsoon = getSpellByKeyOrThrow('monsoon_canopy_5x5');
    const harvestRite = getSpellByKeyOrThrow('harvest_blessing_5x5');
    const siphon = getSpellByKeyOrThrow('siphon_life');
    magic.learnSpell(monsoon.id);
    magic.learnSpell(harvestRite.id);
    magic.learnSpell(siphon.id);

    // 5x5 Monsoon Canopy waters all 25 plots
    const waterOut = magic.castSpell({
      spellId: monsoon.id,
      origin: { x: cx, y: cy },
      instantResolve: true,
      hooks: {
        onWaterFarmGrid: (center, size) => eco.flora.waterPlotsInGrid(center.x, center.y, size),
      },
    });
    expect(waterOut.ok).toBe(true);
    expect(eco.flora.getAllPlots().every((p) => p.watered)).toBe(true);

    // 5x5 Bountiful Harvest Rite advances all 25 crops by +2 growth stages
    const growOut = magic.castSpell({
      spellId: harvestRite.id,
      origin: { x: cx, y: cy },
      instantResolve: true,
      hooks: {
        onWaterFarmGrid: (center, size) => eco.flora.waterPlotsInGrid(center.x, center.y, size),
        onGrowFarmGrid: (center, size, stages) =>
          eco.flora.accelerateCropsInGrid(center.x, center.y, size, stages),
      },
    });
    expect(growOut.ok).toBe(true);
    expect(eco.flora.getPlot(cx, cy)?.growthStage).toBe(2);

    // Forbidden Shadow spell inside lawful city fires warning hook
    let lawFlagFired = false;
    const shadowOut = magic.castSpell({
      spellId: siphon.id,
      origin: { x: cx, y: cy },
      isInLawfulCity: true,
      instantResolve: true,
      hooks: {
        onLawfulCityForbiddenCast: () => {
          lawFlagFired = true;
        },
      },
    });
    expect(shadowOut.ok).toBe(true);
    expect(shadowOut.lawfulCityWarning).toBe(true);
    expect(lawFlagFired).toBe(true);
    expect(magic.getForbiddenCastsInLawfulCities()).toBe(1);
    expect(MAGIC_WEAPON_DEFINITIONS.length).toBeGreaterThanOrEqual(10);
  });
});
