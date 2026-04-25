/** Client-style slash invoke (APPLICATION_COMMAND). */
export type InteractionInvokeBody = {
  type: 2;
  application_id: string;
  guild_id: string;
  channel_id: string;
  data: {
    id: string;
    version: string;
    name: string;
    type: 1;
    options?: SlashOptionPayload[];
  };
};

export type SlashOptionPayload = {
  type: number;
  name: string;
  value: string | number | boolean;
};

/** Flattened row for UI after parsing command index JSON. */
export type ParsedSlashCommand = {
  application_id: string;
  id: string;
  name: string;
  version: string;
  /** Option metadata from discovery (name, type, required, choices…) */
  options?: unknown[];
};
