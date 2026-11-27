import type { DamageType, TowerBranch, TowerKind, UpgradeCategory } from '@/core/types';
import { clamp } from '@/core/util';
import { DATA } from '@/data';
import type { UpgradeBonuses } from './campaign';

/** Computes mitigated damage against physical armor, magic resistance, pierce, and armor shred. */
export function computeDamage(
  raw: number,
  dmgType: DamageType,
  physArmor: number,
  magicRes: number,
  opts?: { pierce?: number; shredF?: number }
): number {
  if (dmgType === 'true') return Math.max(1, raw);
  const cap = DATA.combat.armorCap;
  const pierce = opts?.pierce ?? 0;
  if (dmgType === 'physical') {
    const eff = clamp(physArmor * (1 - clamp(opts?.shredF ?? 0, 0, 1)) - pierce, 0, cap);
    return Math.max(1, raw * (1 - eff));
  }
  const eff = clamp(magicRes - pierce, 0, cap);
  return Math.max(1, raw * (1 - eff));
}

/** Calculates runtime multipliers for the 6-category x 3-tier star upgrade tree. */
export function calcUpgradeBonuses(upgrades: Record<UpgradeCategory, number>): UpgradeBonuses {
  const fx = DATA.campaign.upgradeEffects;
  const a = upgrades.archer || 0;
  const b = upgrades.barracks || 0;
  const m = upgrades.mage || 0;
  const t = upgrades.artillery || 0;
  const s = upgrades.meteor || 0;
  const h = upgrades.hero || 0;
  return {
    archerDmgMul: 1 + a * fx.archer.dmgMulPerTier,
    archerRangeBonus: a >= 2 ? fx.archer.rangeBonusAtTier2 : 0,
    archerCritBonus: a >= 3 ? fx.archer.critBonusAtTier3 : 0,
    barracksHpMul: 1 + b * fx.barracks.hpMulPerTier,
    barracksArmor: b >= 2 ? fx.barracks.armorAtTier2 : 0,
    barracksRespawnMul: b >= 3 ? fx.barracks.respawnMulAtTier3 : 1,
    mageDmgMul: 1 + m * fx.mage.dmgMulPerTier,
    mageSlowBonus: m >= 2 ? fx.mage.slowBonusAtTier2 : 0,
    mageShred: m >= 3 ? fx.mage.shredAtTier3 : 0,
    artilleryDmgMul: 1 + t * fx.artillery.dmgMulPerTier,
    artillerySplashMul: t >= 2 ? fx.artillery.splashMulAtTier2 : 1,
    artilleryCostMul: t >= 3 ? fx.artillery.costMulAtTier3 : 1,
    meteorDmgMul: 1 + s * fx.meteor.dmgMulPerTier,
    meteorCdReduce: s >= 2 ? fx.meteor.cdReduceAtTier2 : 0,
    meteorBurnBonus: s >= 3 ? fx.meteor.burnBonusAtTier3 : 1,
    heroHpMul: 1 + h * fx.hero.hpMulPerTier,
    heroDmgMul: 1 + h * fx.hero.dmgMulPerTier,
    heroRespawnReduce: fx.hero.respawnReduceByTier[Math.min(3, Math.max(0, h))] ?? 0,
  };
}

export function calcWaveBudget(k: number, level: number, press: number, isBoss: boolean): number {
  const sc = DATA.waves.scaling;
  const lv = 1 + sc.levelMulStep * level;
  return (sc.budgetBase + sc.budgetPerWave * (k - 1)) * lv * press * (isBoss ? sc.bossBudgetMul : 1);
}

export function calcMonsterHpMul(k: number, level: number, press: number): number {
  const sc = DATA.waves.scaling;
  return (1 + sc.hpPerWave * (k - 1)) * (1 + sc.hpPerLevel * level) * (sc.hpPressBase + sc.hpPressWeight * press);
}

export function calcBossHpMul(level: number, press: number): number {
  const sc = DATA.waves.scaling;
  return (1 + sc.bossHpPerLevel * level) * Math.pow(press, sc.bossHpPressExp);
}

export function calcWavePace(level: number, press: number): number {
  const sc = DATA.waves.scaling;
  const lv = 1 + sc.levelMulStep * level;
  return clamp(1 / Math.sqrt(lv * (sc.pacePressBase + sc.pacePressWeight * press)), sc.paceMin, sc.paceMax);
}

export function calcWaveEndGold(k: number, level: number): number {
  const sc = DATA.waves.scaling;
  return sc.waveEndGoldBase + sc.waveEndGoldPerWave * k + sc.waveEndGoldPerLevel * level;
}

/** Computes Sir Aldric hero stats for a given hero level (1..10) and upgrade tier bonuses. */
export function calcHeroLevelStats(
  level: number,
  upgrades?: Record<UpgradeCategory, number>
): { level: number; maxHp: number; dmg: number; nextXp: number; cleaveDmg: number } {
  const h = DATA.hero;
  const b = upgrades ? calcUpgradeBonuses(upgrades) : { heroHpMul: 1, heroDmgMul: 1 };
  const lvl = clamp(Math.floor(level), 1, h.maxLevel);
  const maxHp = Math.round(h.baseHp * b.heroHpMul) + (lvl - 1) * h.hpPerLevel;
  const dmg = Math.round(h.baseDmg * b.heroDmgMul) + (lvl - 1) * h.dmgPerLevel;
  let nextXp = h.baseNextXp;
  for (let i = 1; i < lvl; i++) nextXp = Math.round(nextXp * h.xpGrowth);
  const cleaveDmg = Math.round(dmg * h.skill.dmgMul);
  return { level: lvl, maxHp, dmg, nextXp, cleaveDmg };
}

/** Computes theoretical single-target raw DPS for a base tower or Tier-4 branch. */
export function calcTowerDps(kind: TowerKind, lvl: number, branch?: TowerBranch | null): number {
  if (branch) {
    const br = DATA.towers.branches[branch];
    const count = br.base === 'guard' || br.base === 'archer' ? (br.base === 'archer' ? 3 : (br.n ?? 3)) : 1;
    return (br.dmg * count) / br.rate;
  }
  const def = DATA.towers.base[kind];
  const tier = clamp(lvl, 0, 2);
  if (kind === 'guard') {
    // Footmen swing every ~0.58s + 0.4s avg cooldown = ~0.98s per soldier
    const n = def.n?.[tier] ?? 2;
    return (def.dmg[tier] * n) / 0.98;
  }
  const shooters = def.n?.[tier] ?? 1;
  return (def.dmg[tier] * shooters) / def.rate[tier];
}
