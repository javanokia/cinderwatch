import type { BiomeKey, TowerKind } from '@/core/types';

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
  monsters: Record<string, MonsterLocale>;
  banners: {
    wave: (wave: number) => string;
    bossWave: (wave: number, bossName: string) => string;
    clear: string;
    defeat: string;
  };
  hud: {
    waveLabel: (wave: number) => string;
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
    pixelShort: string;
    pixelTip: (on: boolean) => string;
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
  };
}
