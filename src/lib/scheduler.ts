import { runMonitorCheck } from "./checker.ts";
import { getChecksForMonitor, listMonitors } from "./store.ts";

interface SchedulerState {
  started: boolean;
  timer: ReturnType<typeof setInterval> | null;
  inFlight: Set<string>;
  startedAt: number;
}

const TICK_INTERVAL_MS = 5000;

declare global {
  var __pulsewatchScheduler: SchedulerState | undefined;
}

function getSchedulerState(): SchedulerState {
  if (!globalThis.__pulsewatchScheduler) {
    globalThis.__pulsewatchScheduler = {
      started: false,
      timer: null,
      inFlight: new Set<string>(),
      startedAt: Date.now(),
    };
  }
  return globalThis.__pulsewatchScheduler;
}

async function runDueChecks(): Promise<void> {
  const state = getSchedulerState();
  const monitors = listMonitors().filter((m) => m.enabled);
  const now = Date.now();

  for (const monitor of monitors) {
    if (state.inFlight.has(monitor.id)) {
      continue;
    }

    const recent = getChecksForMonitor(monitor.id, 1);
    const lastCheckedAt =
      recent.length > 0 ? Date.parse(recent[0].checkedAt) : 0;
    const dueAt = lastCheckedAt + monitor.intervalSec * 1000;

    if (lastCheckedAt === 0 || now >= dueAt) {
      state.inFlight.add(monitor.id);
      void runMonitorCheck(monitor.id)
        .catch((err) => {
          console.error(
            `[PulseWatch] Check failed for monitor ${monitor.id}:`,
            err
          );
        })
        .finally(() => {
          state.inFlight.delete(monitor.id);
        });
    }
  }
}

export function ensureSchedulerStarted(): boolean {
  if (
    process.env.PULSEWATCH_DISABLE_SCHEDULER === "1" ||
    process.env.NEXT_PHASE === "phase-production-build"
  ) {
    return false;
  }

  const state = getSchedulerState();
  if (state.started) {
    return true;
  }

  state.started = true;
  state.startedAt = Date.now();

  // Trigger initial sweep shortly after startup
  const initialTimeout = setTimeout(() => {
    void runDueChecks();
  }, 750);
  initialTimeout.unref();

  state.timer = setInterval(() => {
    void runDueChecks();
  }, TICK_INTERVAL_MS);
  state.timer.unref();

  return true;
}

export function stopScheduler(): void {
  const state = getSchedulerState();
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  state.started = false;
}

export function getSchedulerStatus(): {
  running: boolean;
  inFlightCount: number;
  uptimeSec: number;
} {
  const state = getSchedulerState();
  return {
    running: state.started,
    inFlightCount: state.inFlight.size,
    uptimeSec: Math.floor((Date.now() - state.startedAt) / 1000),
  };
}
