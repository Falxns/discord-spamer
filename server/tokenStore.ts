import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../.data");
const TOKEN_FILE = path.join(DATA_DIR, "discord-user-token");

let cached: string | null = null;

export function getToken(): string | null {
  return cached;
}

export function hasToken(): boolean {
  return Boolean(cached?.trim());
}

export async function loadTokenFromDisk(): Promise<void> {
  try {
    const raw = await fs.readFile(TOKEN_FILE, "utf8");
    cached = raw.trim() || null;
  } catch {
    cached = null;
  }
  const fromEnv = process.env.DISCORD_USER_TOKEN?.trim();
  if (!cached && fromEnv) {
    cached = fromEnv;
  }
}

export async function setToken(token: string): Promise<void> {
  const t = token.trim();
  if (!t) throw new Error("Token is empty");
  await fs.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  await fs.writeFile(TOKEN_FILE, t, { mode: 0o600 });
  cached = t;
}

export async function clearToken(): Promise<void> {
  cached = null;
  try {
    await fs.unlink(TOKEN_FILE);
  } catch {
    /* ignore */
  }
}
