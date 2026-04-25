import { ApplicationCommandOptionType } from "discord-api-types/v10";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TokenBanner } from "../components/TokenBanner";
import { apiJson } from "../lib/api";
import { saveInteractionScheduleDraftForScheduler, saveInteractionScheduleDraftOnly } from "../lib/interactionScheduleDraft";
import { parseCommandIndex } from "../lib/parseCommandIndex";
import type { InteractionInvokeBody, ParsedSlashCommand, SlashOptionPayload } from "../types/discord";

type OptionChoice = { label: string; value: string };
type OptionRow = {
  type: string;
  name: string;
  value: string;
  choices?: OptionChoice[];
  required?: boolean;
};

export function InteractionsPage() {
  const navigate = useNavigate();
  const [guildId, setGuildId] = useState("");
  const [channelId, setChannelId] = useState("");
  const [rawJson, setRawJson] = useState("");
  const [parsed, setParsed] = useState<ParsedSlashCommand[]>([]);
  const [search, setSearch] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [invokeError, setInvokeError] = useState<string | null>(null);
  const [invokeOk, setInvokeOk] = useState<string | null>(null);
  const [schedulerHint, setSchedulerHint] = useState<string | null>(null);

  const [applicationId, setApplicationId] = useState("");
  const [cmdId, setCmdId] = useState("");
  const [cmdVersion, setCmdVersion] = useState("");
  const [cmdName, setCmdName] = useState("");
  const [optionRows, setOptionRows] = useState<OptionRow[]>([]);
  const [guildsJson, setGuildsJson] = useState<string | null>(null);

  const canLoad = guildId.trim().length > 0;
  const searchTerm = search.trim().toLowerCase();
  const filteredParsed = parsed.filter((c) => {
    if (!searchTerm) return true;
    return (
      c.name.toLowerCase().includes(searchTerm) ||
      c.id.toLowerCase().includes(searchTerm) ||
      c.version.toLowerCase().includes(searchTerm) ||
      c.application_id.toLowerCase().includes(searchTerm)
    );
  });

  const loadCommands = async () => {
    setLoadError(null);
    setRawJson("");
    setParsed([]);
    const qs = channelId.trim() ? `?channel_id=${encodeURIComponent(channelId.trim())}` : "";
    const { ok, status, data } = await apiJson<unknown>(
      `/api/discord/guilds/${encodeURIComponent(guildId.trim())}/application-command-index${qs}`
    );
    const raw = typeof data === "string" ? data : JSON.stringify(data, null, 2);
    setRawJson(raw);
    if (!ok) {
      setLoadError(typeof data === "object" && data ? JSON.stringify(data) : `HTTP ${status}`);
      return;
    }
    if (typeof data === "object" && data !== null) {
      setParsed(parseCommandIndex(data));
    }
  };

  const selectCommand = (c: ParsedSlashCommand) => {
    setApplicationId(c.application_id);
    setCmdId(c.id);
    setCmdVersion(c.version);
    setCmdName(c.name);
    if (c.options?.length) {
      setOptionRows(
        c.options
          .filter((o): o is Record<string, unknown> => o !== null && typeof o === "object")
          .map((o) => ({
            type: String(o.type ?? "3"),
            name: String(o.name_default ?? o.name ?? ""),
            value: "",
            required: Boolean(o.required),
            choices: Array.isArray(o.choices)
              ? o.choices
                  .filter((ch): ch is Record<string, unknown> => ch !== null && typeof ch === "object")
                  .map((ch) => ({
                    label: String(ch.name_default ?? ch.name ?? ch.value ?? ""),
                    value: String(ch.value ?? ""),
                  }))
                  .filter((ch) => ch.value.length > 0)
              : undefined,
          }))
      );
    } else {
      setOptionRows([]);
    }
  };

  const addOptionRow = () =>
    setOptionRows((r) => [
      ...r,
      { type: String(ApplicationCommandOptionType.String), name: "", value: "" },
    ]);

  const buildOptions = (): SlashOptionPayload[] => {
    return optionRows
      .filter((r) => r.name.trim())
      .map((r) => {
        const t = Number(r.type);
        let value: string | number | boolean = r.value;
        if (t === 4 || t === 5) {
          const n = Number(r.value);
          if (!Number.isNaN(n)) value = n;
        }
        if (t === 5) {
          value = r.value === "true" || r.value === "1";
        }
        return { type: t, name: r.name.trim(), value };
      });
  };

  const buildInvokeBody = (): InteractionInvokeBody => ({
    type: 2,
    application_id: applicationId.trim(),
    guild_id: guildId.trim(),
    channel_id: channelId.trim(),
    data: {
      id: cmdId.trim(),
      version: cmdVersion.trim(),
      name: cmdName.trim(),
      type: 1,
      options: buildOptions(),
    },
  });

  const invokeMissingFields = useMemo(() => {
    const m: string[] = [];
    if (!applicationId.trim()) m.push("application_id");
    if (!guildId.trim()) m.push("guild_id (Discovery)");
    if (!channelId.trim()) m.push("channel_id (Discovery — required for invoke)");
    if (!cmdId.trim()) m.push("data.id");
    if (!cmdVersion.trim()) m.push("data.version");
    if (!cmdName.trim()) m.push("data.name");
    for (const row of optionRows) {
      if (!row.name.trim()) continue;
      if (row.required && !String(row.value ?? "").trim()) {
        m.push(`option "${row.name}"`);
      }
    }
    return m;
  }, [applicationId, guildId, channelId, cmdId, cmdVersion, cmdName, optionRows]);

  const canInvoke = invokeMissingFields.length === 0;

  const invoke = async () => {
    setInvokeError(null);
    setInvokeOk(null);
    if (!canInvoke) return;
    const body = buildInvokeBody();
    const { ok, status, data } = await apiJson<unknown>("/api/discord/interactions", {
      method: "POST",
      body: JSON.stringify(body),
    });
    const text = typeof data === "string" ? data : JSON.stringify(data, null, 2);
    if (ok) {
      setInvokeOk(text || `HTTP ${status} (empty body)`);
    } else {
      setInvokeError(text || `HTTP ${status}`);
    }
  };

  const copyInvokeToScheduler = (navigateAfter: boolean) => {
    setSchedulerHint(null);
    if (!canInvoke) {
      setSchedulerHint(`Complete: ${invokeMissingFields.join(", ")}`);
      return;
    }
    const json = JSON.stringify(buildInvokeBody(), null, 2);
    if (navigateAfter) {
      saveInteractionScheduleDraftForScheduler(json);
      navigate("/scheduler");
    } else {
      saveInteractionScheduleDraftOnly(json);
      setSchedulerHint("Saved for Scheduler. Open the Scheduler tab and click “Import from Interactions”.");
    }
  };

  const loadGuilds = async () => {
    setGuildsJson(null);
    const { ok, data } = await apiJson<unknown>("/api/discord/users/@me/guilds");
    const text = typeof data === "object" ? JSON.stringify(data, null, 2) : String(data);
    if (ok) setGuildsJson(text);
    else setGuildsJson(`Error: ${text}`);
  };

  return (
    <div className="space-y-8">
      <TokenBanner />
      <div>
        <h2 className="text-xl font-semibold text-white mb-2">Slash interactions</h2>
        <p className="text-slate-400 text-sm max-w-prose">
          Load the guild command index (includes <code className="text-slate-300">version</code>), then invoke{" "}
          <code className="text-slate-300">POST /interactions</code>. <code className="text-slate-300">session_id</code>{" "}
          is set by the server.
        </p>
      </div>

      <section className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-4">
        <h3 className="text-sm font-medium text-slate-300 uppercase tracking-wide">Discovery</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Guild ID</label>
            <input
              value={guildId}
              onChange={(e) => setGuildId(e.target.value)}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              Channel ID (optional for discovery query; required for invoke below)
            </label>
            <input
              value={channelId}
              onChange={(e) => setChannelId(e.target.value)}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={!canLoad}
          onClick={() => void loadCommands()}
          className="px-4 py-2 rounded-md bg-indigo-600 text-white text-sm font-medium disabled:opacity-40 hover:bg-indigo-500"
        >
          Load commands
        </button>
        {loadError && <p className="text-sm text-red-400 font-mono break-all">{loadError}</p>}
        <div className="pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={() => void loadGuilds()}
            className="text-xs text-slate-400 hover:text-white underline"
          >
            Load my guilds (GET /users/@me/guilds)
          </button>
          {guildsJson && (
            <pre className="mt-2 text-xs text-slate-500 max-h-40 overflow-y-auto font-mono">{guildsJson}</pre>
          )}
        </div>
      </section>

      {parsed.length > 0 && (
        <section className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h3 className="text-sm font-medium text-slate-300 uppercase tracking-wide">Parsed commands</h3>
            <div className="w-full sm:w-80">
              <label className="block text-xs text-slate-500 mb-1">
                Search ({filteredParsed.length}/{parsed.length})
              </label>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="name, command id, version, application id"
                className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>
          <div className="overflow-auto max-h-[26rem]">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-slate-500 border-b border-slate-800">
                  <th className="py-2 pr-2">Name</th>
                  <th className="py-2 pr-2">Command ID</th>
                  <th className="py-2 pr-2">Version</th>
                  <th className="py-2 pr-2">Application</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {filteredParsed.map((c) => (
                  <tr key={`${c.application_id}-${c.id}`} className="border-b border-slate-800/80">
                    <td className="py-2 pr-2 font-medium text-white">{c.name}</td>
                    <td className="py-2 pr-2 font-mono text-xs text-slate-400">{c.id}</td>
                    <td className="py-2 pr-2 font-mono text-xs text-slate-400">{c.version}</td>
                    <td className="py-2 pr-2 font-mono text-xs text-slate-500">{c.application_id}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => selectCommand(c)}
                        className="text-indigo-400 hover:text-indigo-300 text-xs"
                      >
                        Use
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredParsed.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-xs text-slate-500">
                      No commands match this search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {rawJson && (
        <section className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
          <h3 className="text-sm font-medium text-slate-300 uppercase tracking-wide mb-2">Raw response</h3>
          <pre className="text-xs text-slate-400 overflow-x-auto max-h-64 overflow-y-auto">{rawJson}</pre>
        </section>
      )}

      <section className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-4">
        <h3 className="text-sm font-medium text-slate-300 uppercase tracking-wide">Invoke</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-slate-500 mb-1">application_id</label>
            <input
              value={applicationId}
              onChange={(e) => setApplicationId(e.target.value)}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">data.name</label>
            <input
              value={cmdName}
              onChange={(e) => setCmdName(e.target.value)}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">data.id</label>
            <input
              value={cmdId}
              onChange={(e) => setCmdId(e.target.value)}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">data.version</label>
            <input
              value={cmdVersion}
              onChange={(e) => setCmdVersion(e.target.value)}
              className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Invoke uses the same <strong className="text-slate-400">Guild ID</strong> and{" "}
          <strong className="text-slate-400">Channel ID</strong> as in Discovery (channel cannot be empty for POST).
        </p>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 uppercase">data.options</span>
            <button
              type="button"
              onClick={addOptionRow}
              className="text-xs text-indigo-400 hover:text-indigo-300"
            >
              + Add option
            </button>
          </div>
          {optionRows.map((row, i) => (
            <div key={i} className="flex flex-wrap gap-2 items-end">
              <div className="w-20">
                <label className="block text-xs text-slate-600 mb-1">type</label>
                <input
                  value={row.type}
                  onChange={(e) =>
                    setOptionRows((rows) =>
                      rows.map((r, j) => (j === i ? { ...r, type: e.target.value } : r))
                    )
                  }
                  className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono"
                />
              </div>
              <div className="flex-1 min-w-[120px]">
                <label className="block text-xs text-slate-600 mb-1">name</label>
                <input
                  value={row.name}
                  onChange={(e) =>
                    setOptionRows((rows) =>
                      rows.map((r, j) => (j === i ? { ...r, name: e.target.value } : r))
                    )
                  }
                  className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono"
                />
              </div>
              <div className="flex-1 min-w-[120px]">
                <label className="block text-xs text-slate-600 mb-1">
                  value
                  {row.required ? " (required)" : ""}
                </label>
                {row.choices && row.choices.length > 0 ? (
                  <select
                    value={row.value}
                    onChange={(e) =>
                      setOptionRows((rows) =>
                        rows.map((r, j) => (j === i ? { ...r, value: e.target.value } : r))
                      )
                    }
                    className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono"
                  >
                    <option value="">-- select --</option>
                    {row.choices.map((ch) => (
                      <option key={ch.value} value={ch.value}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={row.value}
                    onChange={(e) =>
                      setOptionRows((rows) =>
                        rows.map((r, j) => (j === i ? { ...r, value: e.target.value } : r))
                      )
                    }
                    className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono"
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => setOptionRows((rows) => rows.filter((_, j) => j !== i))}
                className="text-xs text-red-400/90 pb-1"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        {invokeMissingFields.length > 0 && (
          <p className="text-xs text-amber-200/90">
            Buttons stay disabled until these are set: {invokeMissingFields.join(", ")}
          </p>
        )}
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            disabled={!canInvoke}
            onClick={() => void invoke()}
            className="px-4 py-2 rounded-md bg-emerald-700 text-white text-sm font-medium disabled:opacity-40 hover:bg-emerald-600"
          >
            POST /interactions
          </button>
          <button
            type="button"
            disabled={!canInvoke}
            onClick={() => copyInvokeToScheduler(true)}
            className="px-4 py-2 rounded-md border border-slate-600 text-slate-200 text-sm font-medium disabled:opacity-40 hover:bg-slate-800"
          >
            Use in Scheduler
          </button>
          <button
            type="button"
            disabled={!canInvoke}
            onClick={() => copyInvokeToScheduler(false)}
            className="px-4 py-2 rounded-md border border-slate-700 text-slate-400 text-sm disabled:opacity-40 hover:bg-slate-800 hover:text-slate-200"
          >
            Save for Scheduler
          </button>
        </div>
        {schedulerHint && <p className="text-xs text-amber-200/90">{schedulerHint}</p>}
        {invokeOk && (
          <pre className="text-xs text-emerald-300/90 whitespace-pre-wrap break-all">{invokeOk}</pre>
        )}
        {invokeError && (
          <pre className="text-xs text-red-400 whitespace-pre-wrap break-all">{invokeError}</pre>
        )}
      </section>
    </div>
  );
}
