// English Mastery – Cloudflare Worker (API + static assets)
const SESSION_COOKIE = 'em_session';
const SESSION_DAYS = 30;
const PBKDF2_ITER = 100000; // Workers maximum
const DAY = 86400000;
const LEITNER_DAYS = [0, 1, 3, 7, 14, 30];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        if (err instanceof HttpError) return json({ error: err.message }, err.status);
        console.error(err);
        return json({ error: 'Something went wrong on the server.' }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

async function body(request, max = 64 * 1024) {
  const text = await request.text();
  if (text.length > max) throw new HttpError(413, 'Request too large.');
  try { return text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, 'Invalid JSON.'); }
}

const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v, d = 0) => (Number.isFinite(+v) ? Math.round(+v) : d);
const today = () => new Date().toISOString().slice(0, 10);

// ---------- crypto ----------
const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (n) => toHex(crypto.getRandomValues(new Uint8Array(n)));

async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITER }, key, 256);
  return toHex(bits);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// ---------- sessions ----------
function getCookie(request, name) {
  const c = request.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}

function sessionCookie(url, token, maxAge) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

async function createSession(env, url, userId) {
  const token = randomHex(32);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').bind(token, userId, now + SESSION_DAYS * DAY),
    env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(now, userId),
  ]);
  return sessionCookie(url, token, SESSION_DAYS * 86400);
}

async function currentUser(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.name, u.username, u.role, u.xp, u.streak, u.last_active_day, u.created_at
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?`
  ).bind(token, Date.now()).first();
  return row || null;
}

async function requireUser(request, env) {
  const u = await currentUser(request, env);
  if (!u) throw new HttpError(401, 'Please log in.');
  return u;
}

async function requireTeacher(request, env) {
  const u = await requireUser(request, env);
  if (u.role !== 'teacher') throw new HttpError(403, 'Teachers only.');
  return u;
}

const publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role, xp: u.xp, streak: u.streak, lastActiveDay: u.last_active_day, createdAt: u.created_at });

// ---------- router ----------
async function handleApi(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method;

  if (method !== 'GET' && method !== 'HEAD') {
    // Basic CSRF protection: same-origin requests only
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) throw new HttpError(403, 'Cross-origin request blocked.');
  }

  if (path === '/api/config' && method === 'GET') {
    return json({ classCodeRequired: !!env.CLASS_CODE, teacherSignupEnabled: !!env.TEACHER_CODE });
  }
  if (path === '/api/signup' && method === 'POST') return signup(request, env, url);
  if (path === '/api/login' && method === 'POST') return login(request, env, url);
  if (path === '/api/logout' && method === 'POST') {
    const token = getCookie(request, SESSION_COOKIE);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie(url, '', 0) });
  }
  if (path === '/api/me' && method === 'GET') {
    const u = await requireUser(request, env);
    return json({ user: publicUser(u), progress: await loadProgress(env, u.id) });
  }
  if (path === '/api/attempt' && method === 'POST') return recordAttempt(request, env);
  if (path === '/api/cards' && method === 'POST') return updateCards(request, env);
  if (path === '/api/writing' && method === 'POST') return saveWriting(request, env);
  if (path === '/api/password' && method === 'POST') return changeOwnPassword(request, env);

  // teacher
  if (path === '/api/teacher/overview' && method === 'GET') return teacherOverview(request, env);
  let m = path.match(/^\/api\/teacher\/student\/(\d+)$/);
  if (m && method === 'GET') return teacherStudent(request, env, +m[1]);
  if (m && method === 'DELETE') return teacherDelete(request, env, +m[1]);
  m = path.match(/^\/api\/teacher\/student\/(\d+)\/password$/);
  if (m && method === 'POST') return teacherResetPassword(request, env, +m[1]);
  m = path.match(/^\/api\/teacher\/writing\/(\d+)\/feedback$/);
  if (m && method === 'POST') return teacherFeedback(request, env, +m[1]);

  throw new HttpError(404, 'Not found.');
}

// ---------- auth handlers ----------
const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

async function signup(request, env, url) {
  const b = await body(request);
  const name = str(b.name, 50);
  const username = str(b.username, 40).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  if (!name) throw new HttpError(400, 'Please type your name.');
  if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Username: 3–20 letters, numbers, _ or . (no spaces).');
  if (password.length < 4 || password.length > 100) throw new HttpError(400, 'Password must be at least 4 characters.');

  let role = 'student';
  const teacherCode = str(b.teacherCode, 200);
  if (teacherCode) {
    if (!env.TEACHER_CODE) throw new HttpError(403, 'Teacher sign-up is not set up yet: add a TEACHER_CODE secret to the Worker in Cloudflare (Settings → Variables and Secrets).');
    if (!safeEqual(teacherCode, env.TEACHER_CODE)) throw new HttpError(403, 'Teacher code is not correct.');
    role = 'teacher';
  } else if (env.CLASS_CODE) {
    const classCode = str(b.classCode, 200);
    if (!safeEqual(classCode.toLowerCase(), env.CLASS_CODE.toLowerCase())) throw new HttpError(403, 'Class code is not correct. Ask your teacher.');
  }

  const exists = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
  if (exists) throw new HttpError(409, 'That username is taken. Try another one!');

  const salt = randomHex(16);
  const hash = await hashPassword(password, salt);
  const res = await env.DB.prepare(
    'INSERT INTO users (name, username, pass_hash, salt, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(name, username, hash, salt, role, Date.now()).run();
  const id = res.meta.last_row_id;
  const cookie = await createSession(env, url, id);
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  return json({ user: publicUser(u) }, 201, { 'set-cookie': cookie });
}

async function login(request, env, url) {
  const b = await body(request);
  const username = str(b.username, 40).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  const u = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
  const now = Date.now();
  if (u && u.locked_until > now) {
    const mins = Math.ceil((u.locked_until - now) / 60000);
    throw new HttpError(429, `Too many tries. Please wait ${mins} minute${mins > 1 ? 's' : ''}.`);
  }
  if (!u) {
    await hashPassword(password || 'x', 'a1b2c3d4e5f60718293a4b5c6d7e8f90'); // equalise timing
    throw new HttpError(401, 'Username or password is not correct.');
  }
  const hash = await hashPassword(password, u.salt);
  if (!safeEqual(hash, u.pass_hash)) {
    const fails = u.failed_logins + 1;
    const lock = fails >= 8 ? now + 10 * 60000 : 0;
    await env.DB.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').bind(lock ? 0 : fails, lock, u.id).run();
    throw new HttpError(401, 'Username or password is not correct.');
  }
  await env.DB.prepare('UPDATE users SET failed_logins = 0, locked_until = 0 WHERE id = ?').bind(u.id).run();
  const cookie = await createSession(env, url, u.id);
  return json({ user: publicUser(u) }, 200, { 'set-cookie': cookie });
}

async function changeOwnPassword(request, env) {
  const u = await requireUser(request, env);
  const b = await body(request);
  const full = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(u.id).first();
  if (!safeEqual(await hashPassword(String(b.oldPassword || ''), full.salt), full.pass_hash)) throw new HttpError(401, 'Old password is not correct.');
  const pw = String(b.newPassword || '');
  if (pw.length < 4 || pw.length > 100) throw new HttpError(400, 'Password must be at least 4 characters.');
  const salt = randomHex(16);
  await env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?').bind(await hashPassword(pw, salt), salt, u.id).run();
  return json({ ok: true });
}

// ---------- progress ----------
async function loadProgress(env, userId) {
  const [lessons, concepts, cards, mistakes, writings, recent] = await env.DB.batch([
    env.DB.prepare('SELECT lesson_id, best_score, stars, attempts, completed_at FROM lesson_progress WHERE user_id = ?').bind(userId),
    env.DB.prepare('SELECT concept, correct, total, ema, updated_at FROM concept_stats WHERE user_id = ?').bind(userId),
    env.DB.prepare('SELECT card_id, box, due_at, reviews FROM cards WHERE user_id = ?').bind(userId),
    env.DB.prepare('SELECT id, qid, lesson_id, concepts, prompt, given, expected, times, created_at FROM mistakes WHERE user_id = ? AND resolved = 0 ORDER BY updated_at DESC LIMIT 200').bind(userId),
    env.DB.prepare('SELECT id, lesson_id, prompt, body, word_count, feedback, created_at FROM writings WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(userId),
    env.DB.prepare('SELECT lesson_id, activity, score, total, created_at FROM attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').bind(userId),
  ]);
  return {
    lessons: Object.fromEntries(lessons.results.map((r) => [r.lesson_id, { best: r.best_score, stars: r.stars, attempts: r.attempts, completedAt: r.completed_at }])),
    concepts: Object.fromEntries(concepts.results.map((r) => [r.concept, { correct: r.correct, total: r.total, ema: r.ema, updatedAt: r.updated_at }])),
    cards: Object.fromEntries(cards.results.map((r) => [r.card_id, { box: r.box, due: r.due_at, reviews: r.reviews }])),
    mistakes: mistakes.results.map((r) => ({ ...r, concepts: safeParse(r.concepts) })),
    writings: writings.results,
    recent: recent.results,
  };
}

const safeParse = (s) => { try { return JSON.parse(s) || []; } catch { return []; } };

async function recordAttempt(request, env) {
  const u = await requireUser(request, env);
  const b = await body(request, 200 * 1024);
  const lessonId = str(b.lessonId, 60) || null;
  const activity = str(b.activity, 40) || 'practice';
  const results = Array.isArray(b.results) ? b.results.slice(0, 200) : [];
  const now = Date.now();
  const score = results.filter((r) => r && r.correct).length;
  const total = results.length;
  const stmts = [];

  if (total) stmts.push(env.DB.prepare('INSERT INTO attempts (user_id, lesson_id, activity, score, total, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(u.id, lessonId, activity, score, total, now));

  // concept stats (exponential moving average -> mastery needs repeated success)
  const existing = await env.DB.prepare('SELECT concept, correct, total, ema FROM concept_stats WHERE user_id = ?').bind(u.id).all();
  const stats = Object.fromEntries(existing.results.map((r) => [r.concept, r]));
  const touched = new Set();
  for (const r of results) {
    const concepts = (Array.isArray(r.concepts) ? r.concepts : []).map((c) => str(c, 40)).filter(Boolean).slice(0, 6);
    for (const c of concepts) {
      const s = stats[c] || { concept: c, correct: 0, total: 0, ema: 0 };
      const hit = r.correct ? 1 : 0;
      s.ema = s.total === 0 ? hit * 0.6 : s.ema * 0.75 + hit * 0.25;
      s.total += 1; s.correct += hit;
      stats[c] = s; touched.add(c);
    }
  }
  for (const c of touched) {
    const s = stats[c];
    stmts.push(env.DB.prepare(
      `INSERT INTO concept_stats (user_id, concept, correct, total, ema, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, concept) DO UPDATE SET correct = excluded.correct, total = excluded.total, ema = excluded.ema, updated_at = excluded.updated_at`
    ).bind(u.id, c, s.correct, s.total, s.ema, now));
  }

  // mistakes: wrong answers enter the revision collection; correct answers resolve them
  for (const r of results) {
    const qid = str(r.qid, 120);
    if (!qid) continue;
    if (r.correct) {
      stmts.push(env.DB.prepare('UPDATE mistakes SET resolved = 1, updated_at = ? WHERE user_id = ? AND qid = ? AND resolved = 0').bind(now, u.id, qid));
    } else {
      stmts.push(env.DB.prepare('UPDATE mistakes SET times = times + 1, given = ?, updated_at = ? WHERE user_id = ? AND qid = ? AND resolved = 0').bind(str(r.given, 300), now, u.id, qid));
      stmts.push(env.DB.prepare(
        `INSERT INTO mistakes (user_id, qid, lesson_id, concepts, prompt, given, expected, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM mistakes WHERE user_id = ? AND qid = ? AND resolved = 0)`
      ).bind(u.id, qid, lessonId, JSON.stringify(r.concepts || []), str(r.prompt, 400), str(r.given, 300), str(r.expected, 300), now, now, u.id, qid));
    }
  }

  // lesson completion
  if (lessonId && b.completed) {
    const pct = total ? Math.round((score / total) * 100) : int(b.percent, 0);
    const stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
    stmts.push(env.DB.prepare(
      `INSERT INTO lesson_progress (user_id, lesson_id, best_score, stars, attempts, completed_at) VALUES (?, ?, ?, ?, 1, ?)
       ON CONFLICT(user_id, lesson_id) DO UPDATE SET best_score = MAX(best_score, excluded.best_score), stars = MAX(stars, excluded.stars),
       attempts = attempts + 1, completed_at = COALESCE(completed_at, excluded.completed_at)`
    ).bind(u.id, lessonId, pct, stars, now));
  }

  // xp + daily streak
  const xp = Math.max(0, Math.min(500, int(b.xp, score * 10)));
  const d = today();
  const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10);
  const streak = u.last_active_day === d ? u.streak : u.last_active_day === yesterday ? u.streak + 1 : 1;
  stmts.push(env.DB.prepare('UPDATE users SET xp = xp + ?, streak = ?, last_active_day = ?, last_seen = ? WHERE id = ?').bind(xp, streak, d, now, u.id));

  await env.DB.batch(stmts);
  return json({ ok: true, score, total, xpGained: xp, streak });
}

async function updateCards(request, env) {
  const u = await requireUser(request, env);
  const b = await body(request);
  const updates = Array.isArray(b.updates) ? b.updates.slice(0, 100) : [];
  const now = Date.now();
  const ids = updates.map((x) => str(x.cardId, 120)).filter(Boolean);
  if (!ids.length) return json({ ok: true });
  const rows = await env.DB.prepare(`SELECT card_id, box FROM cards WHERE user_id = ? AND card_id IN (${ids.map(() => '?').join(',')})`).bind(u.id, ...ids).all();
  const boxes = Object.fromEntries(rows.results.map((r) => [r.card_id, r.box]));
  const stmts = updates.filter((x) => str(x.cardId, 120)).map((x) => {
    const id = str(x.cardId, 120);
    const box = x.known ? Math.min((boxes[id] ?? 0) + 1, LEITNER_DAYS.length - 1) : 0;
    const due = now + LEITNER_DAYS[box] * DAY;
    return env.DB.prepare(
      `INSERT INTO cards (user_id, card_id, box, due_at, reviews) VALUES (?, ?, ?, ?, 1)
       ON CONFLICT(user_id, card_id) DO UPDATE SET box = excluded.box, due_at = excluded.due_at, reviews = reviews + 1`
    ).bind(u.id, id, box, due);
  });
  await env.DB.batch(stmts);
  return json({ ok: true });
}

async function saveWriting(request, env) {
  const u = await requireUser(request, env);
  const b = await body(request);
  const text = str(b.text, 8000);
  if (text.length < 2) throw new HttpError(400, 'Please write something first.');
  const words = text.split(/\s+/).filter(Boolean).length;
  const res = await env.DB.prepare('INSERT INTO writings (user_id, lesson_id, prompt, body, word_count, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(u.id, str(b.lessonId, 60) || null, str(b.prompt, 400), text, words, Date.now()).run();
  return json({ ok: true, id: res.meta.last_row_id, words });
}

// ---------- teacher ----------
async function teacherOverview(request, env) {
  await requireTeacher(request, env);
  const [students, lessons, concepts, mistakes, writings, week] = await env.DB.batch([
    env.DB.prepare("SELECT id, name, username, xp, streak, last_active_day, created_at, last_seen FROM users WHERE role = 'student' ORDER BY name COLLATE NOCASE"),
    env.DB.prepare("SELECT lp.user_id, COUNT(*) AS done, AVG(lp.best_score) AS avg, SUM(lp.stars) AS stars FROM lesson_progress lp GROUP BY lp.user_id"),
    env.DB.prepare('SELECT user_id, concept, ema, total FROM concept_stats'),
    env.DB.prepare('SELECT user_id, COUNT(*) AS open FROM mistakes WHERE resolved = 0 GROUP BY user_id'),
    env.DB.prepare('SELECT user_id, COUNT(*) AS n, SUM(CASE WHEN feedback IS NULL THEN 1 ELSE 0 END) AS unreviewed FROM writings GROUP BY user_id'),
    env.DB.prepare('SELECT user_id, COUNT(*) AS n, SUM(score) AS s, SUM(total) AS t FROM attempts WHERE created_at > ? GROUP BY user_id').bind(Date.now() - 7 * DAY),
  ]);
  const by = (rows) => Object.fromEntries(rows.results.map((r) => [r.user_id, r]));
  const L = by(lessons), M = by(mistakes), W = by(writings), WK = by(week);
  const conceptsByUser = {};
  for (const r of concepts.results) (conceptsByUser[r.user_id] ||= {})[r.concept] = { ema: r.ema, total: r.total };
  return json({
    students: students.results.map((s) => ({
      ...s,
      lessonsDone: L[s.id]?.done || 0,
      avgScore: L[s.id] ? Math.round(L[s.id].avg) : null,
      stars: L[s.id]?.stars || 0,
      openMistakes: M[s.id]?.open || 0,
      writings: W[s.id]?.n || 0,
      unreviewed: W[s.id]?.unreviewed || 0,
      weekActivities: WK[s.id]?.n || 0,
      weekAccuracy: WK[s.id]?.t ? Math.round((WK[s.id].s / WK[s.id].t) * 100) : null,
      concepts: conceptsByUser[s.id] || {},
    })),
  });
}

async function getStudent(env, id) {
  const s = await env.DB.prepare("SELECT id, name, username, role, xp, streak, last_active_day, created_at, last_seen FROM users WHERE id = ? AND role = 'student'").bind(id).first();
  if (!s) throw new HttpError(404, 'Student not found.');
  return s;
}

async function teacherStudent(request, env, id) {
  await requireTeacher(request, env);
  const s = await getStudent(env, id);
  const progress = await loadProgress(env, id);
  const attempts = await env.DB.prepare('SELECT lesson_id, activity, score, total, created_at FROM attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 200').bind(id).all();
  return json({ student: s, progress, attempts: attempts.results });
}

async function teacherResetPassword(request, env, id) {
  await requireTeacher(request, env);
  await getStudent(env, id);
  const b = await body(request);
  const pw = String(b.password || '');
  if (pw.length < 4 || pw.length > 100) throw new HttpError(400, 'Password must be at least 4 characters.');
  const salt = randomHex(16);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ?, failed_logins = 0, locked_until = 0 WHERE id = ?').bind(await hashPassword(pw, salt), salt, id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
  ]);
  return json({ ok: true });
}

async function teacherDelete(request, env, id) {
  await requireTeacher(request, env);
  await getStudent(env, id);
  await env.DB.batch(['sessions', 'attempts', 'lesson_progress', 'concept_stats', 'mistakes', 'cards', 'writings']
    .map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(id))
    .concat([env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id)]));
  return json({ ok: true });
}

async function teacherFeedback(request, env, id) {
  await requireTeacher(request, env);
  const b = await body(request);
  const fb = str(b.feedback, 2000);
  const res = await env.DB.prepare('UPDATE writings SET feedback = ? WHERE id = ?').bind(fb || null, id).run();
  if (!res.meta.changes) throw new HttpError(404, 'Writing not found.');
  return json({ ok: true });
}
