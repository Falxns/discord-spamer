import { NavLink, Outlet } from "react-router-dom";
import { useI18n } from "../i18n/I18nProvider";
import { LanguageSwitch } from "./LanguageSwitch";

export function Layout() {
  const { t } = useI18n();
  const nav = [
    { to: "/", labelKey: "nav.interactions" as const },
    { to: "/message", labelKey: "nav.message" as const },
    { to: "/scheduler", labelKey: "nav.scheduler" as const },
    { to: "/settings", labelKey: "nav.settings" as const },
    { to: "/raw", labelKey: "nav.raw" as const },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 min-w-0">
            <h1 className="text-lg font-semibold text-white tracking-tight">{t("layout.title")}</h1>
            <nav className="flex flex-wrap gap-2">
              {nav.map(({ to, labelKey }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    [
                      "px-3 py-1.5 rounded-md text-sm transition",
                      isActive
                        ? "bg-indigo-600/25 text-white ring-1 ring-indigo-500/35"
                        : "text-slate-300 hover:bg-slate-800 hover:text-white",
                    ].join(" ")
                  }
                >
                  {t(labelKey)}
                </NavLink>
              ))}
            </nav>
          </div>
          <LanguageSwitch />
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
