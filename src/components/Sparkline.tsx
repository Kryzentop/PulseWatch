"use client";

import { useId, useState } from "react";
import type { SparklinePoint } from "@/lib/types";

interface SparklineProps {
  points: SparklinePoint[];
  height?: number;
}

export function Sparkline({ points, height = 56 }: SparklineProps) {
  const gradientId = useId().replace(/:/g, "");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-white/[0.07] bg-zinc-950/60 text-xs text-zinc-500"
        style={{ height }}
      >
        Awaiting first latency sample...
      </div>
    );
  }

  const width = 320;
  const padX = 6;
  const padY = 8;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const latencies = points.map((p) => p.latencyMs);
  const minVal = Math.min(...latencies);
  const maxVal = Math.max(...latencies);
  const span = Math.max(maxVal - minVal, 10);

  const coords = points.map((p, i) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (i / (points.length - 1)) * innerW;
    const normalized = (p.latencyMs - minVal) / span;
    const y = padY + innerH - normalized * innerH;
    return { x, y, point: p };
  });

  const polyline = coords
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath =
    coords.length > 1
      ? `M ${first.x.toFixed(1)},${(height - padY).toFixed(1)} L ${coords
          .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
          .join(" L ")} L ${last.x.toFixed(1)},${(height - padY).toFixed(1)} Z`
      : "";

  const strokeColor = last.point.ok ? "#34d399" : "#f43f5e";
  const hovered = hoveredIdx !== null ? coords[hoveredIdx] : null;

  return (
    <div className="relative">
      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
        <span className="font-mono-num">
          {hovered ? (
            <span className={hovered.point.ok ? "text-emerald-300" : "text-rose-400"}>
              {hovered.point.latencyMs}ms ·{" "}
              {hovered.point.status !== null
                ? `HTTP ${hovered.point.status}`
                : "ERR"}{" "}
              ·{" "}
              {new Date(hovered.point.checkedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </span>
          ) : (
            <span>Latency ({points.length} pts)</span>
          )}
        </span>
        <span className="font-mono-num text-zinc-500">
          {minVal}–{maxVal}ms
        </span>
      </div>

      <div className="rounded-lg border border-white/[0.06] bg-zinc-950/70 px-1.5 py-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block w-full overflow-visible"
          style={{ height }}
          onMouseLeave={() => setHoveredIdx(null)}
          role="img"
          aria-label="Latency sparkline"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal guide */}
          <line
            x1={padX}
            y1={height / 2}
            x2={width - padX}
            y2={height / 2}
            stroke="rgba(255,255,255,0.05)"
            strokeDasharray="3 3"
          />

          {areaPath && (
            <path d={areaPath} fill={`url(#${gradientId})`} />
          )}

          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.75"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polyline}
            />
          )}

          {/* Highlight failed checks */}
          {coords.map(
            (c, i) =>
              !c.point.ok && (
                <circle
                  key={`fail-${i}`}
                  cx={c.x}
                  cy={c.y}
                  r="2.6"
                  fill="#f43f5e"
                />
              )
          )}

          {/* Latest point marker */}
          <circle
            cx={last.x}
            cy={last.y}
            r="3"
            fill={strokeColor}
            stroke="#09090b"
            strokeWidth="1.5"
          />

          {/* Hover marker */}
          {hovered && (
            <>
              <line
                x1={hovered.x}
                y1={padY / 2}
                x2={hovered.x}
                y2={height - padY / 2}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1"
              />
              <circle
                cx={hovered.x}
                cy={hovered.y}
                r="3.8"
                fill={hovered.point.ok ? "#34d399" : "#f43f5e"}
                stroke="#ffffff"
                strokeWidth="1.2"
              />
            </>
          )}

          {/* Invisible hit areas */}
          {coords.map((c, i) => {
            const sliceW =
              coords.length === 1 ? width : innerW / Math.max(coords.length - 1, 1);
            return (
              <rect
                key={`hit-${i}`}
                x={Math.max(0, c.x - sliceW / 2)}
                y={0}
                width={sliceW}
                height={height}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(i)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
