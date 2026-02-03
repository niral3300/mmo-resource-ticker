const API = '/api';

export function getToken() {
  return typeof localStorage !== 'undefined' ? localStorage.getItem('steppe_token') : null;
}

function headers() {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function getMe() {
  const res = await fetch(`${API}/auth/me`, { headers: headers() });
  if (!res.ok) return null;
  return res.json();
}

export async function login(username, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Login failed');
  return data;
}

export async function register(username, password) {
  const res = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Register failed');
  return data;
}

export async function getVillages() {
  const res = await fetch(`${API}/villages`, { headers: headers() });
  if (!res.ok) throw new Error('Failed to load villages');
  return res.json();
}

export async function build(villageId, type) {
  const res = await fetch(`${API}/villages/${villageId}/build`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ type }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Build failed');
  return data;
}

export async function train(villageId, type, count) {
  const res = await fetch(`${API}/villages/${villageId}/train`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ type, count }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Train failed');
  return data;
}

export async function getMap(x, y, w = 7, h = 7) {
  const res = await fetch(`${API}/map?x=${x}&y=${y}&w=${w}&h=${h}`, { headers: headers() });
  if (!res.ok) throw new Error('Failed to load map');
  return res.json();
}

export async function getConfig() {
  const res = await fetch(`${API}/config`);
  if (!res.ok) throw new Error('Failed to load config');
  return res.json();
}

export async function attack(villageId, x, y, troops) {
  const res = await fetch(`${API}/villages/${villageId}/attack`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ x, y, troops }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Attack failed');
  return data;
}

export async function getMovements(villageId) {
  const res = await fetch(`${API}/villages/${villageId}/movements`, { headers: headers() });
  if (!res.ok) throw new Error('Failed to load movements');
  return res.json();
}


export async function getReports() {
  const res = await fetch(`${API}/reports`, { headers: headers() });
  if (!res.ok) throw new Error('Failed to load reports');
  return res.json();
}

// Alliance API
export async function createAlliance(name, tag) {
  const res = await fetch(`${API}/alliances`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ name, tag }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to create alliance');
  return data;
}

export async function joinAlliance(id) {
  const res = await fetch(`${API}/alliances/${id}/join`, {
    method: 'POST',
    headers: headers(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to join alliance');
  return data;
}

export async function getAlliance(id) {
  const res = await fetch(`${API}/alliances/${id}`, { headers: headers() });
  if (!res.ok) throw new Error('Failed to load alliance');
  return res.json();
}

export async function leaveAlliance() {
  const res = await fetch(`${API}/alliances/leave`, { method: 'POST', headers: headers() });
  if (!res.ok) throw new Error('Failed to leave alliance');
  return res.json();
}
