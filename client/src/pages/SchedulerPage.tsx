import { useEffect, useMemo, useState } from "react";
import { TokenBanner } from "../components/TokenBanner";
import { apiJson } from "../lib/api";
import { useI18n } from "../i18n/I18nProvider";
import {
  consumeInteractionScheduleDraftPending,
  consumeMessageScheduleDraftPending,
  readInteractionScheduleDraft,
  readMessageScheduleDraft,
} from "../lib/interactionScheduleDraft";

type ScheduleType = "interaction" | "message";

type ScheduleItem = {
  id: string;
  name: string;
  type: ScheduleType;
  intervalMs: number;
  enabled: boolean;
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  lastRunAt?: string;
  nextRunAt?: string;
  lastStatus?: number;
  lastError?: string;
};

type EditDraft = {
  id: string;
  name: string;
  intervalValue: string;
  intervalUnit: "minutes" | "hours";
  messageChannelId: string;
  messageContent: string;
  interactionJson: string;
  jobType: ScheduleType;
};

function splitInterval(intervalMs: number): { value: string; unit: "minutes" | "hours" } {
  if (intervalMs > 0 && intervalMs % 3_600_000 === 0) {
    return { value: String(intervalMs / 3_600_000), unit: "hours" };
  }
  const minutes = Math.max(1, Math.round(intervalMs / 60_000));
  return { value: String(minutes), unit: "minutes" };
}

export function SchedulerPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [type, setType] = useState<ScheduleType>("interaction");
  const [intervalValue, setIntervalValue] = useState("5");
  const [intervalUnit, setIntervalUnit] = useState<"minutes" | "hours">("minutes");
  const [messageChannelId, setMessageChannelId] = useState("");
  const [messageContent, setMessageContent] = useState("");
  const [interactionJson, setInteractionJson] = useState(
    JSON.stringify(
      {
        type: 2,
        application_id: "",
        guild_id: "",
        channel_id: "",
        data: {
          id: "",
          version: "",
          name: "",
          type: 1,
          options: [],
        },
      },
      null,
      2
    )
  );

  const [importHintKey, setImportHintKey] = useState<string | null>(null);
  const [addScheduleOpen, setAddScheduleOpen] = useState(false);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);

  const intervalMs = useMemo(() => {
    const n = Number(intervalValue);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.trunc(n * (intervalUnit === "hours" ? 3_600_000 : 60_000));
  }, [intervalValue, intervalUnit]);

  const load = async () => {
    setLoading(true);
    setError(null);
    const { ok, data } = await apiJson<{ items: ScheduleItem[] } | { error: string }>("/api/schedules");
    if (!ok || !data || !("items" in data)) {
      setError(
        typeof data === "object" && data && "error" in data ? String(data.error) : t("scheduler.errLoadFailed")
      );
      setLoading(false);
      return;
    }
    setItems(data.items);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const msgPending = consumeMessageScheduleDraftPending();
    const intPending = consumeInteractionScheduleDraftPending();

    if (msgPending) {
      const raw = readMessageScheduleDraft();
      if (raw) {
        try {
          const p = JSON.parse(raw) as { channelId?: string; body?: { content?: string } };
          if (typeof p.channelId === "string") setMessageChannelId(p.channelId);
          if (p.body && typeof p.body.content === "string") setMessageContent(p.body.content);
          setType("message");
          setImportHintKey("scheduler.hint.fromMessageNav");
          setAddScheduleOpen(true);
          return;
        } catch {
          /* ignore */
        }
      }
    }

    if (intPending) {
      const draft = readInteractionScheduleDraft();
      if (draft) {
        setInteractionJson(draft);
        setType("interaction");
        setImportHintKey("scheduler.hint.fromInteractionsNav");
        setAddScheduleOpen(true);
      }
    }
  }, []);

  const create = async () => {
    setError(null);
    if (!intervalMs || intervalMs < 60_000) {
      setError(t("scheduler.errInterval"));
      return;
    }
    let payload: Record<string, unknown>;
    if (type === "message") {
      if (!messageChannelId.trim()) {
        setError(t("scheduler.errChannelMessage"));
        return;
      }
      payload = {
        channelId: messageChannelId.trim(),
        body: { content: messageContent },
      };
    } else {
      try {
        payload = { body: JSON.parse(interactionJson) as Record<string, unknown> };
      } catch {
        setError(t("scheduler.errInvalidInteractionJson"));
        return;
      }
    }

    const body = {
      name: name.trim() || `${type}-${new Date().toISOString()}`,
      type,
      intervalMs,
      enabled: true,
      payload,
    };
    const { ok, data } = await apiJson("/api/schedules", {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (!ok) {
      setError(typeof data === "object" ? JSON.stringify(data) : String(data));
      return;
    }
    setName("");
    setAddScheduleOpen(false);
    await load();
  };

  const toggle = async (item: ScheduleItem) => {
    const { ok, data } = await apiJson(`/api/schedules/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: !item.enabled }),
    });
    if (!ok) {
      setError(typeof data === "object" ? JSON.stringify(data) : String(data));
      return;
    }
    await load();
  };

  const remove = async (item: ScheduleItem) => {
    const { ok, data } = await apiJson(`/api/schedules/${item.id}`, { method: "DELETE" });
    if (!ok) {
      setError(typeof data === "object" ? JSON.stringify(data) : String(data));
      return;
    }
    if (editDraft?.id === item.id) setEditDraft(null);
    await load();
  };

  const openEdit = (item: ScheduleItem) => {
    setError(null);
    setImportHintKey(null);
    const { value, unit } = splitInterval(item.intervalMs);
    if (item.type === "message") {
      const p = item.payload as Record<string, unknown>;
      const body = (p.body as Record<string, unknown> | undefined) ?? {};
      setEditDraft({
        id: item.id,
        name: item.name,
        intervalValue: value,
        intervalUnit: unit,
        messageChannelId: typeof p.channelId === "string" ? p.channelId : "",
        messageContent: typeof body.content === "string" ? body.content : "",
        interactionJson: "",
        jobType: "message",
      });
    } else {
      setEditDraft({
        id: item.id,
        name: item.name,
        intervalValue: value,
        intervalUnit: unit,
        messageChannelId: "",
        messageContent: "",
        interactionJson: JSON.stringify(
          (item.payload as Record<string, unknown>).body ?? {},
          null,
          2
        ),
        jobType: "interaction",
      });
    }
  };

  const saveEdit = async () => {
    if (!editDraft) return;
    setError(null);
    const n = Number(editDraft.intervalValue);
    const intervalMs =
      !Number.isFinite(n) || n <= 0
        ? 0
        : Math.trunc(n * (editDraft.intervalUnit === "hours" ? 3_600_000 : 60_000));
    if (!intervalMs || intervalMs < 60_000) {
      setError(t("scheduler.errInterval"));
      return;
    }

    let payload: Record<string, unknown>;
    if (editDraft.jobType === "message") {
      if (!editDraft.messageChannelId.trim()) {
        setError(t("scheduler.errChannelMessage"));
        return;
      }
      payload = {
        channelId: editDraft.messageChannelId.trim(),
        body: { content: editDraft.messageContent },
      };
    } else {
      try {
        payload = { body: JSON.parse(editDraft.interactionJson) as Record<string, unknown> };
      } catch {
        setError(t("scheduler.errInvalidInteractionJson"));
        return;
      }
    }

    const body = {
      name: editDraft.name.trim(),
      intervalMs,
      payload,
    };
    const { ok, data } = await apiJson(`/api/schedules/${editDraft.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    if (!ok) {
      setError(typeof data === "object" ? JSON.stringify(data) : String(data));
      return;
    }
    setEditDraft(null);
    await load();
  };

  const importFromInteractions = () => {
    setError(null);
    setImportHintKey(null);
    const draft = readInteractionScheduleDraft();
    if (!draft) {
      setError(t("scheduler.errNoInteractionDraft"));
      return;
    }
    setInteractionJson(draft);
    setType("interaction");
    setImportHintKey("scheduler.hint.importedInteraction");
  };

  const importFromMessage = () => {
    setError(null);
    setImportHintKey(null);
    const raw = readMessageScheduleDraft();
    if (!raw) {
      setError(t("scheduler.errNoMessageDraft"));
      return;
    }
    try {
      const p = JSON.parse(raw) as { channelId?: string; body?: { content?: string } };
      if (typeof p.channelId === "string") setMessageChannelId(p.channelId);
      if (p.body && typeof p.body.content === "string") setMessageContent(p.body.content);
      setType("message");
      setImportHintKey("scheduler.hint.importedMessage");
    } catch {
      setError(t("scheduler.errInvalidMessageJson"));
    }
  };

  return (
    <div className="space-y-8">
      <TokenBanner />
      <div>
        <h2 className="text-xl font-semibold text-white mb-2">{t("scheduler.title")}</h2>
        <p className="text-slate-400 text-sm max-w-prose">{t("scheduler.intro")}</p>
      </div>

      <section className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
        <button
          type="button"
          onClick={() => setAddScheduleOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-3 text-left rounded-md -m-1 p-1 hover:bg-slate-800/60 transition"
          aria-expanded={addScheduleOpen}
        >
          <h3 className="text-sm font-medium text-slate-300 uppercase tracking-wide">{t("scheduler.addSchedule")}</h3>
          <svg
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${addScheduleOpen ? "rotate-90" : ""}`}
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden
          >
            <path
              fillRule="evenodd"
              d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
              clipRule="evenodd"
            />
          </svg>
        </button>
        {addScheduleOpen && (
          <div className="mt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-slate-500 mb-1">{t("scheduler.name")}</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("scheduler.namePlaceholder")}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">{t("scheduler.type")}</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ScheduleType)}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
            >
              <option value="interaction">{t("scheduler.typeInteraction")}</option>
              <option value="message">{t("scheduler.typeMessage")}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">{t("scheduler.every")}</label>
            <input
              type="number"
              min={1}
              value={intervalValue}
              onChange={(e) => setIntervalValue(e.target.value)}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">{t("scheduler.unit")}</label>
            <select
              value={intervalUnit}
              onChange={(e) => setIntervalUnit(e.target.value as "minutes" | "hours")}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
            >
              <option value="minutes">{t("scheduler.unitMinutes")}</option>
              <option value="hours">{t("scheduler.unitHours")}</option>
            </select>
          </div>
        </div>

        {importHintKey && <p className="text-xs text-emerald-400/90 mb-2">{t(importHintKey)}</p>}

        {type === "message" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">{t("scheduler.messagePayload")}</span>
              <button
                type="button"
                onClick={importFromMessage}
                className="text-xs text-indigo-400 hover:text-indigo-300 underline"
              >
                {t("scheduler.importFromMessage")}
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">{t("scheduler.channelId")}</label>
              <input
                value={messageChannelId}
                onChange={(e) => setMessageChannelId(e.target.value)}
                className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">{t("scheduler.messageContent")}</label>
              <textarea
                value={messageContent}
                onChange={(e) => setMessageContent(e.target.value)}
                rows={3}
                className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
              />
            </div>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="block text-xs text-slate-500">{t("scheduler.interactionJson")}</label>
              <button
                type="button"
                onClick={importFromInteractions}
                className="text-xs text-indigo-400 hover:text-indigo-300 underline"
              >
                {t("scheduler.importFromInteractions")}
              </button>
            </div>
            <textarea
              value={interactionJson}
              onChange={(e) => setInteractionJson(e.target.value)}
              rows={12}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono"
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => void create()}
          className="px-4 py-2 rounded-md bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-500"
        >
          {t("scheduler.addScheduleBtn")}
        </button>
        {error && <pre className="text-xs text-red-400 whitespace-pre-wrap">{error}</pre>}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-300 uppercase tracking-wide">{t("scheduler.jobs")}</h3>
          <button
            type="button"
            onClick={() => void load()}
            className="text-xs text-slate-400 hover:text-white underline"
          >
            {t("scheduler.refresh")}
          </button>
        </div>
        {loading && <p className="text-sm text-slate-500">{t("scheduler.loading")}</p>}
        {!loading && items.length === 0 && (
          <p className="text-sm text-slate-500">{t("scheduler.noJobs")}</p>
        )}
        <div className="space-y-2">
          {items.map((item) => {
            const d = editDraft?.id === item.id ? editDraft : null;
            return (
              <div key={item.id} className="rounded border border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-white">{item.name}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      {t("scheduler.jobMeta", {
                        type:
                          item.type === "interaction"
                            ? t("scheduler.typeInteraction")
                            : t("scheduler.typeMessage"),
                        minutes: String(Math.max(1, Math.round(item.intervalMs / 60000))),
                      })}
                    </p>
                  </div>
                  <span
                    className={`text-xs px-2 py-1 rounded ${
                      item.enabled
                        ? "bg-emerald-900/40 text-emerald-300"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {item.enabled ? t("scheduler.statusRunning") : t("scheduler.statusPaused")}
                  </span>
                </div>
                <div className="text-xs text-slate-500 grid gap-1">
                  <div>
                    {t("scheduler.next")} {item.nextRunAt ?? t("common.emDash")}
                  </div>
                  <div>
                    {t("scheduler.last")} {item.lastRunAt ?? t("common.emDash")}
                  </div>
                  <div>
                    {t("scheduler.lastStatus")}{" "}
                    {item.lastStatus === undefined ? (
                      <span>{t("common.emDash")}</span>
                    ) : (
                      <span
                        className={
                          item.lastStatus >= 200 && item.lastStatus < 300
                            ? "text-emerald-400 font-mono font-medium"
                            : "text-red-400 font-mono font-medium"
                        }
                      >
                        {item.lastStatus}
                      </span>
                    )}
                  </div>
                  {item.lastError && (
                    <div className="text-red-400 whitespace-pre-wrap break-all">
                      {t("scheduler.errorLabel")} {item.lastError}
                    </div>
                  )}
                </div>
                {d && (
                  <div className="rounded border border-indigo-900/40 bg-slate-950/60 p-3 space-y-3">
                    <p className="text-xs font-medium text-indigo-300/90 uppercase tracking-wide">
                      {t("scheduler.editJob")}
                    </p>
                    <p className="text-xs text-slate-500">
                      <span className="text-slate-400">{t("scheduler.type")}:</span>{" "}
                      {d.jobType === "interaction"
                        ? t("scheduler.typeInteraction")
                        : t("scheduler.typeMessage")}
                    </p>
                    <p className="text-xs text-slate-600">{t("scheduler.editTypeHint")}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">{t("scheduler.name")}</label>
                        <input
                          value={d.name}
                          onChange={(e) => setEditDraft({ ...d, name: e.target.value })}
                          className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                        />
                      </div>
                      <div />
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">{t("scheduler.every")}</label>
                        <input
                          type="number"
                          min={1}
                          value={d.intervalValue}
                          onChange={(e) => setEditDraft({ ...d, intervalValue: e.target.value })}
                          className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">{t("scheduler.unit")}</label>
                        <select
                          value={d.intervalUnit}
                          onChange={(e) =>
                            setEditDraft({
                              ...d,
                              intervalUnit: e.target.value as "minutes" | "hours",
                            })
                          }
                          className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                        >
                          <option value="minutes">{t("scheduler.unitMinutes")}</option>
                          <option value="hours">{t("scheduler.unitHours")}</option>
                        </select>
                      </div>
                    </div>
                    {d.jobType === "message" ? (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">{t("scheduler.channelId")}</label>
                          <input
                            value={d.messageChannelId}
                            onChange={(e) => setEditDraft({ ...d, messageChannelId: e.target.value })}
                            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">{t("scheduler.messageContent")}</label>
                          <textarea
                            value={d.messageContent}
                            onChange={(e) => setEditDraft({ ...d, messageContent: e.target.value })}
                            rows={4}
                            className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">{t("scheduler.interactionJson")}</label>
                        <textarea
                          value={d.interactionJson}
                          onChange={(e) => setEditDraft({ ...d, interactionJson: e.target.value })}
                          rows={10}
                          className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono"
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void saveEdit()}
                        className="px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-500"
                      >
                        {t("scheduler.saveChanges")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditDraft(null)}
                        className="px-3 py-1.5 rounded-md border border-slate-600 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        {t("scheduler.cancel")}
                      </button>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => (d ? setEditDraft(null) : openEdit(item))}
                    className="px-3 py-1.5 rounded-md border border-slate-600 text-xs text-slate-200 hover:bg-slate-800"
                  >
                    {d ? t("scheduler.closeEditor") : t("scheduler.edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggle(item)}
                    className="px-3 py-1.5 rounded-md border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                  >
                    {item.enabled ? t("scheduler.pause") : t("scheduler.resume")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(item)}
                    className="px-3 py-1.5 rounded-md border border-red-900 text-xs text-red-300 hover:bg-red-950/40"
                  >
                    {t("scheduler.delete")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

