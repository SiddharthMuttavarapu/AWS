const API_BASE = import.meta.env.VITE_API_BASE || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getTimetable: () => request('/timetable'),
  listTrips: () => request('/trips'),
  getTrip: (tripId, refresh = false) =>
    request(`/trips/${encodeURIComponent(tripId)}${refresh ? '?refresh=true' : ''}`),
  createTrip: (payload) =>
    request('/trips', { method: 'POST', body: JSON.stringify(payload) }),
  simulateTrip: (tripId, payload) =>
    request(`/trips/${encodeURIComponent(tripId)}/simulate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listAlerts: (tripId = null) =>
    request(`/alerts${tripId ? `?tripId=${encodeURIComponent(tripId)}` : ''}`),
  runCheckerNow: () => request('/checker/run', { method: 'POST' }),
};
