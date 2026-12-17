import { getStationMeta } from '../config/stations.mjs';

// Short in-memory cache (60s) so slider drags feel instant while still calling real Open-Meteo
const weatherCache = new Map();
const CACHE_TTL_MS = 60 * 1000;

const WMO_DESCRIPTIONS = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  80: 'Rain showers',
};

export function describeWeatherCode(code) {
  return WMO_DESCRIPTIONS[code] || `WMO Code ${code}`;
}

export function isDenseFog(weatherCode, visibilityMeters) {
  const codeFog = weatherCode === 45 || weatherCode === 48;
  const visFog = typeof visibilityMeters === 'number' && visibilityMeters < 200;
  return codeFog || visFog;
}

async function fetchOpenMeteoStation(stationCode, bypassCache = false) {
  const meta = getStationMeta(stationCode);
  if (!meta) {
    return {
      station: stationCode,
      stationName: stationCode,
      weatherCode: 0,
      weatherLabel: 'Unknown station coords',
      visibilityMeters: 5000,
      temperatureC: null,
      denseFog: false,
      source: 'UNAVAILABLE',
      fetchedAt: new Date().toISOString(),
    };
  }

  const cached = weatherCache.get(meta.code);
  if (!bypassCache && cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${meta.lat}&longitude=${meta.lon}` +
    `&current=weather_code,visibility,temperature_2m`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const json = await res.json();
    const cur = json.current || {};
    const weatherCode = Number(cur.weather_code ?? 0);
    const visibilityMeters =
      typeof cur.visibility === 'number' ? Math.round(cur.visibility) : 5000;
    const temperatureC =
      typeof cur.temperature_2m === 'number' ? cur.temperature_2m : null;

    const result = {
      station: meta.code,
      stationName: meta.name,
      weatherCode,
      weatherLabel: describeWeatherCode(weatherCode),
      visibilityMeters,
      temperatureC,
      denseFog: isDenseFog(weatherCode, visibilityMeters),
      source: 'OPEN-METEO-LIVE',
      fetchedAt: new Date().toISOString(),
    };
    weatherCache.set(meta.code, { cachedAt: Date.now(), data: result });
    return result;
  } catch (err) {
    return {
      station: meta.code,
      stationName: meta.name,
      weatherCode: 0,
      weatherLabel: `Open-Meteo error (${err.message})`,
      visibilityMeters: 5000,
      temperatureC: null,
      denseFog: false,
      source: 'OPEN-METEO-FALLBACK',
      fetchedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Look up live Open-Meteo fog conditions for junction + upcoming station.
 * Supports:
 * - sourceMode === 'RECORDED': overlays recorded winter dense fog scenario
 * - fogOverride === 'DENSE_FOG' | 'CLEAR' in SIMULATED mode so demo can toggle dense fog on demand
 */
export async function lookupFogConditions({
  junction,
  upcomingStation,
  sourceMode = 'SIMULATED',
  fogOverride = 'AUTO',
  bypassCache = false,
}) {
  const stationsToCheck = [junction, upcomingStation]
    .filter(Boolean)
    .map((s) => String(s).toUpperCase())
    .filter((v, idx, arr) => arr.indexOf(v) === idx);

  const liveStations = await Promise.all(
    stationsToCheck.map((st) => fetchOpenMeteoStation(st, bypassCache))
  );

  // Clone primary junction reading for effective weather after any demo/recorded override
  let effectiveStations = liveStations.map((s) => ({ ...s }));
  let overrideApplied = null;

  if (sourceMode === 'RECORDED') {
    effectiveStations = effectiveStations.map((s, idx) => ({
      ...s,
      weatherCode: idx === 0 ? 45 : 48,
      weatherLabel: idx === 0 ? 'Fog (Recorded Winter Replay)' : 'Depositing rime fog (Recorded Replay)',
      visibilityMeters: idx === 0 ? 140 : 180,
      temperatureC: 6.2,
      denseFog: true,
      source: 'RECORDED-FOG-SCENARIO',
    }));
    overrideApplied = 'RECORDED_WINTER_FOG';
  } else if (sourceMode === 'SIMULATED' && fogOverride === 'DENSE_FOG') {
    effectiveStations = effectiveStations.map((s, idx) => ({
      ...s,
      weatherCode: idx === 0 ? 45 : 48,
      weatherLabel: 'Fog (Demo Simulated Dense Fog)',
      visibilityMeters: 120,
      denseFog: true,
      source: 'SIMULATED-FOG-OVERRIDE',
    }));
    overrideApplied = 'SIMULATED_DENSE_FOG';
  } else if (sourceMode === 'SIMULATED' && fogOverride === 'CLEAR') {
    effectiveStations = effectiveStations.map((s) => ({
      ...s,
      weatherCode: 0,
      weatherLabel: 'Clear sky (Demo Override)',
      visibilityMeters: 10000,
      denseFog: false,
      source: 'SIMULATED-CLEAR-OVERRIDE',
    }));
    overrideApplied = 'SIMULATED_CLEAR';
  }

  const primary = effectiveStations[0] || null;
  const anyDenseFog = effectiveStations.some((s) => s.denseFog);
  const fogStations = effectiveStations.filter((s) => s.denseFog).map((s) => s.station);

  return {
    junction: primary,
    stations: effectiveStations,
    liveOpenMeteo: liveStations,
    anyDenseFog,
    fogStations,
    fogPenaltyMin: anyDenseFog ? 20 : 0,
    overrideApplied,
  };
}
