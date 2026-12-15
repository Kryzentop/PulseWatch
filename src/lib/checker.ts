import {
  getActiveIncident,
  getMonitor,
  openIncident,
  readDatabase,
  recordCheckResult,
  resolveIncident,
} from "./store.ts";
import type {
  CheckResult,
  DashboardMonitorSummary,
  Incident,
  Monitor,
  MonitorState,
  MonitorStats,
  OverallStatus,
  PublicMonitorSummary,
  PublicStatusPayload,
  SparklinePoint,
} from "./types.ts";

const DEFAULT_TIMEOUT_MS = 8000;
const DEGRADED_LATENCY_THRESHOLD_MS = 2000;
const SPARKLINE_LIMIT = 90;

export interface WebhookEvent {
  type: "incident.opened" | "incident.resolved";
  monitor: Monitor;
  incident: Incident;
  check: CheckResult;
}

export interface WebhookDeliveryResult {
  sent: boolean;
  status?: number;
  error?: string;
}

export interface RunCheckResult {
  check: CheckResult;
  incident: Incident | null;
  transition: "opened" | "resolved" | "none";
  webhookResult: WebhookDeliveryResult | null;
}

export function computePercentile(values: number[], percentile: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((percentile / 100) * sorted.length) - 1;
  const clamped = Math.max(0, Math.min(sorted.length - 1, rank));
  return Math.round(sorted[clamped]);
}

export function computeMonitorStats(checks: CheckResult[]): MonitorStats {
  if (checks.length === 0) {
    return {
      state: "pending",
      uptimePct: null,
      avgLatencyMs: null,
      p95LatencyMs: null,
      totalChecks: 0,
      lastCheck: null,
    };
  }

  const okCount = checks.filter((c) => c.ok).length;
  const uptimePct = Number(((okCount / checks.length) * 100).toFixed(2));

  const latencies = checks
    .map((c) => c.latencyMs)
    .filter((ms) => Number.isFinite(ms) && ms >= 0);

  const avgLatencyMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((sum, v) => sum + v, 0) / latencies.length)
      : null;

  const p95LatencyMs = computePercentile(latencies, 95);
  const lastCheck = checks[checks.length - 1];

  let state: MonitorState = "operational";
  if (!lastCheck.ok) {
    state = "down";
  } else if (lastCheck.latencyMs >= DEGRADED_LATENCY_THRESHOLD_MS) {
    state = "degraded";
  }

  return {
    state,
    uptimePct,
    avgLatencyMs,
    p95LatencyMs,
    totalChecks: checks.length,
    lastCheck,
  };
}

export function computeOverallStatus(
  monitors: Array<{ enabled: boolean; state: MonitorState }>
): OverallStatus {
  const enabled = monitors.filter((m) => m.enabled);
  if (enabled.length === 0) return "operational";

  const downCount = enabled.filter((m) => m.state === "down").length;
  const degradedCount = enabled.filter((m) => m.state === "degraded").length;

  if (downCount > 0 && downCount >= Math.ceil(enabled.length / 2)) {
    return "outage";
  }
  if (downCount > 0 || degradedCount > 0) {
    return "degraded";
  }
  return "operational";
}

function buildWebhookPayload(
  webhookUrl: string,
  event: WebhookEvent
): Record<string, unknown> {
  const isDown = event.type === "incident.opened";
  const title = isDown
    ? `Monitor Down: ${event.monitor.name}`
    : `Monitor Recovered: ${event.monitor.name}`;
  const description = isDown
    ? `${event.monitor.url} failed health check (${event.incident.reason}).`
    : `${event.monitor.url} is back online (HTTP ${event.check.status ?? "OK"}, ${event.check.latencyMs}ms).`;

  const host = (() => {
    try {
      return new URL(webhookUrl).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();

  // Discord Webhook Format
  if (host.includes("discord.com") || host.includes("discordapp.com")) {
    return {
      username: "PulseWatch",
      embeds: [
        {
          title,
          description,
          color: isDown ? 0xef4444 : 0x10b981,
          fields: [
            { name: "Endpoint", value: event.monitor.url, inline: false },
            {
              name: "Status",
              value:
                event.check.status !== null
                  ? `HTTP ${event.check.status}`
                  : "Unreachable",
              inline: true,
            },
            {
              name: "Latency",
              value: `${event.check.latencyMs}ms`,
              inline: true,
            },
            {
              name: "Reason",
              value: event.incident.reason,
              inline: false,
            },
          ],
          timestamp: event.check.checkedAt,
        },
      ],
    };
  }

  // Slack Incoming Webhook Format
  if (host.includes("hooks.slack.com")) {
    return {
      text: `${isDown ? "[DOWN]" : "[RECOVERED]"} ${title} — ${description}`,
      blocks: [
        {
          type: "header",
          text: { type: "plain_text", text: title },
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Endpoint:* ${event.monitor.url}\n*Details:* ${description}\n*Latency:* ${event.check.latencyMs}ms`,
          },
        },
      ],
    };
  }

  // Generic JSON Webhook Format
  return {
    event: event.type,
    timestamp: event.check.checkedAt,
    service: "PulseWatch",
    monitor: {
      id: event.monitor.id,
      name: event.monitor.name,
      url: event.monitor.url,
      method: event.monitor.method,
      expectedStatus: event.monitor.expectedStatus,
    },
    check: {
      id: event.check.id,
      ok: event.check.ok,
      status: event.check.status,
      latencyMs: event.check.latencyMs,
      error: event.check.error,
      checkedAt: event.check.checkedAt,
    },
    incident: event.incident,
  };
}

export async function sendWebhookNotification(
  webhookUrl: string,
  event: WebhookEvent,
  timeoutMs = 5000
): Promise<WebhookDeliveryResult> {
  try {
    const payload = buildWebhookPayload(webhookUrl, event);
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "PulseWatch/1.0",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      return {
        sent: false,
        status: response.status,
        error: `Webhook returned HTTP ${response.status}`,
      };
    }

    return { sent: true, status: response.status };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown webhook error";
    return { sent: false, error: message };
  }
}

function formatFetchError(err: unknown, timeoutMs: number): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return `Request timed out after ${timeoutMs}ms`;
    }
    const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
    if (cause?.code) {
      return `${err.message} (${cause.code})`;
    }
    return err.message;
  }
  return "Unknown network error";
}

export async function runMonitorCheck(
  monitorOrId: Monitor | string,
  options?: { timeoutMs?: number; skipWebhook?: boolean }
): Promise<RunCheckResult> {
  const monitor =
    typeof monitorOrId === "string" ? getMonitor(monitorOrId) : monitorOrId;
  if (!monitor) {
    throw new Error(`Monitor not found: ${String(monitorOrId)}`);
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const started = performance.now();
  let status: number | null = null;
  let ok = false;
  let error: string | null = null;

  try {
    const response = await fetch(monitor.url, {
      method: monitor.method,
      redirect: "follow",
      cache: "no-store",
      headers: {
        "User-Agent": "PulseWatch/1.0 (Uptime Monitor)",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    status = response.status;
    ok = status === monitor.expectedStatus;
    if (!ok) {
      error = `Unexpected HTTP ${status} (expected ${monitor.expectedStatus})`;
    }
    // Consume or cancel response body to release socket cleanly
    await response.body?.cancel().catch(() => {});
  } catch (err) {
    error = formatFetchError(err, timeoutMs);
    ok = false;
  }

  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  const checkedAt = new Date().toISOString();

  const check = recordCheckResult({
    monitorId: monitor.id,
    status,
    ok,
    latencyMs,
    error,
    checkedAt,
  });

  let transition: "opened" | "resolved" | "none" = "none";
  let incident: Incident | null = null;
  let webhookResult: WebhookDeliveryResult | null = null;

  const existingActive = getActiveIncident(monitor.id);

  if (!ok && !existingActive) {
    const reason =
      error ?? `HTTP ${status ?? "error"} (expected ${monitor.expectedStatus})`;
    incident = openIncident(monitor.id, monitor.name, reason, checkedAt);
    transition = "opened";
    if (monitor.webhookUrl && !options?.skipWebhook) {
      webhookResult = await sendWebhookNotification(monitor.webhookUrl, {
        type: "incident.opened",
        monitor,
        incident,
        check,
      });
    }
  } else if (ok && existingActive) {
    incident = resolveIncident(monitor.id, checkedAt);
    transition = "resolved";
    if (incident && monitor.webhookUrl && !options?.skipWebhook) {
      webhookResult = await sendWebhookNotification(monitor.webhookUrl, {
        type: "incident.resolved",
        monitor,
        incident,
        check,
      });
    }
  } else {
    incident = existingActive;
  }

  return { check, incident, transition, webhookResult };
}

function buildSparkline(checks: CheckResult[]): SparklinePoint[] {
  const slice =
    checks.length > SPARKLINE_LIMIT ? checks.slice(-SPARKLINE_LIMIT) : checks;
  return slice.map((c) => ({
    checkedAt: c.checkedAt,
    latencyMs: c.latencyMs,
    ok: c.ok,
    status: c.status,
    error: c.error,
  }));
}

export function buildMonitorSummaries(): {
  dashboardMonitors: DashboardMonitorSummary[];
  publicMonitors: PublicMonitorSummary[];
  incidents: Incident[];
} {
  const db = readDatabase();
  const checksByMonitor = new Map<string, CheckResult[]>();

  for (const check of db.checks) {
    const bucket = checksByMonitor.get(check.monitorId);
    if (bucket) {
      bucket.push(check);
    } else {
      checksByMonitor.set(check.monitorId, [check]);
    }
  }

  const dashboardMonitors: DashboardMonitorSummary[] = [];
  const publicMonitors: PublicMonitorSummary[] = [];

  for (const monitor of db.monitors) {
    const checks = checksByMonitor.get(monitor.id) ?? [];
    const stats = computeMonitorStats(checks);
    const sparkline = buildSparkline(checks);

    const publicItem: PublicMonitorSummary = {
      id: monitor.id,
      name: monitor.name,
      url: monitor.url,
      method: monitor.method,
      intervalSec: monitor.intervalSec,
      expectedStatus: monitor.expectedStatus,
      enabled: monitor.enabled,
      createdAt: monitor.createdAt,
      state: stats.state,
      uptimePct: stats.uptimePct,
      avgLatencyMs: stats.avgLatencyMs,
      p95LatencyMs: stats.p95LatencyMs,
      totalChecks: stats.totalChecks,
      lastCheck: stats.lastCheck,
      sparkline,
    };

    publicMonitors.push(publicItem);
    dashboardMonitors.push({
      ...publicItem,
      webhookUrl: monitor.webhookUrl,
    });
  }

  const incidents = [...db.incidents]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 50);

  return { dashboardMonitors, publicMonitors, incidents };
}

export function getPublicStatusPayload(): PublicStatusPayload {
  const { publicMonitors, incidents } = buildMonitorSummaries();
  const enabledMonitors = publicMonitors.filter((m) => m.enabled);

  const operationalCount = enabledMonitors.filter(
    (m) => m.state === "operational"
  ).length;
  const degradedCount = enabledMonitors.filter(
    (m) => m.state === "degraded"
  ).length;
  const downCount = enabledMonitors.filter((m) => m.state === "down").length;
  const pendingCount = enabledMonitors.filter(
    (m) => m.state === "pending"
  ).length;

  const activeIncidents = incidents.filter((i) => i.resolvedAt === null).length;

  const latencySamples = enabledMonitors
    .map((m) => m.avgLatencyMs)
    .filter((v): v is number => v !== null);
  const avgLatencyMs =
    latencySamples.length > 0
      ? Math.round(
          latencySamples.reduce((sum, v) => sum + v, 0) / latencySamples.length
        )
      : null;

  const uptimeSamples = enabledMonitors
    .map((m) => m.uptimePct)
    .filter((v): v is number => v !== null);
  const globalUptimePct =
    uptimeSamples.length > 0
      ? Number(
          (
            uptimeSamples.reduce((sum, v) => sum + v, 0) / uptimeSamples.length
          ).toFixed(2)
        )
      : null;

  return {
    overallStatus: computeOverallStatus(publicMonitors),
    generatedAt: new Date().toISOString(),
    summary: {
      totalMonitors: publicMonitors.length,
      enabledMonitors: enabledMonitors.length,
      operationalCount,
      degradedCount,
      downCount,
      pendingCount,
      activeIncidents,
      avgLatencyMs,
      globalUptimePct,
    },
    monitors: publicMonitors,
    incidents,
  };
}
