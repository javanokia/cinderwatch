import type { UpgradeCategory } from '@/core/types';
import { DATA } from '@/data';
import { calcUpgradeBonuses } from './formulas';

export interface CampaignStageDef {
  idx: number;
  biomeKey: 'ashen' | 'frost' | 'fen' | 'ember' | 'dunes';
  seed: number;
  waves: number;
  startGold: number;
}

export const CAMPAIGN_STAGES: readonly CampaignStageDef[] = DATA.campaign.stages;

export const UPGRADE_CATEGORIES: readonly UpgradeCategory[] = DATA.campaign.upgradeCategories;

export const UPGRADE_COSTS: readonly [number, number, number] = DATA.campaign.upgradeCosts;

export function calcStageStars(lives: number, maxLives = DATA.campaign.maxLives): number {
  if (lives <= 0) return 0;
  const th = DATA.campaign.starThresholds;
  const ratio = lives / Math.max(1, maxLives);
  if (lives >= th.threeLives || ratio >= th.threeRatio) return 3;
  if (lives >= th.twoLives || ratio >= th.twoRatio) return 2;
  return 1;
}

export function totalEarnedStars(stageStars: readonly number[]): number {
  let sum = 0;
  for (const s of stageStars) sum += Math.max(0, Math.min(3, Math.floor(s || 0)));
  return sum;
}

export function spentStars(upgrades: Record<UpgradeCategory, number>): number {
  let sum = 0;
  for (const cat of UPGRADE_CATEGORIES) {
    const lvl = Math.max(0, Math.min(3, Math.floor(upgrades[cat] || 0)));
    for (let i = 0; i < lvl; i++) sum += UPGRADE_COSTS[i];
  }
  return sum;
}

export function availableStars(stageStars: readonly number[], upgrades: Record<UpgradeCategory, number>): number {
  return Math.max(0, totalEarnedStars(stageStars) - spentStars(upgrades));
}

export function nextUpgradeCost(upgrades: Record<UpgradeCategory, number>, cat: UpgradeCategory): number {
  const lvl = upgrades[cat] || 0;
  if (lvl >= 3) return 0;
  return UPGRADE_COSTS[lvl];
}

export function canBuyUpgrade(
  stageStars: readonly number[],
  upgrades: Record<UpgradeCategory, number>,
  cat: UpgradeCategory
): boolean {
  const lvl = upgrades[cat] || 0;
  if (lvl >= 3) return false;
  return availableStars(stageStars, upgrades) >= UPGRADE_COSTS[lvl];
}

export function buyUpgrade(
  stageStars: readonly number[],
  upgrades: Record<UpgradeCategory, number>,
  cat: UpgradeCategory
): boolean {
  if (!canBuyUpgrade(stageStars, upgrades, cat)) return false;
  upgrades[cat] = (upgrades[cat] || 0) + 1;
  return true;
}

export function resetUpgrades(upgrades: Record<UpgradeCategory, number>): void {
  for (const cat of UPGRADE_CATEGORIES) upgrades[cat] = 0;
}

export interface UpgradeBonuses {
  archerDmgMul: number;
  archerRangeBonus: number;
  archerCritBonus: number;
  barracksHpMul: number;
  barracksArmor: number;
  barracksRespawnMul: number;
  mageDmgMul: number;
  mageSlowBonus: number;
  mageShred: number;
  artilleryDmgMul: number;
  artillerySplashMul: number;
  artilleryCostMul: number;
  meteorDmgMul: number;
  meteorCdReduce: number;
  meteorBurnBonus: number;
  heroHpMul: number;
  heroDmgMul: number;
  heroRespawnReduce: number;
}

export function getUpgradeBonuses(upgrades: Record<UpgradeCategory, number>): UpgradeBonuses {
  return calcUpgradeBonuses(upgrades);
}

const SAVE_KEY = 'cinderwatch.campaign.v1';

export interface CampaignSave {
  stageStars: number[];
  upgrades: Record<UpgradeCategory, number>;
  endlessUnlocked: boolean;
}

export function defaultCampaignSave(): CampaignSave {
  return {
    stageStars: [0, 0, 0, 0, 0],
    upgrades: { archer: 0, barracks: 0, mage: 0, artillery: 0, meteor: 0, hero: 0 },
    endlessUnlocked: false,
  };
}

export function loadCampaignProgress(): CampaignSave {
  const def = defaultCampaignSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<CampaignSave>;
    if (Array.isArray(parsed.stageStars)) {
      for (let i = 0; i < 5; i++) {
        def.stageStars[i] = Math.max(0, Math.min(3, Math.floor(Number(parsed.stageStars[i]) || 0)));
      }
    }
    if (parsed.upgrades && typeof parsed.upgrades === 'object') {
      for (const cat of UPGRADE_CATEGORIES) {
        def.upgrades[cat] = Math.max(0, Math.min(3, Math.floor(Number(parsed.upgrades[cat]) || 0)));
      }
    }
    def.endlessUnlocked = !!parsed.endlessUnlocked || def.stageStars[4] > 0;
  } catch (_e) {
    // Ignore localStorage parse errors
  }
  return def;
}

export function saveCampaignProgress(data: CampaignSave): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (_e) {
    // Ignore localStorage quota errors
  }
}
