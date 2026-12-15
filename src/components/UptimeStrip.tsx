"use client";

import type { SparklinePoint } from "@/lib/types";

interface UptimeStripProps {
  points: SparklinePoint[];
  bars?: number;
}

export function UptimeStrip({ points, bars = 30 }: UptimeStripProps) {
  const recent = points.slice(-bars);
  const emptyCount = Math.max(0, bars - recent.length);
  const slots: Array<SparklinePoint | null> = [
    ...Array.from({ length: emptyCount }, () => null),
    ...recent,
  ];

  return (
    <div>
      <div className="flex items-center gap-[3px]" aria-label="30-check uptime strip">
        {slots.map((slot, idx) => {
          if (!slot) {
            return (
              <div
                key={`empty-${idx}`}
                className="h-6 flex-1 rounded-[2px] bg-zinc-800/70"
                title="No check recorded"
              />
            );
          }

          const ts = new Date(slot.checkedAt).toLocaleString();
          const title = slot.ok
            ? `OK · HTTP ${slot.status} · ${slot.latencyMs}ms · ${ts}`
            : `DOWN · ${slot.error ?? `HTTP ${slot.status}`} · ${slot.latencyMs}ms · ${ts}`;

          const barColor = !slot.ok
            ? "bg-rose-500 hover:bg-rose-400"
            : slot.latencyMs >= 2000
              ? "bg-amber-400 hover:bg-amber-300"
              : "bg-emerald-500/85 hover:bg-emerald-400";

          return (
            <div
              key={`${slot.checkedAt}-${idx}`}
              className={`h-6 flex-1 rounded-[2px] transition-colors ${barColor}`}
              title={title}
            />
          );
        })}
      </div>
      <div className="mt-1 flex items-center justify-between text-[10px] text-zinc-500">
        <span>{bars} checks ago</span>
        <span>Now</span>
      </div>
    </div>
  );
}
