const CACHE_KEY = 'fogmode_cache_v2';
const PREFS_KEY = 'fogmode_alert_prefs_v1';
const TIP_KEY = 'fogmode_tip_dismissed_v1';

export const DEFAULT_ALERT_PREFS = {
  alertOnTight: true,
  alertOnlyMissed: false,
  includeBackups: true,
  snoozeUntil: null,
};

export function loadAppCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAppCache(partial) {
  try {
    const existing = loadAppCache() || {};
    const next = {
      ...existing,
      ...partial,
      cachedAt: new Date().toISOString(),
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function loadAlertPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_ALERT_PREFS, ...JSON.parse(raw) } : DEFAULT_ALERT_PREFS;
  } catch {
    return DEFAULT_ALERT_PREFS;
  }
}

export function saveAlertPrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function loadTipDismissed() {
  try {
    return localStorage.getItem(TIP_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveTipDismissed(val) {
  try {
    localStorage.setItem(TIP_KEY, val ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function formatRelativeMinutes(isoTs) {
  if (!isoTs) return 'Updated just now';
  const diffMs = Math.max(0, Date.now() - new Date(isoTs).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Updated <1m ago';
  if (mins < 60) return `Updated ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `Updated ${hrs}h ago`;
}

/**
 * Format buffer minutes cleanly:
 * - < 60 mins: { main: '+40', unit: 'min' }
 * - >= 60 mins: { main: '+10h 55m', unit: '' }
 */
export function formatBufferDisplay(minutes) {
  const num = Number(minutes || 0);
  const abs = Math.abs(Math.round(num));
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  if (abs >= 60) {
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return {
      main: m > 0 ? `${sign}${h}h ${m}m` : `${sign}${h}h`,
      unit: '',
    };
  }
  return {
    main: `${sign}${abs}`,
    unit: 'min',
  };
}

export function formatDurationShort(minutes) {
  const abs = Math.abs(Math.round(Number(minutes || 0)));
  if (abs >= 60) {
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${abs}m`;
}

export function parseHHMMToMin(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const [hStr, mStr] = hhmm.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function computeLayoverMinutes(arrHHMM, depHHMM) {
  const arrMin = parseHHMMToMin(arrHHMM);
  let depMin = parseHHMMToMin(depHHMM);
  if (arrMin === null || depMin === null) return null;
  if (arrMin - depMin > 360) depMin += 1440;
  return depMin - arrMin;
}

const PLATFORM_MAP = {
  '12004': 'PF 1',
  '12302': 'PF 4',
  '12310': 'PF 5',
  '22436': 'PF 1',
  '12418': 'PF 6',
  '12560': 'PF 7',
  '12394': 'PF 8',
  '12304': 'PF 3',
  '12368': 'PF 5',
  '20802': 'PF 9',
  '12452': 'PF 2',
  '12428': 'PF 6',
  '14164': 'PF 7',
  '12176': 'PF 3',
  '12582': 'PF 4',
  '22416': 'PF 1',
  '12306': 'PF 4',
  '12488': 'PF 8',
};

export function getPlatformLabel(trainNo) {
  return PLATFORM_MAP[String(trainNo)] || 'PF 2';
}
