import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TokenBanner } from "../components/TokenBanner";
import { apiJson } from "../lib/api";
import { useI18n } from "../i18n/I18nProvider";
import { saveMessageScheduleDraftForScheduler, saveMessageScheduleDraftOnly } from "../lib/interactionScheduleDraft";

export function MessagePage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [channelId, setChannelId] = useState("");
  const [content, setContent] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [schedulerHintKey, setSchedulerHintKey] = useState<string | null>(null);

  const canCopyToScheduler = Boolean(channelId.trim() && content.trim());

  const buildMessageSchedulePayload = () => ({
    channelId: channelId.trim(),
    body: { content },
  });

  const copyToScheduler = (navigateAfter: boolean) => {
    setSchedulerHintKey(null);
    if (!canCopyToScheduler) {
      setSchedulerHintKey("message.hint.needChannelAndContent");
      return;
    }
    const payload = buildMessageSchedulePayload();
    if (navigateAfter) {
      saveMessageScheduleDraftForScheduler(payload);
      navigate("/scheduler");
    } else {
      saveMessageScheduleDraftOnly(payload);
      setSchedulerHintKey("message.hint.savedForScheduler");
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
      <h2 className="text-xl font-semibold text-white">{t("message.title")}</h2>
      <p className="text-slate-400 text-sm">{t("message.intro")}</p>
      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-3 max-w-xl">
        <div>
          <label className="block text-xs text-slate-500 mb-1">{t("message.channelId")}</label>
          <input
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">{t("message.content")}</label>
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
            {t("message.send")}
          </button>
          <button
            type="button"
            disabled={!canCopyToScheduler}
            onClick={() => copyToScheduler(true)}
            className="px-4 py-2 rounded-md border border-slate-600 text-slate-200 text-sm font-medium disabled:opacity-40 hover:bg-slate-800"
          >
            {t("message.useInScheduler")}
          </button>
          <button
            type="button"
            disabled={!canCopyToScheduler}
            onClick={() => copyToScheduler(false)}
            className="px-4 py-2 rounded-md border border-slate-700 text-slate-400 text-sm disabled:opacity-40 hover:bg-slate-800 hover:text-slate-200"
          >
            {t("message.saveForScheduler")}
          </button>
        </div>
        {schedulerHintKey && <p className="text-xs text-amber-200/90">{t(schedulerHintKey)}</p>}
        {result && <pre className="text-xs text-emerald-300 overflow-x-auto">{result}</pre>}
        {error && <pre className="text-xs text-red-400 overflow-x-auto">{error}</pre>}
      </div>
    </div>
  );
}
