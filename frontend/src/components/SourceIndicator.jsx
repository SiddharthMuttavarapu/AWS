import { useState } from 'react';

export default function SourceIndicator({ tripData }) {
  const [open, setOpen] = useState(false);

  const trip = tripData?.trip;
  const evalData = tripData?.evaluation;
  const fogInfo = tripData?.fogInfo;

  if (!trip || !evalData) return null;

  const sourceMode = trip.sourceMode === 'SIMULATED' ? 'SIMULATED' : 'LIVE';
  const railOnline = evalData.railFeedStatus === 'online';
  const weatherLive =
    !fogInfo?.overrideApplied &&
    (fogInfo?.junction?.source === 'OPEN-METEO-LIVE' ||
      fogInfo?.liveOpenMeteo?.[0]?.source === 'OPEN-METEO-LIVE');

  let dotColor = '#64748B'; // Slate dot: Simulated Mode
  let label = 'Simulated Mode';
  let explanation = weatherLive
    ? 'Testing with simulated delay sliders. Weather visibility is LIVE via Open-Meteo.'
    : 'Testing with simulated delay sliders and simulated dense fog override (120m).';

  if (sourceMode === 'LIVE' && railOnline) {
    dotColor = '#15803D'; // Green dot: Live Weather + Rail
    label = 'Live Weather + Rail';
    explanation =
      'Live rail delay telemetry connected. Weather visibility is LIVE via Open-Meteo.';
  } else if (sourceMode === 'LIVE') {
    dotColor = '#D97706'; // Amber dot: Live Weather · Rail Feed Offline
    label = 'Live Weather · Rail Feed Offline';
    explanation =
      evalData.railFeedMessage ||
      'Live rail delay API not configured — showing scheduled times + live Open-Meteo weather.';
  }

  return (
    <div
      className="relative inline-block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="font-mono-rail inline-flex min-h-[48px] items-center gap-2 border border-[#D6D1C4] bg-white px-3 text-xs font-semibold text-[#141413] transition hover:border-[#141413]"
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: dotColor }}
          aria-hidden="true"
        />
        <span>{label}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Data source status"
          className="absolute left-0 top-13 z-40 w-80 border border-[#141413] bg-white p-3.5 text-left text-xs leading-relaxed text-[#141413] sm:w-96"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-mono-rail font-bold">{label}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="font-mono-rail px-1 text-xs text-[#6B655C] hover:text-[#141413]"
              aria-label="Close"
            >
              ×
            </button>
          </div>
          <p className="text-[#6B655C]">{explanation}</p>
        </div>
      )}
    </div>
  );
}
