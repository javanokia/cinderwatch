import { describe, expect, it, afterEach } from 'vitest';
import { DATA, patchBalance, resetBalance, validateGameData } from '@/data';
import {
  calcBossHpMul,
  calcHeroLevelStats,
  calcMonsterHpMul,
  calcTowerDps,
  calcUpgradeBonuses,
  calcWaveBudget,
  calcWaveEndGold,
  calcWavePace,
  computeDamage,
} from '@/gameplay/formulas';
import { MON } from '@/gameplay/monsters';
import { BRANCH_DEF, TOWER } from '@/gameplay/towers';

describe('data-driven balance layer & pure formulas', () => {
  afterEach(() => {
    resetBalance();
  });

  it('validates all cross-references and numerical bounds with zero errors', () => {
    expect(validateGameData(DATA)).toEqual([]);
    expect(TOWER.archer).toBe(DATA.towers.base.archer);
    expect(BRANCH_DEF.ranger).toBe(DATA.towers.branches.ranger);
    expect(MON.knight).toBe(DATA.monsters.knight);
  });

  it('computes pure wave, hero, upgrade, tower DPS, and combat formulas matching baseline', () => {
    expect(computeDamage(100, 'physical', 0.55, 0.05)).toBeCloseTo(45, 5);
    expect(computeDamage(100, 'physical', 0.99, 0)).toBeCloseTo(15, 5); // capped at 0.85
    expect(computeDamage(100, 'true', 0.99, 0.99)).toBe(100);

    expect(calcWaveBudget(1, 0, 1, false)).toBeCloseTo(34, 5);
    expect(calcWaveBudget(6, 0, 1, true)).toBeCloseTo((34 + 25 * 5) * 0.7, 5);
    expect(calcMonsterHpMul(1, 0, 1)).toBeCloseTo(1, 5);
    expect(calcBossHpMul(4, 1)).toBeCloseTo(2.6, 5);
    expect(calcWavePace(0, 1)).toBeCloseTo(1, 5);
    expect(calcWavePace(4, 2.2)).toBeCloseTo(1 / Math.sqrt(2 * 1.42), 5);
    expect(calcWavePace(12, 2.2)).toBe(0.45);
    expect(calcWaveEndGold(3, 2)).toBe(24 + 27 + 20);

    const maxed = calcUpgradeBonuses({ archer: 3, barracks: 3, mage: 3, artillery: 3, meteor: 3, hero: 3 });
    expect(maxed.archerDmgMul).toBeCloseTo(1.3, 5);
    expect(maxed.artilleryCostMul).toBeCloseTo(0.9, 5);
    expect(maxed.heroRespawnReduce).toBe(4);

    const h10 = calcHeroLevelStats(10, { archer: 0, barracks: 0, mage: 0, artillery: 0, meteor: 0, hero: 3 });
    expect(h10.maxHp).toBe(Math.round(240 * 1.48) + 9 * 38);
    expect(h10.dmg).toBe(Math.round(24 * 1.42) + 9 * 4);
    expect(calcTowerDps('archer', 0)).toBeCloseTo(9 / 0.85, 5);
    expect(calcTowerDps('archer', 3, 'ranger')).toBeCloseTo((16 * 3) / 0.42, 5);
  });

  it('supports live patchBalance overrides and clean resetBalance restoration', () => {
    const orig = DATA.towers.base.archer.dmg[0];
    patchBalance({ towers: { base: { archer: { dmg: [42, 11, 14] } } } });
    expect(TOWER.archer.dmg[0]).toBe(42);
    expect(calcTowerDps('archer', 0)).toBeCloseTo(42 / 0.85, 5);

    resetBalance();
    expect(TOWER.archer.dmg[0]).toBe(orig);
  });
});
