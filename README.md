# Fog Mode — Winter Rail Connection Protector

Built for **WeMakeDevs × AWS Winter Hacks**.

Fog Mode protects connecting rail passengers across North Indian winter corridors (`NDLS → CNB → PRYJ / PNBE / LKO / DDU / BSB`) by combining train delay telemetry, real-time fog & visibility data from Open-Meteo, platform-transfer margins, backup train discovery, and anti-spam SNS alerting.

## Architecture (Phase 1 Local)

- **Frontend (`frontend/`)**: React + Vite + Tailwind CSS
  - Trip Form (Leg 1, Leg 2, junction, platform-change time, Heavy luggage/elders `+10m` toggle, email)
  - Status Dashboard (`SAFE` / `TIGHT` / `MISSED`, buffer minutes, Data Confidence badge, Source tag, live Open-Meteo telemetry)
  - Demo Control Panel (`Simulate Delay` sliders, `SIMULATED` / `RECORDED` / `LIVE` mode toggle, Dense Fog override)
  - Alert History & Backup Connecting Trains panel
- **Backend (`backend/`)**: Node.js API & Checker Lambda handlers (`apiLambda.mjs`, `checkerLambda.mjs`)
  - `POST /trips`, `GET /trips`, `GET /trips/:id`, `POST /trips/:id/simulate`, `GET /alerts`, `GET /timetable`, `POST /checker/run`
  - 4 DynamoDB-structured tables (`Trips`, `Timetable`, `Delays`, `Alerts`) backed locally by JSON + `backend/data/timetable.csv`

## Running Locally

```powershell
# Terminal 1 - Backend API & 5-min Checker
cd backend
node src/local-server.mjs

# Terminal 2 - Frontend Dev Server
cd frontend
npm.cmd install
npm.cmd run dev
```

Open http://localhost:5173 in your browser.
