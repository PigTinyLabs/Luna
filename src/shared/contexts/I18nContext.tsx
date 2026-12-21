import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { translate, translateError, translateList } from '../i18n';
import type { AppErrorShape } from '../errors/errorCode';
import type { LocaleCode } from '../types/domain';
import { I18nContext } from './i18nContextInstance';

const LOCALE_STORAGE_KEY = 'luna_locale';

function readStoredLocale(): LocaleCode {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    return saved === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(readStoredLocale);

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale]
  );

  const tList = useCallback((key: string) => translateList(locale, key), [locale]);

  const tError = useCallback(
    (err: AppErrorShape) => translateError(locale, err),
    [locale]
  );

  return (
    <I18nContext.Provider value={{ locale, setLocale, t, tList, tError }}>
      {children}
    </I18nContext.Provider>
  );
}
