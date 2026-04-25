import { useState } from "react";
import { TokenBanner } from "../components/TokenBanner";
import { apiJson } from "../lib/api";

export function RawGetPage() {
  const [path, setPath] = useState("/guilds/");
  const [extraQs, setExtraQs] = useState("");
  const [out, setOut] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setOut(null);
    setError(null);
    const p = path.trim();
    if (!p.startsWith("/guilds/")) {
      setError("Path must start with /guilds/");
      return;
    }
    const qs = new URLSearchParams();
    qs.set("path", p);
    if (extraQs.trim()) {
      const add = new URLSearchParams(extraQs.startsWith("?") ? extraQs.slice(1) : extraQs);
      add.forEach((v, k) => qs.set(k, v));
    }
    const { ok, data } = await apiJson<unknown>(`/api/discord/raw?${qs.toString()}`);
    const text = typeof data === "object" ? JSON.stringify(data, null, 2) : String(data);
    if (ok) setOut(text);
    else setError(text);
  };

  return (
    <div className="space-y-6">
      <TokenBanner />
      <h2 className="text-xl font-semibold text-white">Raw GET (guilds allowlist)</h2>
      <p className="text-slate-400 text-sm max-w-prose">
        Query parameter <code className="text-slate-300">path</code> must start with{" "}
        <code className="text-slate-300">/guilds/</code>. Optional extra query keys go in the second field
        (e.g. <code className="text-slate-300">channel_id=…</code>).
      </p>
      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-3 max-w-3xl">
        <div>
          <label className="block text-xs text-slate-500 mb-1">path</label>
          <input
            value={path}
            onChange={(e) => setPath(e.target.value)}
            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">Extra query (optional)</label>
          <input
            value={extraQs}
            onChange={(e) => setExtraQs(e.target.value)}
            placeholder="channel_id=123 or ?foo=bar"
            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
          />
        </div>
        <button
          type="button"
          onClick={() => void run()}
          className="px-4 py-2 rounded-md bg-indigo-600 text-white text-sm"
        >
          GET
        </button>
        {out && <pre className="text-xs text-slate-300 overflow-x-auto max-h-96">{out}</pre>}
        {error && <pre className="text-xs text-red-400 overflow-x-auto">{error}</pre>}
      </div>
    </div>
  );
}
