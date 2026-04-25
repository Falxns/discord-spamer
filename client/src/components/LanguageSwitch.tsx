import { useI18n } from "../i18n/I18nProvider";
import type { Locale } from "../i18n/locale";

export function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n();

  const btn = (l: Locale) => (
    <button
      key={l}
      type="button"
      onClick={() => setLocale(l)}
      aria-pressed={locale === l}
      className={`min-w-[2.25rem] px-2 py-1 text-xs font-medium rounded transition ${
        locale === l
          ? "bg-indigo-600 text-white"
          : "text-slate-400 hover:text-white hover:bg-slate-800"
      }`}
    >
      {l === "en" ? t("lang.en") : t("lang.ru")}
    </button>
  );

  return (
    <div
      className="flex items-center rounded-lg border border-slate-700 overflow-hidden shrink-0"
      role="group"
      aria-label="Language"
    >
      {btn("en")}
      {btn("ru")}
    </div>
  );
}
