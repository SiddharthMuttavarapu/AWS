import { db } from '../db/store.mjs';

// Saved North Indian winter fog delay scenario (Dec/Jan dense fog replay)
const RECORDED_FOG_SCENARIO = {
  '12004': { delay: 42, note: 'Recorded Jan fog replay: 42m late into CNB due to Ghaziabad-Aligarh visibility <120m' },
  '12302': { delay: 55, note: 'Recorded Jan fog replay: 55m late into CNB' },
  '12310': { delay: 48, note: 'Recorded Jan fog replay: 48m late into CNB' },
  '22436': { delay: 28, note: 'Recorded Jan fog replay: 28m late (Kavach-assisted speed restriction)' },
  '12418': { delay: 65, note: 'Recorded Jan fog replay: 65m late in dense Yamuna-Ganga fog belt' },
  '12560': { delay: 50, note: 'Recorded Jan fog replay: 50m late into CNB' },
  '12394': { delay: 75, note: 'Recorded Jan fog replay: 75m late into CNB' },
  '12304': { delay: 80, note: 'Recorded Jan fog replay: 80m late into CNB' },
  '12368': { delay: 45, note: 'Recorded Jan fog replay: 45m late into CNB' },
  '20802': { delay: 90, note: 'Recorded Jan fog replay: 90m late into CNB' },
  '12176': { delay: 8, note: 'Recorded Jan fog replay: 8m late departing CNB' },
  '12428': { delay: 12, note: 'Recorded Jan fog replay: 12m late departing CNB' },
  '14164': { delay: 15, note: 'Recorded Jan fog replay: 15m late departing CNB' },
  '12488': { delay: 20, note: 'Recorded Jan fog replay: 20m late departing CNB' },
};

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
    // No external Indian Railways API key configured: simulate network/upstream timeout cleanly
    throw new Error('LIVE_RAIL_API_URL not configured (no public keyless Indian Railways delay feed)');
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

function getRecordedDelay(train, station) {
  const scenario = RECORDED_FOG_SCENARIO[String(train)];
  if (scenario) {
    return {
      delay: scenario.delay,
      ts: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
      note: scenario.note,
    };
  }
  // Deterministic fallback for custom train numbers
  const hash = String(train)
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return {
    delay: 15 + (hash % 45),
    ts: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
    note: `Recorded winter fog scenario for ${train} at ${station}`,
  };
}

/**
 * Fetch delay via Data Adapter:
 * - SIMULATED: read override/scenario from Delays table
 * - RECORDED: replay saved winter fog scenario
 * - LIVE: attempt API call with 2 retries; if both fail, fallback to RECORDED + flag low confidence
 */
export async function fetchTrainDelay({ train, station, sourceMode = 'SIMULATED' }) {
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
      fallbackFromLive: false,
      retryLog: [],
      ts,
      note: checked.valid
        ? simRecord?.note || 'Simulated delay value'
        : checked.reason,
      validationWarning: checked.valid ? null : checked.reason,
    };
  }

  if (sourceMode === 'RECORDED') {
    const rec = getRecordedDelay(tr, st);
    const checked = validateDelay(rec.delay, lastGood);
    await db.putDelay({
      train: tr,
      station: st,
      delay: checked.delay,
      source: 'RECORDED',
      ts: rec.ts,
      note: rec.note,
    });
    return {
      train: tr,
      station: st,
      delay: checked.delay,
      source: 'RECORDED',
      effectiveSource: 'RECORDED',
      fallbackFromLive: false,
      retryLog: [],
      ts: rec.ts,
      note: rec.note,
      validationWarning: checked.valid ? null : checked.reason,
    };
  }

  // LIVE mode: initial attempt + 2 retries (3 attempts total)
  const retryLog = [];
  const maxAttempts = 3;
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
        fallbackFromLive: false,
        retryLog,
        ts: live.ts,
        note: live.note,
        validationWarning: checked.valid ? null : checked.reason,
      };
    } catch (err) {
      retryLog.push(`Attempt ${attempt}/${maxAttempts} failed: ${err.message}`);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
  }

  // Fallback to RECORDED + flag low confidence
  const fallback = getRecordedDelay(tr, st);
  const checked = validateDelay(fallback.delay, lastGood);
  await db.putDelay({
    train: tr,
    station: st,
    delay: checked.delay,
    source: 'RECORDED',
    ts: fallback.ts,
    note: `LIVE fallback -> ${fallback.note}`,
  });

  return {
    train: tr,
    station: st,
    delay: checked.delay,
    source: 'LIVE',
    effectiveSource: 'RECORDED (Fallback)',
    fallbackFromLive: true,
    retryLog,
    ts: fallback.ts,
    note: `Live API failed after 2 retries; fell back to RECORDED (${checked.delay}m)`,
    validationWarning: checked.valid ? null : checked.reason,
  };
}
