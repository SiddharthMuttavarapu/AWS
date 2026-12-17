import {
  ShieldCheck,
  AlertTriangle,
  XOctagon,
  CloudFog,
  Eye,
  Thermometer,
  Activity,
  RefreshCw,
} from 'lucide-react';

const STATE_STYLES = {
  SAFE: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    card: 'border-emerald-500/40 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-900',
    icon: ShieldCheck,
    label: 'SAFE CONNECTION',
  },
  TIGHT: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    card: 'border-amber-500/40 bg-gradient-to-br from-amber-950/50 via-slate-900 to-slate-900',
    icon: AlertTriangle,
    label: 'TIGHT CONNECTION (<10m)',
  },
  MISSED: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    card: 'border-rose-500/40 bg-gradient-to-br from-rose-950/60 via-slate-900 to-slate-900',
    icon: XOctagon,
    label: 'CONNECTION MISSED',
  },
};

const CONFIDENCE_STYLES = {
  High: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Medium: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Low: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
};

export default function StatusDashboard({ tripData, onRefresh, refreshing }) {
  if (!tripData?.trip || !tripData?.evaluation) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400">
        Select or create a trip to inspect live connection risk.
      </div>
    );
  }

  const { trip, evaluation, fogInfo, delayAInfo, delayBInfo } = tripData;
  const style = STATE_STYLES[evaluation.state] || STATE_STYLES.SAFE;
  const StateIcon = style.icon;
  const confClass = CONFIDENCE_STYLES[evaluation.confidence] || CONFIDENCE_STYLES.Medium;

  const bufferDisplay =
    evaluation.bufferMin > 0 ? `+${evaluation.bufferMin}` : `${evaluation.bufferMin}`;

  return (
    <div className={`rounded-2xl border p-5 shadow-xl ${style.card}`}>
      {/* Header Row: State + Tags */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className={`rounded-2xl border p-3 ${style.badge}`}>
            <StateIcon className="h-8 w-8" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide ${style.badge}`}
              >
                {evaluation.state}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${confClass}`}
              >
                Confidence: {evaluation.confidence}
              </span>
              <span className="rounded-full border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-semibold text-cyan-300">
                Source: {evaluation.sourceTag}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-white">
              {trip.legs.leg1.train} ({trip.legs.leg1.from} → {trip.junction}) ➔{' '}
              {trip.legs.leg2.train} ({trip.junction} → {trip.legs.leg2.to})
            </h2>
            <p className="text-xs text-slate-400">
              {trip.legs.leg1.trainName} → {trip.legs.leg2.trainName} • Last checked{' '}
              {new Date(trip.lastChecked).toLocaleTimeString()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-slate-700/80 bg-slate-950/70 px-4 py-2 text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Buffer Left
            </div>
            <div
              className={`text-2xl font-extrabold ${
                evaluation.bufferMin < 0
                  ? 'text-rose-400'
                  : evaluation.bufferMin < 10
                  ? 'text-amber-300'
                  : 'text-emerald-400'
              }`}
            >
              {bufferDisplay} min
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Re-fetch Open-Meteo & run checker"
            className="rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-slate-300 transition hover:border-cyan-500 hover:text-cyan-300 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Buffer Formula Breakdown */}
      <div className="mt-4 grid gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs sm:grid-cols-4">
        <div>
          <span className="text-slate-400">Train A Arrival</span>
          <div className="mt-0.5 font-semibold text-white">
            {evaluation.scheduledArr}{' '}
            <span className="text-amber-300">(+{evaluation.delayA}m)</span>
            {evaluation.fogPenaltyMin > 0 && (
              <span className="text-cyan-300"> (+{evaluation.fogPenaltyMin}m fog)</span>
            )}
          </div>
          <div className="text-[11px] text-slate-400">
            Effective: {evaluation.effectiveArr}
          </div>
        </div>

        <div>
          <span className="text-slate-400">Train B Departure</span>
          <div className="mt-0.5 font-semibold text-white">
            {evaluation.scheduledDep}{' '}
            <span className="text-amber-300">(+{evaluation.delayB}m)</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Effective: {evaluation.effectiveDep}
          </div>
        </div>

        <div>
          <span className="text-slate-400">Platform Transfer</span>
          <div className="mt-0.5 font-semibold text-white">
            {evaluation.changeMin} mins
          </div>
          <div className="text-[11px] text-slate-400">
            {trip.heavyLuggage ? 'Includes +10m heavy luggage/elders' : 'Standard transfer'}
          </div>
        </div>

        <div>
          <span className="text-slate-400">Confidence Drivers</span>
          <ul className="mt-0.5 space-y-0.5 text-[11px] text-slate-300">
            {(evaluation.confidenceReasons || []).map((r, i) => (
              <li key={i}>• {r}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Live Retry / Fallback Notice if LIVE mode fell back */}
      {evaluation.fallbackFromLive && (
        <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <div className="font-semibold">
            LIVE Rail API failed after 2 retries — fell back to RECORDED fog scenario (Confidence: Low)
          </div>
          {delayAInfo?.retryLog?.length > 0 && (
            <div className="mt-1 text-[11px] text-rose-300/80">
              {delayAInfo.retryLog.join(' → ')}
            </div>
          )}
        </div>
      )}

      {/* Open-Meteo Fog Telemetry Cards */}
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-300">
          <span className="flex items-center gap-1.5">
            <CloudFog className="h-4 w-4 text-cyan-400" />
            Fog & Visibility Telemetry (Open-Meteo API)
          </span>
          {fogInfo?.anyDenseFog ? (
            <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
              DENSE FOG DETECTED (+20m Risk Penalty Active)
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              No dense fog (&lt;200m or WMO 45/48)
            </span>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {(fogInfo?.stations || []).map((st) => (
            <div
              key={st.station}
              className={`rounded-xl border p-3 ${
                st.denseFog
                  ? 'border-cyan-500/50 bg-cyan-950/30'
                  : 'border-slate-800 bg-slate-950/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-white">
                  {st.station} — {st.stationName}
                </div>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                  {st.source}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <span className="flex items-center gap-1">
                  <Activity className="h-3.5 w-3.5 text-cyan-400" />
                  Code {st.weatherCode} ({st.weatherLabel})
                </span>
                <span className="flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5 text-cyan-400" />
                  Visibility: <strong>{st.visibilityMeters}m</strong>
                </span>
                {st.temperatureC !== null && (
                  <span className="flex items-center gap-1">
                    <Thermometer className="h-3.5 w-3.5 text-cyan-400" />
                    {st.temperatureC}°C
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Note from Delay Adapter */}
      {(delayAInfo?.note || delayBInfo?.note) && (
        <div className="mt-3 text-[11px] text-slate-400">
          Adapter note: {delayAInfo?.note}
        </div>
      )}
    </div>
  );
}
