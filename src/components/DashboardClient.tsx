"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gauge,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react";
import type {
  DashboardMonitorSummary,
  Incident,
  OverallStatus,
  StatusSummary,
} from "@/lib/types";
import { AddMonitorModal } from "./AddMonitorModal";
import { Sparkline } from "./Sparkline";
import { MonitorStateBadge, OverallStatusBanner } from "./StatusBadge";
import { UptimeStrip } from "./UptimeStrip";

export interface DashboardPayload {
  overallStatus: OverallStatus;
  generatedAt: string;
  summary: StatusSummary;
  monitors: DashboardMonitorSummary[];
  incidents: Incident[];
}

function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 5) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function formatDuration(startIso: string, endIso: string | null): string {
  const end = endIso ? Date.parse(endIso) : Date.now();
  const sec = Math.max(1, Math.floor((end - Date.parse(startIso)) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ${sec % 60}s`;
  const hr = Math.floor(min / 60);
  return `${hr}h ${min % 60}m`;
}

export function DashboardClient({
  initialData,
}: {
  initialData: DashboardPayload;
}) {
  const [data, setData] = useState<DashboardPayload>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [pingingIds, setPingingIds] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMonitor, setEditingMonitor] =
    useState<DashboardMonitorSummary | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: "ok" | "error";
  } | null>(null);

  const showToast = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const fetchDashboard = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await fetch("/api/monitors", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as DashboardPayload;
        setData(next);
      }
    } catch {
      // Ignore transient polling failures
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      void fetchDashboard(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchDashboard]);

  async function handlePingNow(monitor: DashboardMonitorSummary) {
    setPingingIds((prev) => ({ ...prev, [monitor.id]: true }));
    try {
      const res = await fetch(`/api/monitors/${monitor.id}/check`, {
        method: "POST",
      });
      const result = await res.json();
      if (!res.ok) {
        showToast(result.error ?? "Health check failed", "error");
      } else if (result.check?.ok) {
        showToast(
          `${monitor.name}: HTTP ${result.check.status} (${result.check.latencyMs}ms)`,
          "ok"
        );
      } else {
        showToast(
          `${monitor.name}: ${result.check?.error ?? "Check failed"}`,
          "error"
        );
      }
      await fetchDashboard(true);
    } catch {
      showToast("Failed to reach server for live check", "error");
    } finally {
      setPingingIds((prev) => ({ ...prev, [monitor.id]: false }));
    }
  }

  async function handleToggleEnabled(monitor: DashboardMonitorSummary) {
    try {
      const res = await fetch(`/api/monitors/${monitor.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !monitor.enabled }),
      });
      if (res.ok) {
        showToast(
          monitor.enabled
            ? `Paused ${monitor.name}`
            : `Resumed ${monitor.name}`,
          "ok"
        );
        await fetchDashboard(true);
      }
    } catch {
      showToast("Failed to update monitor state", "error");
    }
  }

  async function handleDelete(monitor: DashboardMonitorSummary) {
    if (
      !window.confirm(
        `Delete "${monitor.name}" and all recorded check history?`
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/monitors/${monitor.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        showToast(`Deleted ${monitor.name}`, "ok");
        await fetchDashboard(true);
      }
    } catch {
      showToast("Failed to delete monitor", "error");
    }
  }

  const { summary, monitors, incidents } = data;

  return (
    <div className="terminal-grid min-h-screen">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight text-zinc-100">
                  PulseWatch
                </span>
                <span className="font-mono-num rounded border border-white/10 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-400">
                  v1.0
                </span>
              </div>
              <p className="hidden text-[11px] text-zinc-500 sm:block">
                Self-Hosted Uptime &amp; Latency Monitor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchDashboard(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-zinc-100"
              title="Refresh data"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <Link
              href="/status"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-zinc-100"
            >
              <Radio className="h-3.5 w-3.5 text-emerald-400" />
              Status Page
              <ExternalLink className="h-3 w-3 text-zinc-500" />
            </Link>

            <button
              type="button"
              onClick={() => {
                setEditingMonitor(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Monitor
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Toast feedback */}
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl ${
              toast.tone === "ok"
                ? "border-emerald-500/30 bg-[#111114] text-emerald-300"
                : "border-rose-500/30 bg-[#111114] text-rose-300"
            }`}
          >
            {toast.tone === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        )}

        {/* Overall Status Banner */}
        <OverallStatusBanner
          status={data.overallStatus}
          activeIncidents={summary.activeIncidents}
        />

        {/* KPI Summary Cards */}
        <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Monitors</span>
              <Activity className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="font-mono-num mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-zinc-100">
                {summary.enabledMonitors}
              </span>
              <span className="text-xs text-zinc-500">
                / {summary.totalMonitors} total
              </span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              {summary.operationalCount} operational · {summary.downCount} down
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Avg Latency</span>
              <Gauge className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="font-mono-num mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-semibold text-zinc-100">
                {summary.avgLatencyMs !== null ? `${summary.avgLatencyMs}` : "—"}
              </span>
              {summary.avgLatencyMs !== null && (
                <span className="text-xs text-zinc-500">ms</span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Across active endpoints
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Global Uptime</span>
              <ShieldCheck className="h-4 w-4 text-emerald-500/80" />
            </div>
            <div className="font-mono-num mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-semibold text-emerald-400">
                {summary.globalUptimePct !== null
                  ? `${summary.globalUptimePct.toFixed(2)}%`
                  : "—"}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Rolling check success rate
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Active Incidents</span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  summary.activeIncidents > 0
                    ? "text-rose-400"
                    : "text-zinc-500"
                }`}
              />
            </div>
            <div className="font-mono-num mt-2 flex items-baseline gap-2">
              <span
                className={`text-2xl font-semibold ${
                  summary.activeIncidents > 0
                    ? "text-rose-400"
                    : "text-zinc-100"
                }`}
              >
                {summary.activeIncidents}
              </span>
              <span className="text-xs text-zinc-500">open</span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              {incidents.length} total recorded
            </p>
          </div>
        </section>

        {/* Monitors Section */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-zinc-200">
              Monitored Endpoints
            </h2>
            <span className="font-mono-num text-[11px] text-zinc-500">
              Auto-refreshes every 15s · Updated{" "}
              {formatRelativeTime(data.generatedAt)}
            </span>
          </div>

          {monitors.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#111114] px-6 py-16 text-center">
              <Activity className="mb-3 h-8 w-8 text-zinc-600" />
              <h3 className="text-sm font-semibold text-zinc-200">
                No monitors configured
              </h3>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                Add your first API or website endpoint to begin tracking uptime,
                latency sparklines, and webhook alerts.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingMonitor(null);
                  setModalOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Monitor
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {monitors.map((monitor) => {
                const isPinging = Boolean(pingingIds[monitor.id]);
                return (
                  <article
                    key={monitor.id}
                    className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#111114] p-5 transition-colors hover:border-white/[0.14]"
                  >
                    {/* Top Header */}
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-semibold text-zinc-100">
                              {monitor.name}
                            </h3>
                            <MonitorStateBadge
                              state={monitor.state}
                              enabled={monitor.enabled}
                            />
                            {monitor.webhookUrl && (
                              <span
                                className="inline-flex items-center gap-1 rounded border border-indigo-500/25 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300"
                                title={`Webhook: ${monitor.webhookUrl}`}
                              >
                                <Bell className="h-2.5 w-2.5" />
                                Webhook
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                            <span className="font-mono-num rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                              {monitor.method}
                            </span>
                            <a
                              href={monitor.url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono-num truncate hover:text-zinc-300"
                            >
                              {monitor.url}
                            </a>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handlePingNow(monitor)}
                            disabled={isPinging}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-60"
                            title="Run immediate live HTTP health check"
                          >
                            {isPinging ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Zap className="h-3.5 w-3.5" />
                            )}
                            Ping Now
                          </button>
                        </div>
                      </div>

                      {/* Key Metrics Row */}
                      <div className="mt-4 grid grid-cols-4 gap-2 rounded-lg border border-white/[0.06] bg-zinc-950/60 p-2.5 text-center">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Uptime
                          </div>
                          <div className="font-mono-num mt-0.5 text-xs font-semibold text-emerald-400">
                            {monitor.uptimePct !== null
                              ? `${monitor.uptimePct.toFixed(2)}%`
                              : "—"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Avg
                          </div>
                          <div className="font-mono-num mt-0.5 text-xs font-semibold text-zinc-200">
                            {monitor.avgLatencyMs !== null
                              ? `${monitor.avgLatencyMs}ms`
                              : "—"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                            P95
                          </div>
                          <div className="font-mono-num mt-0.5 text-xs font-semibold text-zinc-200">
                            {monitor.p95LatencyMs !== null
                              ? `${monitor.p95LatencyMs}ms`
                              : "—"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Last Code
                          </div>
                          <div
                            className={`font-mono-num mt-0.5 text-xs font-semibold ${
                              monitor.lastCheck === null
                                ? "text-zinc-500"
                                : monitor.lastCheck.ok
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                            }`}
                          >
                            {monitor.lastCheck
                              ? monitor.lastCheck.status !== null
                                ? monitor.lastCheck.status
                                : "ERR"
                              : "—"}
                          </div>
                        </div>
                      </div>

                      {/* Error callout if last check failed */}
                      {monitor.lastCheck && !monitor.lastCheck.ok && (
                        <div className="mt-3 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                          {monitor.lastCheck.error ?? "Health check failed"}
                        </div>
                      )}

                      {/* 30-bar Uptime Strip */}
                      <div className="mt-4">
                        <UptimeStrip points={monitor.sparkline} bars={30} />
                      </div>

                      {/* SVG Latency Sparkline */}
                      <div className="mt-3.5">
                        <Sparkline points={monitor.sparkline} height={54} />
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px] text-zinc-500">
                      <div className="font-mono-num flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Every {monitor.intervalSec}s
                        </span>
                        <span>
                          Checked {formatRelativeTime(monitor.lastCheck?.checkedAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleEnabled(monitor)}
                          className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
                          title={monitor.enabled ? "Pause monitor" : "Resume monitor"}
                        >
                          {monitor.enabled ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMonitor(monitor);
                            setModalOpen(true);
                          }}
                          className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
                          title="Edit monitor"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(monitor)}
                          className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                          title="Delete monitor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Incident Log */}
        <section className="rounded-xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Incident Log
              </h2>
              <p className="text-xs text-zinc-500">
                Automatic state-transition log for downtime &amp; recovery events
              </p>
            </div>
            <span className="font-mono-num rounded-full border border-white/10 bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-400">
              {incidents.length} events
            </span>
          </div>

          {incidents.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/15 bg-emerald-500/[0.04] px-4 py-3 text-xs text-emerald-300/90">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              No incidents recorded. All monitors have stayed healthy.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {incidents.slice(0, 15).map((inc) => {
                const isActive = inc.resolvedAt === null;
                return (
                  <div
                    key={inc.id}
                    className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          isActive
                            ? "animate-pulse bg-rose-500"
                            : "bg-emerald-500"
                        }`}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-100">
                            {inc.monitorName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              isActive
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-emerald-500/15 text-emerald-300"
                            }`}
                          >
                            {isActive ? "Ongoing" : "Resolved"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          {inc.reason}
                        </p>
                      </div>
                    </div>

                    <div className="font-mono-num pl-4.5 text-[11px] text-zinc-500 sm:pl-0 sm:text-right">
                      <div>{new Date(inc.startedAt).toLocaleString()}</div>
                      <div>
                        Duration: {formatDuration(inc.startedAt, inc.resolvedAt)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {modalOpen && (
        <AddMonitorModal
          key={editingMonitor?.id ?? "new"}
          open={modalOpen}
          editingMonitor={editingMonitor}
          onClose={() => {
            setModalOpen(false);
            setEditingMonitor(null);
          }}
          onSaved={() => {
            showToast(
              editingMonitor ? "Monitor updated" : "Monitor created",
              "ok"
            );
            void fetchDashboard(true);
          }}
        />
      )}
    </div>
  );
}
