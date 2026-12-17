import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { computeLayoverMinutes, formatDurationShort } from '../utils/cache.js';

export default function TripForm({ open, timetable, onTripCreated, onClose }) {
  const stations = timetable?.stations || [];
  const trains = timetable?.trains || [];

  const [junction, setJunction] = useState('CNB');
  const [trainA, setTrainA] = useState('12004');
  const [trainB, setTrainB] = useState('12176');
  const [baseChangeMin, setBaseChangeMin] = useState(10);
  const [heavyLuggage, setHeavyLuggage] = useState(false);
  const [email, setEmail] = useState('msiddhuone@gmail.com');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const leg1Options = useMemo(() => {
    return trains.filter((t) =>
      t.stops.some((s) => s.station === junction && s.arrival)
    );
  }, [trains, junction]);

  const selectedLeg1 = trains.find((t) => t.train === trainA);
  const leg1Stop = selectedLeg1?.stops.find((s) => s.station === junction);
  const leg1Arr = leg1Stop?.arrival || leg1Stop?.sched || '';

  const leg2Options = useMemo(() => {
    const raw = trains
      .filter((t) =>
        t.train !== trainA &&
        t.stops.some((s) => s.station === junction && s.departure && s.seq < t.stops.length)
      )
      .map((t) => {
        const stop = t.stops.find((s) => s.station === junction);
        const dest = t.stops[t.stops.length - 1]?.station;
        const layoverMin = computeLayoverMinutes(leg1Arr, stop?.departure || stop?.sched);
        const isRealistic = layoverMin !== null && layoverMin >= 20 && layoverMin <= 180;
        const bucket = isRealistic ? 0 : layoverMin !== null && layoverMin >= 0 ? 1 : 2;
        return {
          ...t,
          stop,
          dest,
          layoverMin,
          isRealistic,
          bucket,
        };
      });

    raw.sort((a, b) => {
      if (a.bucket !== b.bucket) return a.bucket - b.bucket;
      return (a.layoverMin ?? 9999) - (b.layoverMin ?? 9999);
    });

    return raw;
  }, [trains, junction, trainA, leg1Arr]);

  if (!open) return null;

  const pickBestLeg2 = (targetJunction, targetTrainA) => {
    const l1 = trains.find((t) => t.train === targetTrainA);
    const l1Stop = l1?.stops.find((s) => s.station === targetJunction);
    const arr = l1Stop?.arrival || l1Stop?.sched || '';

    const candidates = trains
      .filter(
        (t) =>
          t.train !== targetTrainA &&
          t.stops.some(
            (s) => s.station === targetJunction && s.departure && s.seq < t.stops.length
          )
      )
      .map((t) => {
        const s = t.stops.find((st) => st.station === targetJunction);
        const gap = computeLayoverMinutes(arr, s?.departure || s?.sched);
        const realistic = gap !== null && gap >= 20 && gap <= 180;
        return { train: t.train, gap: gap ?? 9999, realistic };
      })
      .sort((a, b) => {
        if (a.realistic !== b.realistic) return a.realistic ? -1 : 1;
        return a.gap - b.gap;
      });

    if (candidates[0]) {
      setTrainB(candidates[0].train);
    }
  };

  const handleJunctionChange = (newJ) => {
    setJunction(newJ);
    const l1 = trains.find((t) => t.stops.some((s) => s.station === newJ && s.arrival));
    if (l1) {
      setTrainA(l1.train);
      pickBestLeg2(newJ, l1.train);
    }
  };

  const handleTrainAChange = (newTrainA) => {
    setTrainA(newTrainA);
    pickBestLeg2(junction, newTrainA);
  };

  const selectedLeg2Entry = leg2Options.find((o) => o.train === trainB) || leg2Options[0];
  const leg2Stop = selectedLeg2Entry?.stop;
  const leg1Origin = selectedLeg1?.stops[0]?.station || 'NDLS';
  const leg2Dest = selectedLeg2Entry?.dest || 'PRYJ';
  const selectedLayover = selectedLeg2Entry?.layoverMin ?? null;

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
          schedArr: leg1Arr,
        },
        leg2: {
          train: selectedLeg2Entry?.train || trainB,
          trainName: selectedLeg2Entry?.trainName,
          from: junction,
          to: leg2Dest,
          schedDep: leg2Stop?.departure || leg2Stop?.sched,
        },
        baseChangeMin: Number(baseChangeMin),
        heavyLuggage,
        email,
        sourceMode: 'LIVE',
        fogOverride: 'AUTO',
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save trip');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end md:items-stretch">
      <div
        className="fixed inset-0 bg-[#141413]/20"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-label="New Trip"
        className="relative z-10 max-h-[90vh] w-full overflow-y-auto rounded-t-2xl border-t border-[#D6D1C4] bg-white px-5 py-5 md:max-h-none md:w-[440px] md:rounded-none md:border-t-0 md:border-l md:px-6 md:py-6"
      >
        <div className="flex items-center justify-between border-b border-[#D6D1C4] pb-4">
          <h2 className="font-display text-xl font-bold text-[#141413]">New Trip</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new trip"
            className="inline-flex h-12 w-12 items-center justify-center rounded-full text-[#6B655C] hover:bg-[#F5F2EB] hover:text-[#141413]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="font-mono-rail mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B655C]">
              Junction Station
            </label>
            <select
              value={junction}
              onChange={(e) => handleJunctionChange(e.target.value)}
              className="min-h-[48px] w-full border border-[#D6D1C4] bg-white px-3 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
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

          <div>
            <label className="font-mono-rail mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B655C]">
              Leg 1 (Train A arriving {junction})
            </label>
            <select
              value={trainA}
              onChange={(e) => handleTrainAChange(e.target.value)}
              className="min-h-[48px] w-full border border-[#D6D1C4] bg-white px-3 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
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

          <div>
            <label className="font-mono-rail mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B655C]">
              Leg 2 (20m–3h connections first)
            </label>
            <select
              value={selectedLeg2Entry?.train || trainB}
              onChange={(e) => setTrainB(e.target.value)}
              className="min-h-[48px] w-full border border-[#D6D1C4] bg-white px-3 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
            >
              {leg2Options.map((opt) => {
                const gapLabel =
                  opt.layoverMin !== null
                    ? opt.layoverMin < 0
                      ? `${opt.layoverMin}m`
                      : `${formatDurationShort(opt.layoverMin)} layover`
                    : '';
                return (
                  <option key={opt.train} value={opt.train}>
                    {opt.train} {opt.trainName} (Dep {opt.stop?.departure} · {gapLabel} → {opt.dest})
                  </option>
                );
              })}
            </select>

            {selectedLayover !== null && selectedLayover > 240 && (
              <p className="mt-1.5 text-xs text-[#D97706]">
                Long layover ({formatDurationShort(selectedLayover)}) — consider a 20m–3h
                connection at the top of the list.
              </p>
            )}
            {selectedLayover !== null && selectedLayover >= 0 && selectedLayover < 20 && (
              <p className="mt-1.5 text-xs text-[#D97706]">
                Very tight scheduled gap ({selectedLayover}m) before transfer walk.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-mono-rail mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B655C]">
                Transfer (min)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={baseChangeMin}
                onChange={(e) => setBaseChangeMin(e.target.value)}
                className="font-mono-rail min-h-[48px] w-full border border-[#D6D1C4] bg-white px-3 text-sm font-bold text-[#141413] focus:border-[#141413] focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setHeavyLuggage((v) => !v)}
                className={`min-h-[48px] w-full border px-3 text-xs font-semibold transition ${
                  heavyLuggage
                    ? 'border-[#141413] bg-[#141413] text-white'
                    : 'border-[#D6D1C4] bg-white text-[#141413] hover:border-[#141413]'
                }`}
              >
                Luggage / elders (+10m)
              </button>
            </div>
          </div>

          <div>
            <label className="font-mono-rail mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B655C]">
              Alert Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[48px] w-full border border-[#D6D1C4] bg-white px-3 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-semibold text-[#DC2626]">{error}</p>}

          <div className="border-t border-[#D6D1C4] pt-4">
            <div className="font-mono-rail mb-3 text-xs text-[#6B655C]">
              Total transfer time: <strong className="text-[#141413]">{effectiveChangeMin}m</strong>
              {leg1Arr && leg2Stop?.departure && (
                <span>
                  {' '}
                  · {leg1Arr} → {leg2Stop.departure}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] w-full bg-[#141413] px-4 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
            >
              {submitting ? 'Saving...' : 'Monitor Connection'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
