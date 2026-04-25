/** Same shape as client `ParsedSlashCommand` (server-only copy for discovery). */
export type ParsedSlashCommand = {
  application_id: string;
  id: string;
  name: string;
  version: string;
  options?: unknown[];
};

function snowflakeString(s: unknown): string | undefined {
  if (typeof s === "string" && /^\d+$/.test(s)) return s;
  if (typeof s === "number" && Number.isFinite(s)) return String(Math.trunc(s));
  return undefined;
}

function looksLikeCommand(o: Record<string, unknown>): boolean {
  const id = snowflakeString(o.id);
  const ver = snowflakeString(o.version);
  return Boolean(
    id && typeof o.name === "string" && ver && (o.type === 1 || o.type === "1")
  );
}

/**
 * Best-effort flattening of application-command-index payloads.
 * Discord nests applications and commands differently across versions.
 */
export function parseCommandIndex(json: unknown): ParsedSlashCommand[] {
  const out: ParsedSlashCommand[] = [];
  const seen = new Set<string>();

  const visit = (node: unknown, parentApplicationId?: string) => {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) {
      for (const x of node) visit(x, parentApplicationId);
      return;
    }
    if (typeof node !== "object") return;
    const o = node as Record<string, unknown>;

    const appId =
      snowflakeString(o.application_id) ??
      (snowflakeString(o.id) && Array.isArray(o.commands) ? snowflakeString(o.id) : undefined) ??
      parentApplicationId;

    if (Array.isArray(o.commands)) {
      for (const c of o.commands) {
        if (c && typeof c === "object") {
          const cmd = c as Record<string, unknown>;
          if (looksLikeCommand(cmd) && appId) {
            const key = `${appId}:${String(cmd.id)}`;
            if (!seen.has(key)) {
              seen.add(key);
              out.push({
                application_id: appId,
                id: snowflakeString(cmd.id) ?? String(cmd.id),
                name: String(cmd.name),
                version: snowflakeString(cmd.version) ?? String(cmd.version),
                options: Array.isArray(cmd.options) ? (cmd.options as unknown[]) : undefined,
              });
            }
          }
        }
      }
    }

    if (looksLikeCommand(o) && appId) {
      const key = `${appId}:${String(o.id)}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({
          application_id: appId,
          id: snowflakeString(o.id) ?? String(o.id),
          name: String(o.name),
          version: snowflakeString(o.version) ?? String(o.version),
          options: Array.isArray(o.options) ? (o.options as unknown[]) : undefined,
        });
      }
    }

    for (const v of Object.values(o)) {
      if (v && typeof v === "object") visit(v, appId ?? parentApplicationId);
    }
  };

  visit(json, undefined);
  return out;
}
