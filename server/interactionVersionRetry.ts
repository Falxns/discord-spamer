import { discordRequest } from "./discordClient.js";
import { parseCommandIndex } from "./parseCommandIndex.js";

/** Discord API validation: slash command version no longer valid. */
const INVALID_VERSION_CODE = "INTERACTION_APPLICATION_COMMAND_INVALID_VERSION";

function walkInvalidVersionErrors(node: unknown): boolean {
  if (node === null || node === undefined) return false;
  if (Array.isArray(node)) {
    for (const x of node) {
      if (walkInvalidVersionErrors(x)) return true;
    }
    return false;
  }
  if (typeof node !== "object") return false;
  const o = node as Record<string, unknown>;
  const errors = o._errors;
  if (Array.isArray(errors)) {
    for (const e of errors) {
      if (!e || typeof e !== "object") continue;
      const code = (e as Record<string, unknown>).code;
      if (code === INVALID_VERSION_CODE) return true;
    }
  }
  for (const v of Object.values(o)) {
    if (walkInvalidVersionErrors(v)) return true;
  }
  return false;
}

export function hasInvalidInteractionCommandVersionError(body: string): boolean {
  try {
    return walkInvalidVersionErrors(JSON.parse(body) as unknown);
  } catch {
    return false;
  }
}

/**
 * Re-fetches guild application-command-index, finds the command by application + id (or name),
 * and mutates `raw.data.version` when a different version is available.
 * @returns true if the version field was updated.
 */
export async function tryRefreshInteractionCommandVersion(
  raw: Record<string, unknown>
): Promise<boolean> {
  const guildId = typeof raw.guild_id === "string" ? raw.guild_id.trim() : "";
  const channelId = typeof raw.channel_id === "string" ? raw.channel_id.trim() : "";
  const applicationId = typeof raw.application_id === "string" ? raw.application_id.trim() : "";
  const data = raw.data;
  if (!guildId || !applicationId || !data || typeof data !== "object") return false;

  const d = data as Record<string, unknown>;
  const cmdId =
    d.id != null && (typeof d.id === "string" || typeof d.id === "number") ? String(d.id) : "";
  const cmdName = typeof d.name === "string" ? d.name : "";
  if (!cmdId && !cmdName) return false;

  const qs = channelId ? `?channel_id=${encodeURIComponent(channelId)}` : "";
  const path = `/guilds/${encodeURIComponent(guildId)}/application-command-index${qs}`;
  const result = await discordRequest("GET", path);
  if (result.status < 200 || result.status >= 300) return false;

  let tree: unknown;
  try {
    tree = JSON.parse(result.body) as unknown;
  } catch {
    return false;
  }

  const commands = parseCommandIndex(tree);
  const found =
    (cmdId ? commands.find((c) => c.application_id === applicationId && c.id === cmdId) : undefined) ??
    commands.find((c) => c.application_id === applicationId && c.name === cmdName);
  if (!found) return false;

  const prev = d.version != null ? String(d.version) : "";
  if (found.version === prev) return false;

  d.version = found.version;
  return true;
}
