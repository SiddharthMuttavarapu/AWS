import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Bell, Sliders, TrainFront } from 'lucide-react';
import { api } from './api.js';
import TripForm from './components/TripForm.jsx';
import StatusDashboard from './components/StatusDashboard.jsx';
import DemoControlPanel from './components/DemoControlPanel.jsx';
import BackupsPanel from './components/BackupsPanel.jsx';
import AlertHistoryPanel from './components/AlertHistoryPanel.jsx';
import SourceIndicator from './components/SourceIndicator.jsx';
import {
  loadAlertPrefs,
  loadAppCache,
  loadTipDismissed,
  saveAlertPrefs,
  saveAppCache,
  saveTipDismissed,
} from './utils/cache.js';

export default function App() {
  const [mobileTab, setMobileTab] = useState('trip'); // trip | backups | alerts
  const [simOpen, setSimOpen] = useState(false);
  const [newTripOpen, setNewTripOpen] = useState(false);

  const [timetable, setTimetable] = useState(null);
  const [trips, setTrips] = useState([]);
  const [activeTripId, setActiveTripId] = useState('');
  const [tripData, setTripData] = useState(null);
  const [alerts, setAlerts] = useState([]);

  const [alertPrefs, setAlertPrefs] = useState(() => loadAlertPrefs());
  const [tipDismissed, setTipDismissed] = useState(() => loadTipDismissed());

  const [busy, setBusy] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [toast, setToast] = useState('');
  const [tick, setTick] = useState(0);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3600);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const loadTripDetails = useCallback(async (tripId, refresh = false) => {
    if (!tripId) return;
    const [detail, alertRes] = await Promise.all([
      api.getTrip(tripId, refresh),
      api.listAlerts(tripId),
    ]);
    const nextAlerts = alertRes.alerts || [];
    setTripData(detail);
    setAlerts(nextAlerts);
    setOfflineMode(false);
    saveAppCache({
      activeTripId: tripId,
      tripData: detail,
      alerts: nextAlerts,
    });
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const [tt, tripsRes] = await Promise.all([
          api.getTimetable(),
          api.listTrips(),
        ]);
        const list = tripsRes.trips || [];
        setTimetable(tt);
        setTrips(list);
        setOfflineMode(false);
        saveAppCache({ timetable: tt, trips: list });

        if (list.length > 0) {
          const id = list[0].tripId;
          setActiveTripId(id);
          await loadTripDetails(id, false);
        }
      } catch {
        const cached = loadAppCache();
        if (cached) {
          setTimetable(cached.timetable || null);
          setTrips(cached.trips || []);
          setActiveTripId(cached.activeTripId || '');
          setTripData(cached.tripData || null);
          setAlerts(cached.alerts || []);
        }
        setOfflineMode(true);
      }
    }
    init();
  }, [loadTripDetails]);

  const handleUpdatePrefs = (nextPrefs) => {
    setAlertPrefs(nextPrefs);
    saveAlertPrefs(nextPrefs);
  };

  const handleDismissTip = () => {
    setTipDismissed(true);
    saveTipDismissed(true);
  };

  const handleTripCreated = async (payload) => {
    setBusy(true);
    try {
      const created = await api.createTrip(payload);
      const newTrip = created.trip;
      setTrips((prev) => {
        const updated = [newTrip, ...prev.filter((t) => t.tripId !== newTrip.tripId)];
        saveAppCache({ trips: updated });
        return updated;
      });
      setActiveTripId(newTrip.tripId);
      await loadTripDetails(newTrip.tripId, false);
      setMobileTab('trip');
      showToast(`${newTrip.legs.leg1.train} → ${newTrip.legs.leg2.train} added`);
    } finally {
      setBusy(false);
    }
  };

  const handleSimulate = async (payload) => {
    if (!activeTripId) return;
    setBusy(true);
    try {
      const res = await api.simulateTrip(activeTripId, payload);
      setTripData(res);
      const alertRes = await api.listAlerts(activeTripId);
      const nextAlerts = alertRes.alerts || [];
      setAlerts(nextAlerts);
      setOfflineMode(false);
      saveAppCache({ tripData: res, alerts: nextAlerts });

      const snoozed =
        alertPrefs.snoozeUntil && new Date(alertPrefs.snoozeUntil).getTime() > Date.now();

      if (res.stateChanged && res.alertCreated) {
        if (snoozed) {
          showToast(`State → ${res.alertCreated.state} (snoozed 30m)`);
        } else if (alertPrefs.alertOnlyMissed && res.alertCreated.state === 'TIGHT') {
          showToast('State → TIGHT (muted by Only on MISSED)');
        } else {
          showToast(
            `${res.alertCreated.previousState} → ${res.alertCreated.state} · alert sent`
          );
        }
      } else if (res.antiSpamSuppressed) {
        showToast(`Unchanged (${res.evaluation.state}) · alert suppressed`);
      }
    } catch {
      setOfflineMode(true);
      showToast('Offline cached view');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!activeTripId) return;
    setBusy(true);
    try {
      await loadTripDetails(activeTripId, true);
      showToast('Open-Meteo telemetry updated');
    } catch {
      setOfflineMode(true);
      showToast('Offline cached view');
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
      showToast(`Checked ${summary.checkedCount} trip(s)`);
    } catch {
      setOfflineMode(true);
      showToast('Offline cached view');
    } finally {
      setBusy(false);
    }
  };

  const activeTrip = tripData?.trip;
  const routeCode = activeTrip
    ? `${activeTrip.legs.leg1.from} → ${activeTrip.junction} → ${activeTrip.legs.leg2.to}`
    : 'NDLS → CNB → PRYJ';

  return (
    <div data-tick={tick} className="min-h-screen bg-[#F5F2EB] pb-24 text-[#141413] lg:pb-12">
      {/* Minimal Top Bar (Single hairline bottom) */}
      <header className="border-b border-[#D6D1C4]">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-6 py-4 lg:px-14">
          <div className="flex items-baseline gap-3.5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#141413] lg:text-[28px]">
              Fog Mode
            </h1>
            <span className="font-mono-rail text-xs text-[#6B655C] lg:text-sm">
              {routeCode}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <SourceIndicator tripData={tripData} />

            {trips.length > 0 && (
              <select
                value={activeTripId}
                aria-label="Active trip"
                onChange={async (e) => {
                  const id = e.target.value;
                  setActiveTripId(id);
                  try {
                    await loadTripDetails(id, false);
                  } catch {
                    setOfflineMode(true);
                  }
                }}
                className="font-mono-rail min-h-[48px] max-w-[210px] border border-[#D6D1C4] bg-white px-3 text-xs font-medium text-[#141413] focus:border-[#141413] focus:outline-none sm:max-w-none"
              >
                {trips.map((t) => (
                  <option key={t.tripId} value={t.tripId}>
                    {t.legs.leg1.train} → {t.legs.leg2.train} ({t.junction})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setNewTripOpen(true)}
              className="inline-flex min-h-[48px] items-center px-2.5 text-sm font-semibold text-[#141413] underline decoration-[#D6D1C4] underline-offset-4 hover:decoration-[#141413]"
            >
              + New Trip
            </button>

            <button
              type="button"
              onClick={() => setSimOpen(true)}
              className="hidden min-h-[48px] items-center bg-[#141413] px-6 text-sm font-semibold text-white transition hover:opacity-90 lg:inline-flex"
            >
              Simulate
            </button>
          </div>
        </div>
      </header>

      {/* Quiet Offline Strip or First-Time Tip or Toast */}
      <div className="mx-auto w-full max-w-[1440px] px-6 lg:px-14">
        {offlineMode && (
          <div className="flex items-center justify-between border-b border-[#D6D1C4] py-2 text-xs text-[#D97706]">
            <span className="font-mono-rail font-semibold">
              Offline cached view — showing last saved snapshot
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              className="font-mono-rail min-h-[36px] px-2 font-semibold text-[#141413] underline"
            >
              Retry
            </button>
          </div>
        )}

        {!tipDismissed && (
          <div className="flex items-center justify-between gap-3 border-b border-[#D6D1C4] py-2 text-xs text-[#6B655C]">
            <span>
              Tap <strong className="text-[#141413]">Simulate</strong> to drag delay
              sliders or inject dense fog (120m).
            </span>
            <button
              type="button"
              onClick={handleDismissTip}
              aria-label="Dismiss tip"
              className="font-mono-rail px-2 py-1 text-xs text-[#6B655C] hover:text-[#141413]"
            >
              Dismiss
            </button>
          </div>
        )}

        {toast && (
          <div
            role="status"
            className="font-mono-rail border-b border-[#141413] py-2 text-xs font-semibold text-[#141413]"
          >
            {toast}
          </div>
        )}
      </div>

      {/* Main Content: Asymmetric 65 / 35 Split on Desktop, Single Column on Mobile */}
      <main className="mx-auto w-full max-w-[1440px] px-6 lg:px-14">
        <div className="lg:grid lg:grid-cols-[65fr_35fr]">
          {/* LEFT COLUMN (65% — The Journey) */}
          <div className="lg:border-r lg:border-[#D6D1C4] lg:pr-14">
            <div className={mobileTab === 'trip' ? 'block' : 'hidden lg:block'}>
              <StatusDashboard
                tripData={tripData}
                onRefresh={handleRefresh}
                refreshing={busy}
              />
            </div>

            <div className={mobileTab === 'backups' ? 'block' : 'hidden lg:block'}>
              <BackupsPanel tripData={tripData} />
            </div>
          </div>

          {/* RIGHT COLUMN (35% — Alerts & Controls) */}
          <div className="pt-8 lg:pt-12 lg:pl-14">
            <div className={mobileTab === 'alerts' ? 'block' : 'hidden lg:block'}>
              <AlertHistoryPanel
                alerts={alerts}
                alertPrefs={alertPrefs}
                onUpdatePrefs={handleUpdatePrefs}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Sticky Mobile Bottom Bar (48px+ tap targets) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#D6D1C4] bg-[#F5F2EB] lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {[
            { id: 'trip', label: 'Trip', icon: TrainFront },
            { id: 'backups', label: 'Backups', icon: ArrowRightLeft },
            { id: 'alerts', label: 'Alerts', icon: Bell },
          ].map((item) => {
            const Icon = item.icon;
            const active = mobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMobileTab(item.id)}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  active ? 'text-[#141413]' : 'text-[#6B655C]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'stroke-[2.5]' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setSimOpen(true)}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              simOpen ? 'text-[#141413]' : 'text-[#6B655C]'
            }`}
          >
            <Sliders className="h-4 w-4" />
            <span>Simulate</span>
          </button>
        </div>
      </nav>

      {/* Slide-Over Simulator Drawer / Mobile Bottom Sheet */}
      <DemoControlPanel
        open={simOpen}
        onClose={() => setSimOpen(false)}
        tripData={tripData}
        onSimulate={handleSimulate}
        onRunChecker={handleRunChecker}
        busy={busy}
      />

      {/* Slide-Over New Trip Drawer / Mobile Bottom Sheet */}
      <TripForm
        open={newTripOpen}
        onClose={() => setNewTripOpen(false)}
        timetable={timetable}
        onTripCreated={handleTripCreated}
      />
    </div>
  );
}
