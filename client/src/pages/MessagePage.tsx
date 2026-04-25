import { useState } from "react";
import { TokenBanner } from "../components/TokenBanner";
import { apiJson } from "../lib/api";

export function MessagePage() {
  const [channelId, setChannelId] = useState("");
  const [content, setContent] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setResult(null);
    setError(null);
    const { ok, data } = await apiJson<unknown>(
      `/api/discord/channels/${encodeURIComponent(channelId.trim())}/messages`,
      {
        method: "POST",
        body: JSON.stringify({ content }),
      }
    );
    const text = typeof data === "object" ? JSON.stringify(data, null, 2) : String(data);
    if (ok) setResult(text);
    else setError(text);
  };

  return (
    <div className="space-y-6">
      <TokenBanner />
      <h2 className="text-xl font-semibold text-white">Send message</h2>
      <p className="text-slate-400 text-sm">POST create message for a channel (plain text content).</p>
      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-3 max-w-xl">
        <div>
          <label className="block text-xs text-slate-500 mb-1">Channel ID</label>
          <input
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">Content</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="button"
          disabled={!channelId.trim()}
          onClick={() => void send()}
          className="px-4 py-2 rounded-md bg-indigo-600 text-white text-sm disabled:opacity-40"
        >
          Send
        </button>
        {result && <pre className="text-xs text-emerald-300 overflow-x-auto">{result}</pre>}
        {error && <pre className="text-xs text-red-400 overflow-x-auto">{error}</pre>}
      </div>
    </div>
  );
}
