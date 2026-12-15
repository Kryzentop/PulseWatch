import { NextRequest, NextResponse } from "next/server";
import { computeMonitorStats, runMonitorCheck } from "@/lib/checker";
import { getChecksForMonitor, getMonitor } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const monitor = getMonitor(id);

  if (!monitor) {
    return NextResponse.json({ error: "Monitor not found" }, { status: 404 });
  }

  try {
    const result = await runMonitorCheck(monitor);
    const checks = getChecksForMonitor(monitor.id, 90);
    const stats = computeMonitorStats(checks);

    return NextResponse.json(
      {
        check: result.check,
        incident: result.incident,
        transition: result.transition,
        stats,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    console.error(`[PulseWatch] POST /api/monitors/${id}/check error:`, err);
    return NextResponse.json(
      { error: "Failed to execute health check" },
      { status: 500 }
    );
  }
}
