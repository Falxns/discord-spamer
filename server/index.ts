import "dotenv/config";
import crypto from "node:crypto";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { discordRequest } from "./discordClient.js";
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
  const b = req.body as Record<string, unknown>;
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
  if (missing.length) {
    res.status(400).json({ error: "validation", missing });
    return;
  }

  const d = data as Record<string, unknown>;
  const payload = {
    ...b,
    session_id: crypto.randomUUID(),
    data: {
      ...d,
      id: String(d.id),
      version: String(d.version),
      options: Array.isArray(d.options) ? d.options : [],
    },
  };

  const result = await discordRequest("POST", "/interactions", { body: payload });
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

await loadTokenFromDisk();
app.listen(PORT, () => {
  console.log(`API http://localhost:${PORT}`);
});
