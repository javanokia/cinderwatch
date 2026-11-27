import { describe, expect, it } from 'vitest';
import type { UpgradeCategory } from '@/core/types';
import {
  CAMPAIGN_STAGES,
  UPGRADE_CATEGORIES,
  availableStars,
  buyUpgrade,
  calcStageStars,
  getUpgradeBonuses,
  resetUpgrades,
  totalEarnedStars,
} from '@/gameplay/campaign';
import { initHero, grantHeroXp } from '@/gameplay/hero';
import { BRANCH_DEF, TOWER_BRANCHES, TOWER_KINDS } from '@/gameplay/towers';
import { G } from '@/core/state';

describe('campaign, upgrade tree, tier-4 branches & hero', () => {
  it('calculates stage stars accurately across thresholds', () => {
    expect(calcStageStars(20, 20)).toBe(3);
    expect(calcStageStars(18, 20)).toBe(3);
    expect(calcStageStars(17, 20)).toBe(2);
    expect(calcStageStars(10, 20)).toBe(2);
    expect(calcStageStars(9, 20)).toBe(1);
    expect(calcStageStars(1, 20)).toBe(1);
    expect(calcStageStars(0, 20)).toBe(0);
  });

  it('tracks star economy, upgrade purchases, bonuses, and full refunds', () => {
    const stars = [3, 2, 1, 0, 0];
    expect(totalEarnedStars(stars)).toBe(6);

    const upgrades: Record<UpgradeCategory, number> = {
      archer: 0,
      barracks: 0,
      mage: 0,
      artillery: 0,
      meteor: 0,
      hero: 0,
    };
    expect(availableStars(stars, upgrades)).toBe(6);

    expect(buyUpgrade(stars, upgrades, 'archer')).toBe(true); // -1 star -> 5 left
    expect(buyUpgrade(stars, upgrades, 'archer')).toBe(true); // -2 stars -> 3 left
    expect(buyUpgrade(stars, upgrades, 'archer')).toBe(true); // -3 stars -> 0 left
    expect(buyUpgrade(stars, upgrades, 'archer')).toBe(false); // maxed
    expect(buyUpgrade(stars, upgrades, 'mage')).toBe(false); // insufficient stars
    expect(availableStars(stars, upgrades)).toBe(0);

    const bonuses = getUpgradeBonuses(upgrades);
    expect(bonuses.archerDmgMul).toBeCloseTo(1.3, 5);
    expect(bonuses.archerRangeBonus).toBeCloseTo(0.6, 5);
    expect(bonuses.archerCritBonus).toBeCloseTo(0.08, 5);

    resetUpgrades(upgrades);
    expect(availableStars(stars, upgrades)).toBe(6);
    for (const cat of UPGRADE_CATEGORIES) expect(upgrades[cat]).toBe(0);
  });

  it('defines 5 campaign stages and 2 tier-4 branches per base tower', () => {
    expect(CAMPAIGN_STAGES).toHaveLength(5);
    for (const kind of TOWER_KINDS) {
      const branches = TOWER_BRANCHES[kind];
      expect(branches).toHaveLength(2);
      for (const b of branches) {
        expect(BRANCH_DEF[b].base).toBe(kind);
        expect(BRANCH_DEF[b].cost).toBeGreaterThan(0);
      }
    }
  });

  it('levels hero up and caps cleanly at level 10', () => {
    // Minimal board stub for initHero
    G.B = {
      L: 20,
      n: 2,
      px: new Float32Array([0, 0]),
      pz: new Float32Array([0, 20]),
      py: new Float32Array([0, 0]),
      tx: new Float32Array([0, 0]),
      tz: new Float32Array([1, 1]),
      cave: { s: 0, x: 0, y: 0, z: 0 },
    } as unknown as typeof G.B;
    const h = initHero();
    expect(h.lvl).toBe(1);
    const startHp = h.maxHp;
    const startDmg = h.dmg;
    grantHeroXp(150, h);
    expect(h.lvl).toBe(2);
    expect(h.maxHp).toBeGreaterThan(startHp);
    expect(h.dmg).toBeGreaterThan(startDmg);

    grantHeroXp(999999, h);
    expect(h.lvl).toBe(10);
    G.hero = null;
  });
});
