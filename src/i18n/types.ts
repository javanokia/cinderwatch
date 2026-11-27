import type { BiomeKey, TowerBranch, TowerKind, UpgradeCategory } from '@/core/types';

export type LocaleCode = 'zh-CN' | 'en';

export type BannerPayload =
  | { key: 'wave'; wave: number }
  | { key: 'bossWave'; wave: number; bossType: string }
  | { key: 'clear' }
  | { key: 'defeat' }
  | { key: 'biome'; biomeKey: BiomeKey };

export interface TowerLocale {
  name: string;
  short: string;
  desc: [string, string];
}

export interface MonsterLocale {
  name: string;
  tip?: string;
}

export interface LocaleMessages {
  code: LocaleCode;
  meta: {
    title: string;
    description: string;
    loadingSub: string;
    webglErrorTitle: string;
    webglErrorHint: string;
  };
  biomes: Record<BiomeKey, string>;
  towers: Record<TowerKind, TowerLocale>;
  branches: Record<TowerBranch, { name: string; desc: [string, string] }>;
  upgradeTree: {
    title: string;
    availableStars: (n: number) => string;
    reset: string;
    close: string;
    tierLabel: (lvl: number) => string;
    maxed: string;
    cats: Record<UpgradeCategory, { name: string; tiers: [string, string, string] }>;
  };
  campaign: {
    title: string;
    stageName: (idx: number, biomeName: string) => string;
    wavesCount: (n: number) => string;
    endlessTitle: string;
    endlessDesc: string;
    endlessLocked: string;
    playStage: string;
    victoryTitle: string;
    defeatTitle: string;
    nextStage: string;
    retryStage: string;
    openUpgrades: string;
    openStages: string;
    enterEndless: string;
    livesLeft: (n: number) => string;
  };
  hero: {
    name: string;
    short: string;
    levelLabel: (lv: number) => string;
    respawnIn: (sec: number) => string;
    moveHint: string;
    tip: string;
  };
  monsters: Record<string, MonsterLocale>;
  banners: {
    wave: (wave: number) => string;
    bossWave: (wave: number, bossName: string) => string;
    clear: string;
    defeat: string;
  };
  hud: {
    waveLabel: (wave: number, total?: number) => string;
    callNow: (bonus: number, touch: boolean) => string;
    nextWaveIn: (sec: number) => string;
    onTheRoad: (count: number) => string;
    phaseDefeat: string;
    phaseClear: string;
    phaseTransition: string;
    youCommand: string;
    aiCommander: string;
    cmdSubYou: (touch: boolean) => string;
    cmdSubAi: (touch: boolean) => string;
    pauseTip: (paused: boolean) => string;
    speedTip: string;
    soundTip: (ready: boolean, muted: boolean) => string;
    tapForSound: (touch: boolean) => string;
    rankShort: string;
    rankTip: string;
    rankTitle: string;
    rankLoading: string;
    rankEmpty: string;
    rankRateLimited: string;
    rankWave: (wave: number) => string;
    rankMine: (rank: number, wave: number) => string;
    rankUnranked: (wave: number) => string;
    rankRefresh: string;
    rankShare: string;
    rankShared: string;
    rankShareFail: string;
    rankClose: string;
    rankMockTag: string;
    fullScreenTip: string;
    zoomInTip: string;
    zoomOutTip: string;
    followFight: string;
    pausedLabel: string;
    newPrefix: string;
    bossPrefix: string;
    hintsTouch: [string, string, string];
    hintsDesktop: [string, string, string, string];
    buildHere: string;
    chooseTower: (touch: boolean) => [string, string, string];
    tapAgainToBuild: string;
    notEnoughGold: string;
    maxLevel: string;
    upgradeCost: (cost: number) => string;
    confirmSell: (refund: number) => string;
    sellRefund: (refund: number) => string;
    guardStats: (count: number, hp: number) => string;
    towerStats: (range: string, dmg: number) => string;
    killsCount: (kills: number) => string;
    nextGuardStats: (count: number, hp: number) => string;
    nextTowerStats: (range: string, dmg: number) => string;
    armedHint: (towerName: string) => string;
    introSubtitle: (biomeName: string) => string;
    introFallbackLines: (biomeName: string) => [string, string, string];
    bestRun: (wave: number) => string;
    rallyLabel: string;
    rallyHint: string;
    spellMeteor: string;
    spellMeteorTip: string;
    spellReinforce: string;
    spellReinforceTip: string;
    spellCastHint: (name: string) => string;
    waveIncoming: string;
    waveFlagTip: (bonus: number) => string;
    armorLabel: (pct: number) => string;
    magicResLabel: (pct: number) => string;
    armorNone: string;
    flyTag: string;
    stagesShort: string;
    upgradesShort: (stars: number) => string;
    stagesTip: string;
    upgradesTip: string;
    specializeTitle: string;
  };
  settings: {
    btnShort: string;
    btnTip: string;
    title: string;
    quality: string;
    qualityLow: string;
    qualityMed: string;
    qualityHigh: string;
    tiltShift: string;
    language: string;
    langZh: string;
    langEn: string;
    autoCamera: string;
    shake: string;
    shakeFull: string;
    shakeLow: string;
    shakeOff: string;
    audio: string;
    showFps: string;
    on: string;
    off: string;
    reset: string;
    close: string;
  };
}
