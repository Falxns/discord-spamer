export type Locale = "en" | "ru";

export const LOCALE_STORAGE_KEY = "discordPanel.locale";

export function readStoredLocale(): Locale {
  try {
    const v = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (v === "ru") return "ru";
  } catch {
    /* ignore */
  }
  return "en";
}

export function writeStoredLocale(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* ignore */
  }
}
