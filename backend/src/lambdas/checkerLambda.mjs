import crypto from 'node:crypto';
import { db } from '../db/store.mjs';
import { fetchTrainDelay } from '../services/dataAdapter.mjs';
import { lookupFogConditions } from '../services/fogLookup.mjs';
import { evaluateRisk } from '../services/riskEngine.mjs';
import { findBackupTrains } from '../services/timetableService.mjs';
import { publishSnsAlert } from '../services/notifier.mjs';

export async function checkSingleTrip(trip, options = {}) {
  const sourceMode = trip.sourceMode || 'LIVE';
  const bypassWeatherCache = Boolean(options.bypassWeatherCache);

  // 1. Fetch delays for Leg 1 (Train A) and Leg 2 (Train B) via Data Adapter
  const [delayAInfo, delayBInfo, fogInfo] = await Promise.all([
    fetchTrainDelay({
      train: trip.legs.leg1.train,
      station: trip.junction,
      sourceMode,
    }),
    fetchTrainDelay({
      train: trip.legs.leg2.train,
      station: trip.junction,
      sourceMode,
    }),
    lookupFogConditions({
      junction: trip.junction,
      upcomingStation: trip.legs.leg2.to,
      sourceMode,
      fogOverride: trip.fogOverride || 'AUTO',
      bypassCache: bypassWeatherCache,
    }),
  ]);

  // 2. Run Risk Engine
  const evaluation = evaluateRisk({
    trip,
    delayAInfo,
    delayBInfo,
    fogInfo,
  });

  // 3. Look up next 2 connecting trains (shown on standby when SAFE, or as backups when TIGHT/MISSED)
  const backupTrains = await findBackupTrains({
    junction: trip.junction,
    destination: trip.legs.leg2.to,
    excludeTrain: trip.legs.leg2.train,
    earliestReadyMin: evaluation.effectiveArrMin + Number(trip.changeMin || 0),
    limit: 2,
  });

  const now = new Date().toISOString();
  const previousState = trip.lastState ?? null;
  const stateChanged =
    previousState === null
      ? evaluation.state !== 'SAFE'
      : evaluation.state !== previousState;

  let alertCreated = null;
  let snsResult = null;

  // 4. Anti-spam state comparison
  if (stateChanged) {
    const alertId = `alt-${crypto.randomUUID().slice(0, 8)}`;
    alertCreated = {
      alertId,
      tripId: trip.tripId,
      previousState: previousState || 'INIT',
      state: evaluation.state,
      reason: evaluation.reason,
      confidence: evaluation.confidence,
      sourceTag: evaluation.sourceTag,
      nextService:
        evaluation.state === 'MISSED' || evaluation.state === 'TIGHT'
          ? backupTrains
          : [],
      email: trip.email,
      ts: now,
    };

    snsResult = await publishSnsAlert({ trip, alert: alertCreated });
    alertCreated.sns = snsResult;
    await db.putAlert(alertCreated);
  }

  // 5. Persist updated trip snapshot
  const updatedTrip = {
    ...trip,
    lastState: evaluation.state,
    lastChecked: now,
    lastEvaluation: {
      ...evaluation,
      delayAInfo,
      delayBInfo,
      fogInfo,
      backupTrains,
    },
  };
  await db.putTrip(updatedTrip);

  return {
    trip: updatedTrip,
    evaluation,
    fogInfo,
    delayAInfo,
    delayBInfo,
    backupTrains,
    stateChanged,
    alertCreated,
    antiSpamSuppressed: !stateChanged,
  };
}

/**
 * AWS EventBridge Scheduler Lambda entrypoint (runs every 5 mins in production).
 */
export async function handler(event = {}) {
  const trips = (await db.listTrips()).filter((t) => t.active !== false);
  const results = [];

  for (const trip of trips) {
    try {
      const res = await checkSingleTrip(trip, {
        bypassWeatherCache: Boolean(event.bypassWeatherCache),
      });
      results.push({
        tripId: trip.tripId,
        state: res.evaluation.state,
        bufferMin: res.evaluation.bufferMin,
        stateChanged: res.stateChanged,
        alertId: res.alertCreated?.alertId || null,
      });
    } catch (err) {
      results.push({
        tripId: trip.tripId,
        error: err.message,
      });
    }
  }

  return {
    statusCode: 200,
    checkedCount: results.length,
    checkedAt: new Date().toISOString(),
    results,
  };
}
