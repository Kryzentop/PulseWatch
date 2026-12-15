import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  CheckResult,
  CreateMonitorInput,
  HttpMethod,
  Incident,
  Monitor,
  PulseWatchDatabase,
  UpdateMonitorInput,
} from "./types.ts";

const DB_VERSION = 1;
const MAX_CHECKS_PER_MONITOR = 240;
const MAX_INCIDENTS = 250;
const ALLOWED_METHODS = new Set<HttpMethod>(["GET", "HEAD", "POST"]);

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function getDataFilePath(): string {
  if (process.env.PULSEWATCH_DATA_FILE) {
    return path.resolve(process.env.PULSEWATCH_DATA_FILE);
  }
  return path.join(process.cwd(), "data", "pulsewatch.json");
}

function createDemoMonitors(): Monitor[] {
  const now = new Date().toISOString();
  return [
    {
      id: "mon_github_api",
      name: "GitHub API",
      url: "https://api.github.com/zen",
      method: "GET",
      intervalSec: 60,
      expectedStatus: 200,
      webhookUrl: null,
      enabled: true,
      createdAt: now,
    },
    {
      id: "mon_cloudflare_dns",
      name: "Cloudflare DNS",
      url: "https://1.1.1.1/cdn-cgi/trace",
      method: "GET",
      intervalSec: 60,
      expectedStatus: 200,
      webhookUrl: null,
      enabled: true,
      createdAt: now,
    },
    {
      id: "mon_apple_status",
      name: "Apple Status",
      url: "https://www.apple.com/support/systemstatus/",
      method: "GET",
      intervalSec: 120,
      expectedStatus: 200,
      webhookUrl: null,
      enabled: true,
      createdAt: now,
    },
  ];
}

function createInitialDatabase(shouldSeed: boolean): PulseWatchDatabase {
  return {
    version: DB_VERSION,
    monitors: shouldSeed ? createDemoMonitors() : [],
    checks: [],
    incidents: [],
  };
}

function writeDatabaseAtomic(filePath: string, db: PulseWatchDatabase): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(6).toString("hex")}`;
  const serialized = JSON.stringify(db, null, 2);
  fs.writeFileSync(tempPath, serialized, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tempPath, filePath);
}

export function readDatabase(options?: { seed?: boolean }): PulseWatchDatabase {
  const filePath = getDataFilePath();
  const shouldSeed =
    options?.seed ?? process.env.PULSEWATCH_NO_SEED !== "1";

  if (!fs.existsSync(filePath)) {
    const initial = createInitialDatabase(shouldSeed);
    writeDatabaseAtomic(filePath, initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<PulseWatchDatabase>;
    return {
      version: typeof parsed.version === "number" ? parsed.version : DB_VERSION,
      monitors: Array.isArray(parsed.monitors) ? parsed.monitors : [],
      checks: Array.isArray(parsed.checks) ? parsed.checks : [],
      incidents: Array.isArray(parsed.incidents) ? parsed.incidents : [],
    };
  } catch {
    const recovered = createInitialDatabase(shouldSeed);
    writeDatabaseAtomic(filePath, recovered);
    return recovered;
  }
}

export function saveDatabase(db: PulseWatchDatabase): void {
  writeDatabaseAtomic(getDataFilePath(), db);
}

export function validateHttpUrl(rawUrl: string, fieldName = "URL"): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new ValidationError(`${fieldName} is required`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ValidationError(`${fieldName} must be a valid http or https URL`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ValidationError(`${fieldName} must use http:// or https://`);
  }
  if (!parsed.hostname) {
    throw new ValidationError(`${fieldName} must include a hostname`);
  }
  return parsed.toString();
}

export function validateCreateMonitorInput(
  input: unknown
): Required<Omit<CreateMonitorInput, "webhookUrl">> & {
  webhookUrl: string | null;
} {
  if (!input || typeof input !== "object") {
    throw new ValidationError("Request body must be a JSON object");
  }
  const data = input as Record<string, unknown>;

  const name = typeof data.name === "string" ? data.name.trim() : "";
  if (name.length < 1 || name.length > 80) {
    throw new ValidationError("Monitor name must be between 1 and 80 characters");
  }

  if (typeof data.url !== "string") {
    throw new ValidationError("URL is required");
  }
  const url = validateHttpUrl(data.url, "URL");

  const methodRaw =
    typeof data.method === "string" ? data.method.toUpperCase() : "GET";
  if (!ALLOWED_METHODS.has(methodRaw as HttpMethod)) {
    throw new ValidationError("Method must be GET, HEAD, or POST");
  }
  const method = methodRaw as HttpMethod;

  const intervalSec =
    data.intervalSec === undefined ? 60 : Number(data.intervalSec);
  if (
    !Number.isInteger(intervalSec) ||
    intervalSec < 15 ||
    intervalSec > 86400
  ) {
    throw new ValidationError(
      "Interval must be an integer between 15 and 86400 seconds"
    );
  }

  const expectedStatus =
    data.expectedStatus === undefined ? 200 : Number(data.expectedStatus);
  if (
    !Number.isInteger(expectedStatus) ||
    expectedStatus < 100 ||
    expectedStatus > 599
  ) {
    throw new ValidationError(
      "Expected status must be an HTTP status code between 100 and 599"
    );
  }

  let webhookUrl: string | null = null;
  if (data.webhookUrl !== undefined && data.webhookUrl !== null) {
    if (typeof data.webhookUrl !== "string") {
      throw new ValidationError("Webhook URL must be a string");
    }
    const trimmedWebhook = data.webhookUrl.trim();
    if (trimmedWebhook.length > 0) {
      webhookUrl = validateHttpUrl(trimmedWebhook, "Webhook URL");
    }
  }

  const enabled = data.enabled === undefined ? true : Boolean(data.enabled);

  return {
    name,
    url,
    method,
    intervalSec,
    expectedStatus,
    webhookUrl,
    enabled,
  };
}

export function validateUpdateMonitorInput(input: unknown): UpdateMonitorInput {
  if (!input || typeof input !== "object") {
    throw new ValidationError("Request body must be a JSON object");
  }
  const data = input as Record<string, unknown>;
  const patch: UpdateMonitorInput = {};

  if (data.name !== undefined) {
    if (typeof data.name !== "string") {
      throw new ValidationError("Monitor name must be a string");
    }
    const trimmed = data.name.trim();
    if (trimmed.length < 1 || trimmed.length > 80) {
      throw new ValidationError(
        "Monitor name must be between 1 and 80 characters"
      );
    }
    patch.name = trimmed;
  }

  if (data.url !== undefined) {
    if (typeof data.url !== "string") {
      throw new ValidationError("URL must be a string");
    }
    patch.url = validateHttpUrl(data.url, "URL");
  }

  if (data.method !== undefined) {
    if (typeof data.method !== "string") {
      throw new ValidationError("Method must be GET, HEAD, or POST");
    }
    const methodUpper = data.method.toUpperCase();
    if (!ALLOWED_METHODS.has(methodUpper as HttpMethod)) {
      throw new ValidationError("Method must be GET, HEAD, or POST");
    }
    patch.method = methodUpper as HttpMethod;
  }

  if (data.intervalSec !== undefined) {
    const intervalSec = Number(data.intervalSec);
    if (
      !Number.isInteger(intervalSec) ||
      intervalSec < 15 ||
      intervalSec > 86400
    ) {
      throw new ValidationError(
        "Interval must be an integer between 15 and 86400 seconds"
      );
    }
    patch.intervalSec = intervalSec;
  }

  if (data.expectedStatus !== undefined) {
    const expectedStatus = Number(data.expectedStatus);
    if (
      !Number.isInteger(expectedStatus) ||
      expectedStatus < 100 ||
      expectedStatus > 599
    ) {
      throw new ValidationError(
        "Expected status must be an HTTP status code between 100 and 599"
      );
    }
    patch.expectedStatus = expectedStatus;
  }

  if (data.webhookUrl !== undefined) {
    if (data.webhookUrl === null) {
      patch.webhookUrl = null;
    } else if (typeof data.webhookUrl === "string") {
      const trimmed = data.webhookUrl.trim();
      patch.webhookUrl =
        trimmed.length > 0 ? validateHttpUrl(trimmed, "Webhook URL") : null;
    } else {
      throw new ValidationError("Webhook URL must be a string or null");
    }
  }

  if (data.enabled !== undefined) {
    if (typeof data.enabled !== "boolean") {
      throw new ValidationError("Enabled must be a boolean");
    }
    patch.enabled = data.enabled;
  }

  return patch;
}

export function listMonitors(): Monitor[] {
  return readDatabase().monitors;
}

export function getMonitor(id: string): Monitor | null {
  return readDatabase().monitors.find((m) => m.id === id) ?? null;
}

export function createMonitor(input: CreateMonitorInput): Monitor {
  const validated = validateCreateMonitorInput(input);
  const db = readDatabase();
  const monitor: Monitor = {
    id: `mon_${crypto.randomBytes(6).toString("hex")}`,
    ...validated,
    createdAt: new Date().toISOString(),
  };
  db.monitors.push(monitor);
  saveDatabase(db);
  return monitor;
}

export function updateMonitor(
  id: string,
  input: UpdateMonitorInput
): Monitor | null {
  const patch = validateUpdateMonitorInput(input);
  const db = readDatabase();
  const index = db.monitors.findIndex((m) => m.id === id);
  if (index === -1) return null;

  const updated: Monitor = {
    ...db.monitors[index],
    ...patch,
  };
  db.monitors[index] = updated;

  if (patch.name) {
    for (const incident of db.incidents) {
      if (incident.monitorId === id && incident.resolvedAt === null) {
        incident.monitorName = patch.name;
      }
    }
  }

  saveDatabase(db);
  return updated;
}

export function deleteMonitor(id: string): boolean {
  const db = readDatabase();
  const prevLen = db.monitors.length;
  db.monitors = db.monitors.filter((m) => m.id !== id);
  if (db.monitors.length === prevLen) return false;

  db.checks = db.checks.filter((c) => c.monitorId !== id);
  db.incidents = db.incidents.filter((inc) => inc.monitorId !== id);
  saveDatabase(db);
  return true;
}

export function recordCheckResult(
  result: Omit<CheckResult, "id"> & { id?: string }
): CheckResult {
  const db = readDatabase();
  const check: CheckResult = {
    id: result.id ?? `chk_${crypto.randomBytes(6).toString("hex")}`,
    monitorId: result.monitorId,
    status: result.status,
    ok: result.ok,
    latencyMs: result.latencyMs,
    error: result.error,
    checkedAt: result.checkedAt,
  };

  db.checks.push(check);

  // Enforce rolling history limit per monitor
  const forMonitor = db.checks.filter((c) => c.monitorId === check.monitorId);
  if (forMonitor.length > MAX_CHECKS_PER_MONITOR) {
    const excess = forMonitor.length - MAX_CHECKS_PER_MONITOR;
    const dropIds = new Set(forMonitor.slice(0, excess).map((c) => c.id));
    db.checks = db.checks.filter((c) => !dropIds.has(c.id));
  }

  saveDatabase(db);
  return check;
}

export function getChecksForMonitor(
  monitorId: string,
  limit = 90
): CheckResult[] {
  const db = readDatabase();
  const matching = db.checks.filter((c) => c.monitorId === monitorId);
  if (limit <= 0 || matching.length <= limit) {
    return matching;
  }
  return matching.slice(-limit);
}

export function listIncidents(limit = 50): Incident[] {
  const db = readDatabase();
  const sorted = [...db.incidents].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt)
  );
  return limit > 0 ? sorted.slice(0, limit) : sorted;
}

export function getActiveIncident(monitorId: string): Incident | null {
  const db = readDatabase();
  return (
    db.incidents.find(
      (inc) => inc.monitorId === monitorId && inc.resolvedAt === null
    ) ?? null
  );
}

export function openIncident(
  monitorId: string,
  monitorName: string,
  reason: string,
  startedAt = new Date().toISOString()
): Incident {
  const db = readDatabase();
  const existing = db.incidents.find(
    (inc) => inc.monitorId === monitorId && inc.resolvedAt === null
  );
  if (existing) {
    return existing;
  }

  const incident: Incident = {
    id: `inc_${crypto.randomBytes(6).toString("hex")}`,
    monitorId,
    monitorName,
    startedAt,
    resolvedAt: null,
    reason,
  };
  db.incidents.unshift(incident);
  if (db.incidents.length > MAX_INCIDENTS) {
    db.incidents = db.incidents.slice(0, MAX_INCIDENTS);
  }
  saveDatabase(db);
  return incident;
}

export function resolveIncident(
  monitorId: string,
  resolvedAt = new Date().toISOString()
): Incident | null {
  const db = readDatabase();
  const active = db.incidents.find(
    (inc) => inc.monitorId === monitorId && inc.resolvedAt === null
  );
  if (!active) return null;

  active.resolvedAt = resolvedAt;
  saveDatabase(db);
  return active;
}
