import { EN_MESSAGES } from './i18nEn';
import { VI_MESSAGES } from './i18nVi';

export type Locale = 'vi' | 'en';
export type I18nKey = keyof typeof VI_MESSAGES;

export const I18N_MESSAGES: Record<Locale, Record<I18nKey, string>> = {
  vi: VI_MESSAGES,
  en: EN_MESSAGES,
};

export function isSupportedLocale(value: string): value is Locale {
  return value === 'vi' || value === 'en';
}

export function translate(locale: Locale, key: I18nKey): string {
  return I18N_MESSAGES[locale][key];
}
