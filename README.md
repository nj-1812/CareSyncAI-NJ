# CareSync AI — Bedside Monitor & Alarm Hub

A React dashboard for an ICU ward: live bedside monitors, alarm triage, a 2D ward twin, symptom triage, a PPG pulse scanner, camera-based surveillance tools and an AI-assisted shift handover.

> **Demo software.** All patients and vital signs are simulated and login is not real authentication. Do not use it for clinical decisions.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000 (the /api routes are served by the dev server too)
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Serve the production build (with `/api`) |
| `npm test` | Unit tests (Vitest) for clinical logic, API routes and notes storage |
| `npm run typecheck` | TypeScript check of app, API and tests |
| `npm run check` | Typecheck + tests + build |

## Deploying to Vercel

Import the repository in Vercel; `vercel.json` sets everything up. The `api/` folder becomes serverless functions alongside the static site:

| Route | Purpose |
|---|---|
| `GET /api/health` | Which optional services are configured |
| `POST /api/triage/analyze` | Symptom triage (rules engine) |
| `POST /api/ai/assess` | Bedside assessment — Claude if `ANTHROPIC_API_KEY` is set, otherwise rules |
| `POST /api/ai/shift-summary` | Ward handover report — Claude if configured, otherwise rules |
| `POST /api/handover/generate` | Per-patient handover bullets — Gemini if `AI_API_KEY` is set, otherwise rules |
| `GET/POST /api/patients/:id/notes` | Shared bedside notes (needs a Redis REST store) |

All environment variables are optional; see `.env.example`. API keys stay on the server and are never sent to the browser.

### What works without any configuration

- Monitoring, alarms, risk ranking, triage and handover all run on the built-in rules engine (`src/shared/clinical.ts`), which is shared by the browser and the API.
- **Notes** are saved in the browser and labelled "Saved in this browser only". Add `KV_REST_API_URL` and `KV_REST_API_TOKEN` (Vercel KV / Upstash) to share them between clinicians.
- **Collaboration** (presence, shared annotations, alert resolution) syncs between tabs of the same browser and shows "Sync: this browser". Vercel cannot host WebSockets; to sync across devices, run the FastAPI hub (below) and set `VITE_COLLAB_WS_URL`.
- If the `/api` routes are unreachable (e.g. static hosting), the app falls back to the same rules engine in the browser and labels results "offline, in browser".

## Optional FastAPI backend (`backend/`)

A self-hosted alternative with PostgreSQL persistence and a WebSocket collaboration hub at `/ws/collaboration`.

```bash
pip install -r requirements.txt
uvicorn backend.main:app --port 8000
```

Point the frontend at its hub with `VITE_COLLAB_WS_URL=ws://localhost:8000/ws/collaboration`.

## Project layout

```
api/              Vercel serverless functions (TypeScript)
src/shared/       Clinical rules: vital thresholds, risk, triage, handover (used by app + API)
src/lib/          Browser clients: API calls with fallbacks, notes storage, collaboration transport
src/components/   Workspace views (digital twin, cameras, PPG, triage, command center, …)
src/App.tsx       Dashboard shell, vitals simulation and alarm pipeline
tests/            Vitest unit tests
backend/          Optional FastAPI + PostgreSQL backend
```

## How the simulation behaves

Vitals follow a mean-reverting random walk around each patient's baseline, so the ward stays plausible however long it runs. Every ~45 s a stable patient may have a 60–105 s acute episode that moves them towards shock values and then recovers (at most two at once). Alarms fire when a vital moves into a worse band and re-arm only after five normal readings, so a vital hovering near a threshold does not flood the feed. The active-alert count is the number of unresolved alerts.
