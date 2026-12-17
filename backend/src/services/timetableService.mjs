import { db } from '../db/store.mjs';
import { parseTimeToMinutes } from './riskEngine.mjs';

/**
 * Find the next `limit` (default 2) connecting trains in Timetable departing from `junction`
 * after Train A's effective arrival + platform change time, going toward `destination`
 * (or any onward train from `junction` if destination isn't matched directly).
 */
export async function findBackupTrains({
  junction,
  destination,
  excludeTrain,
  earliestReadyMin,
  limit = 2,
}) {
  const jCode = String(junction || '').toUpperCase();
  const dCode = String(destination || '').toUpperCase();
  const allRows = await db.listTimetable();

  // Group by train
  const byTrain = new Map();
  for (const row of allRows) {
    if (!byTrain.has(row.train)) byTrain.set(row.train, []);
    byTrain.get(row.train).push(row);
  }

  const candidates = [];
  const normalizedReady = ((Math.round(earliestReadyMin) % 1440) + 1440) % 1440;

  for (const [train, stops] of byTrain.entries()) {
    if (train === String(excludeTrain)) continue;
    stops.sort((a, b) => a.seq - b.seq);

    const jStop = stops.find((s) => s.station === jCode && s.departure);
    if (!jStop) continue;

    const depMin = parseTimeToMinutes(jStop.departure);
    if (depMin === null) continue;

    // Does this train continue onward to the destination?
    const dStop = dCode
      ? stops.find((s) => s.station === dCode && s.seq > jStop.seq)
      : null;

    // Prioritize trains reaching exact destination, otherwise onward trains from junction
    const onwardStops = stops.filter((s) => s.seq > jStop.seq);
    if (onwardStops.length === 0) continue;

    // Minutes to wait from earliestReadyMin (wrap around midnight 0..1439)
    let waitMin = depMin - normalizedReady;
    if (waitMin < 0) waitMin += 1440;

    candidates.push({
      train,
      trainName: jStop.trainName,
      from: jCode,
      to: dStop ? dStop.station : onwardStops[onwardStops.length - 1].station,
      toName: dStop ? dStop.stationName : onwardStops[onwardStops.length - 1].stationName,
      departure: jStop.departure,
      arrivalAtDest: dStop ? dStop.arrival || dStop.sched : onwardStops[onwardStops.length - 1].arrival,
      matchesDestination: Boolean(dStop),
      waitMin,
      route: jStop.route,
    });
  }

  // Sort: exact destination matches first, then shortest wait time
  candidates.sort((a, b) => {
    if (a.matchesDestination !== b.matchesDestination) {
      return a.matchesDestination ? -1 : 1;
    }
    return a.waitMin - b.waitMin;
  });

  return candidates.slice(0, limit);
}

export async function getRoutesSummary() {
  const rows = await db.listTimetable();
  const trainsMap = new Map();
  for (const r of rows) {
    if (!trainsMap.has(r.train)) {
      trainsMap.set(r.train, {
        train: r.train,
        trainName: r.trainName,
        route: r.route,
        stops: [],
      });
    }
    trainsMap.get(r.train).stops.push({
      station: r.station,
      stationName: r.stationName,
      arrival: r.arrival,
      departure: r.departure,
      sched: r.sched,
      seq: r.seq,
    });
  }
  for (const t of trainsMap.values()) {
    t.stops.sort((a, b) => a.seq - b.seq);
  }
  return Array.from(trainsMap.values());
}
