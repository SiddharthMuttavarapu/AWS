import { useEffect, useState } from 'react';
import { Sliders, Radio, CloudFog, Zap, Play } from 'lucide-react';

const SOURCE_MODES = [
  { id: 'SIMULATED', label: 'SIMULATED', desc: 'Interactive delay sliders & fog toggle' },
  { id: 'RECORDED', label: 'RECORDED', desc: 'Replay Jan North India dense fog' },
  { id: 'LIVE', label: 'LIVE', desc: 'Live API (2 retries -> fallback)' },
];

export default function DemoControlPanel({
  tripData,
  onSimulate,
  onRunChecker,
  busy,
}) {
  const trip = tripData?.trip;
  const evalData = tripData?.evaluation;

  const [delayA, setDelayA] = useState(evalData?.delayA ?? 0);
  const [delayB, setDelayB] = useState(evalData?.delayB ?? 0);
  const [sourceMode, setSourceMode] = useState(trip?.sourceMode || 'SIMULATED');
  const [fogOverride, setFogOverride] = useState(trip?.fogOverride || 'AUTO');

  useEffect(() => {
    if (evalData) {
      setDelayA(evalData.delayA ?? 0);
      setDelayB(evalData.delayB ?? 0);
    }
    if (trip) {
      setSourceMode(trip.sourceMode || 'SIMULATED');
      setFogOverride(trip.fogOverride || 'AUTO');
    }
  }, [trip?.tripId, trip?.sourceMode, trip?.fogOverride, evalData?.delayA, evalData?.delayB]);

  if (!trip) return null;

  const applySimulation = (overrides = {}) => {
    const next = {
      delayA,
      delayB,
      sourceMode,
      fogOverride,
      ...overrides,
    };
    onSimulate(next);
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-5 w-5 text-amber-400" />
          <h2 className="text-base font-semibold text-white">Demo Control Panel</h2>
        </div>
        <button
          type="button"
          onClick={onRunChecker}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500 hover:text-cyan-300 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" />
          Run 5m Checker Cycle
        </button>
      </div>

      {/* Source Mode Toggle */}
      <div className="mb-4">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
          <Radio className="h-3.5 w-3.5 text-cyan-400" />
          Data Source Mode
        </div>
        <div className="grid grid-cols-3 gap-2">
          {SOURCE_MODES.map((m) => {
            const active = sourceMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  setSourceMode(m.id);
                  applySimulation({ sourceMode: m.id });
                }}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-bold">{m.label}</div>
                <div className="mt-0.5 text-[10px] opacity-80">{m.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Simulate Delay Sliders */}
      <div className={`space-y-4 ${sourceMode !== 'SIMULATED' ? 'opacity-50' : ''}`}>
        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">
              Simulate Delay — Train A ({trip.legs.leg1.train})
            </span>
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-bold text-amber-300">
              {delayA >= 0 ? `+${delayA}` : delayA} mins
            </span>
          </div>
          <input
            type="range"
            min={-10}
            max={120}
            step={5}
            disabled={sourceMode !== 'SIMULATED'}
            value={delayA}
            onChange={(e) => setDelayA(Number(e.target.value))}
            onMouseUp={(e) => applySimulation({ delayA: Number(e.currentTarget.value) })}
            onTouchEnd={(e) => applySimulation({ delayA: Number(e.currentTarget.value) })}
            onKeyUp={(e) => applySimulation({ delayA: Number(e.currentTarget.value) })}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-amber-400"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-500">
            <span>-10m (Early)</span>
            <span>0m</span>
            <span>+30m</span>
            <span>+60m</span>
            <span>+120m (Severe Fog)</span>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">
              Simulate Delay — Train B ({trip.legs.leg2.train})
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 font-bold text-slate-200">
              {delayB >= 0 ? `+${delayB}` : delayB} mins
            </span>
          </div>
          <input
            type="range"
            min={-10}
            max={90}
            step={5}
            disabled={sourceMode !== 'SIMULATED'}
            value={delayB}
            onChange={(e) => setDelayB(Number(e.target.value))}
            onMouseUp={(e) => applySimulation({ delayB: Number(e.currentTarget.value) })}
            onTouchEnd={(e) => applySimulation({ delayB: Number(e.currentTarget.value) })}
            onKeyUp={(e) => applySimulation({ delayB: Number(e.currentTarget.value) })}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-cyan-400"
          />
        </div>

        {/* Fog Override Toggle for Live Demo */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <CloudFog className="h-3.5 w-3.5 text-cyan-400" />
            Fog Weather Condition (Demo Override)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'AUTO', label: 'Live Open-Meteo' },
              { id: 'DENSE_FOG', label: 'Dense Fog (120m)' },
              { id: 'CLEAR', label: 'Clear Sky' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={busy || sourceMode !== 'SIMULATED'}
                onClick={() => {
                  setFogOverride(opt.id);
                  applySimulation({ fogOverride: opt.id });
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  fogOverride === opt.id
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1-Click Demo Presets */}
        <div className="border-t border-slate-800 pt-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            Quick Demo Scenarios
          </div>
          <div className="flex flex-wrap gap-2">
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
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              Reset On-Time (SAFE)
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
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
            >
              Dense Fog +15m (TIGHT)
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
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              Severe Fog +40m (MISSED)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
