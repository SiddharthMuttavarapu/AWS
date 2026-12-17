/**
 * Parse "HH:MM" into minutes from 00:00.
 */
export function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const [hStr, mStr] = hhmm.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMin) {
  const norm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Compute scheduled gap accounting for overnight connections
 * (e.g. Train A arrives 22:30, Train B departs 01:05 next morning).
 */
export function getEffectiveScheduleMinutes(trainAArrHHMM, trainBDepHHMM) {
  const arrMin = parseTimeToMinutes(trainAArrHHMM);
  let depMin = parseTimeToMinutes(trainBDepHHMM);
  if (arrMin === null || depMin === null) {
    throw new Error(`Invalid schedule times: A=${trainAArrHHMM}, B=${trainBDepHHMM}`);
  }
  // If Train B is > 6 hours earlier on the clock (e.g., 21:30 -> 01:00), it's next-day departure
  if (arrMin - depMin > 360) {
    depMin += 1440;
  }
  return { arrMin, depMin };
}

/**
 * Compute Data Confidence (High / Medium / Low) from:
 * - data age (minutes)
 * - source mode (LIVE, SIMULATED) and railFeedStatus
 * - fog presence (dense fog increases arrival variance)
 */
export function computeConfidence({
  ageMinutes,
  sourceMode,
  railFeedStatus,
  fogPenaltyMin,
}) {
  const reasons = [];
  let score = 3;

  if (sourceMode === 'LIVE' && railFeedStatus === 'offline') {
    score = 1;
    reasons.push('Live rail delay API offline (showing scheduled 0m delays + live Open-Meteo weather)');
  } else if (sourceMode === 'LIVE') {
    score = 3;
    reasons.push('Live rail delay telemetry & live Open-Meteo weather');
  } else {
    score = 3;
    reasons.push('Simulated delay scenario + Open-Meteo weather');
  }

  if (ageMinutes > 30) {
    score -= 2;
    reasons.push(`Data age ${Math.round(ageMinutes)}m (>30m stale)`);
  } else if (ageMinutes > 10) {
    score -= 1;
    reasons.push(`Data age ${Math.round(ageMinutes)}m (>10m)`);
  } else {
    reasons.push(`Data age ${Math.max(0, Math.round(ageMinutes))}m (fresh)`);
  }

  if (fogPenaltyMin > 0) {
    score -= 1;
    reasons.push('Dense fog adds arrival-time volatility (+20m penalty applied)');
  }

  let level = 'Low';
  if (score >= 3) level = 'High';
  else if (score === 2) level = 'Medium';

  return { level, score, reasons };
}

/**
 * Risk Engine:
 * - Add fog penalty (+20 mins if visibility < 200m or weather code is 45/48)
 * - buffer = (Train B dep + B delay) - (Train A arr + A delay + fog penalty) - platform change time
 * - Classify: buffer < 0 = MISSED | buffer < 10 min = TIGHT | else SAFE
 */
export function evaluateRisk({
  trip,
  delayAInfo,
  delayBInfo,
  fogInfo,
}) {
  const { arrMin, depMin } = getEffectiveScheduleMinutes(
    trip.legs.leg1.schedArr,
    trip.legs.leg2.schedDep
  );

  const delayA = Number(delayAInfo.delay || 0);
  const delayB = Number(delayBInfo.delay || 0);
  const fogPenalty = Number(fogInfo.fogPenaltyMin || 0);
  const changeMin = Number(trip.changeMin || 0);

  const effectiveArrMin = arrMin + delayA + fogPenalty;
  const effectiveDepMin = depMin + delayB;
  const bufferMin = effectiveDepMin - effectiveArrMin - changeMin;

  let state = 'SAFE';
  if (bufferMin < 0) state = 'MISSED';
  else if (bufferMin < 10) state = 'TIGHT';

  const tsA = new Date(delayAInfo.ts || Date.now()).getTime();
  const tsB = new Date(delayBInfo.ts || Date.now()).getTime();
  const oldestTs = Math.min(tsA, tsB);
  const ageMinutes = Math.max(0, (Date.now() - oldestTs) / 60000);

  const railFeedStatus =
    delayAInfo.railFeedStatus === 'offline' || delayBInfo.railFeedStatus === 'offline'
      ? 'offline'
      : delayAInfo.railFeedStatus || (trip.sourceMode === 'SIMULATED' ? 'simulated' : 'online');

  const railFeedMessage =
    delayAInfo.railFeedMessage ||
    delayBInfo.railFeedMessage ||
    (trip.sourceMode === 'SIMULATED'
      ? 'Using simulated delay sliders'
      : 'Live rail delay telemetry active');

  const sourceMode = trip.sourceMode || 'LIVE';
  const confidence = computeConfidence({
    ageMinutes,
    sourceMode,
    railFeedStatus,
    fogPenaltyMin: fogPenalty,
  });

  const reasonParts = [
    `Train ${trip.legs.leg1.train} (+${delayA}m delay${fogPenalty > 0 ? `, +${fogPenalty}m dense fog penalty` : ''}) reaches ${trip.junction} at ~${formatMinutesToHHMM(effectiveArrMin)}`,
    `Train ${trip.legs.leg2.train} (+${delayB}m) departs at ${formatMinutesToHHMM(effectiveDepMin)}`,
    `Transfer time: ${changeMin}m`,
    `Buffer: ${bufferMin}m (${state})`,
  ];

  return {
    state,
    bufferMin,
    fogPenaltyMin: fogPenalty,
    changeMin,
    delayA,
    delayB,
    scheduledArr: trip.legs.leg1.schedArr,
    scheduledDep: trip.legs.leg2.schedDep,
    effectiveArr: formatMinutesToHHMM(effectiveArrMin),
    effectiveDep: formatMinutesToHHMM(effectiveDepMin),
    effectiveArrMin,
    confidence: confidence.level,
    confidenceReasons: confidence.reasons,
    railFeedStatus,
    railFeedMessage,
    sourceTag: sourceMode,
    reason: reasonParts.join(' | '),
    evaluatedAt: new Date().toISOString(),
  };
}
