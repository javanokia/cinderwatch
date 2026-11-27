import { HASH } from '@/core/util';
import type { LocaleCode } from '@/i18n/types';

export type QualityPreset = 'low' | 'medium' | 'high';
export type ShakeLevel = 'full' | 'low' | 'off';

export interface QualitySpec {
  scale: number;
  maxW: number;
  moonShadow: number;
  beaconShadow: number;
  spotShadows: boolean;
  weatherCount: number;
  bloom: boolean;
}

export interface GameSettings {
  quality: QualityPreset;
  tiltShift: boolean;
  lang: LocaleCode;
  autoCamera: boolean;
  shake: ShakeLevel;
  muted: boolean;
  showFps: boolean;
}

export const SETTINGS_STORAGE_KEY = 'cinderwatch.settings.v1';

export const QUALITY_CONFIG: Record<QualityPreset, QualitySpec> = {
  low: {
    scale: 0.65,
    maxW: 1280,
    moonShadow: 1024,
    beaconShadow: 512,
    spotShadows: false,
    weatherCount: 600,
    bloom: false,
  },
  medium: {
    scale: 0.85,
    maxW: 1920,
    moonShadow: 1536,
    beaconShadow: 1024,
    spotShadows: false,
    weatherCount: 1500,
    bloom: true,
  },
  high: {
    scale: 1.0,
    maxW: 2560,
    moonShadow: 2048,
    beaconShadow: 1024,
    spotShadows: true,
    weatherCount: 2600,
    bloom: true,
  },
};

export function getQualityConfig(quality: QualityPreset): QualitySpec {
  return QUALITY_CONFIG[quality] || QUALITY_CONFIG.high;
}

export function detectDefaultSettings(opts?: {
  mobile?: boolean;
  reducedMotion?: boolean;
  initialLang?: LocaleCode;
}): GameSettings {
  const mobile =
    opts?.mobile ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches);
  const reducedMotion =
    opts?.reducedMotion ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const lang: LocaleCode = opts?.initialLang ?? 'zh-CN';
  return {
    quality: mobile ? 'medium' : 'high',
    tiltShift: !mobile,
    lang,
    autoCamera: true,
    shake: reducedMotion ? 'low' : 'full',
    muted: false,
    showFps: false,
  };
}

export function sanitizeSettings(raw: unknown, fallback: GameSettings): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  const quality: QualityPreset =
    obj.quality === 'low' || obj.quality === 'medium' || obj.quality === 'high' ? obj.quality : fallback.quality;
  const shake: ShakeLevel =
    obj.shake === 'full' || obj.shake === 'low' || obj.shake === 'off' ? obj.shake : fallback.shake;
  const lang: LocaleCode = obj.lang === 'zh-CN' || obj.lang === 'en' ? obj.lang : fallback.lang;
  return {
    quality,
    tiltShift: typeof obj.tiltShift === 'boolean' ? obj.tiltShift : fallback.tiltShift,
    lang,
    autoCamera: typeof obj.autoCamera === 'boolean' ? obj.autoCamera : fallback.autoCamera,
    shake,
    muted: typeof obj.muted === 'boolean' ? obj.muted : fallback.muted,
    showFps: typeof obj.showFps === 'boolean' ? obj.showFps : fallback.showFps,
  };
}

export function loadSettings(): GameSettings {
  const rawLang = typeof HASH.lang === 'string' ? HASH.lang.toLowerCase() : '';
  const urlLang: LocaleCode | undefined =
    rawLang === 'en' || rawLang === 'en-us' ? 'en' : rawLang === 'zh' || rawLang === 'zh-cn' ? 'zh-CN' : undefined;
  const fallback = detectDefaultSettings({ initialLang: urlLang ?? 'zh-CN' });
  let loaded = fallback;
  try {
    const raw =
      typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
        ? localStorage.getItem(SETTINGS_STORAGE_KEY)
        : null;
    if (raw) {
      loaded = sanitizeSettings(JSON.parse(raw), fallback);
    }
  } catch (_e) {
    // Ignore storage or parse errors
  }
  return {
    ...loaded,
    lang: urlLang ?? loaded.lang,
    tiltShift: HASH.nodof ? false : loaded.tiltShift,
    showFps: HASH.fps ? true : loaded.showFps,
  };
}

export function saveSettings(s: GameSettings): void {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(s));
    }
  } catch (_e) {
    // Ignore storage quota errors
  }
}

export const SETTINGS: GameSettings = loadSettings();

type SettingsListener = (s: GameSettings) => void;
const _listeners: SettingsListener[] = [];

export function onSettingsChange(fn: SettingsListener): void {
  _listeners.push(fn);
}

function emitSettings(): void {
  saveSettings(SETTINGS);
  for (const fn of _listeners) fn(SETTINGS);
}

export function updateSetting(patch: Partial<GameSettings>): void {
  Object.assign(SETTINGS, sanitizeSettings({ ...SETTINGS, ...patch }, SETTINGS));
  emitSettings();
}

export function resetAllSettings(): GameSettings {
  const def = detectDefaultSettings();
  Object.assign(SETTINGS, def);
  emitSettings();
  return SETTINGS;
}
