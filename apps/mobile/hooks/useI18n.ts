import { useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { translate, type I18nKey, type Locale } from '@moneycheck/shared';

const LOCALE_KEY = 'moneycheck_locale_v1';

interface I18nStore {
  locale: Locale;
  hydrated: boolean;
  setLocale: (locale: Locale) => void;
}

async function persistLocale(locale: Locale): Promise<void> {
  try {
    await SecureStore.setItemAsync(LOCALE_KEY, locale);
  } catch {
    // SecureStore unavailable on web
  }
}

export const useI18nStore = create<I18nStore>((set) => ({
  locale: 'en',
  hydrated: false,
  setLocale: (locale) => {
    set({ locale });
    void persistLocale(locale);
  },
}));

export async function hydrateI18n(): Promise<Locale> {
  try {
    const saved = await SecureStore.getItemAsync(LOCALE_KEY);
    if (saved === 'vi' || saved === 'en') {
      useI18nStore.setState({ locale: saved, hydrated: true });
      return saved;
    }
  } catch {
    // Fallback to default locale
  }
  useI18nStore.setState({ hydrated: true });
  return useI18nStore.getState().locale;
}

export function useI18n() {
  const locale = useI18nStore((s) => s.locale);
  const setLocale = useI18nStore((s) => s.setLocale);
  const t = useCallback((key: I18nKey) => translate(locale, key), [locale]);
  return { locale, setLocale, t };
}
