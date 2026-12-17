import crypto from 'node:crypto';
import { db } from '../db/store.mjs';
import { STATIONS } from '../config/stations.mjs';
import { validateDelay } from '../services/dataAdapter.mjs';
import { getRoutesSummary } from '../services/timetableService.mjs';
import { checkSingleTrip, handler as runCheckerAll } from './checkerLambda.mjs';

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(payload),
  };
}

function parseBody(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function resolveTrainLeg(inputLeg, fallbackStation, isLeg1) {
  const train = String(inputLeg?.train || '').trim();
  const stopAtJunction = await db.findTimetableStop(train, fallbackStation);
  const allStops = await db.findTrainStops(train);

  const schedTime = isLeg1
    ? inputLeg?.schedArr || stopAtJunction?.arrival || stopAtJunction?.sched || ''
    : inputLeg?.schedDep || stopAtJunction?.departure || stopAtJunction?.sched || '';

  const from =
    inputLeg?.from ||
    (isLeg1 ? allStops[0]?.station || 'NDLS' : fallbackStation);
  const to =
    inputLeg?.to ||
    (isLeg1
      ? fallbackStation
      : allStops[allStops.length - 1]?.station || 'PRYJ');

  const trainName =
    inputLeg?.trainName ||
    stopAtJunction?.trainName ||
    allStops[0]?.trainName ||
    `Train ${train}`;

  return {
    train,
    trainName,
    from: String(from).toUpperCase(),
    to: String(to).toUpperCase(),
    ...(isLeg1 ? { schedArr: schedTime } : { schedDep: schedTime }),
  };
}

export async function handler(event) {
  const method = (event.httpMethod || event.requestContext?.http?.method || 'GET').toUpperCase();
  const rawPath = event.path || event.rawPath || '/';
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  try {

  // GET /health
  if (method === 'GET' && path === '/health') {
    return jsonResponse(200, { ok: true, service: 'fog-mode-api', ts: new Date().toISOString() });
  }

  // GET /timetable - seeded North India trains + stations for UI dropdowns
  if (method === 'GET' && path === '/timetable') {
    return jsonResponse(200, {
      stations: Object.values(STATIONS),
      trains: await getRoutesSummary(),
    });
  }

  // GET /trips - list all trips
  if (method === 'GET' && path === '/trips') {
    const trips = await db.listTrips();
    return jsonResponse(200, { trips });
  }

  // POST /trips - validate input, save trip, run initial evaluation
  if (method === 'POST' && path === '/trips') {
    const body = parseBody(event.body);
    if (!body) {
      return jsonResponse(400, { error: 'Invalid JSON request body' });
    }

    const junction = String(body.junction || '').trim().toUpperCase();
    const leg1Input = body.leg1 || body.legs?.leg1;
    const leg2Input = body.leg2 || body.legs?.leg2;
    const email = String(body.email || '').trim();
    const heavyLuggage = Boolean(body.heavyLuggage);
    const baseChangeMin = Number(body.baseChangeMin ?? body.changeMin ?? 10);

    if (!junction) {
      return jsonResponse(400, { error: 'junction station is required (e.g. CNB)' });
    }
    if (!leg1Input?.train || !leg2Input?.train) {
      return jsonResponse(400, { error: 'Both Leg 1 (Train A) and Leg 2 (Train B) are required' });
    }
    if (!email || !email.includes('@')) {
      return jsonResponse(400, { error: 'Valid email address is required for SNS alerts' });
    }
    if (!Number.isFinite(baseChangeMin) || baseChangeMin < 0 || baseChangeMin > 180) {
      return jsonResponse(400, { error: 'Platform change time must be between 0 and 180 minutes' });
    }

    const leg1 = await resolveTrainLeg(leg1Input, junction, true);
    const leg2 = await resolveTrainLeg(leg2Input, junction, false);

    if (!leg1.schedArr || !leg2.schedDep) {
      return jsonResponse(400, {
        error: `Could not resolve arrival/departure times at ${junction}. Please provide HH:MM times or select a seeded train stopping at ${junction}.`,
      });
    }

    // Add +10 mins if heavyLuggage toggle was passed via baseChangeMin separately
    const changeMin =
      body.changeMin !== undefined && body.baseChangeMin === undefined
        ? Number(body.changeMin)
        : baseChangeMin + (heavyLuggage ? 10 : 0);

    const now = new Date().toISOString();
    const tripId = `trip-${crypto.randomUUID().slice(0, 8)}`;
    const trip = {
      tripId,
      legs: { leg1, leg2 },
      junction,
      changeMin,
      heavyLuggage,
      email,
      sourceMode: body.sourceMode || 'SIMULATED',
      fogOverride: body.fogOverride || 'AUTO',
      lastState: null,
      lastChecked: now,
      lastEvaluation: null,
      createdAt: now,
      active: true,
    };

    await db.putTrip(trip);
    // Reset simulated delays to 0 for this fresh trip if not yet present
    if (!(await db.getDelay(leg1.train, junction, 'SIMULATED'))) {
      await db.putDelay({
        train: leg1.train,
        station: junction,
        delay: 0,
        source: 'SIMULATED',
        ts: now,
        note: 'Initial simulated baseline',
      });
    }
    if (!(await db.getDelay(leg2.train, junction, 'SIMULATED'))) {
      await db.putDelay({
        train: leg2.train,
        station: junction,
        delay: 0,
        source: 'SIMULATED',
        ts: now,
        note: 'Initial simulated baseline',
      });
    }

    const checkResult = await checkSingleTrip(trip, { bypassWeatherCache: false });
    return jsonResponse(201, {
      trip: checkResult.trip,
      evaluation: checkResult.evaluation,
      fogInfo: checkResult.fogInfo,
      backupTrains: checkResult.backupTrains,
      alertCreated: checkResult.alertCreated,
    });
  }

  // POST /trips/{id}/simulate - save simulated delay overrides & immediately run check
  const simMatch = path.match(/^\/trips\/([^/]+)\/simulate$/);
  if (method === 'POST' && simMatch) {
    const tripId = decodeURIComponent(simMatch[1]);
    const trip = await db.getTrip(tripId);
    if (!trip) {
      return jsonResponse(404, { error: `Trip ${tripId} not found` });
    }

    const body = parseBody(event.body);
    if (!body) {
      return jsonResponse(400, { error: 'Invalid JSON request body' });
    }

    const now = new Date().toISOString();
    const warnings = [];

    if (body.sourceMode && ['SIMULATED', 'RECORDED', 'LIVE'].includes(body.sourceMode)) {
      trip.sourceMode = body.sourceMode;
    }
    if (body.fogOverride && ['AUTO', 'DENSE_FOG', 'CLEAR'].includes(body.fogOverride)) {
      trip.fogOverride = body.fogOverride;
    }

    // Validate and store Train A simulated delay override (-10..1000 mins)
    if (body.delayA !== undefined) {
      const prevA = (await db.getDelay(trip.legs.leg1.train, trip.junction, 'SIMULATED'))?.delay ?? 0;
      const checkedA = validateDelay(body.delayA, prevA);
      if (!checkedA.valid) warnings.push(`Train A: ${checkedA.reason}`);
      await db.putDelay({
        train: trip.legs.leg1.train,
        station: trip.junction,
        delay: checkedA.delay,
        source: 'SIMULATED',
        ts: now,
        note: checkedA.valid
          ? `Simulated delay slider (${checkedA.delay}m)`
          : checkedA.reason,
      });
    }

    // Validate and store Train B simulated delay override (-10..1000 mins)
    if (body.delayB !== undefined) {
      const prevB = (await db.getDelay(trip.legs.leg2.train, trip.junction, 'SIMULATED'))?.delay ?? 0;
      const checkedB = validateDelay(body.delayB, prevB);
      if (!checkedB.valid) warnings.push(`Train B: ${checkedB.reason}`);
      await db.putDelay({
        train: trip.legs.leg2.train,
        station: trip.junction,
        delay: checkedB.delay,
        source: 'SIMULATED',
        ts: now,
        note: checkedB.valid
          ? `Simulated delay slider (${checkedB.delay}m)`
          : checkedB.reason,
      });
    }

    await db.putTrip(trip);
    const checkResult = await checkSingleTrip(trip, {
      bypassWeatherCache: Boolean(body.refreshWeather),
    });

    return jsonResponse(200, {
      trip: checkResult.trip,
      evaluation: checkResult.evaluation,
      fogInfo: checkResult.fogInfo,
      delayAInfo: checkResult.delayAInfo,
      delayBInfo: checkResult.delayBInfo,
      backupTrains: checkResult.backupTrains,
      stateChanged: checkResult.stateChanged,
      antiSpamSuppressed: checkResult.antiSpamSuppressed,
      alertCreated: checkResult.alertCreated,
      warnings,
    });
  }

  // GET /trips/{id} - return trip status, latest buffer, confidence, fog info, and backup trains
  const tripMatch = path.match(/^\/trips\/([^/]+)$/);
  if (method === 'GET' && tripMatch) {
    const tripId = decodeURIComponent(tripMatch[1]);
    const trip = await db.getTrip(tripId);
    if (!trip) {
      return jsonResponse(404, { error: `Trip ${tripId} not found` });
    }

    const refresh = event.queryStringParameters?.refresh === 'true';
    if (!trip.lastEvaluation || refresh) {
      const checkResult = await checkSingleTrip(trip, { bypassWeatherCache: refresh });
      return jsonResponse(200, {
        trip: checkResult.trip,
        evaluation: checkResult.evaluation,
        fogInfo: checkResult.fogInfo,
        delayAInfo: checkResult.delayAInfo,
        delayBInfo: checkResult.delayBInfo,
        backupTrains: checkResult.backupTrains,
      });
    }

    return jsonResponse(200, {
      trip,
      evaluation: trip.lastEvaluation,
      fogInfo: trip.lastEvaluation.fogInfo,
      delayAInfo: trip.lastEvaluation.delayAInfo,
      delayBInfo: trip.lastEvaluation.delayBInfo,
      backupTrains: trip.lastEvaluation.backupTrains || [],
    });
  }

  // GET /alerts - list sent alerts
  if (method === 'GET' && path === '/alerts') {
    const tripId = event.queryStringParameters?.tripId || null;
    const alerts = await db.listAlerts(tripId);
    return jsonResponse(200, { alerts });
  }

  // POST /checker/run - manually trigger EventBridge Checker Lambda cycle locally
  if (method === 'POST' && path === '/checker/run') {
    const summary = await runCheckerAll({ bypassWeatherCache: true });
    return jsonResponse(200, summary);
  }

  return jsonResponse(404, { error: `Route not found: ${method} ${path}` });
  } catch (err) {
    console.error('[apiLambda] Unhandled error:', err);
    return jsonResponse(500, { error: err?.message || 'Internal Server Error' });
  }
}
