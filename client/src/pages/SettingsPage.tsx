import { useEffect, useState } from "react";
import { apiJson } from "../lib/api";
import { useI18n } from "../i18n/I18nProvider";

export function SettingsPage() {
  const { t } = useI18n();
  const [token, setToken] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [infoKey, setInfoKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    const { data } = await apiJson<{ configured: boolean }>("/api/settings/token-status");
    setConfigured(data?.configured ?? false);
  };

  useEffect(() => {
    void refresh();
  }, []);

  const save = async () => {
    setInfoKey(null);
    setError(null);
    const { ok, status, data } = await apiJson<{ error?: string }>("/api/settings/token", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    if (ok) {
      setInfoKey("settings.msgSaved");
      setToken("");
      await refresh();
    } else {
      setError(typeof data === "object" && data && "error" in data ? String(data.error) : `HTTP ${status}`);
    }
  };

  const clear = async () => {
    setInfoKey(null);
    setError(null);
    const { ok } = await apiJson("/api/settings/token", { method: "DELETE" });
    if (ok) {
      setInfoKey("settings.msgCleared");
      await refresh();
    } else setError(t("settings.errClear"));
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-white">{t("settings.title")}</h2>
      <p className="text-slate-400 text-sm max-w-prose">
        {t("settings.introBefore")}
        <code className="text-slate-300">.data/</code>
        {t("settings.introAfter")}
      </p>
      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-4 max-w-lg">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">{t("settings.tokenLabel")}</label>
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={t("settings.tokenPlaceholder")}
            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void save()}
            className="px-4 py-2 rounded-md bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-500"
          >
            {t("settings.save")}
          </button>
          <button
            type="button"
            onClick={() => void clear()}
            className="px-4 py-2 rounded-md border border-slate-600 text-slate-200 text-sm hover:bg-slate-800"
          >
            {t("settings.clear")}
          </button>
        </div>
        {configured !== null && (
          <p className="text-sm text-slate-400">
            {t("settings.status")}{" "}
            <span className={configured ? "text-emerald-400" : "text-slate-500"}>
              {configured ? t("settings.configured") : t("settings.notConfigured")}
            </span>
          </p>
        )}
        {infoKey && <p className="text-sm text-emerald-400">{t(infoKey)}</p>}
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </div>
  );
}
