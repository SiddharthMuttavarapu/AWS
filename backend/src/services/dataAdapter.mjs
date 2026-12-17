import { db } from '../db/store.mjs';

export function validateDelay(rawDelay, lastGoodDelay = 0) {
  const num = Number(rawDelay);
  if (!Number.isFinite(num) || num < -10 || num > 1000) {
    return {
      delay: Number.isFinite(Number(lastGoodDelay)) ? Number(lastGoodDelay) : 0,
      valid: false,
      reason: `Rejected out-of-range delay (${rawDelay}); kept last good value (${lastGoodDelay}m)`,
    };
  }
  return {
    delay: Math.round(num),
    valid: true,
    reason: null,
  };
}

async function fetchLiveRailDelayOnce(train, station) {
  const liveUrl = process.env.LIVE_RAIL_API_URL;
  if (!liveUrl) {
    throw new Error('LIVE_RAIL_API_URL not configured');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const url = `${liveUrl}?train=${encodeURIComponent(train)}&station=${encodeURIComponent(station)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Live rail API HTTP ${res.status}`);
    }
    const json = await res.json();
    if (typeof json?.delay !== 'number') {
      throw new Error('Live rail API response missing numeric delay');
    }
    return {
      delay: json.delay,
      ts: json.ts || new Date().toISOString(),
      note: json.note || 'Live Rail API telemetry',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch delay via Data Adapter (two modes only: LIVE | SIMULATED):
 * - SIMULATED: read override/scenario from Delays table
 * - LIVE: attempt LIVE_RAIL_API_URL with 2 retries; if unconfigured or failing,
 *   keep delay at 0m (scheduled) and report railFeedStatus: "offline"
 */
export async function fetchTrainDelay({ train, station, sourceMode = 'LIVE' }) {
  const st = String(station).toUpperCase();
  const tr = String(train);
  const existingGood = (await db.getDelay(tr, st, sourceMode)) || (await db.getDelay(tr, st));
  const lastGood = existingGood ? existingGood.delay : 0;

  if (sourceMode === 'SIMULATED') {
    const simRecord = await db.getDelay(tr, st, 'SIMULATED');
    const raw = simRecord ? simRecord.delay : 0;
    const checked = validateDelay(raw, lastGood);
    const ts = simRecord?.ts || new Date().toISOString();
    return {
      train: tr,
      station: st,
      delay: checked.delay,
      source: 'SIMULATED',
      effectiveSource: 'SIMULATED',
      railFeedStatus: 'simulated',
      railFeedMessage: 'Using simulated delay sliders',
      retryLog: [],
      ts,
      note: checked.valid
        ? simRecord?.note || 'Simulated delay value'
        : checked.reason,
      validationWarning: checked.valid ? null : checked.reason,
    };
  }

  // LIVE mode: initial attempt + 2 retries (3 attempts total)
  const retryLog = [];
  const maxAttempts = 3;
  const hasLiveUrl = Boolean(process.env.LIVE_RAIL_API_URL);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const live = await fetchLiveRailDelayOnce(tr, st);
      const checked = validateDelay(live.delay, lastGood);
      await db.putDelay({
        train: tr,
        station: st,
        delay: checked.delay,
        source: 'LIVE',
        ts: live.ts,
        note: live.note,
      });
      retryLog.push(`Attempt ${attempt}/${maxAttempts}: OK (${checked.delay}m)`);
      return {
        train: tr,
        station: st,
        delay: checked.delay,
        source: 'LIVE',
        effectiveSource: 'LIVE',
        railFeedStatus: 'online',
        railFeedMessage: 'Live rail delay telemetry active',
        retryLog,
        ts: live.ts,
        note: live.note,
        validationWarning: checked.valid ? null : checked.reason,
      };
    } catch (err) {
      retryLog.push(`Attempt ${attempt}/${maxAttempts} failed: ${err.message}`);
      if (!hasLiveUrl) break;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
  }

  const offlineMsg = hasLiveUrl
    ? 'Live rail delay API unreachable after 2 retries — showing scheduled times + live Open-Meteo weather'
    : 'Live rail delay API not configured — showing scheduled times + live Open-Meteo weather';

  return {
    train: tr,
    station: st,
    delay: 0,
    source: 'LIVE',
    effectiveSource: 'LIVE',
    railFeedStatus: 'offline',
    railFeedMessage: offlineMsg,
    retryLog,
    ts: new Date().toISOString(),
    note: offlineMsg,
    validationWarning: null,
  };
}
