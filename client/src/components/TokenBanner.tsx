import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../lib/api";
import { useI18n } from "../i18n/I18nProvider";

export function TokenBanner() {
  const { t } = useI18n();
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await apiJson<{ configured: boolean }>("/api/settings/token-status");
      if (!cancelled) setConfigured(data?.configured ?? false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (configured !== false) return null;

  return (
    <div className="mb-6 rounded-lg border border-amber-900/60 bg-amber-950/40 px-4 py-3 text-amber-100 text-sm">
      {t("tokenBanner.before")}
      <Link to="/settings" className="underline font-medium text-amber-50">
        {t("tokenBanner.link")}
      </Link>
      {t("tokenBanner.after")}
    </div>
  );
}
