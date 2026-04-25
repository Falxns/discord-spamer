import { useEffect, useState } from "react";
import { apiJson } from "../lib/api";

export function SettingsPage() {
  const [token, setToken] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    const { data } = await apiJson<{ configured: boolean }>("/api/settings/token-status");
    setConfigured(data?.configured ?? false);
  };

  useEffect(() => {
    void refresh();
  }, []);

  const save = async () => {
    setMessage(null);
    setError(null);
    const { ok, status, data } = await apiJson<{ error?: string }>("/api/settings/token", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    if (ok) {
      setMessage("Token saved.");
      setToken("");
      await refresh();
    } else {
      setError(typeof data === "object" && data && "error" in data ? String(data.error) : `HTTP ${status}`);
    }
  };

  const clear = async () => {
    setMessage(null);
    setError(null);
    const { ok } = await apiJson("/api/settings/token", { method: "DELETE" });
    if (ok) {
      setMessage("Token cleared.");
      await refresh();
    } else setError("Failed to clear token.");
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-white">Settings</h2>
      <p className="text-slate-400 text-sm max-w-prose">
        Your token is stored only on this machine in a gitignored file under <code className="text-slate-300">.data/</code>.
        It is never returned by the API after saving.
      </p>
      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-4 max-w-lg">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">Discord user token</label>
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste token to save or update"
            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void save()}
            className="px-4 py-2 rounded-md bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-500"
          >
            Save / update
          </button>
          <button
            type="button"
            onClick={() => void clear()}
            className="px-4 py-2 rounded-md border border-slate-600 text-slate-200 text-sm hover:bg-slate-800"
          >
            Clear token
          </button>
        </div>
        {configured !== null && (
          <p className="text-sm text-slate-400">
            Status:{" "}
            <span className={configured ? "text-emerald-400" : "text-slate-500"}>
              {configured ? "Token configured" : "Not configured"}
            </span>
          </p>
        )}
        {message && <p className="text-sm text-emerald-400">{message}</p>}
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </div>
  );
}
