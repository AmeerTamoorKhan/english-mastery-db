// API client + app-wide store
export const store = { user: null, progress: null, config: {} };
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn(store));

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, { method, credentials: 'same-origin', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('No internet connection. Please try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/api/login') { store.user = null; emit(); }
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

export async function loadMe() {
  try {
    const d = await api('/api/me');
    store.user = d.user; store.progress = d.progress;
  } catch { store.user = null; store.progress = null; }
  emit();
  return store.user;
}

export async function submitResults({ activity, lessonId = null, results = [], completed = false, xp }) {
  const graded = results.filter((r) => r && typeof r.correct === 'boolean');
  if (!graded.length && !completed) return null;
  const right = graded.filter((r) => r.correct).length;
  const gained = xp ?? right * 10 + (completed ? 50 : 0);
  try {
    const r = await api('/api/attempt', { method: 'POST', body: { activity, lessonId, results: graded, completed, xp: gained } });
    await loadMe();
    return { ...r, xp: gained };
  } catch (e) {
    queueOffline({ activity, lessonId, results: graded, completed, xp: gained });
    return { offline: true, xp: gained, error: e.message };
  }
}

// If the connection drops, keep results and send them later
function queueOffline(item) {
  const q = JSON.parse(localStorage.getItem('em_queue') || '[]');
  q.push(item); localStorage.setItem('em_queue', JSON.stringify(q.slice(-50)));
}
export async function flushQueue() {
  const q = JSON.parse(localStorage.getItem('em_queue') || '[]');
  if (!q.length || !store.user) return;
  localStorage.removeItem('em_queue');
  for (const item of q) { try { await api('/api/attempt', { method: 'POST', body: item }); } catch { queueOffline(item); } }
  await loadMe();
}

export async function reviewCard(cardId, known) {
  try { await api('/api/cards', { method: 'POST', body: { updates: [{ cardId, known }] } }); } catch { /* ignore */ }
  const c = store.progress.cards[cardId] || { box: 0, reviews: 0 };
  const box = known ? Math.min(c.box + 1, 5) : 0;
  store.progress.cards[cardId] = { box, reviews: c.reviews + 1, due: Date.now() + [0, 1, 3, 7, 14, 30][box] * 86400000 };
}
