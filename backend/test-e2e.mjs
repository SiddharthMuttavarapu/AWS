import assert from 'node:assert/strict';
import { db } from './src/db/localStore.mjs';
import { handler as apiHandler } from './src/lambdas/apiLambda.mjs';

function callApi(method, path, body = null, query = {}) {
  return apiHandler({
    httpMethod: method,
    path,
    queryStringParameters: query,
    body: body ? JSON.stringify(body) : '',
  }).then((res) => ({
    status: res.statusCode,
    data: res.body ? JSON.parse(res.body) : null,
  }));
}

db.reset();

// 1. POST /trips with Heavy Luggage (+10m)
const createRes = await callApi('POST', '/trips', {
  junction: 'CNB',
  leg1: { train: '12004' }, // Arr CNB 11:20
  leg2: { train: '12176' }, // Dep CNB 12:10 (50m gap)
  baseChangeMin: 10,
  heavyLuggage: true, // effective changeMin = 20m -> buffer = 30m (SAFE)
  email: 'hackathon@fogmode.test',
});
assert.equal(createRes.status, 201);
const tripId = createRes.data.trip.tripId;
assert.equal(createRes.data.trip.changeMin, 20);
assert.equal(createRes.data.evaluation.state, 'SAFE');
assert.equal(createRes.data.evaluation.bufferMin, 30);
console.log('1. POST /trips OK -> state:', createRes.data.evaluation.state, 'buffer:', createRes.data.evaluation.bufferMin);

// 2. GET /trips/:id
const getRes = await callApi('GET', `/trips/${tripId}`);
assert.equal(getRes.status, 200);
assert.ok(getRes.data.fogInfo.junction.station === 'CNB');
assert.equal(getRes.data.fogInfo.liveOpenMeteo[0].source, 'OPEN-METEO-LIVE');
console.log('2. GET /trips/:id OK -> Open-Meteo visibility:', getRes.data.fogInfo.liveOpenMeteo[0].visibilityMeters + 'm');

// 3. Switch to SIMULATED +25m delay -> buffer = 30 - 25 = 5m -> TIGHT (should create alert + 2 backup trains)
const tightRes = await callApi('POST', `/trips/${tripId}/simulate`, {
  sourceMode: 'SIMULATED',
  delayA: 25,
  delayB: 0,
  fogOverride: 'CLEAR',
});
assert.equal(tightRes.status, 200);
assert.equal(tightRes.data.evaluation.state, 'TIGHT');
assert.equal(tightRes.data.evaluation.bufferMin, 5);
assert.equal(tightRes.data.stateChanged, true);
assert.ok(tightRes.data.alertCreated);
assert.equal(tightRes.data.backupTrains.length, 2);
console.log('3. SAFE -> TIGHT OK -> alert:', tightRes.data.alertCreated.alertId, 'backups:', tightRes.data.backupTrains.map(b => b.train).join(', '));

// 4. Anti-spam check: stay in TIGHT (+26m -> buffer 4m) -> must NOT create alert
const antiSpamRes = await callApi('POST', `/trips/${tripId}/simulate`, {
  delayA: 26,
});
assert.equal(antiSpamRes.data.evaluation.state, 'TIGHT');
assert.equal(antiSpamRes.data.stateChanged, false);
assert.equal(antiSpamRes.data.antiSpamSuppressed, true);
assert.equal(antiSpamRes.data.alertCreated, null);
console.log('4. Anti-spam OK -> suppressed duplicate TIGHT alert');

// 5. Dense fog (+20m penalty) -> buffer = 4 - 20 = -16m -> MISSED
const missedRes = await callApi('POST', `/trips/${tripId}/simulate`, {
  fogOverride: 'DENSE_FOG',
});
assert.equal(missedRes.data.evaluation.state, 'MISSED');
assert.equal(missedRes.data.evaluation.fogPenaltyMin, 20);
assert.equal(missedRes.data.stateChanged, true);
assert.ok(missedRes.data.alertCreated);
console.log('5. TIGHT -> MISSED with Dense Fog (+20m) OK -> buffer:', missedRes.data.evaluation.bufferMin);

// 6. Out-of-range delay (1500m) -> rejected, keeps last good (26m)
const invalidRes = await callApi('POST', `/trips/${tripId}/simulate`, {
  delayA: 1500,
});
assert.equal(invalidRes.data.evaluation.delayA, 26);
assert.ok(invalidRes.data.warnings.length > 0);
console.log('6. Delay validation (-10..1000) OK -> warning:', invalidRes.data.warnings[0]);

// 7. LIVE mode (no LIVE_RAIL_API_URL) -> keeps 0m scheduled delays, railFeedStatus: offline, Low confidence, live Open-Meteo
const liveRes = await callApi('POST', `/trips/${tripId}/simulate`, {
  sourceMode: 'LIVE',
});
assert.equal(liveRes.data.evaluation.railFeedStatus, 'offline');
assert.ok(liveRes.data.evaluation.railFeedMessage.includes('Live rail delay API not configured'));
assert.equal(liveRes.data.evaluation.delayA, 0);
assert.equal(liveRes.data.evaluation.confidence, 'Low');
assert.equal(liveRes.data.fogInfo.liveOpenMeteo[0].source, 'OPEN-METEO-LIVE');
console.log('7. LIVE mode offline rail feed + scheduled 0m + live Open-Meteo OK');

// 8. GET /alerts
const alertsRes = await callApi('GET', '/alerts', null, { tripId });
assert.equal(alertsRes.status, 200);
assert.equal(alertsRes.data.alerts.length, 3); // SAFE->TIGHT, TIGHT->MISSED, MISSED->SAFE
console.log('8. GET /alerts OK -> count:', alertsRes.data.alerts.length);

// Reset clean demo db for user
db.reset();
console.log('All E2E tests passed and demo DB reset.');
