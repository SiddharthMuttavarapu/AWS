export const STATIONS = {
  NDLS: {
    code: 'NDLS',
    name: 'New Delhi',
    lat: 28.6429,
    lon: 77.2191,
  },
  CNB: {
    code: 'CNB',
    name: 'Kanpur Central',
    lat: 26.4539,
    lon: 80.3514,
  },
  PRYJ: {
    code: 'PRYJ',
    name: 'Prayagraj Jn',
    lat: 25.4448,
    lon: 81.8253,
  },
  PNBE: {
    code: 'PNBE',
    name: 'Patna Jn',
    lat: 25.6031,
    lon: 85.1376,
  },
  LKO: {
    code: 'LKO',
    name: 'Lucknow Charbagh',
    lat: 26.8318,
    lon: 80.9191,
  },
  DDU: {
    code: 'DDU',
    name: 'Pt DD Upadhyaya Jn',
    lat: 25.2768,
    lon: 83.1194,
  },
  BSB: {
    code: 'BSB',
    name: 'Varanasi Jn',
    lat: 25.3274,
    lon: 82.9866,
  },
};

export function getStationMeta(code) {
  const upper = String(code || '').trim().toUpperCase();
  return STATIONS[upper] || null;
}
