import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTimetableCsv } from './timetableCsv.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function createDefaultDb() {
  const now = new Date().toISOString();
  const timetable = parseTimetableCsv();

  const seededTrips = [
    {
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
      email: 'msiddhuone@gmail.com',
      sourceMode: 'LIVE',
      fogOverride: 'AUTO',
      lastState: 'SAFE',
      lastChecked: now,
      lastEvaluation: null,
      createdAt: now,
      active: true,
    },
    {
      tripId: 'trip-ndls-cnb-pnbe-02',
      legs: {
        leg1: {
          train: '12310',
          trainName: 'Tejas Rajdhani Express',
          from: 'NDLS',
          to: 'CNB',
          schedArr: '21:52',
        },
        leg2: {
          train: '12394',
          trainName: 'Sampoorna Kranti Express',
          from: 'CNB',
          to: 'PNBE',
          schedDep: '22:27',
        },
      },
      junction: 'CNB',
      changeMin: 10,
      heavyLuggage: false,
      email: 'msiddhuone@gmail.com',
      sourceMode: 'LIVE',
      fogOverride: 'AUTO',
      lastState: 'SAFE',
      lastChecked: now,
      lastEvaluation: null,
      createdAt: now,
      active: true,
    },
    {
      tripId: 'trip-ndls-cnb-pryj-03',
      legs: {
        leg1: {
          train: '12418',
          trainName: 'Prayagraj Express',
          from: 'NDLS',
          to: 'CNB',
          schedArr: '04:15',
        },
        leg2: {
          train: '12428',
          trainName: 'Anand Vihar Rewa Express',
          from: 'CNB',
          to: 'PRYJ',
          schedDep: '05:00',
        },
      },
      junction: 'CNB',
      changeMin: 10,
      heavyLuggage: false,
      email: 'msiddhuone@gmail.com',
      sourceMode: 'LIVE',
      fogOverride: 'AUTO',
      lastState: 'SAFE',
      lastChecked: now,
      lastEvaluation: null,
      createdAt: now,
      active: true,
    },
  ];

  const delays = [
    { train: '12004', station: 'CNB', delay: 0, source: 'SIMULATED', ts: now, note: 'Initial simulated baseline' },
    { train: '12176', station: 'CNB', delay: 0, source: 'SIMULATED', ts: now, note: 'Initial simulated baseline' },
    { train: '12310', station: 'CNB', delay: 0, source: 'SIMULATED', ts: now, note: 'Initial simulated baseline' },
    { train: '12394', station: 'CNB', delay: 0, source: 'SIMULATED', ts: now, note: 'Initial simulated baseline' },
    { train: '12418', station: 'CNB', delay: 0, source: 'SIMULATED', ts: now, note: 'Initial simulated baseline' },
    { train: '12428', station: 'CNB', delay: 0, source: 'SIMULATED', ts: now, note: 'Initial simulated baseline' },
  ];

  return {
    Trips: seededTrips,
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
  if (!Array.isArray(parsed.Timetable) || parsed.Timetable.length === 0) {
    parsed.Timetable = parseTimetableCsv();
    fs.writeFileSync(DB_PATH, JSON.stringify(parsed, null, 2), 'utf8');
  }
  return parsed;
}

function writeDb(dbData) {
  fs.writeFileSync(DB_PATH, JSON.stringify(dbData, null, 2), 'utf8');
}

export const localStore = {
  reset() {
    const fresh = createDefaultDb();
    writeDb(fresh);
    return fresh;
  },

  async listTrips() {
    const data = ensureDb();
    return data.Trips;
  },

  async getTrip(tripId) {
    const data = ensureDb();
    return data.Trips.find((t) => t.tripId === tripId) || null;
  },

  async putTrip(trip) {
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

  async listTimetable() {
    const data = ensureDb();
    return data.Timetable;
  },

  async findTimetableStop(train, station) {
    const data = ensureDb();
    return (
      data.Timetable.find(
        (r) => r.train === String(train) && r.station === String(station).toUpperCase()
      ) || null
    );
  },

  async findTrainStops(train) {
    const data = ensureDb();
    return data.Timetable
      .filter((r) => r.train === String(train))
      .sort((a, b) => a.seq - b.seq);
  },

  async getDelay(train, station, source = null) {
    const data = ensureDb();
    const matches = data.Delays.filter(
      (d) => d.train === String(train) && d.station === String(station).toUpperCase()
    );
    if (source) {
      return matches.find((m) => m.source === source) || null;
    }
    return matches[0] || null;
  },

  async putDelay({ train, station, delay, source, ts, note }) {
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

  async listAlerts(tripId = null) {
    const data = ensureDb();
    const sorted = [...data.Alerts].sort(
      (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime()
    );
    return tripId ? sorted.filter((a) => a.tripId === tripId) : sorted;
  },

  async putAlert(alert) {
    const data = ensureDb();
    data.Alerts.unshift(alert);
    writeDb(data);
    return alert;
  },
};

export const db = localStore;
