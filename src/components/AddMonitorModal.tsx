"use client";

import { useState, type FormEvent } from "react";
import { Bell, Globe, Loader2, X } from "lucide-react";
import type { DashboardMonitorSummary, HttpMethod } from "@/lib/types";

interface AddMonitorModalProps {
  open: boolean;
  editingMonitor?: DashboardMonitorSummary | null;
  onClose: () => void;
  onSaved: () => void;
}

const INTERVAL_PRESETS = [
  { label: "15s", value: 15 },
  { label: "30s", value: 30 },
  { label: "1m", value: 60 },
  { label: "2m", value: 120 },
  { label: "5m", value: 300 },
];

export function AddMonitorModal({
  open,
  editingMonitor,
  onClose,
  onSaved,
}: AddMonitorModalProps) {
  const [name, setName] = useState(editingMonitor?.name ?? "");
  const [url, setUrl] = useState(editingMonitor?.url ?? "https://");
  const [method, setMethod] = useState<HttpMethod>(
    editingMonitor?.method ?? "GET"
  );
  const [intervalSec, setIntervalSec] = useState<number>(
    editingMonitor?.intervalSec ?? 60
  );
  const [expectedStatus, setExpectedStatus] = useState<number>(
    editingMonitor?.expectedStatus ?? 200
  );
  const [webhookUrl, setWebhookUrl] = useState<string>(
    editingMonitor?.webhookUrl ?? ""
  );
  const [enabled, setEnabled] = useState<boolean>(
    editingMonitor?.enabled ?? true
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        name: name.trim(),
        url: url.trim(),
        method,
        intervalSec: Number(intervalSec),
        expectedStatus: Number(expectedStatus),
        webhookUrl: webhookUrl.trim() ? webhookUrl.trim() : null,
        enabled,
      };

      const endpoint = editingMonitor
        ? `/api/monitors/${editingMonitor.id}`
        : "/api/monitors";
      const httpMethod = editingMonitor ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method: httpMethod,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save monitor");
        setSubmitting(false);
        return;
      }

      onSaved();
      onClose();
    } catch {
      setError("Network error while saving monitor");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="monitor-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111114] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="monitor-modal-title"
                className="text-sm font-semibold text-zinc-100"
              >
                {editingMonitor ? "Edit Monitor" : "Add New Monitor"}
              </h3>
              <p className="text-xs text-zinc-500">
                Configure HTTP health checks and alerting
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Monitor Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Production API"
              className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition-colors focus:border-emerald-500/60"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Endpoint URL
            </label>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.example.com/health"
              className="font-mono-num w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition-colors focus:border-emerald-500/60"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Method
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as HttpMethod)}
                className="font-mono-num w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-emerald-500/60"
              >
                <option value="GET">GET</option>
                <option value="HEAD">HEAD</option>
                <option value="POST">POST</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Expected HTTP
              </label>
              <input
                type="number"
                min={100}
                max={599}
                required
                value={expectedStatus}
                onChange={(e) => setExpectedStatus(Number(e.target.value))}
                className="font-mono-num w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-emerald-500/60"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Interval (sec)
              </label>
              <input
                type="number"
                min={15}
                max={86400}
                required
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value))}
                className="font-mono-num w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-emerald-500/60"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-zinc-500">Presets:</span>
            {INTERVAL_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => setIntervalSec(preset.value)}
                className={`font-mono-num rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                  intervalSec === preset.value
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-white/[0.08] bg-zinc-900 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <Bell className="h-3.5 w-3.5 text-zinc-400" />
              Webhook URL{" "}
              <span className="font-normal text-zinc-500">
                (Optional — Discord, Slack, or JSON)
              </span>
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="font-mono-num w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition-colors focus:border-emerald-500/60"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.07] bg-zinc-950/70 px-3.5 py-2.5">
            <div>
              <div className="text-xs font-medium text-zinc-200">
                Active Monitoring
              </div>
              <div className="text-[11px] text-zinc-500">
                Run scheduled health checks automatically
              </div>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.05]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingMonitor ? "Save Changes" : "Create Monitor"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
