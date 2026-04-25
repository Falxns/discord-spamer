import { getToken } from "./tokenStore.js";

const DEFAULT_UA =
  "Mozilla/5.0 (compatible; DiscordControlPanel/0.1; +local dev)";

export function discordApiBase(): string {
  const v = process.env.DISCORD_API_VERSION?.trim() || "v10";
  return `https://discord.com/api/${v}`;
}

export async function discordRequest(
  method: string,
  pathname: string,
  init?: { body?: unknown; headers?: Record<string, string> }
): Promise<{ status: number; body: string; contentType: string | null }> {
  const token = getToken();
  if (!token) {
    return {
      status: 401,
      body: JSON.stringify({
        error: "no_token",
        message: "Configure token in Settings.",
      }),
      contentType: "application/json",
    };
  }

  const url = `${discordApiBase()}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
  const headers: Record<string, string> = {
    Authorization: token,
    "User-Agent": process.env.DISCORD_USER_AGENT?.trim() || DEFAULT_UA,
    ...init?.headers,
  };
  if (init?.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(url, {
    method,
    headers,
    body:
      init?.body === undefined
        ? undefined
        : typeof init.body === "string"
          ? init.body
          : JSON.stringify(init.body),
  });

  const contentType = res.headers.get("content-type");
  const text = await res.text();
  return { status: res.status, body: text, contentType };
}
