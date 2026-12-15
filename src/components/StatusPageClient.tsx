"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
} from "lucide-react";
import type { PublicStatusPayload } from "@/lib/types";
import { Sparkline } from "./Sparkline";
import { MonitorStateBadge, OverallStatusBanner } from "./StatusBadge";
import { UptimeStrip } from "./UptimeStrip";

function formatDuration(startIso: string, endIso: string | null): string {
  const end = endIso ? Date.parse(endIso) : Date.now();
  const sec = Math.max(1, Math.floor((end - Date.parse(startIso)) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ${sec % 60}s`;
  const hr = Math.floor(min / 60);
  return `${hr}h ${min % 60}m`;
}

export function StatusPageClient({
  initialData,
}: {
  initialData: PublicStatusPayload;
}) {
  const [data, setData] = useState<PublicStatusPayload>(initialData);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as PublicStatusPayload;
        setData(next);
      }
    } catch {
      // Ignore transient poll errors
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      void refresh(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [refresh]);

  const visibleMonitors = data.monitors.filter((m) => m.enabled);

  return (
    <div className="terminal-grid min-h-screen">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        {/* Header */}
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
                PulseWatch Status
              </h1>
              <p className="text-xs text-zinc-500">
                Real-time service availability &amp; response latency
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refresh(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-zinc-100"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
          </div>
        </header>

        {/* Overall Banner */}
        <OverallStatusBanner
          status={data.overallStatus}
          activeIncidents={data.summary.activeIncidents}
          subtitle={`Last updated ${new Date(data.generatedAt).toLocaleTimeString()}`}
        />

        {/* Quick Global Metrics */}
        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] px-4 py-3">
            <div className="text-[11px] text-zinc-500">Global Uptime</div>
            <div className="font-mono-num mt-1 text-lg font-semibold text-emerald-400">
              {data.summary.globalUptimePct !== null
                ? `${data.summary.globalUptimePct.toFixed(2)}%`
                : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] px-4 py-3">
            <div className="text-[11px] text-zinc-500">Avg Latency</div>
            <div className="font-mono-num mt-1 text-lg font-semibold text-zinc-100">
              {data.summary.avgLatencyMs !== null
                ? `${data.summary.avgLatencyMs}ms`
                : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] px-4 py-3">
            <div className="text-[11px] text-zinc-500">Services Up</div>
            <div className="font-mono-num mt-1 text-lg font-semibold text-zinc-100">
              {data.summary.operationalCount}/{data.summary.enabledMonitors}
            </div>
          </div>
        </div>

        {/* Services List */}
        <section className="mt-8 space-y-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Services
          </h2>

          {visibleMonitors.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-8 text-center text-xs text-zinc-500">
              No active public services configured.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleMonitors.map((monitor) => (
                <div
                  key={monitor.id}
                  className="rounded-xl border border-white/[0.08] bg-[#111114] p-5"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-sm font-semibold text-zinc-100">
                        {monitor.name}
                      </h3>
                      <MonitorStateBadge
                        state={monitor.state}
                        enabled={monitor.enabled}
                      />
                    </div>
                    <div className="font-mono-num flex items-center gap-4 text-xs text-zinc-400">
                      <span>
                        Uptime:{" "}
                        <strong className="text-emerald-400">
                          {monitor.uptimePct !== null
                            ? `${monitor.uptimePct.toFixed(2)}%`
                            : "—"}
                        </strong>
                      </span>
                      <span>
                        Avg:{" "}
                        <strong className="text-zinc-200">
                          {monitor.avgLatencyMs !== null
                            ? `${monitor.avgLatencyMs}ms`
                            : "—"}
                        </strong>
                      </span>
                      <span>
                        P95:{" "}
                        <strong className="text-zinc-200">
                          {monitor.p95LatencyMs !== null
                            ? `${monitor.p95LatencyMs}ms`
                            : "—"}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <UptimeStrip points={monitor.sparkline} bars={30} />
                  </div>

                  <div className="mt-3.5">
                    <Sparkline points={monitor.sparkline} height={46} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Incidents */}
        <section className="mt-8 space-y-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Recent Incidents
          </h2>

          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-5">
            {data.incidents.length === 0 ? (
              <div className="flex items-center gap-2.5 text-xs text-emerald-300/90">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                No incidents reported.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {data.incidents.slice(0, 15).map((inc) => {
                  const isActive = inc.resolvedAt === null;
                  return (
                    <div
                      key={inc.id}
                      className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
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
                            {isActive ? "Active Outage" : "Resolved"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          {inc.reason}
                        </p>
                      </div>
                      <div className="font-mono-num flex items-center gap-1.5 text-[11px] text-zinc-500">
                        <Clock className="h-3 w-3" />
                        <span>
                          {new Date(inc.startedAt).toLocaleString()} (
                          {formatDuration(inc.startedAt, inc.resolvedAt)})
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <footer className="mt-10 flex items-center justify-between border-t border-white/[0.07] pt-5 text-[11px] text-zinc-500">
          <span>Powered by PulseWatch</span>
          <span className="font-mono-num">
            Public Read-Only Status Feed · /api/status
          </span>
        </footer>
      </div>
    </div>
  );
}
