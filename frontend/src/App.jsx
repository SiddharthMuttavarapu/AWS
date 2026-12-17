import { useCallback, useEffect, useState } from 'react';
import { CloudFog, TrainFront } from 'lucide-react';
import { api } from './api.js';
import TripForm from './components/TripForm.jsx';
import StatusDashboard from './components/StatusDashboard.jsx';
import DemoControlPanel from './components/DemoControlPanel.jsx';
import AlertHistoryPanel from './components/AlertHistoryPanel.jsx';

export default function App() {
  const [timetable, setTimetable] = useState(null);
  const [trips, setTrips] = useState([]);
  const [activeTripId, setActiveTripId] = useState('');
  const [tripData, setTripData] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadTripDetails = useCallback(async (tripId, refresh = false) => {
    if (!tripId) return;
    const [detail, alertRes] = await Promise.all([
      api.getTrip(tripId, refresh),
      api.listAlerts(tripId),
    ]);
    setTripData(detail);
    setAlerts(alertRes.alerts || []);
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const [tt, tripsRes] = await Promise.all([
          api.getTimetable(),
          api.listTrips(),
        ]);
        setTimetable(tt);
        const list = tripsRes.trips || [];
        setTrips(list);
        if (list.length > 0) {
          setActiveTripId(list[0].tripId);
          await loadTripDetails(list[0].tripId, false);
        }
      } catch (err) {
        setError(err.message || 'Could not reach Fog Mode backend on port 4000');
      }
    }
    init();
  }, [loadTripDetails]);

  const handleTripCreated = async (payload) => {
    setBusy(true);
    setError('');
    try {
      const created = await api.createTrip(payload);
      const newTrip = created.trip;
      setTrips((prev) => [newTrip, ...prev.filter((t) => t.tripId !== newTrip.tripId)]);
      setActiveTripId(newTrip.tripId);
      await loadTripDetails(newTrip.tripId, false);
      showToast(`Monitoring ${newTrip.legs.leg1.train} → ${newTrip.legs.leg2.train} at ${newTrip.junction}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSimulate = async (payload) => {
    if (!activeTripId) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.simulateTrip(activeTripId, payload);
      setTripData(res);
      const alertRes = await api.listAlerts(activeTripId);
      setAlerts(alertRes.alerts || []);
      if (res.stateChanged && res.alertCreated) {
        showToast(
          `State changed (${res.alertCreated.previousState} → ${res.alertCreated.state})! Mock SNS email sent.`
        );
      } else if (res.antiSpamSuppressed) {
        showToast(`State stayed ${res.evaluation.state} — anti-spam suppressed duplicate alert.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!activeTripId) return;
    setBusy(true);
    try {
      await loadTripDetails(activeTripId, true);
      showToast('Refreshed Open-Meteo fog telemetry & risk evaluation.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRunChecker = async () => {
    setBusy(true);
    try {
      const summary = await api.runCheckerNow();
      if (activeTripId) {
        await loadTripDetails(activeTripId, false);
      }
      showToast(`Checker Lambda ran for ${summary.checkedCount} active trip(s).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/40">
              <CloudFog className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">Fog Mode</h1>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 ring-1 ring-amber-500/30">
                  WeMakeDevs × AWS Winter Hacks
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Real-time rail connection risk & anti-spam fog alert engine
              </p>
            </div>
          </div>

          {/* Active Trip Switcher */}
          {trips.length > 0 && (
            <div className="flex items-center gap-2">
              <TrainFront className="h-4 w-4 text-slate-400" />
              <select
                value={activeTripId}
                onChange={async (e) => {
                  const id = e.target.value;
                  setActiveTripId(id);
                  await loadTripDetails(id, false);
                }}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
              >
                {trips.map((t) => (
                  <option key={t.tripId} value={t.tripId}>
                    {t.legs.leg1.train} → {t.legs.leg2.train} @ {t.junction} ({t.lastState || 'NEW'})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}
        {toast && (
          <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-medium text-cyan-200">
            {toast}
          </div>
        )}

        {/* Top: Status Dashboard */}
        <StatusDashboard
          tripData={tripData}
          onRefresh={handleRefresh}
          refreshing={busy}
        />

        {/* Middle / Bottom Grid */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <DemoControlPanel
              tripData={tripData}
              onSimulate={handleSimulate}
              onRunChecker={handleRunChecker}
              busy={busy}
            />
            <TripForm timetable={timetable} onTripCreated={handleTripCreated} />
          </div>

          <div className="lg:col-span-5">
            <AlertHistoryPanel tripData={tripData} alerts={alerts} />
          </div>
        </div>
      </main>
    </div>
  );
}
