import { useMemo, useState } from 'react';
import { TrainFront, MapPin, Clock, Luggage, Mail, PlusCircle } from 'lucide-react';

export default function TripForm({ timetable, onTripCreated }) {
  const stations = timetable?.stations || [];
  const trains = timetable?.trains || [];

  const [junction, setJunction] = useState('CNB');
  const [trainA, setTrainA] = useState('12004');
  const [trainB, setTrainB] = useState('12176');
  const [baseChangeMin, setBaseChangeMin] = useState(10);
  const [heavyLuggage, setHeavyLuggage] = useState(false);
  const [email, setEmail] = useState('traveler@fogmode.demo');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Trains arriving at junction (Leg 1 candidates)
  const leg1Options = useMemo(() => {
    return trains.filter((t) =>
      t.stops.some((s) => s.station === junction && s.arrival)
    );
  }, [trains, junction]);

  // Trains departing from junction (Leg 2 candidates)
  const leg2Options = useMemo(() => {
    return trains.filter((t) =>
      t.stops.some((s) => s.station === junction && s.departure && s.seq < t.stops.length)
    );
  }, [trains, junction]);

  const handleJunctionChange = (newJ) => {
    setJunction(newJ);
    const l1 = trains.find((t) => t.stops.some((s) => s.station === newJ && s.arrival));
    const l2 = trains.find((t) =>
      t.stops.some((s) => s.station === newJ && s.departure && s.seq < t.stops.length)
    );
    if (l1) setTrainA(l1.train);
    if (l2) setTrainB(l2.train);
  };

  const selectedLeg1 = trains.find((t) => t.train === trainA);
  const selectedLeg2 = trains.find((t) => t.train === trainB);
  const leg1Stop = selectedLeg1?.stops.find((s) => s.station === junction);
  const leg2Stop = selectedLeg2?.stops.find((s) => s.station === junction);
  const leg1Origin = selectedLeg1?.stops[0]?.station || 'NDLS';
  const leg2Dest =
    selectedLeg2?.stops[selectedLeg2.stops.length - 1]?.station || 'PRYJ';

  const effectiveChangeMin = Number(baseChangeMin || 0) + (heavyLuggage ? 10 : 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onTripCreated({
        junction,
        leg1: {
          train: trainA,
          trainName: selectedLeg1?.trainName,
          from: leg1Origin,
          to: junction,
          schedArr: leg1Stop?.arrival || leg1Stop?.sched,
        },
        leg2: {
          train: trainB,
          trainName: selectedLeg2?.trainName,
          from: junction,
          to: leg2Dest,
          schedDep: leg2Stop?.departure || leg2Stop?.sched,
        },
        baseChangeMin: Number(baseChangeMin),
        heavyLuggage,
        email,
        sourceMode: 'SIMULATED',
      });
    } catch (err) {
      setError(err.message || 'Failed to create trip');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg"
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TrainFront className="h-5 w-5 text-cyan-400" />
          <h2 className="text-base font-semibold text-white">New Connecting Trip</h2>
        </div>
        <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
          North India Winter Corridor
        </span>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        {/* Junction Station */}
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <MapPin className="h-3.5 w-3.5 text-cyan-400" />
            Junction Station
          </label>
          <select
            value={junction}
            onChange={(e) => handleJunctionChange(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
          >
            {stations
              .filter((s) => ['CNB', 'PRYJ', 'DDU'].includes(s.code))
              .map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} — {s.name}
                </option>
              ))}
          </select>
        </div>

        {/* Email */}
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Mail className="h-3.5 w-3.5 text-cyan-400" />
            Alert Email (SNS)
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>

        {/* Leg 1 */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Leg 1 (Train A arriving {junction})
          </label>
          <select
            value={trainA}
            onChange={(e) => setTrainA(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
          >
            {leg1Options.map((t) => {
              const stop = t.stops.find((s) => s.station === junction);
              return (
                <option key={t.train} value={t.train}>
                  {t.train} {t.trainName} (Arr {stop?.arrival})
                </option>
              );
            })}
          </select>
        </div>

        {/* Leg 2 */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Leg 2 (Train B departing {junction})
          </label>
          <select
            value={trainB}
            onChange={(e) => setTrainB(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
          >
            {leg2Options.map((t) => {
              const stop = t.stops.find((s) => s.station === junction);
              const dest = t.stops[t.stops.length - 1]?.station;
              return (
                <option key={t.train} value={t.train}>
                  {t.train} {t.trainName} (Dep {stop?.departure} → {dest})
                </option>
              );
            })}
          </select>
        </div>

        {/* Platform Change Time */}
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Clock className="h-3.5 w-3.5 text-cyan-400" />
            Platform-change time (mins)
          </label>
          <input
            type="number"
            min={0}
            max={120}
            value={baseChangeMin}
            onChange={(e) => setBaseChangeMin(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
          />
        </div>

        {/* Heavy Luggage / Elders Toggle */}
        <div className="flex items-end">
          <button
            type="button"
            onClick={() => setHeavyLuggage((v) => !v)}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-sm transition ${
              heavyLuggage
                ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
            }`}
          >
            <span className="flex items-center gap-2">
              <Luggage className="h-4 w-4" />
              Heavy luggage / elders
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-semibold">
              {heavyLuggage ? '+10m ON' : '+10m OFF'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3.5">
        <div className="text-xs text-slate-400">
          Transfer buffer deduction:{' '}
          <span className="font-semibold text-slate-200">{effectiveChangeMin} mins</span>
          {leg1Stop?.arrival && leg2Stop?.departure && (
            <span className="ml-2 text-slate-500">
              • Sched {leg1Stop.arrival} → {leg2Stop.departure}
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
        >
          <PlusCircle className="h-4 w-4" />
          {submitting ? 'Saving...' : 'Monitor Connection'}
        </button>
      </div>
    </form>
  );
}
