import { HASH } from '@/core/util';
import { EN } from './en';
import type { LocaleCode, LocaleMessages } from './types';
import { ZH_CN } from './zh-CN';

const LOCALES: Record<LocaleCode, LocaleMessages> = {
  'zh-CN': ZH_CN,
  en: EN,
};

function resolveInitialLocale(): LocaleCode {
  const raw = typeof HASH.lang === 'string' ? HASH.lang.toLowerCase() : '';
  if (raw === 'en' || raw === 'en-us') return 'en';
  if (raw === 'zh' || raw === 'zh-cn') return 'zh-CN';
  return 'zh-CN';
}

let currentLocale: LocaleCode = resolveInitialLocale();

export let T: LocaleMessages = LOCALES[currentLocale];

export function getLocale(): LocaleCode {
  return currentLocale;
}

export function setLocale(code: LocaleCode): LocaleMessages {
  currentLocale = code;
  T = LOCALES[code];
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code;
    document.title = T.meta.title;
  }
  return T;
}

export { EN, ZH_CN };
export type { BannerPayload, LocaleCode, LocaleMessages, MonsterLocale, TowerLocale } from './types';
