import "dayjs/locale/es";
import "dayjs/locale/fr";
import "dayjs/locale/hi";
import "dayjs/locale/pt";
import "dayjs/locale/sw";

/**
 * The languages the app speaks, each by its own name. One takes an entry here,
 * its dates above and its `public/locales` file; Spanish is the texts' own.
 */
export const LANGUAGES = {
  es: "Español",
  en: "English",
  hi: "हिन्दी",
  pt: "Português",
  fr: "Français",
  sw: "Kiswahili",
} as const;

export type Language = keyof typeof LANGUAGES;

const cache = new Map<string, Record<string, string>>();

export async function loadTranslations(lang: string): Promise<void> {
  if (lang === "es" || cache.has(lang)) return;

  const res = await fetch(`/locales/${lang}.json`);
  if (res.ok) {
    cache.set(lang, (await res.json()) as Record<string, string>);
  }
}

export function getTranslation(key: string, lang: string): string {
  if (lang === "es") return key;
  return cache.get(lang)?.[key] || key;
}
