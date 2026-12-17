# Fog Mode (v3) — Winter Rail Connection Protector

Built for **WeMakeDevs × AWS Winter Hacks**.

Live Frontend (GitHub Pages): https://siddharthmuttavarapu.github.io/AWS/

Fog Mode protects connecting rail passengers across North Indian winter corridors (`NDLS → CNB → PRYJ / PNBE / LKO / DDU / BSB`) by combining train delay telemetry, real-time fog & visibility data from Open-Meteo, platform-transfer margins, backup train discovery, and anti-spam Amazon SNS alerting.

## What's New in v3

- **GitHub Pages CI/CD (`.github/workflows/deploy-pages.yml`)**: Automated Vite build (`base: '/AWS/'`) and deployment of `frontend/dist` to GitHub Pages on every push to `main` (with optional `VITE_API_BASE` repo variable for API Gateway).
- **Editorial Hairline UI (`frontend/`)**: Warm-paper (`#F5F2EB`) open-canvas layout with `Fraunces` + `Plus Jakarta Sans` + `JetBrains Mono`, asymmetric `65/35` desktop split, sticky mobile bottom navigation (`48px`+ tap targets), and slide-over drawers for `Simulate` and `+ New Trip`.
- **Transparent `LIVE` & `SIMULATED` Modes**:
  - `LIVE` (default): Real-time Open-Meteo fog/visibility (`WMO 45/48`, `<200m` visibility check) + live rail delay API (when `LIVE_RAIL_API_URL` is configured; otherwise honestly displays `Live Weather · Rail Feed Offline` with scheduled `0m` times).
  - `SIMULATED`: Interactive Train A/B delay sliders, `Dense Fog (120m)` override, and one-tap presets.
- **AWS Serverless Backend (`template.yaml` & `backend/`)**:
  - AWS SAM template provisioning 4 on-demand DynamoDB tables (`Trips`, `Timetable`, `Delays`, `Alerts`), REST API Gateway with CORS, API Lambda, EventBridge Scheduler (5-minute Checker Lambda), and Amazon SNS email alerts.
  - AWS SDK v3 (`@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-sns`) with automatic local JSON/mock mode when running locally, plus `backend/src/seed-dynamodb.mjs` to seed `timetable.csv` into DynamoDB.

## Running Locally

```powershell
# Terminal 1 - Backend API & 5-min Checker
cd backend
npm install
node src/local-server.mjs

# Terminal 2 - Frontend Dev Server
cd frontend
npm.cmd install
npm.cmd run dev
```

Open http://localhost:5173 in your browser.

## Deploying to AWS (SAM)

```powershell
sam validate --lint
sam build
sam deploy --stack-name fog-mode --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM --parameter-overrides AlertEmail=you@example.com
node backend/src/seed-dynamodb.mjs fog-mode-Timetable
```
