<div align="center">
  <img src="./assets/banner.png" alt="PulseWatch banner" width="100%" />
</div>
<p align="center">
  <a href="https://github.com/Kryzentop/PulseWatch/actions/workflows/ci.yml"><img src="https://github.com/Kryzentop/PulseWatch/actions/workflows/ci.yml/badge.svg" alt="PulseWatch CI" /></a>
</p>


# PulseWatch

**PulseWatch** is a lightweight, self-hostable API & Website Uptime Monitor and Public Status Page built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and zero-dependency persistent JSON storage.

![License](https://img.shields.io/badge/license-MIT-emerald)
![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen)
![Docker](https://img.shields.io/badge/docker-ready-blue)

---

## Features

- **Real-Time HTTP Health Checks** — Automated background scheduler with configurable intervals (`15s`–`24h`), custom HTTP methods (`GET`, `HEAD`, `POST`), expected status codes, and an 8-second request timeout.
- **Dark-Terminal Dashboard (`/`)** — Linear/Vercel-inspired dark interface with overall system banner, KPI cards, 30-bar uptime strips, interactive 90-point SVG latency sparklines, live **Ping Now** checks, and an incident timeline.
- **Public Read-Only Status Page (`/status`)** — Clean, shareable status page backed by `/api/status` (sensitive webhook URLs are automatically stripped from public responses).
- **Incident Tracking & Webhook Alerts** — Automatically opens incidents on failure transitions, resolves them on recovery, and dispatches alerts to **Discord**, **Slack**, or any **Generic JSON Webhook**.
- **Zero-Native-Addon Persistence** — Atomic file writes to `data/pulsewatch.json` with automatic first-boot demo seeding (`GitHub API`, `Cloudflare DNS`, `Apple Status`) — no native C++ build toolchains required.
- **Production Docker Ready** — Multi-stage standalone `Dockerfile` and `docker-compose.yml` with persistent `/app/data` volume and built-in container healthcheck.

---

## Quick Start (Local)

```bash
git clone https://github.com/Kryzentop/PulseWatch.git
cd PulseWatch
npm install
npm run dev
```

Open:
- **Dashboard:** [http://localhost:3000](http://localhost:3000)
- **Public Status Page:** [http://localhost:3000/status](http://localhost:3000/status)

### Production Build & Tests

```bash
npm run build
npm start
npm test
```

---

## 1-Command Docker Deploy

```bash
docker compose up -d --build
```

PulseWatch will start on port `3000` with persistent state stored in the `pulsewatch_data` Docker volume (`/app/data/pulsewatch.json`).

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP server port |
| `PULSEWATCH_DATA_FILE` | `./data/pulsewatch.json` | Path to the persistent datastore file |
| `PULSEWATCH_NO_SEED` | `0` | Set to `1` to start with an empty monitor list instead of demo monitors |
| `PULSEWATCH_DISABLE_SCHEDULER` | `0` | Set to `1` to disable the background check worker |

---

## REST API

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/monitors` | List all monitors with stats, sparklines, and recent incidents |
| `POST` | `/api/monitors` | Create a new monitor (strict HTTP/HTTPS URL validation) |
| `PATCH` | `/api/monitors/:id` | Update a monitor's configuration or pause/resume it |
| `DELETE` | `/api/monitors/:id` | Delete a monitor along with its checks and incidents |
| `POST` | `/api/monitors/:id/check` | Trigger an immediate live HTTP health check |
| `GET` | `/api/status` | Public read-only status payload (90-point sparklines, uptime %, incidents) |
| `GET` | `/api/health` | Container & runtime healthcheck endpoint |

### Example: Create a Monitor

```bash
curl -X POST http://localhost:3000/api/monitors \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Production API",
    "url": "https://api.example.com/health",
    "method": "GET",
    "intervalSec": 60,
    "expectedStatus": 200,
    "webhookUrl": "https://discord.com/api/webhooks/..."
  }'
```

---

## Webhook Alert Format

PulseWatch automatically detects **Discord** (`discord.com/api/webhooks/...`) and **Slack** (`hooks.slack.com/...`) webhook URLs and formats native rich embeds/blocks. For any other URL, PulseWatch sends a structured JSON payload:

```json
{
  "event": "incident.opened",
  "timestamp": "2026-12-15T19:00:00.000Z",
  "service": "PulseWatch",
  "monitor": {
    "id": "mon_a1b2c3d4e5f6",
    "name": "Production API",
    "url": "https://api.example.com/health",
    "method": "GET",
    "expectedStatus": 200
  },
  "check": {
    "id": "chk_1234567890ab",
    "ok": false,
    "status": 503,
    "latencyMs": 142,
    "error": "Unexpected HTTP 503 (expected 200)",
    "checkedAt": "2026-12-15T19:00:00.000Z"
  },
  "incident": {
    "id": "inc_abcdef123456",
    "monitorId": "mon_a1b2c3d4e5f6",
    "monitorName": "Production API",
    "startedAt": "2026-12-15T19:00:00.000Z",
    "resolvedAt": null,
    "reason": "Unexpected HTTP 503 (expected 200)"
  }
}
```

When the endpoint recovers, PulseWatch emits `event: "incident.resolved"` with `incident.resolvedAt` populated.

---

## License

MIT © 2026 Edgar / Kryzentop
