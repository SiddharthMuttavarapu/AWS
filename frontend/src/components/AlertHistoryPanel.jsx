import { BellRing, ArrowRightLeft, Train } from 'lucide-react';

export default function AlertHistoryPanel({ tripData, alerts }) {
  const state = tripData?.evaluation?.state;
  const backupTrains = tripData?.backupTrains || [];
  const showBackups = state === 'MISSED' || state === 'TIGHT';

  return (
    <div className="space-y-5">
      {/* Next Available Connecting Trains (when TIGHT or MISSED) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">
              Next Available Connecting Trains
            </h2>
          </div>
          {showBackups ? (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
              Top {backupTrains.length} Backups
            </span>
          ) : (
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
              Not needed (SAFE)
            </span>
          )}
        </div>

        {showBackups && backupTrains.length > 0 ? (
          <div className="space-y-2.5">
            {backupTrains.map((b) => (
              <div
                key={b.train}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-cyan-500/15 p-2 text-cyan-300">
                    <Train className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {b.train} — {b.trainName}
                    </div>
                    <div className="text-xs text-slate-400">
                      Departs {b.from} at <strong className="text-slate-200">{b.departure}</strong> →{' '}
                      {b.to} {b.arrivalAtDest ? `(Arr ${b.arrivalAtDest})` : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-semibold text-cyan-300">
                    +{b.waitMin}m wait
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Backup connecting trains from Timetable automatically appear here whenever your
            connection drops to <strong>TIGHT</strong> or <strong>MISSED</strong>.
          </p>
        )}
      </div>

      {/* Alert History (Anti-Spam SNS Log) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-rose-400" />
            <h2 className="text-base font-semibold text-white">
              Alert History (SNS Anti-Spam)
            </h2>
          </div>
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
            {alerts.length} sent
          </span>
        </div>

        {alerts.length === 0 ? (
          <p className="text-xs text-slate-400">
            No alerts triggered yet. Drag the Simulate Delay slider or enable Dense Fog to
            trigger a state change (e.g. SAFE → TIGHT or MISSED). Repeated checks in the same
            state are suppressed automatically.
          </p>
        ) : (
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {alerts.map((a) => {
              const badgeColor =
                a.state === 'MISSED'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : a.state === 'TIGHT'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

              return (
                <div
                  key={a.alertId}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeColor}`}
                      >
                        {a.previousState} → {a.state}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                        Confidence: {a.confidence}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {new Date(a.ts).toLocaleTimeString()}
                    </span>
                  </div>

                  <p className="mt-2 text-slate-200">{a.reason}</p>

                  {a.nextService && a.nextService.length > 0 && (
                    <div className="mt-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-[11px] text-slate-300">
                      <span className="font-semibold text-cyan-300">Next Service: </span>
                      {a.nextService
                        .map((n) => `${n.train} ${n.trainName} (${n.departure})`)
                        .join(' | ')}
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>SNS Email → {a.email}</span>
                    <span>{a.sns?.provider || 'LOCAL_SNS_MOCK'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
