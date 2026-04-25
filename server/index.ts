import "dotenv/config";
import crypto from "node:crypto";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { discordRequest } from "./discordClient.js";
import {
  hasInvalidInteractionCommandVersionError,
  tryRefreshInteractionCommandVersion,
} from "./interactionVersionRetry.js";
import {
  createScheduledJob,
  deleteScheduledJob,
  initScheduler,
  listScheduledJobs,
  type ScheduledJob,
  updateScheduledJob,
} from "./scheduler.js";
import {
  clearToken,
  hasToken,
  loadTokenFromDisk,
  setToken,
} from "./tokenStore.js";

const PORT = Number(process.env.PORT) || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN?.trim() || "http://localhost:5173";

const app = express();
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));

function sendDiscordJson(res: Response, result: Awaited<ReturnType<typeof discordRequest>>) {
  const ct = result.contentType?.includes("application/json")
    ? "application/json"
    : "text/plain";
  res.status(result.status).type(ct).send(result.body);
}

function buildInteractionPayload(body: unknown): {
  ok: boolean;
  payload?: Record<string, unknown>;
  missing?: string[];
} {
  const b = body as Record<string, unknown>;
  const data = b?.data as Record<string, unknown> | undefined;
  const missing: string[] = [];
  if (b?.type !== 2) missing.push("type must be 2");
  if (typeof b?.application_id !== "string") missing.push("application_id");
  if (typeof b?.guild_id !== "string") missing.push("guild_id");
  if (typeof b?.channel_id !== "string") missing.push("channel_id");
  if (!data || typeof data !== "object") missing.push("data");
  else {
    if (typeof data.id !== "string" && typeof data.id !== "number") missing.push("data.id");
    if (typeof data.version !== "string" && typeof data.version !== "number")
      missing.push("data.version");
    if (typeof data.name !== "string") missing.push("data.name");
    if (data.type !== 1) missing.push("data.type must be 1");
  }
  if (missing.length) return { ok: false, missing };
  const d = data as Record<string, unknown>;
  return {
    ok: true,
    payload: {
      ...b,
      session_id: crypto.randomUUID(),
      data: {
        ...d,
        id: String(d.id),
        version: String(d.version),
        options: Array.isArray(d.options) ? d.options : [],
      },
    },
  };
}

// —— Settings ——
app.get("/api/settings/token-status", (_req, res) => {
  res.json({ configured: hasToken() });
});

app.post("/api/settings/token", async (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  try {
    await setToken(token);
    res.status(204).end();
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.delete("/api/settings/token", async (_req, res) => {
  await clearToken();
  res.status(204).end();
});

// —— Discord proxy ——
function requireToken(_req: Request, res: Response, next: NextFunction) {
  if (!hasToken()) {
    res.status(401).json({ error: "no_token", message: "Configure token in Settings." });
    return;
  }
  next();
}

app.get(
  "/api/discord/guilds/:guildId/application-command-index",
  requireToken,
  async (req, res) => {
    const { guildId } = req.params;
    const qs = new URLSearchParams(req.query as Record<string, string>).toString();
    const path = `/guilds/${encodeURIComponent(guildId)}/application-command-index${qs ? `?${qs}` : ""}`;
    const result = await discordRequest("GET", path);
    sendDiscordJson(res, result);
  }
);

/** Allowlisted raw GET: path query must start with /guilds/ */
app.get("/api/discord/raw", requireToken, async (req, res) => {
  const rawPath = req.query.path;
  const p = typeof rawPath === "string" ? rawPath : Array.isArray(rawPath) ? rawPath[0] : "";
  if (!p || typeof p !== "string" || !p.startsWith("/guilds/")) {
    res.status(400).json({ error: "path must start with /guilds/" });
    return;
  }
  const extra = new URLSearchParams();
  for (const [k, v] of Object.entries(req.query)) {
    if (k === "path") continue;
    const val = Array.isArray(v) ? v[0] : v;
    if (typeof val === "string") extra.set(k, val);
  }
  const q = extra.toString();
  const full = q ? `${p}?${q}` : p;
  const result = await discordRequest("GET", full);
  sendDiscordJson(res, result);
});

app.get("/api/discord/users/@me/guilds", requireToken, async (_req, res) => {
  const result = await discordRequest("GET", "/users/@me/guilds");
  sendDiscordJson(res, result);
});

app.post("/api/discord/interactions", requireToken, async (req, res) => {
  const raw = req.body as Record<string, unknown>;
  let built = buildInteractionPayload(raw);
  if (!built.ok) {
    res.status(400).json({ error: "validation", missing: built.missing ?? [] });
    return;
  }

  let result = await discordRequest("POST", "/interactions", { body: built.payload });
  if (
    result.status >= 400 &&
    hasInvalidInteractionCommandVersionError(result.body) &&
    (await tryRefreshInteractionCommandVersion(raw))
  ) {
    built = buildInteractionPayload(raw);
    if (built.ok) {
      result = await discordRequest("POST", "/interactions", { body: built.payload });
    }
  }
  sendDiscordJson(res, result);
});

app.post(
  "/api/discord/channels/:channelId/messages",
  requireToken,
  async (req, res) => {
    const { channelId } = req.params;
    const result = await discordRequest("POST", `/channels/${encodeURIComponent(channelId)}/messages`, {
      body: req.body,
    });
    sendDiscordJson(res, result);
  }
);

// —— Scheduler ——
app.get("/api/schedules", (_req, res) => {
  res.json({ items: listScheduledJobs() });
});

app.post("/api/schedules", async (req, res) => {
  const b = req.body as Record<string, unknown>;
  const type = b.type;
  const intervalMs = b.intervalMs;
  const payload = b.payload;
  if (type !== "interaction" && type !== "message") {
    res.status(400).json({ error: "type must be interaction or message" });
    return;
  }
  if (typeof intervalMs !== "number" || !Number.isFinite(intervalMs)) {
    res.status(400).json({ error: "intervalMs must be a number" });
    return;
  }
  if (!payload || typeof payload !== "object") {
    res.status(400).json({ error: "payload is required" });
    return;
  }

  if (type === "interaction") {
    const inner = (payload as Record<string, unknown>).body;
    const built = buildInteractionPayload(inner);
    if (!built.ok) {
      res.status(400).json({ error: "invalid interaction payload", missing: built.missing ?? [] });
      return;
    }
  } else {
    const p = payload as Record<string, unknown>;
    if (typeof p.channelId !== "string" || !p.channelId.trim()) {
      res.status(400).json({ error: "message payload requires channelId" });
      return;
    }
  }

  try {
    const created = await createScheduledJob({
      name: typeof b.name === "string" ? b.name : "",
      type,
      intervalMs,
      enabled: typeof b.enabled === "boolean" ? b.enabled : true,
      payload: payload as Record<string, unknown>,
    });
    res.status(201).json(created);
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.patch("/api/schedules/:id", async (req, res) => {
  const b = req.body as Record<string, unknown>;
  const existing = listScheduledJobs().find((j) => j.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: "not_found" });
    return;
  }

  const patch: {
    enabled?: boolean;
    intervalMs?: number;
    name?: string;
    payload?: Record<string, unknown>;
  } = {};

  if ("enabled" in b && typeof b.enabled === "boolean") patch.enabled = b.enabled;
  if ("intervalMs" in b) {
    if (typeof b.intervalMs !== "number" || !Number.isFinite(b.intervalMs)) {
      res.status(400).json({ error: "intervalMs must be a number" });
      return;
    }
    patch.intervalMs = b.intervalMs;
  }
  if ("name" in b && typeof b.name === "string") patch.name = b.name;

  if ("payload" in b) {
    if (!b.payload || typeof b.payload !== "object" || Array.isArray(b.payload)) {
      res.status(400).json({ error: "payload must be an object" });
      return;
    }
    const payload = b.payload as Record<string, unknown>;
    if (existing.type === "interaction") {
      const inner = payload.body;
      const built = buildInteractionPayload(inner);
      if (!built.ok) {
        res.status(400).json({ error: "invalid interaction payload", missing: built.missing ?? [] });
        return;
      }
      patch.payload = { body: inner } as Record<string, unknown>;
    } else {
      if (typeof payload.channelId !== "string" || !payload.channelId.trim()) {
        res.status(400).json({ error: "message payload requires channelId" });
        return;
      }
      patch.payload = payload;
    }
  }

  if (
    patch.enabled === undefined &&
    patch.intervalMs === undefined &&
    patch.name === undefined &&
    patch.payload === undefined
  ) {
    res.status(400).json({ error: "no fields to update" });
    return;
  }

  try {
    const updated = await updateScheduledJob(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.json(updated);
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.delete("/api/schedules/:id", async (req, res) => {
  const ok = await deleteScheduledJob(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.status(204).end();
});

await loadTokenFromDisk();
await initScheduler(async (job: ScheduledJob) => {
  if (!hasToken()) {
    return { status: 401, error: "no_token" };
  }
  if (job.type === "message") {
    const p = job.payload as Record<string, unknown>;
    const channelId = typeof p.channelId === "string" ? p.channelId : "";
    const body = (p.body as Record<string, unknown> | undefined) ?? {};
    if (!channelId) return { status: 400, error: "missing channelId" };
    const result = await discordRequest("POST", `/channels/${encodeURIComponent(channelId)}/messages`, {
      body,
    });
    return {
      status: result.status,
      error: result.status >= 400 ? result.body.slice(0, 2000) : undefined,
    };
  }
  const raw = (job.payload as Record<string, unknown>).body;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { status: 400, error: "missing interaction body" };
  }
  const rawObj = raw as Record<string, unknown>;
  let built = buildInteractionPayload(rawObj);
  if (!built.ok) {
    return { status: 400, error: `invalid_interaction_payload: ${(built.missing ?? []).join(", ")}` };
  }
  let result = await discordRequest("POST", "/interactions", { body: built.payload });
  if (
    result.status >= 400 &&
    hasInvalidInteractionCommandVersionError(result.body) &&
    (await tryRefreshInteractionCommandVersion(rawObj))
  ) {
    built = buildInteractionPayload(rawObj);
    if (built.ok) {
      result = await discordRequest("POST", "/interactions", { body: built.payload });
    }
  }
  return {
    status: result.status,
    error: result.status >= 400 ? result.body.slice(0, 2000) : undefined,
  };
});
app.listen(PORT, () => {
  console.log(`API http://localhost:${PORT}`);
});
