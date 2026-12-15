import { NextResponse } from "next/server";
import { ensureSchedulerStarted, getSchedulerStatus } from "@/lib/scheduler";
import { listMonitors } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  ensureSchedulerStarted();
  const scheduler = getSchedulerStatus();
  const monitorCount = listMonitors().length;

  return NextResponse.json(
    {
      status: "ok",
      service: "pulsewatch",
      timestamp: new Date().toISOString(),
      uptimeSec: Math.floor(process.uptime()),
      schedulerRunning: scheduler.running,
      inFlightChecks: scheduler.inFlightCount,
      monitorCount,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
