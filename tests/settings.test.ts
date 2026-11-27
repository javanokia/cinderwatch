import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  QUALITY_CONFIG,
  SETTINGS_STORAGE_KEY,
  detectDefaultSettings,
  loadSettings,
  sanitizeSettings,
  saveSettings,
} from '@/core/settings';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('game settings', () => {
  it('selects sensible desktop and mobile defaults', () => {
    const desk = detectDefaultSettings({ mobile: false, reducedMotion: false });
    expect(desk.quality).toBe('high');
    expect(desk.tiltShift).toBe(true);
    expect(desk.autoCamera).toBe(true);
    expect(desk.shake).toBe('full');

    const mob = detectDefaultSettings({ mobile: true, reducedMotion: true, initialLang: 'en' });
    expect(mob.quality).toBe('medium');
    expect(mob.tiltShift).toBe(false);
    expect(mob.shake).toBe('low');
    expect(mob.lang).toBe('en');
  });

  it('sanitizes corrupted or out-of-range values gracefully', () => {
    const fb = detectDefaultSettings({ mobile: false, reducedMotion: false });
    const clean = sanitizeSettings(
      {
        quality: 'ultra',
        tiltShift: 'yes',
        lang: 'fr',
        autoCamera: false,
        shake: 'off',
        muted: true,
        showFps: true,
      },
      fb
    );
    expect(clean.quality).toBe('high');
    expect(clean.tiltShift).toBe(true);
    expect(clean.lang).toBe('zh-CN');
    expect(clean.autoCamera).toBe(false);
    expect(clean.shake).toBe('off');
    expect(clean.muted).toBe(true);
    expect(clean.showFps).toBe(true);
  });

  it('orders quality presets monotonically and persists to localStorage', () => {
    expect(QUALITY_CONFIG.low.scale).toBeLessThan(QUALITY_CONFIG.medium.scale);
    expect(QUALITY_CONFIG.medium.scale).toBeLessThan(QUALITY_CONFIG.high.scale);
    expect(QUALITY_CONFIG.low.weatherCount).toBeLessThan(QUALITY_CONFIG.high.weatherCount);
    expect(QUALITY_CONFIG.high.spotShadows).toBe(true);
    expect(QUALITY_CONFIG.low.bloom).toBe(false);

    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });

    localStorage.removeItem(SETTINGS_STORAGE_KEY);
    saveSettings({
      quality: 'low',
      tiltShift: false,
      lang: 'en',
      autoCamera: false,
      shake: 'off',
      muted: true,
      showFps: true,
    });
    const reloaded = loadSettings();
    expect(reloaded).toEqual({
      quality: 'low',
      tiltShift: false,
      lang: 'en',
      autoCamera: false,
      shake: 'off',
      muted: true,
      showFps: true,
    });
    localStorage.removeItem(SETTINGS_STORAGE_KEY);
  });
});
