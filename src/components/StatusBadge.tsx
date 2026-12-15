"use client";

import type { MonitorState, OverallStatus } from "@/lib/types";

export function MonitorStateBadge({
  state,
  enabled,
}: {
  state: MonitorState;
  enabled: boolean;
}) {
  if (!enabled) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-800/70 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
        <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
        Paused
      </span>
    );
  }

  switch (state) {
    case "operational":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
          Operational
        </span>
      );
    case "degraded":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-400">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
          Degraded
        </span>
      );
    case "down":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-400">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
          Down
        </span>
      );
    case "pending":
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-400">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
          Pending
        </span>
      );
  }
}

export function OverallStatusBanner({
  status,
  activeIncidents,
  subtitle,
}: {
  status: OverallStatus;
  activeIncidents: number;
  subtitle?: string;
}) {
  const config = {
    operational: {
      border: "border-emerald-500/25",
      bg: "bg-gradient-to-r from-emerald-500/[0.09] via-emerald-500/[0.04] to-transparent",
      dot: "bg-emerald-400",
      ping: "bg-emerald-400/50",
      text: "text-emerald-300",
      title: "All Systems Operational",
      defaultSub: "All monitored endpoints are responding within expected thresholds.",
    },
    degraded: {
      border: "border-amber-500/30",
      bg: "bg-gradient-to-r from-amber-500/[0.11] via-amber-500/[0.04] to-transparent",
      dot: "bg-amber-400",
      ping: "bg-amber-400/50",
      text: "text-amber-300",
      title: "Partial System Degradation",
      defaultSub:
        activeIncidents > 0
          ? `${activeIncidents} active incident${activeIncidents === 1 ? "" : "s"} currently under investigation.`
          : "One or more endpoints are experiencing elevated latency.",
    },
    outage: {
      border: "border-rose-500/35",
      bg: "bg-gradient-to-r from-rose-500/[0.12] via-rose-500/[0.05] to-transparent",
      dot: "bg-rose-500",
      ping: "bg-rose-500/50",
      text: "text-rose-300",
      title: "Major Service Outage",
      defaultSub: `${activeIncidents} active incident${activeIncidents === 1 ? "" : "s"} affecting multiple monitored services.`,
    },
  }[status];

  return (
    <div
      className={`relative overflow-hidden rounded-xl border ${config.border} ${config.bg} px-5 py-4`}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3 shrink-0">
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${config.ping}`}
            />
            <span
              className={`relative inline-flex h-3 w-3 rounded-full ${config.dot}`}
            />
          </span>
          <h2 className={`text-base font-semibold tracking-tight ${config.text}`}>
            {config.title}
          </h2>
        </div>
        <p className="text-xs text-zinc-400 sm:text-right">
          {subtitle ?? config.defaultSub}
        </p>
      </div>
    </div>
  );
}
