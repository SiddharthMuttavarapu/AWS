import { useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import TermTooltip from './TermTooltip.jsx';
import {
  formatBufferDisplay,
  formatRelativeMinutes,
  getPlatformLabel,
} from '../utils/cache.js';

const STATE_ACCENTS = {
  SAFE: { bg: '#15803D', text: '#15803D' },
  TIGHT: { bg: '#D97706', text: '#D97706' },
  MISSED: { bg: '#DC2626', text: '#DC2626' },
};

function formatKmOrM(meters) {
  if (typeof meters !== 'number') return '—';
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)}km`;
  return `${meters}m`;
}

function formatSourceLabel(sourceTag) {
  if (!sourceTag || sourceTag === 'LIVE') return 'Live';
  if (sourceTag === 'SIMULATED') return 'Simulated';
  return sourceTag;
}

function formatSignedMin(val) {
  const n = Number(val || 0);
  if (n > 0) return `+${n}m`;
  if (n < 0) return `${n}m`;
  return '0m';
}

export default function StatusDashboard({ tripData, onRefresh, refreshing }) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  if (!tripData?.trip || !tripData?.evaluation) {
    return (
      <div className="py-12 text-left">
        <p className="font-display text-2xl font-bold text-[#141413]">
          No journey selected
        </p>
        <p className="mt-1 text-sm text-[#6B655C]">
          Use + New Trip in the top bar to monitor a connecting train.
        </p>
      </div>
    );
  }

  const { trip, evaluation, fogInfo, delayAInfo } = tripData;
  const accent = STATE_ACCENTS[evaluation.state] || STATE_ACCENTS.SAFE;
  const bufferFmt = formatBufferDisplay(evaluation.bufferMin);

  const updatedLabel = formatRelativeMinutes(trip.lastChecked);
  const confidenceLabel = `${evaluation.confidence} confidence`;
  const sourceLabel = formatSourceLabel(evaluation.sourceTag);

  const pfA = getPlatformLabel(trip.legs.leg1.train);
  const pfB = getPlatformLabel(trip.legs.leg2.train);

  const delayA = Number(evaluation.delayA || 0);
  const fogPenalty = Number(evaluation.fogPenaltyMin || 0);
  const totalShiftA = delayA + fogPenalty;

  const delayB = Number(evaluation.delayB || 0);

  const shiftAColor =
    totalShiftA >= 30
      ? 'text-[#DC2626]'
      : totalShiftA > 0
      ? 'text-[#D97706]'
      : 'text-[#6B655C]';

  const delayBColor =
    delayB >= 30
      ? 'text-[#DC2626]'
      : delayB > 0
      ? 'text-[#D97706]'
      : 'text-[#6B655C]';

  // Explicit inline breakdown for Train A arrival math
  const leg1BreakdownParts = [`sched ${evaluation.scheduledArr}`];
  if (delayA !== 0) leg1BreakdownParts.push(`${formatSignedMin(delayA)} delay`);
  if (fogPenalty > 0) leg1BreakdownParts.push(`+${fogPenalty}m fog`);
  if (delayA === 0 && fogPenalty === 0) leg1BreakdownParts.push('on time');

  const fogStations = fogInfo?.stations || [];
  const fogSummary = fogStations
    .map((s) => `${s.station} ${formatKmOrM(s.visibilityMeters)}`)
    .join(' · ');
  const fogSourceText =
    fogInfo?.overrideApplied === 'SIMULATED_DENSE_FOG'
      ? 'Dense fog simulated (+20m)'
      : fogInfo?.anyDenseFog
      ? 'Open-Meteo dense fog (+20m)'
      : 'Open-Meteo live';

  return (
    <section aria-label="Journey connection status">
      {/* 1. Hero Strip (Open canvas, generous padding, ONE status badge) */}
      <div className="flex flex-col gap-6 py-8 sm:flex-row sm:items-end sm:justify-between lg:py-12">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3.5">
            <span
              className="font-mono-rail inline-flex items-center px-3 py-1 text-xs font-bold tracking-wider text-white lg:text-sm"
              style={{ backgroundColor: accent.bg }}
            >
              {evaluation.state}
            </span>
            <h2 className="font-mono-rail text-xl font-bold tracking-tight text-[#141413] lg:text-2xl">
              {trip.legs.leg1.train} → {trip.legs.leg2.train}
            </h2>
            <span className="font-mono-rail text-sm text-[#6B655C] lg:text-base">
              {trip.legs.leg1.from} → {trip.junction} → {trip.legs.leg2.to}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#6B655C] lg:text-sm">
            <span className="font-mono-rail">
              {updatedLabel} · {confidenceLabel} · {sourceLabel}
            </span>
            <TermTooltip term="Buffer" />
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh telemetry"
              className="font-mono-rail inline-flex min-h-[36px] items-center gap-1.5 px-1.5 text-xs text-[#141413] underline decoration-[#D6D1C4] underline-offset-4 hover:decoration-[#141413] disabled:opacity-40 lg:text-sm"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Giant Editorial Buffer Countdown */}
        <div className="sm:text-right">
          <div
            className="font-display font-extrabold leading-none tracking-[-0.04em]"
            style={{
              fontSize: 'clamp(4.5rem, 9vw, 7.5rem)',
              color: accent.text,
            }}
          >
            {bufferFmt.main}
            {bufferFmt.unit && (
              <span className="font-sans ml-2 text-2xl font-semibold tracking-normal text-[#6B655C] lg:text-3xl">
                {bufferFmt.unit}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 2. Clean Horizontal Transfer Timeline (Hairline-separated, NO boxes) */}
      <div className="border-t border-b border-[#D6D1C4] py-7 lg:py-10">
        <div className="grid gap-6 sm:grid-cols-[1fr_auto_1fr] sm:items-center lg:gap-8">
          {/* Train A Arrival */}
          <div>
            <div className="font-mono-rail text-xs uppercase tracking-wider text-[#6B655C]">
              Arriving {trip.junction} · {pfA}
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <span className="font-mono-rail text-4xl font-bold tracking-tight text-[#141413] lg:text-5xl">
                {evaluation.effectiveArr}
              </span>
              <span className={`font-mono-rail text-sm font-bold lg:text-base ${shiftAColor}`}>
                {totalShiftA !== 0
                  ? `${formatSignedMin(totalShiftA)} total`
                  : 'on time'}
              </span>
            </div>
            <div className="mt-1.5 text-base font-medium text-[#141413] lg:text-lg">
              {trip.legs.leg1.trainName}
            </div>
            <div className="font-mono-rail mt-0.5 text-xs text-[#6B655C] lg:text-sm">
              {leg1BreakdownParts.join(' · ')}
            </div>
          </div>

          {/* Platform Transfer Divider */}
          <div className="border-l border-[#D6D1C4] pl-4 sm:border-l-0 sm:px-6 sm:py-2 sm:text-center">
            <div className="font-mono-rail text-sm font-semibold text-[#141413] lg:text-base">
              {evaluation.changeMin}m walk at {trip.junction}
            </div>
            <div className="text-xs text-[#6B655C] lg:text-sm">
              {trip.heavyLuggage ? 'Heavy luggage / elders (+10m)' : 'Platform transfer'}
            </div>
          </div>

          {/* Train B Departure */}
          <div className="sm:text-right">
            <div className="font-mono-rail text-xs uppercase tracking-wider text-[#6B655C]">
              Departing {trip.junction} · {pfB}
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-3 sm:justify-end">
              <span className="font-mono-rail text-4xl font-bold tracking-tight text-[#141413] lg:text-5xl">
                {evaluation.effectiveDep}
              </span>
              <span className={`font-mono-rail text-sm font-bold lg:text-base ${delayBColor}`}>
                {delayB !== 0 ? `${formatSignedMin(delayB)} delay` : 'on time'}
              </span>
            </div>
            <div className="mt-1.5 text-base font-medium text-[#141413] lg:text-lg">
              {trip.legs.leg2.trainName}
            </div>
            <div className="font-mono-rail mt-0.5 text-xs text-[#6B655C] lg:text-sm">
              sched {evaluation.scheduledDep}
              {delayB !== 0 ? ` · ${formatSignedMin(delayB)} delay` : ' · on time'}
            </div>
          </div>
        </div>

        {/* Single Inline Fog Line + Collapsed Details Disclosure */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#D6D1C4]/70 pt-4 lg:mt-8 lg:pt-5">
          <div className="flex flex-wrap items-center gap-2 text-xs lg:text-sm">
            <span
              className={`font-mono-rail ${
                fogInfo?.anyDenseFog ? 'font-bold text-[#DC2626]' : 'text-[#6B655C]'
              }`}
            >
              {fogSummary} · {fogSourceText}
            </span>
            <TermTooltip term="WMO 45/48" />
          </div>

          <button
            type="button"
            onClick={() => setDetailsOpen((v) => !v)}
            className="font-mono-rail inline-flex min-h-[48px] items-center gap-1 text-xs font-medium text-[#6B655C] hover:text-[#141413] lg:text-sm"
          >
            <span>Details</span>
            {detailsOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>

        {detailsOpen && (
          <div className="mt-2 space-y-2 border-t border-[#D6D1C4]/70 pt-3 text-xs text-[#6B655C]">
            <p className="font-mono-rail text-[#141413]">{evaluation.reason}</p>
            <div>
              <span className="font-semibold text-[#141413]">Confidence factors: </span>
              {(evaluation.confidenceReasons || []).join(' · ')}
            </div>
            <div>
              <span className="font-semibold text-[#141413]">Weather telemetry: </span>
              {fogStations
                .map(
                  (s) =>
                    `${s.station} WMO ${s.weatherCode} (${s.weatherLabel}, ${s.visibilityMeters}m${
                      s.temperatureC !== null ? `, ${s.temperatureC}°C` : ''
                    })`
                )
                .join(' · ')}
            </div>
            <div>
              <span className="font-semibold text-[#141413]">Adapter: </span>
              {delayAInfo?.note}
              {delayAInfo?.retryLog?.length > 0 && (
                <span className="font-mono-rail ml-2 text-[#DC2626]">
                  [{delayAInfo.retryLog.join(' -> ')}]
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
