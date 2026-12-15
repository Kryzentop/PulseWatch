import { buildMonitorSummaries, computeOverallStatus } from "@/lib/checker";
import { ensureSchedulerStarted } from "@/lib/scheduler";
import {
  DashboardClient,
  type DashboardPayload,
} from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default function HomePage() {
  ensureSchedulerStarted();
  const { dashboardMonitors, incidents } = buildMonitorSummaries();
  const enabledMonitors = dashboardMonitors.filter((m) => m.enabled);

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

  const initialData: DashboardPayload = {
    overallStatus: computeOverallStatus(dashboardMonitors),
    generatedAt: new Date().toISOString(),
    summary: {
      totalMonitors: dashboardMonitors.length,
      enabledMonitors: enabledMonitors.length,
      operationalCount: enabledMonitors.filter((m) => m.state === "operational")
        .length,
      degradedCount: enabledMonitors.filter((m) => m.state === "degraded")
        .length,
      downCount: enabledMonitors.filter((m) => m.state === "down").length,
      pendingCount: enabledMonitors.filter((m) => m.state === "pending").length,
      activeIncidents: incidents.filter((i) => i.resolvedAt === null).length,
      avgLatencyMs,
      globalUptimePct,
    },
    monitors: dashboardMonitors,
    incidents,
  };

  return <DashboardClient initialData={initialData} />;
}
