import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type ScheduledJobType = "interaction" | "message";

export type ScheduledJob = {
  id: string;
  name: string;
  type: ScheduledJobType;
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

type ExecutorResult = { status: number; error?: string };
type JobExecutor = (job: ScheduledJob) => Promise<ExecutorResult>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../.data");
const SCHEDULES_FILE = path.join(DATA_DIR, "schedules.json");
const MIN_INTERVAL_MS = 60_000;

let jobs: ScheduledJob[] = [];
let executor: JobExecutor | null = null;

const timers = new Map<string, NodeJS.Timeout>();
const inFlight = new Set<string>();

function nowIso(): string {
  return new Date().toISOString();
}

function sanitizeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function persist(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  await fs.writeFile(SCHEDULES_FILE, JSON.stringify(jobs, null, 2), "utf8");
}

function clearTimer(jobId: string): void {
  const timer = timers.get(jobId);
  if (timer) {
    clearTimeout(timer);
    timers.delete(jobId);
  }
}

async function runJob(jobId: string): Promise<void> {
  const job = jobs.find((x) => x.id === jobId);
  if (!job || !job.enabled || !executor) return;
  if (inFlight.has(jobId)) return;
  inFlight.add(jobId);
  try {
    const result = await executor(job);
    job.lastRunAt = nowIso();
    job.lastStatus = result.status;
    job.lastError = result.error;
    job.updatedAt = nowIso();
  } catch (error) {
    job.lastRunAt = nowIso();
    job.lastStatus = 0;
    job.lastError = sanitizeError(error);
    job.updatedAt = nowIso();
  } finally {
    inFlight.delete(jobId);
  }

  if (job.enabled) {
    job.nextRunAt = new Date(Date.now() + job.intervalMs).toISOString();
    armJob(job);
  } else {
    job.nextRunAt = undefined;
    clearTimer(job.id);
  }
  await persist();
}

function armJob(job: ScheduledJob): void {
  clearTimer(job.id);
  if (!job.enabled) return;
  const nextMs = job.nextRunAt ? Date.parse(job.nextRunAt) : NaN;
  const delay = Number.isFinite(nextMs)
    ? Math.max(1_000, nextMs - Date.now())
    : Math.max(1_000, job.intervalMs);
  const t = setTimeout(() => {
    void runJob(job.id);
  }, delay);
  timers.set(job.id, t);
}

function ensureInterval(intervalMs: unknown): number {
  if (typeof intervalMs !== "number" || !Number.isFinite(intervalMs)) {
    throw new Error("intervalMs must be a number");
  }
  const normalized = Math.trunc(intervalMs);
  if (normalized < MIN_INTERVAL_MS) {
    throw new Error("intervalMs must be at least 60000 (1 minute)");
  }
  return normalized;
}

export async function initScheduler(jobExecutor: JobExecutor): Promise<void> {
  executor = jobExecutor;
  try {
    const raw = await fs.readFile(SCHEDULES_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    jobs = Array.isArray(parsed) ? (parsed as ScheduledJob[]) : [];
  } catch {
    jobs = [];
  }
  for (const job of jobs) {
    if (job.enabled) {
      if (!job.nextRunAt || Number.isNaN(Date.parse(job.nextRunAt))) {
        job.nextRunAt = new Date(Date.now() + job.intervalMs).toISOString();
      }
      armJob(job);
    }
  }
  await persist();
}

export function listScheduledJobs(): ScheduledJob[] {
  return [...jobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createScheduledJob(input: {
  name: string;
  type: ScheduledJobType;
  intervalMs: number;
  enabled?: boolean;
  payload: Record<string, unknown>;
}): Promise<ScheduledJob> {
  const now = nowIso();
  const job: ScheduledJob = {
    id: crypto.randomUUID(),
    name: input.name.trim() || `${input.type}-${Date.now()}`,
    type: input.type,
    intervalMs: ensureInterval(input.intervalMs),
    enabled: input.enabled ?? true,
    payload: input.payload,
    createdAt: now,
    updatedAt: now,
    nextRunAt: input.enabled === false ? undefined : new Date(Date.now() + input.intervalMs).toISOString(),
  };
  jobs.push(job);
  if (job.enabled) armJob(job);
  await persist();
  return job;
}

export async function updateScheduledJob(
  id: string,
  patch: {
    enabled?: boolean;
    intervalMs?: number;
    name?: string;
    payload?: Record<string, unknown>;
  }
): Promise<ScheduledJob | null> {
  const job = jobs.find((x) => x.id === id);
  if (!job) return null;

  const prevEnabled = job.enabled;
  const prevIntervalMs = job.intervalMs;

  if (typeof patch.name === "string") {
    const n = patch.name.trim();
    if (n) job.name = n;
  }
  if (typeof patch.intervalMs === "number") {
    job.intervalMs = ensureInterval(patch.intervalMs);
  }
  if (typeof patch.payload === "object" && patch.payload !== null && !Array.isArray(patch.payload)) {
    job.payload = patch.payload;
  }
  if (typeof patch.enabled === "boolean") {
    job.enabled = patch.enabled;
  }

  job.updatedAt = nowIso();

  if (!job.enabled) {
    job.nextRunAt = undefined;
    clearTimer(job.id);
    await persist();
    return job;
  }

  const resumed = !prevEnabled && job.enabled;
  const intervalChanged =
    typeof patch.intervalMs === "number" && job.intervalMs !== prevIntervalMs;
  if (resumed || intervalChanged) {
    job.nextRunAt = new Date(Date.now() + job.intervalMs).toISOString();
  }

  armJob(job);
  await persist();
  return job;
}

export async function deleteScheduledJob(id: string): Promise<boolean> {
  const before = jobs.length;
  jobs = jobs.filter((x) => x.id !== id);
  const deleted = jobs.length !== before;
  if (deleted) {
    clearTimer(id);
    await persist();
  }
  return deleted;
}

