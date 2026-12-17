import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const CSV_PATH = path.join(DATA_DIR, 'timetable.csv');

function parseTimetableCsv() {
  if (!fs.existsSync(CSV_PATH)) return [];
  const raw = fs.readFileSync(CSV_PATH, 'utf8').trim();
  const lines = raw.split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());

  return lines.slice(1).filter(Boolean).map((line) => {
    const cols = line.split(',');
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = (cols[idx] ?? '').trim();
    });
    const sched = row.departure || row.arrival || '';
    return {
      train: row.train,
      trainName: row.trainName,
      station: row.station,
      stationName: row.stationName,
      arrival: row.arrival || null,
      departure: row.departure || null,
      sched,
      route: row.route,
      seq: Number(row.seq || 0),
    };
  });
}

function createDefaultDb() {
  const now = new Date().toISOString();
  const timetable = parseTimetableCsv();

  // Seed one ready-to-demo North India winter trip:
  // Leg 1: 12004 Lucknow Swarna Shatabdi arriving CNB at 11:20
  // Leg 2: 12176 Chambal Express departing CNB at 12:10 -> PRYJ (50 min scheduled layover)
  const demoTrip = {
    tripId: 'trip-ndls-cnb-pryj-01',
    legs: {
      leg1: {
        train: '12004',
        trainName: 'Lucknow Swarna Shatabdi',
        from: 'NDLS',
        to: 'CNB',
        schedArr: '11:20',
      },
      leg2: {
        train: '12176',
        trainName: 'Chambal Express',
        from: 'CNB',
        to: 'PRYJ',
        schedDep: '12:10',
      },
    },
    junction: 'CNB',
    changeMin: 10,
    heavyLuggage: false,
    email: 'traveler@fogmode.demo',
    sourceMode: 'SIMULATED',
    fogOverride: 'AUTO', // AUTO | DENSE_FOG | CLEAR
    lastState: 'SAFE',
    lastChecked: now,
    lastEvaluation: null,
    createdAt: now,
    active: true,
  };

  // Seed Delays table structured identically to DynamoDB (PK: train, SK: station)
  const delays = [
    {
      train: '12004',
      station: 'CNB',
      delay: 0,
      source: 'SIMULATED',
      ts: now,
      note: 'Initial simulated baseline',
    },
    {
      train: '12176',
      station: 'CNB',
      delay: 0,
      source: 'SIMULATED',
      ts: now,
      note: 'Initial simulated baseline',
    },
  ];

  return {
    Trips: [demoTrip],
    Timetable: timetable,
    Delays: delays,
    Alerts: [],
  };
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createDefaultDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  // Always ensure Timetable is synced with CSV if empty
  if (!Array.isArray(parsed.Timetable) || parsed.Timetable.length === 0) {
    parsed.Timetable = parseTimetableCsv();
    fs.writeFileSync(DB_PATH, JSON.stringify(parsed, null, 2), 'utf8');
  }
  return parsed;
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

export const db = {
  reset() {
    const fresh = createDefaultDb();
    writeDb(fresh);
    return fresh;
  },

  // --- Trips table ---
  listTrips() {
    const data = ensureDb();
    return data.Trips;
  },

  getTrip(tripId) {
    const data = ensureDb();
    return data.Trips.find((t) => t.tripId === tripId) || null;
  },

  putTrip(trip) {
    const data = ensureDb();
    const idx = data.Trips.findIndex((t) => t.tripId === trip.tripId);
    if (idx >= 0) {
      data.Trips[idx] = trip;
    } else {
      data.Trips.unshift(trip);
    }
    writeDb(data);
    return trip;
  },

  // --- Timetable table ---
  listTimetable() {
    const data = ensureDb();
    return data.Timetable;
  },

  findTimetableStop(train, station) {
    const data = ensureDb();
    return (
      data.Timetable.find(
        (r) => r.train === String(train) && r.station === String(station).toUpperCase()
      ) || null
    );
  },

  findTrainStops(train) {
    const data = ensureDb();
    return data.Timetable
      .filter((r) => r.train === String(train))
      .sort((a, b) => a.seq - b.seq);
  },

  // --- Delays table (PK: train, SK: station) ---
  getDelay(train, station, source = null) {
    const data = ensureDb();
    const matches = data.Delays.filter(
      (d) => d.train === String(train) && d.station === String(station).toUpperCase()
    );
    if (source) {
      return matches.find((m) => m.source === source) || null;
    }
    return matches[0] || null;
  },

  putDelay({ train, station, delay, source, ts, note }) {
    const data = ensureDb();
    const st = String(station).toUpperCase();
    const tr = String(train);
    const idx = data.Delays.findIndex(
      (d) => d.train === tr && d.station === st && d.source === source
    );
    const record = {
      train: tr,
      station: st,
      delay: Number(delay),
      source,
      ts: ts || new Date().toISOString(),
      note: note || '',
    };
    if (idx >= 0) {
      data.Delays[idx] = record;
    } else {
      data.Delays.push(record);
    }
    writeDb(data);
    return record;
  },

  // --- Alerts table ---
  listAlerts(tripId = null) {
    const data = ensureDb();
    const sorted = [...data.Alerts].sort(
      (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime()
    );
    return tripId ? sorted.filter((a) => a.tripId === tripId) : sorted;
  },

  putAlert(alert) {
    const data = ensureDb();
    data.Alerts.unshift(alert);
    writeDb(data);
    return alert;
  },
};
