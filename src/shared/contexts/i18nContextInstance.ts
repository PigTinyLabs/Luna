import { createContext } from 'react';
import type { AppErrorShape } from '../errors/errorCode';
import type { LocaleCode } from '../types/domain';

export interface I18nContextValue {
  locale: LocaleCode;
  setLocale: (next: LocaleCode) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  tList: (key: string) => string[];
  tError: (err: AppErrorShape) => string;
}

export const I18nContext = createContext<I18nContextValue>({
  locale: 'vi',
  setLocale: () => {},
  t: (key) => key,
  tList: () => [],
  tError: (err) => err.code,
});
