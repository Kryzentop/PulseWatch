export type HttpMethod = "GET" | "HEAD" | "POST";

export type MonitorState = "operational" | "degraded" | "down" | "pending";

export type OverallStatus = "operational" | "degraded" | "outage";

export interface Monitor {
  id: string;
  name: string;
  url: string;
  method: HttpMethod;
  intervalSec: number;
  expectedStatus: number;
  webhookUrl: string | null;
  enabled: boolean;
  createdAt: string;
}

export interface CheckResult {
  id: string;
  monitorId: string;
  status: number | null;
  ok: boolean;
  latencyMs: number;
  error: string | null;
  checkedAt: string;
}

export interface Incident {
  id: string;
  monitorId: string;
  monitorName: string;
  startedAt: string;
  resolvedAt: string | null;
  reason: string;
}

export interface PulseWatchDatabase {
  version: number;
  monitors: Monitor[];
  checks: CheckResult[];
  incidents: Incident[];
}

export interface SparklinePoint {
  checkedAt: string;
  latencyMs: number;
  ok: boolean;
  status: number | null;
  error: string | null;
}

export interface MonitorStats {
  state: MonitorState;
  uptimePct: number | null;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  totalChecks: number;
  lastCheck: CheckResult | null;
}

export interface PublicMonitorSummary {
  id: string;
  name: string;
  url: string;
  method: HttpMethod;
  intervalSec: number;
  expectedStatus: number;
  enabled: boolean;
  createdAt: string;
  state: MonitorState;
  uptimePct: number | null;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  totalChecks: number;
  lastCheck: CheckResult | null;
  sparkline: SparklinePoint[];
}

export interface DashboardMonitorSummary extends PublicMonitorSummary {
  webhookUrl: string | null;
}

export interface StatusSummary {
  totalMonitors: number;
  enabledMonitors: number;
  operationalCount: number;
  degradedCount: number;
  downCount: number;
  pendingCount: number;
  activeIncidents: number;
  avgLatencyMs: number | null;
  globalUptimePct: number | null;
}

export interface PublicStatusPayload {
  overallStatus: OverallStatus;
  generatedAt: string;
  summary: StatusSummary;
  monitors: PublicMonitorSummary[];
  incidents: Incident[];
}

export interface CreateMonitorInput {
  name: string;
  url: string;
  method?: HttpMethod;
  intervalSec?: number;
  expectedStatus?: number;
  webhookUrl?: string | null;
  enabled?: boolean;
}

export interface UpdateMonitorInput {
  name?: string;
  url?: string;
  method?: HttpMethod;
  intervalSec?: number;
  expectedStatus?: number;
  webhookUrl?: string | null;
  enabled?: boolean;
}
