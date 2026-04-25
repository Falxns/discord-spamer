const DRAFT_JSON_KEY = "discordPanel.interactionScheduleDraft";
const DRAFT_PENDING_KEY = "discordPanel.interactionScheduleDraftPending";

/** Saves JSON for Scheduler; sets a one-shot flag so Scheduler can auto-fill on arrival. */
export function saveInteractionScheduleDraftForScheduler(json: string): void {
  sessionStorage.setItem(DRAFT_JSON_KEY, json);
  sessionStorage.setItem(DRAFT_PENDING_KEY, "1");
}

/** Saves draft without auto-import (for manual Import on Scheduler). */
export function saveInteractionScheduleDraftOnly(json: string): void {
  sessionStorage.setItem(DRAFT_JSON_KEY, json);
}

export function readInteractionScheduleDraft(): string | null {
  return sessionStorage.getItem(DRAFT_JSON_KEY);
}

/** Returns true if the user just used "Use in Scheduler" and the Scheduler should auto-import once. */
export function consumeInteractionScheduleDraftPending(): boolean {
  const v = sessionStorage.getItem(DRAFT_PENDING_KEY);
  if (!v) return false;
  sessionStorage.removeItem(DRAFT_PENDING_KEY);
  return true;
}

/** Same shape as `POST /api/schedules` message `payload`. */
export type MessageScheduleDraftPayload = {
  channelId: string;
  body: { content: string };
};

const MSG_DRAFT_JSON_KEY = "discordPanel.messageScheduleDraft";
const MSG_DRAFT_PENDING_KEY = "discordPanel.messageScheduleDraftPending";

export function saveMessageScheduleDraftForScheduler(payload: MessageScheduleDraftPayload): void {
  sessionStorage.setItem(MSG_DRAFT_JSON_KEY, JSON.stringify(payload, null, 2));
  sessionStorage.setItem(MSG_DRAFT_PENDING_KEY, "1");
}

export function saveMessageScheduleDraftOnly(payload: MessageScheduleDraftPayload): void {
  sessionStorage.setItem(MSG_DRAFT_JSON_KEY, JSON.stringify(payload, null, 2));
}

export function readMessageScheduleDraft(): string | null {
  return sessionStorage.getItem(MSG_DRAFT_JSON_KEY);
}

export function consumeMessageScheduleDraftPending(): boolean {
  const v = sessionStorage.getItem(MSG_DRAFT_PENDING_KEY);
  if (!v) return false;
  sessionStorage.removeItem(MSG_DRAFT_PENDING_KEY);
  return true;
}
