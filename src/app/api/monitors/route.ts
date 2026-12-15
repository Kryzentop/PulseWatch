import { NextRequest, NextResponse } from "next/server";
import { buildMonitorSummaries, computeOverallStatus, runMonitorCheck } from "@/lib/checker";
import { ensureSchedulerStarted } from "@/lib/scheduler";
import { createMonitor, ValidationError } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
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

  return NextResponse.json(
    {
      overallStatus: computeOverallStatus(dashboardMonitors),
      generatedAt: new Date().toISOString(),
      summary: {
        totalMonitors: dashboardMonitors.length,
        enabledMonitors: enabledMonitors.length,
        operationalCount: enabledMonitors.filter((m) => m.state === "operational").length,
        degradedCount: enabledMonitors.filter((m) => m.state === "degraded").length,
        downCount: enabledMonitors.filter((m) => m.state === "down").length,
        pendingCount: enabledMonitors.filter((m) => m.state === "pending").length,
        activeIncidents: incidents.filter((i) => i.resolvedAt === null).length,
        avgLatencyMs,
        globalUptimePct,
      },
      monitors: dashboardMonitors,
      incidents,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function POST(request: NextRequest) {
  ensureSchedulerStarted();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  try {
    const monitor = createMonitor(body as Parameters<typeof createMonitor>[0]);

    // Trigger an immediate background check for newly created enabled monitors
    if (monitor.enabled) {
      void runMonitorCheck(monitor.id).catch((err) => {
        console.error(`[PulseWatch] Initial check failed for ${monitor.id}:`, err);
      });
    }

    return NextResponse.json({ monitor }, { status: 201 });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[PulseWatch] POST /api/monitors error:", err);
    return NextResponse.json(
      { error: "Failed to create monitor" },
      { status: 500 }
    );
  }
}
