import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const SOURCE_MODES = [
  { id: 'LIVE', label: 'LIVE' },
  { id: 'SIMULATED', label: 'SIMULATED' },
];

export default function DemoControlPanel({
  open,
  onClose,
  tripData,
  onSimulate,
  onRunChecker,
  busy,
}) {
  const trip = tripData?.trip;
  const evalData = tripData?.evaluation;

  const [delayA, setDelayA] = useState(evalData?.delayA ?? 0);
  const [delayB, setDelayB] = useState(evalData?.delayB ?? 0);
  const [sourceMode, setSourceMode] = useState(trip?.sourceMode || 'LIVE');
  const [fogOverride, setFogOverride] = useState(trip?.fogOverride || 'AUTO');

  useEffect(() => {
    if (evalData) {
      setDelayA(evalData.delayA ?? 0);
      setDelayB(evalData.delayB ?? 0);
    }
    if (trip) {
      setSourceMode(trip.sourceMode === 'SIMULATED' ? 'SIMULATED' : 'LIVE');
      setFogOverride(trip.fogOverride || 'AUTO');
    }
  }, [trip?.tripId, trip?.sourceMode, trip?.fogOverride, evalData?.delayA, evalData?.delayB]);

  if (!open || !trip) return null;

  const applySimulation = (overrides = {}) => {
    const nextMode = overrides.sourceMode || sourceMode;
    onSimulate({
      delayA,
      delayB,
      sourceMode: nextMode,
      fogOverride,
      ...overrides,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end md:items-stretch">
      {/* Quiet click-away scrim so canvas remains visible behind/beside */}
      <div
        className="fixed inset-0 bg-[#141413]/15"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over drawer (Desktop) / Bottom sheet (Mobile) */}
      <aside
        role="dialog"
        aria-label="Demo Simulator"
        className="relative z-10 max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border-t border-[#D6D1C4] bg-white px-5 py-5 md:max-h-none md:w-[420px] md:rounded-none md:border-t-0 md:border-l md:px-6 md:py-6"
      >
        <div className="flex items-center justify-between border-b border-[#D6D1C4] pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#141413]">Simulate</h2>
            <p className="font-mono-rail text-xs text-[#6B655C]">
              {trip.legs.leg1.train} → {trip.legs.leg2.train} at {trip.junction}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close simulator"
            className="inline-flex h-12 w-12 items-center justify-center rounded-full text-[#6B655C] hover:bg-[#F5F2EB] hover:text-[#141413]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* Source Mode Segmented Control (2 clean tabs: LIVE & SIMULATED) */}
          <div>
            <div className="font-mono-rail mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6B655C]">
              Source Mode
            </div>
            <div className="grid grid-cols-2 border border-[#D6D1C4]">
              {SOURCE_MODES.map((m) => {
                const active = sourceMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSourceMode(m.id);
                      if (m.id === 'LIVE') {
                        setFogOverride('AUTO');
                        applySimulation({ sourceMode: 'LIVE', fogOverride: 'AUTO' });
                      } else {
                        applySimulation({ sourceMode: 'SIMULATED' });
                      }
                    }}
                    className={`font-mono-rail min-h-[48px] text-xs font-bold transition ${
                      active
                        ? 'bg-[#141413] text-white'
                        : 'bg-white text-[#141413] hover:bg-[#F5F2EB]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            {sourceMode === 'LIVE' && (
              <p className="mt-1.5 text-xs text-[#6B655C]">
                Drag a slider or pick a fog preset below to switch into SIMULATED mode.
              </p>
            )}
          </div>

          {/* Sliders (dragging switches seamlessly to SIMULATED) */}
          <div className="space-y-4">
            <div>
              <div className="flex items-baseline justify-between">
                <label className="text-sm font-medium text-[#141413]">
                  Train A ({trip.legs.leg1.train}) delay
                </label>
                <span className="font-mono-rail text-sm font-bold text-[#141413]">
                  {delayA >= 0 ? `+${delayA}m` : `${delayA}m`}
                </span>
              </div>
              <input
                type="range"
                min={-10}
                max={120}
                step={5}
                value={delayA}
                onChange={(e) => setDelayA(Number(e.target.value))}
                onMouseUp={(e) => {
                  setSourceMode('SIMULATED');
                  applySimulation({
                    sourceMode: 'SIMULATED',
                    delayA: Number(e.currentTarget.value),
                  });
                }}
                onTouchEnd={(e) => {
                  setSourceMode('SIMULATED');
                  applySimulation({
                    sourceMode: 'SIMULATED',
                    delayA: Number(e.currentTarget.value),
                  });
                }}
                onKeyUp={(e) => {
                  setSourceMode('SIMULATED');
                  applySimulation({
                    sourceMode: 'SIMULATED',
                    delayA: Number(e.currentTarget.value),
                  });
                }}
                className="rail-slider"
              />
              <div className="font-mono-rail flex justify-between text-[10px] text-[#6B655C]">
                <span>-10m</span>
                <span>0m</span>
                <span>+30m</span>
                <span>+60m</span>
                <span>+120m</span>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label className="text-sm font-medium text-[#141413]">
                  Train B ({trip.legs.leg2.train}) delay
                </label>
                <span className="font-mono-rail text-sm font-bold text-[#141413]">
                  {delayB >= 0 ? `+${delayB}m` : `${delayB}m`}
                </span>
              </div>
              <input
                type="range"
                min={-10}
                max={90}
                step={5}
                value={delayB}
                onChange={(e) => setDelayB(Number(e.target.value))}
                onMouseUp={(e) => {
                  setSourceMode('SIMULATED');
                  applySimulation({
                    sourceMode: 'SIMULATED',
                    delayB: Number(e.currentTarget.value),
                  });
                }}
                onTouchEnd={(e) => {
                  setSourceMode('SIMULATED');
                  applySimulation({
                    sourceMode: 'SIMULATED',
                    delayB: Number(e.currentTarget.value),
                  });
                }}
                onKeyUp={(e) => {
                  setSourceMode('SIMULATED');
                  applySimulation({
                    sourceMode: 'SIMULATED',
                    delayB: Number(e.currentTarget.value),
                  });
                }}
                className="rail-slider"
              />
            </div>

            {/* Fog Override */}
            <div>
              <div className="font-mono-rail mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6B655C]">
                Fog Override
              </div>
              <div className="grid grid-cols-3 border border-[#D6D1C4]">
                {[
                  { id: 'AUTO', label: 'Live' },
                  { id: 'DENSE_FOG', label: 'Dense Fog (120m)' },
                  { id: 'CLEAR', label: 'Clear' },
                ].map((opt) => {
                  const active = fogOverride === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const nextMode = opt.id === 'AUTO' ? sourceMode : 'SIMULATED';
                        setSourceMode(nextMode);
                        setFogOverride(opt.id);
                        applySimulation({
                          sourceMode: nextMode,
                          fogOverride: opt.id,
                        });
                      }}
                      className={`min-h-[48px] px-2 text-xs font-semibold transition ${
                        active
                          ? opt.id === 'DENSE_FOG'
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#141413] text-white'
                          : 'bg-white text-[#141413] hover:bg-[#F5F2EB]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Presets */}
            <div className="border-t border-[#D6D1C4] pt-4">
              <div className="font-mono-rail mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6B655C]">
                Quick Presets
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSourceMode('SIMULATED');
                    setDelayA(0);
                    setDelayB(0);
                    setFogOverride('AUTO');
                    applySimulation({
                      sourceMode: 'SIMULATED',
                      delayA: 0,
                      delayB: 0,
                      fogOverride: 'AUTO',
                    });
                  }}
                  className="min-h-[48px] border border-[#D6D1C4] px-2 text-xs font-semibold text-[#15803D] hover:border-[#15803D]"
                >
                  On-Time
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSourceMode('SIMULATED');
                    setDelayA(15);
                    setDelayB(0);
                    setFogOverride('DENSE_FOG');
                    applySimulation({
                      sourceMode: 'SIMULATED',
                      delayA: 15,
                      delayB: 0,
                      fogOverride: 'DENSE_FOG',
                    });
                  }}
                  className="min-h-[48px] border border-[#D6D1C4] px-2 text-xs font-semibold text-[#D97706] hover:border-[#D97706]"
                >
                  Fog +15m
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSourceMode('SIMULATED');
                    setDelayA(40);
                    setDelayB(0);
                    setFogOverride('DENSE_FOG');
                    applySimulation({
                      sourceMode: 'SIMULATED',
                      delayA: 40,
                      delayB: 0,
                      fogOverride: 'DENSE_FOG',
                    });
                  }}
                  className="min-h-[48px] border border-[#D6D1C4] px-2 text-xs font-semibold text-[#DC2626] hover:border-[#DC2626]"
                >
                  Fog +40m
                </button>
              </div>
            </div>
          </div>

          <div className="border-t border-[#D6D1C4] pt-4">
            <button
              type="button"
              onClick={onRunChecker}
              disabled={busy}
              className="min-h-[48px] w-full bg-[#141413] px-4 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
            >
              Run 5m Checker
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
