import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const CSV_PATH = path.resolve(__dirname, '../../data/timetable.csv');

export function parseTimetableCsv(csvPath = CSV_PATH) {
  if (!fs.existsSync(csvPath)) return [];
  const raw = fs.readFileSync(csvPath, 'utf8').trim();
  const lines = raw.split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());

  return lines
    .slice(1)
    .filter(Boolean)
    .map((line) => {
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
