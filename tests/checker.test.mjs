import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

import {
  computeMonitorStats,
  computeOverallStatus,
  computePercentile,
  getPublicStatusPayload,
  runMonitorCheck,
} from "../src/lib/checker.ts";
import {
  createMonitor,
  deleteMonitor,
  getActiveIncident,
  getChecksForMonitor,
  getMonitor,
  listIncidents,
  listMonitors,
  readDatabase,
  updateMonitor,
  ValidationError,
} from "../src/lib/store.ts";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pulsewatch-test-"));
let testCounter = 0;

function useFreshDb({ seed = false } = {}) {
  testCounter += 1;
  process.env.PULSEWATCH_DATA_FILE = path.join(
    tempDir,
    `db-${testCounter}.json`
  );
  process.env.PULSEWATCH_NO_SEED = seed ? "0" : "1";
}

after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("PulseWatch Uptime & Latency Math", () => {
  it("computes empty monitor stats as pending", () => {
    const stats = computeMonitorStats([]);
    assert.equal(stats.state, "pending");
    assert.equal(stats.uptimePct, null);
    assert.equal(stats.avgLatencyMs, null);
    assert.equal(stats.p95LatencyMs, null);
    assert.equal(stats.totalChecks, 0);
    assert.equal(stats.lastCheck, null);
  });

  it("computes uptime percentage, avg latency, and p95 latency accurately", () => {
    const latencies = [10, 20, 30, 40, 50, 60, 70, 80, 90, 500];
    const checks = latencies.map((latencyMs, i) => ({
      id: `chk_${i}`,
      monitorId: "mon_1",
      status: i === 2 ? 500 : 200,
      ok: i !== 2,
      latencyMs,
      error: i === 2 ? "HTTP 500" : null,
      checkedAt: new Date(Date.now() + i * 1000).toISOString(),
    }));

    const stats = computeMonitorStats(checks);
    assert.equal(stats.uptimePct, 90);
    assert.equal(stats.avgLatencyMs, 95);
    assert.equal(stats.p95LatencyMs, 500);
    assert.equal(stats.totalChecks, 10);
    assert.equal(stats.state, "operational");
    assert.equal(computePercentile([10, 20, 30, 40, 50], 95), 50);
  });

  it("derives overall status across operational, degraded, and outage states", () => {
    assert.equal(
      computeOverallStatus([
        { enabled: true, state: "operational" },
        { enabled: true, state: "operational" },
      ]),
      "operational"
    );

    assert.equal(
      computeOverallStatus([
        { enabled: true, state: "operational" },
        { enabled: true, state: "operational" },
        { enabled: true, state: "down" },
      ]),
      "degraded"
    );

    assert.equal(
      computeOverallStatus([
        { enabled: true, state: "down" },
        { enabled: true, state: "down" },
        { enabled: true, state: "operational" },
      ]),
      "outage"
    );

    // Disabled monitors do not trigger outage
    assert.equal(
      computeOverallStatus([
        { enabled: true, state: "operational" },
        { enabled: false, state: "down" },
      ]),
      "operational"
    );
  });
});

describe("PulseWatch Persistent Store CRUD & Validation", () => {
  beforeEach(() => {
    useFreshDb({ seed: false });
  });

  it("seeds 3 realistic demo monitors on first boot when DB file is absent", () => {
    useFreshDb({ seed: true });
    const db = readDatabase();
    assert.equal(db.monitors.length, 3);
    assert.deepEqual(
      db.monitors.map((m) => m.name),
      ["GitHub API", "Cloudflare DNS", "Apple Status"]
    );

    // Deleting all monitors keeps DB empty on subsequent reads
    for (const m of db.monitors) {
      deleteMonitor(m.id);
    }
    assert.equal(listMonitors().length, 0);
  });

  it("supports create, read, update, and delete", () => {
    const created = createMonitor({
      name: "Billing API",
      url: "https://example.com/health",
      method: "GET",
      intervalSec: 30,
      expectedStatus: 200,
    });

    assert.ok(created.id.startsWith("mon_"));
    assert.equal(getMonitor(created.id)?.name, "Billing API");

    const updated = updateMonitor(created.id, {
      name: "Billing API v2",
      intervalSec: 45,
      enabled: false,
    });
    assert.equal(updated?.name, "Billing API v2");
    assert.equal(updated?.intervalSec, 45);
    assert.equal(updated?.enabled, false);

    assert.equal(deleteMonitor(created.id), true);
    assert.equal(getMonitor(created.id), null);
    assert.equal(deleteMonitor(created.id), false);
  });

  it("rejects invalid URLs and out-of-range settings", () => {
    assert.throws(
      () =>
        createMonitor({
          name: "Bad Protocol",
          url: "ftp://example.com/file",
        }),
      ValidationError
    );

    assert.throws(
      () =>
        createMonitor({
          name: "Malformed URL",
          url: "not-a-valid-url",
        }),
      ValidationError
    );

    assert.throws(
      () =>
        createMonitor({
          name: "Bad Interval",
          url: "https://example.com",
          intervalSec: 5,
        }),
      ValidationError
    );
  });
});

describe("PulseWatch Live HTTP Checker, Incidents & Webhooks", () => {
  beforeEach(() => {
    useFreshDb({ seed: false });
  });

  it("runs live HTTP checks, opens & resolves incidents, and delivers webhooks", async () => {
    let targetStatusCode = 200;
    let targetDelayMs = 0;
    const receivedWebhooks = [];

    const targetServer = http.createServer((_req, res) => {
      setTimeout(() => {
        res.writeHead(targetStatusCode, { "Content-Type": "text/plain" });
        res.end(targetStatusCode === 200 ? "ok" : "service unavailable");
      }, targetDelayMs);
    });

    const webhookServer = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        receivedWebhooks.push(JSON.parse(body));
        res.writeHead(204);
        res.end();
      });
    });

    await new Promise((resolve) => targetServer.listen(0, "127.0.0.1", resolve));
    await new Promise((resolve) => webhookServer.listen(0, "127.0.0.1", resolve));

    try {
      const targetPort = targetServer.address().port;
      const webhookPort = webhookServer.address().port;

      const monitor = createMonitor({
        name: "Local Test Service",
        url: `http://127.0.0.1:${targetPort}/health`,
        method: "GET",
        intervalSec: 30,
        expectedStatus: 200,
        webhookUrl: `http://127.0.0.1:${webhookPort}/hook`,
      });

      // 1. Healthy check -> operational, no incident
      const res1 = await runMonitorCheck(monitor.id);
      assert.equal(res1.check.ok, true);
      assert.equal(res1.check.status, 200);
      assert.equal(res1.transition, "none");
      assert.equal(getActiveIncident(monitor.id), null);
      assert.equal(receivedWebhooks.length, 0);

      // 2. Service returns 503 -> opens incident & fires incident.opened webhook
      targetStatusCode = 503;
      const res2 = await runMonitorCheck(monitor.id);
      assert.equal(res2.check.ok, false);
      assert.equal(res2.check.status, 503);
      assert.equal(res2.transition, "opened");
      assert.ok(res2.incident);
      assert.equal(res2.incident.resolvedAt, null);
      assert.equal(res2.webhookResult?.sent, true);
      assert.equal(receivedWebhooks.length, 1);
      assert.equal(receivedWebhooks[0].event, "incident.opened");

      // 3. Repeated 503 -> keeps existing incident open without duplicate webhook
      const res3 = await runMonitorCheck(monitor.id);
      assert.equal(res3.check.ok, false);
      assert.equal(res3.transition, "none");
      assert.equal(receivedWebhooks.length, 1);
      assert.equal(listIncidents().length, 1);

      // 4. Service recovers with 200 -> resolves incident & fires recovery webhook
      targetStatusCode = 200;
      const res4 = await runMonitorCheck(monitor.id);
      assert.equal(res4.check.ok, true);
      assert.equal(res4.transition, "resolved");
      assert.ok(res4.incident?.resolvedAt);
      assert.equal(getActiveIncident(monitor.id), null);
      assert.equal(receivedWebhooks.length, 2);
      assert.equal(receivedWebhooks[1].event, "incident.resolved");

      // 5. Verify recorded check history & public status payload (webhookUrl stripped!)
      const checks = getChecksForMonitor(monitor.id);
      assert.equal(checks.length, 4);

      const publicStatus = getPublicStatusPayload();
      assert.equal(publicStatus.overallStatus, "operational");
      assert.equal(publicStatus.monitors.length, 1);
      assert.equal(publicStatus.monitors[0].uptimePct, 50);
      assert.equal(publicStatus.monitors[0].sparkline.length, 4);
      assert.equal("webhookUrl" in publicStatus.monitors[0], false);

      // 6. Timeout handling
      targetDelayMs = 400;
      const res5 = await runMonitorCheck(monitor.id, {
        timeoutMs: 80,
        skipWebhook: true,
      });
      assert.equal(res5.check.ok, false);
      assert.equal(res5.check.status, null);
      assert.match(res5.check.error ?? "", /timed out/i);
    } finally {
      targetServer.close();
      webhookServer.close();
    }
  });
});
