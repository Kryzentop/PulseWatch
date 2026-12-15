import { NextResponse } from "next/server";
import { getPublicStatusPayload } from "@/lib/checker";
import { ensureSchedulerStarted } from "@/lib/scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  ensureSchedulerStarted();
  const payload = getPublicStatusPayload();

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
