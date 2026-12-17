import { useState } from 'react';

const TERM_DEFINITIONS = {
  Buffer:
    'Buffer = (Train B dep + B delay) − (Train A arr + A delay + fog penalty) − transfer time. Under 0m = MISSED; under 10m = TIGHT.',
  'WMO 45/48':
    'Open-Meteo weather codes 45 (Fog) and 48 (Depositing rime fog), or visibility below 200m, trigger a +20m fog penalty.',
};

export default function TermTooltip({ term }) {
  const [open, setOpen] = useState(false);
  const definition = TERM_DEFINITIONS[term];
  if (!definition) return null;

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Explain ${term}`}
        className="font-mono-rail inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#D6D1C4] text-[11px] font-semibold text-[#6B655C] transition hover:border-[#141413] hover:text-[#141413]"
      >
        ?
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={term}
          className="absolute left-0 top-8 z-30 w-64 border border-[#141413] bg-white p-3 text-left text-xs leading-relaxed text-[#6B655C]"
        >
          <div className="mb-1 flex items-center justify-between font-semibold text-[#141413]">
            <span>{term}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="font-mono-rail px-1 text-xs text-[#6B655C] hover:text-[#141413]"
              aria-label="Close"
            >
              ×
            </button>
          </div>
          <p>{definition}</p>
        </div>
      )}
    </span>
  );
}
