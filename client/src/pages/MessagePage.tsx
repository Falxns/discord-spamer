import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TokenBanner } from "../components/TokenBanner";
import { apiJson } from "../lib/api";
import { saveMessageScheduleDraftForScheduler, saveMessageScheduleDraftOnly } from "../lib/interactionScheduleDraft";

export function MessagePage() {
  const navigate = useNavigate();
  const [channelId, setChannelId] = useState("");
  const [content, setContent] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [schedulerHint, setSchedulerHint] = useState<string | null>(null);

  const canCopyToScheduler = Boolean(channelId.trim() && content.trim());

  const buildMessageSchedulePayload = () => ({
    channelId: channelId.trim(),
    body: { content },
  });

  const copyToScheduler = (navigateAfter: boolean) => {
    setSchedulerHint(null);
    if (!canCopyToScheduler) {
      setSchedulerHint("Enter both Channel ID and Content before copying to Scheduler.");
      return;
    }
    const payload = buildMessageSchedulePayload();
    if (navigateAfter) {
      saveMessageScheduleDraftForScheduler(payload);
      navigate("/scheduler");
    } else {
      saveMessageScheduleDraftOnly(payload);
      setSchedulerHint('Saved for Scheduler. Open the Scheduler tab and click “Import from Message”.');
    }
  };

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
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            disabled={!channelId.trim()}
            onClick={() => void send()}
            className="px-4 py-2 rounded-md bg-indigo-600 text-white text-sm disabled:opacity-40"
          >
            Send
          </button>
          <button
            type="button"
            disabled={!canCopyToScheduler}
            onClick={() => copyToScheduler(true)}
            className="px-4 py-2 rounded-md border border-slate-600 text-slate-200 text-sm font-medium disabled:opacity-40 hover:bg-slate-800"
          >
            Use in Scheduler
          </button>
          <button
            type="button"
            disabled={!canCopyToScheduler}
            onClick={() => copyToScheduler(false)}
            className="px-4 py-2 rounded-md border border-slate-700 text-slate-400 text-sm disabled:opacity-40 hover:bg-slate-800 hover:text-slate-200"
          >
            Save for Scheduler
          </button>
        </div>
        {schedulerHint && <p className="text-xs text-amber-200/90">{schedulerHint}</p>}
        {result && <pre className="text-xs text-emerald-300 overflow-x-auto">{result}</pre>}
        {error && <pre className="text-xs text-red-400 overflow-x-auto">{error}</pre>}
      </div>
    </div>
  );
}
