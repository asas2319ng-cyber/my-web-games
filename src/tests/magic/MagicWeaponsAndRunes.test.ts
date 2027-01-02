import { describe, expect, it } from 'vitest';
import {
  EnchantingSystem,
  MAGIC_WEAPON_DEFINITIONS,
  MAGIC_WEAPON_TYPES,
  RUNE_DEFINITIONS,
  WEAPON_RARITIES,
  WEAPON_STATUS_BONUSES,
} from '@/simulation';

describe('Phase 7 — Magic Weapons (10 Types, 6 Rarities), Rune Sockets & Enchanting', () => {
  it('covers all 10 weapon types, all 6 rarity tiers, and all 6 elemental/status bonuses', () => {
    const seenTypes = new Set(MAGIC_WEAPON_DEFINITIONS.map((w) => w.weaponType));
    for (const type of MAGIC_WEAPON_TYPES) {
      expect(seenTypes.has(type)).toBe(true);
    }

    const seenRarities = new Set(MAGIC_WEAPON_DEFINITIONS.map((w) => w.rarity));
    for (const rarity of WEAPON_RARITIES) {
      expect(seenRarities.has(rarity)).toBe(true);
    }

    const seenStatuses = new Set<string>();
    for (const w of MAGIC_WEAPON_DEFINITIONS) {
      if (w.innateStatus !== undefined) seenStatuses.add(w.innateStatus);
      if (w.weaponArt.statusEffect !== undefined) seenStatuses.add(w.weaponArt.statusEffect);
    }
    for (const r of RUNE_DEFINITIONS) {
      if (r.grantedStatus !== undefined) seenStatuses.add(r.grantedStatus);
    }
    for (const st of WEAPON_STATUS_BONUSES) {
      expect(seenStatuses.has(st)).toBe(true);
    }
  });

  it('sockets and unsockets runes into weapons, immediately updating effective stats and enforcing socket caps', () => {
    const enchanting = new EnchantingSystem(false);
    const blade = enchanting.grantWeapon('aether_spellblade'); // Epic: 3 Rune Sockets
    expect(blade).not.toBeNull();
    enchanting.grantRune('rune:ember_sigil');
    enchanting.grantRune('rune:storm_conduit');
    enchanting.grantRune('rune:crimson_siphon');
    enchanting.grantRune('rune:glacial_edge');

    const baseStats = enchanting.getComputedWeaponStats(blade!.instanceId)!;
    expect(baseStats.maxRuneSockets).toBe(3);
    expect(baseStats.socketedRunes).toHaveLength(0);

    // Socket Rune #1 (Ember -> +5 ATK, +8 MAG, +12 Elem, Burn)
    const s1 = enchanting.socketRune(blade!.instanceId, 'rune:ember_sigil');
    expect(s1.ok).toBe(true);
    expect(s1.weaponStats!.totalAttack).toBe(baseStats.totalAttack + 5);
    expect(s1.weaponStats!.totalMagicPower).toBe(baseStats.totalMagicPower + 8);
    expect(s1.weaponStats!.totalElementalDamage).toBe(baseStats.totalElementalDamage + 12);
    expect(s1.weaponStats!.activeStatuses.some((st) => st.status === 'Burn')).toBe(true);

    // Socket Rune #2 & #3
    expect(enchanting.socketRune(blade!.instanceId, 'rune:storm_conduit').ok).toBe(true);
    const s3 = enchanting.socketRune(blade!.instanceId, 'rune:crimson_siphon');
    expect(s3.ok).toBe(true);
    expect(s3.weaponStats!.openSocketCount).toBe(0);
    expect(s3.weaponStats!.activeStatuses.some((st) => st.status === 'Shock')).toBe(true);
    expect(s3.weaponStats!.activeStatuses.some((st) => st.status === 'Lifesteal')).toBe(true);

    // 4th rune must be rejected because all 3 sockets are full
    const overflow = enchanting.socketRune(blade!.instanceId, 'rune:glacial_edge');
    expect(overflow.ok).toBe(false);

    // Unsocketing returns the rune and reduces stats back cleanly
    const beforeRemoveAtk = s3.weaponStats!.totalAttack;
    const removed = enchanting.unsocketRune(blade!.instanceId, 0);
    expect(removed.ok).toBe(true);
    expect(removed.weaponStats!.totalAttack).toBe(beforeRemoveAtk - 5);
    expect(removed.weaponStats!.openSocketCount).toBe(1);
    expect(enchanting.getOwnedRuneIds()).toContain('rune:ember_sigil');
  });

  it('enhances and enchants weapons using Mana Crystals + Gold, executes Weapon Art, and repairs durability', () => {
    const enchanting = new EnchantingSystem(true);
    const equipped = enchanting.getEquippedWeapon()!;
    const before = enchanting.getComputedWeaponStats(equipped.instanceId)!;

    let gold = 500;
    let crystals = 5;

    const enh = enchanting.enhanceWeapon({
      instanceId: equipped.instanceId,
      mode: 'enchanter',
      availableGold: gold,
      availableCrystals: crystals,
      discountRatio: 0.35, // Apprentice discount
      spendGold: (g) => {
        gold -= g;
        return true;
      },
      spendCrystals: (c) => {
        crystals -= c;
        return true;
      },
    });
    expect(enh.ok).toBe(true);
    expect(enh.weaponStats!.enhanceLevel).toBe(1);
    expect(enh.weaponStats!.totalAttack).toBeGreaterThan(before.totalAttack);
    expect(enh.weaponStats!.totalMagicPower).toBeGreaterThan(before.totalMagicPower);
    expect(crystals).toBe(4);
    expect(gold).toBeLessThan(500);

    // Elemental Enchantment
    const ench = enchanting.enchantWeaponElement({
      instanceId: equipped.instanceId,
      element: 'WindLightning',
      availableGold: gold,
      availableCrystals: crystals,
      spendGold: (g) => {
        gold -= g;
        return true;
      },
      spendCrystals: (c) => {
        crystals -= c;
        return true;
      },
    });
    expect(ench.ok).toBe(true);
    expect(ench.weaponStats!.activeElement).toBe('WindLightning');

    // Execute Weapon Art & check durability repair
    let mana = 120;
    let energy = 100;
    const art = enchanting.executeEquippedWeaponArt({
      currentMana: mana,
      currentEnergy: energy,
      spendManaAndEnergy: (m, e) => {
        mana -= m;
        energy -= e;
        return true;
      },
    });
    expect(art.ok).toBe(true);
    expect(art.estimatedDamage).toBeGreaterThan(30);
    expect(mana).toBeLessThan(120);

    // Durability drops on use, then Spatial Mending restores it
    enchanting.damageEquippedDurability(30);
    expect(enchanting.getEquippedWeapon()!.durability).toBeLessThan(equipped.maxDurability);
    const rep = enchanting.repairEquippedWeapon(100);
    expect(rep.ok).toBe(true);
    expect(enchanting.getEquippedWeapon()!.durability).toBe(equipped.maxDurability);
  });
});
