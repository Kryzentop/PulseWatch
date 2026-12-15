import type { Metadata } from "next";
import { getPublicStatusPayload } from "@/lib/checker";
import { ensureSchedulerStarted } from "@/lib/scheduler";
import { StatusPageClient } from "@/components/StatusPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "System Status — PulseWatch",
  description: "Live uptime status, latency sparklines, and incident history.",
};

export default function StatusPage() {
  ensureSchedulerStarted();
  const initialData = getPublicStatusPayload();
  return <StatusPageClient initialData={initialData} />;
}
