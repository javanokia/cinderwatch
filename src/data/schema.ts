import type { BiomeKey, DamageType, MonsterDef, TowerBranch, TowerDef, TowerKind, UpgradeCategory } from '@/core/types';

export interface CombatData {
  armorCap: number;
  shredDur: number;
  ethMagicMul: number;
  bossSlowFactorMul: number;
  bossSlowDurMul: number;
  sellRefundRatio: number;
  earlyCallGoldPerSec: number;
  maxBlockersPerFoe: number;
  bossBlockedSpeedMul: number;
  explosionMinFalloff: number;
  knockback: {
    blast: number;
    sword: number;
    arrow: number;
    default: number;
  };
  footman: {
    speed: number;
    defaultHp: number;
    defaultDmg: number;
    healDelay: number;
    baseHealRate: number;
    paladinHealRate: number;
    paladinArmor: number;
    maxArmor: number;
    barbCleaveEvery: number;
    barbCleaveMul: number;
    barbCleaveRadiusSq: number;
    engageRange: number;
    leashRange: number;
    respawnEarlyT: number;
    respawnEarlyCd: number;
  };
}

export interface BranchTraitsData {
  dmgType?: DamageType;
  critChance?: number;
  critMul?: number;
  pierce?: number;
  poisonDps?: number;
  poisonDur?: number;
  rootChance?: number;
  rootDur?: number;
  armor?: number;
  healRate?: number;
  cleaveEvery?: number;
  cleaveMul?: number;
  cleaveRadiusSq?: number;
  teleportChance?: number;
  teleportBack?: number;
  slow?: number;
  minShred?: number;
  chainDecay?: number;
  jumpRadius?: number;
  clusterCount?: number;
  clusterOffset?: number;
  clusterRadiusSq?: number;
  clusterDmgMul?: number;
}

export interface BranchDefData {
  id: TowerBranch;
  base: TowerKind;
  icon: TowerBranch;
  cost: number;
  range: number;
  dmg: number;
  rate: number;
  splash?: number;
  jumps?: number;
  n?: number;
  hp?: number;
  air: boolean;
  ground: boolean;
  tint: number;
  traits: BranchTraitsData;
}

export interface TowersData {
  kinds: TowerKind[];
  branchesByKind: Record<TowerKind, [TowerBranch, TowerBranch]>;
  base: Record<TowerKind, TowerDef>;
  baseTraits: {
    archer: { critChance: number; critMul: number };
    spire: { chainDecay: number; jumpRadius: number };
  };
  branches: Record<TowerBranch, BranchDefData>;
}

export interface HeroData {
  baseHp: number;
  baseDmg: number;
  armor: number;
  maxLevel: number;
  baseNextXp: number;
  xpGrowth: number;
  hpPerLevel: number;
  dmgPerLevel: number;
  moveSpeed: number;
  baseRespawn: number;
  minRespawn: number;
  healDelay: number;
  healRate: number;
  aggroRadiusSq: number;
  leashRadiusSq: number;
  atkDur: number;
  atkCdMin: number;
  atkCdMax: number;
  skill: {
    initialCd: number;
    maxCd: number;
    radiusSq: number;
    dmgMul: number;
    xpGain: number;
  };
  xp: {
    onHit: number;
    onBossKill: number;
    minKillXp: number;
    bountyXpMul: number;
  };
}

export interface MeteorSpellData {
  cd: number;
  minCd: number;
  r: number;
  dmg: number;
  burnDur: number;
  burnDps: number;
  burnTick: number;
  burnRadiusMul: number;
  count: number;
  subRadiusMul: number;
  subDmgMul: number;
  waveScalePerWave: number;
  waveScaleCap: number;
  falloffSlope: number;
  falloffMin: number;
  shred: number;
  critFalloffThreshold: number;
  key: string;
}

export interface ReinforceSpellData {
  cd: number;
  r: number;
  dmg: number;
  burnDur: number;
  burnDps: number;
  count: number;
  tempLife: number;
  baseHp: number;
  hpPerWave: number;
  baseDmg: number;
  dmgPerWave: number;
  key: string;
}

export interface SpellsData {
  meteor: MeteorSpellData;
  reinforce: ReinforceSpellData;
}

export interface CampaignStageData {
  idx: number;
  biomeKey: BiomeKey;
  seed: number;
  waves: number;
  startGold: number;
}

export interface CampaignData {
  maxLives: number;
  starThresholds: {
    threeLives: number;
    threeRatio: number;
    twoLives: number;
    twoRatio: number;
  };
  stages: CampaignStageData[];
  endless: {
    startGoldBase: number;
    startGoldPerLevel: number;
    wavesPerLevel: number;
  };
  upgradeCategories: UpgradeCategory[];
  upgradeCosts: [number, number, number];
  upgradeEffects: {
    archer: { dmgMulPerTier: number; rangeBonusAtTier2: number; critBonusAtTier3: number };
    barracks: { hpMulPerTier: number; armorAtTier2: number; respawnMulAtTier3: number };
    mage: { dmgMulPerTier: number; slowBonusAtTier2: number; shredAtTier3: number };
    artillery: { dmgMulPerTier: number; splashMulAtTier2: number; costMulAtTier3: number };
    meteor: { dmgMulPerTier: number; cdReduceAtTier2: number; burnBonusAtTier3: number };
    hero: { hpMulPerTier: number; dmgMulPerTier: number; respawnReduceByTier: [number, number, number, number] };
  };
}

export interface RosterEntryData {
  cost: number;
  min: number;
  max: number;
  gap: number;
  unlock: number;
  weight: number;
}

export interface BiomeSpawnData {
  mobs: Record<string, number>;
  early: Record<string, number>;
  boss: string[];
}

export interface WavesData {
  roster: Record<string, RosterEntryData>;
  biomeSpawns: Record<BiomeKey, BiomeSpawnData>;
  scaling: {
    levelMulStep: number;
    budgetBase: number;
    budgetPerWave: number;
    bossBudgetMul: number;
    airBudgetRatio: number;
    hpPerWave: number;
    hpPerLevel: number;
    hpPressBase: number;
    hpPressWeight: number;
    bossHpPerLevel: number;
    bossHpPressExp: number;
    pacePressBase: number;
    pacePressWeight: number;
    paceMin: number;
    paceMax: number;
    bountyMulPerLevel: number;
    monsterDmgBase: number;
    monsterDmgPerLevel: number;
    waveEndGoldBase: number;
    waveEndGoldPerWave: number;
    waveEndGoldPerLevel: number;
    nextWaveDelayFirst: number;
    nextWaveDelay: number;
    bossTrickleMax: number;
    bossTrickleMinDelay: number;
    bossTrickleMaxDelay: number;
    maxActiveMonsters: number;
    maxSummonMonsters: number;
  };
  pressure: {
    min: number;
    max: number;
    zeroLeakMul: number;
    midLeakCount: number;
    midLeakMul: number;
    highLeakCount: number;
    highLeakMul: number;
    lowLivesThreshold: number;
    lowLivesMul: number;
    stageResetLerp: number;
  };
  ai: {
    idealMix: Record<TowerKind, number>;
    thinkInterval: number;
    meteorMinEnemies: number;
    reinforceMinProg: number;
    earlyCallMinTowers: number;
    earlyCallMaxGold: number;
    earlyCallMinNextIn: number;
  };
}

export interface GameDataBundle {
  combat: CombatData;
  towers: TowersData;
  monsters: Record<string, MonsterDef>;
  hero: HeroData;
  spells: SpellsData;
  campaign: CampaignData;
  waves: WavesData;
}
