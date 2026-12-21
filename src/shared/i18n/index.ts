import { format, parseISO } from 'date-fns';
import { enUS, vi as viLocale } from 'date-fns/locale';
import enDictionary from '../../../locales/en.json';
import viDictionary from '../../../locales/vi.json';
import type { AppErrorShape } from '../errors/errorCode';
import type { DayStatus, LocaleCode } from '../types/domain';

type DictionaryNode = string | string[] | { [key: string]: DictionaryNode };

const DICTIONARIES: Record<LocaleCode, { [key: string]: DictionaryNode }> = {
  vi: viDictionary as { [key: string]: DictionaryNode },
  en: enDictionary as { [key: string]: DictionaryNode },
};

function resolvePath(dict: { [key: string]: DictionaryNode }, key: string): DictionaryNode | undefined {
  const parts = key.split('.');
  let current: DictionaryNode | undefined = dict;
  for (const part of parts) {
    if (!current || typeof current === 'string' || Array.isArray(current)) {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

export function translate(
  locale: LocaleCode,
  key: string,
  params?: Record<string, string | number>
): string {
  const raw = resolvePath(DICTIONARIES[locale], key) ?? resolvePath(DICTIONARIES.vi, key);
  if (typeof raw !== 'string') {
    return key;
  }
  if (!params) {
    return raw;
  }
  return Object.entries(params).reduce(
    (acc, [paramKey, paramValue]) => acc.replaceAll(`{${paramKey}}`, String(paramValue)),
    raw
  );
}

export function translateList(locale: LocaleCode, key: string): string[] {
  const raw = resolvePath(DICTIONARIES[locale], key) ?? resolvePath(DICTIONARIES.vi, key);
  return Array.isArray(raw) ? raw : [];
}

export function translateError(locale: LocaleCode, err: AppErrorShape): string {
  return translate(locale, `errors.${err.code}`, err.params);
}

export function getStatusLabel(locale: LocaleCode, status: DayStatus): string {
  return translate(locale, `status.${status}`);
}

export function resolveOptionLabel(locale: LocaleCode, prefix: string, key: string): string {
  const fullKey = `${prefix}.${key}`;
  const translated = translate(locale, fullKey);
  return translated === fullKey ? key : translated;
}

export function toLocalIsoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function parseLocalIsoDate(isoDate: string): Date {
  return parseISO(isoDate);
}

export function formatIsoDateDisplay(isoDate: string, locale: LocaleCode, pattern = 'dd/MM/yyyy'): string {
  return format(parseISO(isoDate), pattern, {
    locale: locale === 'vi' ? viLocale : enUS,
  });
}

export function getDateFnsLocale(locale: LocaleCode) {
  return locale === 'vi' ? viLocale : enUS;
}
