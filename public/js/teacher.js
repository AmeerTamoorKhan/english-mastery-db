// Teacher dashboard: class overview, per-student progress, writing feedback, account management
import { h, clear, toast, bar, stars, fmtAgo, fmtDate, modal } from './ui.js';
import { api, store } from './api.js';
import { LESSONS, LESSON_BY_ID, getQuestion, mastery } from './bank.js';
import { CONCEPTS } from './content/library.js';

let cache = null;
const ACT = { warmup: '🔄 Warm-up', practice: '✏️ Practice', game: '🎮 Game', listen: '🎧 Listen & Speak', quiz: '🏆 Quiz', story: '📖 Story', dialogue: '💬 Dialogue', writing: '📝 Writing', mixed: '🔀 Mixed test', daily: '📅 Daily challenge', mastery: '🎓 Mastery challenge', speaking: '🎤 Speaking', listening: '🎧 Listening' };
const actName = (a) => ACT[a] || (a.startsWith('game:') ? '🎮 Game: ' + a.slice(5) : a.startsWith('revision') ? '🧠 Revision' + (a.includes(':') ? ': ' + a.split(':')[1] : '') : a);

export async function teacherOverview(root, { go }) {
  root.append(h('p', { class: 'muted' }, 'Loading class…'));
  let data;
  try { data = await api('/api/teacher/overview'); cache = data; } catch (e) { clear(root).append(h('p', { class: 'form-error' }, e.message)); return; }
  const S = data.students;
  const now = Date.now();
  const active = S.filter((s) => s.last_seen && now - s.last_seen < 7 * 86400000).length;
  const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);
  const avgScore = avg(S.map((s) => s.avgScore).filter((x) => x != null));
  const unreviewed = S.reduce((a, s) => a + s.unreviewed, 0);

  // class-wide concept averages
  const cAgg = {};
  for (const s of S) for (const [c, v] of Object.entries(s.concepts)) { (cAgg[c] ||= { sum: 0, n: 0, weak: 0 }); cAgg[c].sum += v.ema; cAgg[c].n++; if (v.total >= 2 && v.ema < 0.6) cAgg[c].weak++; }
  const classConcepts = Object.entries(cAgg).map(([c, v]) => [c, Math.round((v.sum / v.n) * 100), v.weak, v.n]).sort((a, b) => a[1] - b[1]);

  let sortKey = 'name', asc = true, filter = '';
  const tbody = h('tbody');
  const cols = [
    ['name', 'Student'], ['lessonsDone', 'Lessons'], ['avgScore', 'Avg quiz'], ['stars', 'Stars'], ['xp', 'XP'], ['streak', 'Streak'],
    ['weekAccuracy', '7-day accuracy'], ['openMistakes', 'Open mistakes'], ['unreviewed', 'New writing'], ['last_seen', 'Last active'], ['parent_phone', 'Parent'],
  ];
  const weakest = (s) => Object.entries(s.concepts).filter(([, v]) => v.total >= 2 && v.ema < 0.6).sort((a, b) => a[1].ema - b[1].ema).slice(0, 2).map(([c]) => CONCEPTS[c]?.label || c);
  const renderRows = () => {
    const rows = S.filter((s) => !filter || (s.name + ' ' + s.username).toLowerCase().includes(filter))
      .sort((a, b) => { const x = a[sortKey] ?? -1, y = b[sortKey] ?? -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (asc ? 1 : -1); });
    clear(tbody).append(...rows.map((s) => h('tr', { class: 'clickable', onclick: () => go(`#/teacher/student/${s.id}`) },
      h('td', {}, h('b', {}, s.name), h('div', { class: 'muted small' }, '@' + s.username), weakest(s).length ? h('div', { class: 'small warn-txt' }, '⚠ ', weakest(s).join(', ')) : null),
      h('td', {}, `${s.lessonsDone}/${LESSONS.length}`), h('td', {}, s.avgScore != null ? s.avgScore + '%' : '—'), h('td', {}, s.stars), h('td', {}, s.xp), h('td', {}, s.streak ? '🔥 ' + s.streak : '—'),
      h('td', {}, s.weekAccuracy != null ? `${s.weekAccuracy}% (${s.weekActivities})` : '—'), h('td', {}, s.openMistakes || '—'), h('td', {}, s.unreviewed ? h('span', { class: 'pill pill-go' }, s.unreviewed) : '—'),
      h('td', {}, fmtAgo(s.last_seen)), h('td', { title: s.parent_phone || 'No parent phone' }, s.parent_phone ? '📱' : h('span', { class: 'muted' }, '—')))));
    if (!rows.length) tbody.append(h('tr', {}, h('td', { colspan: cols.length, class: 'empty' }, S.length ? 'No match.' : 'No students yet. Share the website link – students sign up with name, username and password.')));
  };
  const thead = h('thead', {}, h('tr', {}, cols.map(([k, label]) => h('th', { class: 'sortable', onclick: () => { asc = sortKey === k ? !asc : k === 'name'; sortKey = k; renderRows(); } }, label))));
  renderRows();

  const exportCsv = () => {
    const head = ['Name', 'Username', 'Lessons done', 'Avg quiz %', 'Stars', 'XP', 'Streak', '7-day accuracy %', 'Open mistakes', 'Writings', 'Last active', ...Object.keys(CONCEPTS).map((c) => CONCEPTS[c].label + ' %')];
    const lines = S.map((s) => [s.name, s.username, s.lessonsDone, s.avgScore ?? '', s.stars, s.xp, s.streak, s.weekAccuracy ?? '', s.openMistakes, s.writings, s.last_seen ? new Date(s.last_seen).toISOString() : '', ...Object.keys(CONCEPTS).map((c) => (s.concepts[c] ? Math.round(s.concepts[c].ema * 100) : ''))]);
    const csv = [head, ...lines].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `class-progress-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
  };

  clear(root).append(
    h('div', { class: 'row-between' }, h('h1', {}, '👩‍🏫 Teacher dashboard'), h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => teacherOverview(clear(root), { go }) }, '↻ Refresh'), h('button', { class: 'btn btn-ghost', onclick: exportCsv }, '⬇ Export CSV'),
      store.config.smsEnabled ? h('button', { class: 'btn btn-primary', onclick: () => smsAll(S) }, '📱 Text all parents') : null)),
    h('div', { class: 'hello-stats wide' },
      h('div', { class: 'stat' }, h('b', {}, S.length), h('small', {}, 'students')),
      h('div', { class: 'stat' }, h('b', {}, active), h('small', {}, 'active this week')),
      h('div', { class: 'stat' }, h('b', {}, avgScore != null ? avgScore + '%' : '—'), h('small', {}, 'average quiz score')),
      h('div', { class: 'stat' }, h('b', {}, unreviewed), h('small', {}, 'writings to review'))),
    h('div', { class: 'teacher-grid' },
      h('div', { class: 'panel' }, h('div', { class: 'row-between' }, h('h3', {}, 'Students'), h('input', { class: 'input slim', type: 'search', placeholder: 'Search students…', oninput: (e) => { filter = e.target.value.toLowerCase(); renderRows(); } })),
        h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' }, thead, tbody))),
      h('div', { class: 'panel' }, h('h3', {}, '📊 Class skills (weakest first)'),
        classConcepts.length ? classConcepts.map(([c, pct, weak, n]) => h('div', { class: 'concept-row' }, h('span', {}, CONCEPTS[c]?.label || c), bar(pct, pct >= 80 ? 'good' : pct >= 55 ? 'mid' : 'low'), h('span', { class: 'muted small' }, `${pct}%${weak ? ` · ${weak} struggling` : ''}`)))
          : h('p', { class: 'muted' }, 'Skills appear once students start practising.'),
        h('p', { class: 'muted small' }, 'Averages across students who have practised each skill. Use this to plan whole-class revision.'))),
    h('div', { class: 'panel' }, h('h3', {}, '➕ Adding students'),
      h('p', {}, 'Students create their own account on this website with their name, a username and a password. They appear here automatically.'),
      store.config.classCodeRequired ? h('p', {}, 'A class code is required to sign up – give it to your students.') : h('p', { class: 'muted small' }, 'Tip: set a CLASS_CODE secret in Cloudflare so only your students can sign up.'),
      h('p', {}, 'Link to share: ', h('code', {}, location.origin + '/#/signup'))));
}

export async function teacherStudent(root, id, { go }) {
  root.append(h('p', { class: 'muted' }, 'Loading…'));
  let d;
  try { d = await api(`/api/teacher/student/${id}`); } catch (e) { clear(root).append(h('p', { class: 'form-error' }, e.message)); return; }
  const { student: s, progress: p, attempts, messages = [] } = d;
  const lessonsDone = Object.keys(p.lessons).length;
  const total = attempts.reduce((a, x) => a + x.total, 0), right = attempts.reduce((a, x) => a + x.score, 0);

  const conceptRows = Object.entries(CONCEPTS).map(([c, meta]) => [c, meta, mastery(p.concepts[c])]).filter(([, , m]) => m).sort((a, b) => a[2].pct - b[2].pct);

  // daily activity for last 14 days
  const days = Array.from({ length: 14 }, (_, i) => { const dt = new Date(Date.now() - (13 - i) * 86400000); return dt.toISOString().slice(0, 10); });
  const perDay = Object.fromEntries(days.map((x) => [x, 0]));
  attempts.forEach((a) => { const k = new Date(a.created_at).toISOString().slice(0, 10); if (k in perDay) perDay[k] += a.total; });
  const maxDay = Math.max(1, ...Object.values(perDay));

  const resetPw = () => {
    const inp = h('input', { class: 'input', type: 'text', placeholder: 'New password (min 4 characters)', value: Math.random().toString(36).slice(2, 8) });
    const close = modal(h('div', {}, h('h3', {}, `Reset password for ${s.name}`), h('p', { class: 'muted' }, 'Give this new password to the student. They will be logged out of other devices.'), inp,
      h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-primary', onclick: async () => {
        try { await api(`/api/teacher/student/${s.id}/password`, { method: 'POST', body: { password: inp.value } }); toast('Password reset ✓', 'ok'); close(); } catch (e) { toast(e.message, 'error'); }
      } }, 'Save new password'))));
  };
  const del = () => {
    const close = modal(h('div', {}, h('h3', {}, `Delete ${s.name}?`), h('p', {}, 'This permanently removes the account and all progress. This cannot be undone.'),
      h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => close() }, 'Cancel'), h('button', { class: 'btn btn-danger', onclick: async () => {
        try { await api(`/api/teacher/student/${s.id}`, { method: 'DELETE' }); toast('Student deleted', 'ok'); close(); go('#/teacher'); } catch (e) { toast(e.message, 'error'); }
      } }, 'Delete permanently'))));
  };

  clear(root).append(
    h('a', { class: 'btn btn-ghost btn-sm back', href: '#/teacher' }, '← Class'),
    h('div', { class: 'row-between' }, h('div', {}, h('h1', {}, s.name), h('p', { class: 'muted' }, '@', s.username, ' · joined ', fmtDate(s.created_at), ' · last active ', fmtAgo(s.last_seen))),
      h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-ghost', onclick: resetPw }, '🔑 Reset password'), h('button', { class: 'btn btn-ghost danger-txt', onclick: del }, '🗑 Delete'))),
    h('div', { class: 'hello-stats wide' },
      h('div', { class: 'stat' }, h('b', {}, lessonsDone, '/', LESSONS.length), h('small', {}, 'lessons')),
      h('div', { class: 'stat' }, h('b', {}, total ? Math.round((right / total) * 100) + '%' : '—'), h('small', {}, `accuracy (${total} answers)`)),
      h('div', { class: 'stat' }, h('b', {}, '⭐ ', s.xp), h('small', {}, 'XP')),
      h('div', { class: 'stat' }, h('b', {}, '🔥 ', s.streak), h('small', {}, 'streak')),
      h('div', { class: 'stat' }, h('b', {}, p.mistakes.length), h('small', {}, 'open mistakes'))),
    parentPanel(s, messages, () => teacherStudent(clear(root), id, { go })),
    h('div', { class: 'teacher-grid even' },
      h('div', { class: 'panel' }, h('h3', {}, '📊 Knowledge profile'),
        conceptRows.length ? conceptRows.map(([c, meta, m]) => h('div', { class: 'concept-row' }, h('span', {}, meta.label, m.mastered ? ' 🏅' : ''), bar(m.pct, m.pct >= 80 ? 'good' : m.pct >= 55 ? 'mid' : 'low'), h('span', { class: 'muted small' }, `${m.pct}% · ${m.total} answers`)))
          : h('p', { class: 'muted' }, 'No activity yet.'),
        conceptRows.filter(([, , m]) => m.weak).length ? h('p', { class: 'recommend' }, '💡 Recommended focus: ', h('b', {}, conceptRows.filter(([, , m]) => m.weak).slice(0, 3).map(([, meta]) => meta.label).join(', '))) : null),
      h('div', { class: 'panel' }, h('h3', {}, '📅 Activity – last 14 days'),
        h('div', { class: 'spark' }, days.map((x) => h('div', { class: 'spark-col', title: `${x}: ${perDay[x]} answers` }, h('div', { class: 'spark-bar', style: { height: (perDay[x] / maxDay) * 100 + '%' } }), h('small', {}, x.slice(8))))),
        h('h3', {}, '📚 Lessons'),
        h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' }, h('thead', {}, h('tr', {}, ['Lesson', 'Stars', 'Best', 'Attempts', 'Completed'].map((x) => h('th', {}, x)))),
          h('tbody', {}, LESSONS.map((l) => { const lp = p.lessons[l.id]; return h('tr', { class: lp ? '' : 'dim' }, h('td', {}, l.emoji, ' ', l.title, h('div', { class: 'muted small' }, `G${l.grade} · ${l.topic}`)), h('td', {}, lp ? stars(lp.stars) : '—'), h('td', {}, lp ? lp.best + '%' : '—'), h('td', {}, lp?.attempts || '—'), h('td', {}, lp ? fmtDate(lp.completedAt) : '—')); })))))),
    h('div', { class: 'teacher-grid' },
      h('div', { class: 'panel' }, h('h3', {}, `🔎 Open mistakes (${p.mistakes.length})`),
        p.mistakes.length ? h('div', { class: 'mistake-list' }, p.mistakes.slice(0, 40).map((m) => h('div', { class: 'mistake' },
          h('div', { class: 'm-prompt' }, m.prompt || getQuestion(m.qid)?.q || m.qid),
          h('div', {}, h('span', { class: 'bad-txt' }, '✗ ', m.given || '—'), '  ', h('span', { class: 'ok-txt' }, '✓ ', m.expected || '—')),
          h('div', { class: 'muted small' }, (m.concepts || []).map((c) => CONCEPTS[c]?.label || c).join(', '), m.times > 1 ? ` · wrong ${m.times}×` : '', ' · ', fmtAgo(m.created_at)))))
          : h('p', { class: 'muted' }, 'No open mistakes 🎉')),
      h('div', { class: 'panel' }, h('h3', {}, '🕒 Recent activity'),
        attempts.length ? h('ul', { class: 'activity-list' }, attempts.slice(0, 25).map((a) => h('li', {}, h('span', {}, actName(a.activity), a.lesson_id && LESSON_BY_ID[a.lesson_id] ? ' · ' + LESSON_BY_ID[a.lesson_id].title : ''), h('span', { class: 'muted' }, `${a.score}/${a.total} · ${fmtAgo(a.created_at)}`))))
          : h('p', { class: 'muted' }, 'No activity yet.'))),
    h('div', { class: 'panel' }, h('h3', {}, `📝 Writing (${p.writings.length})`),
      p.writings.length ? p.writings.map((w) => {
        const ta = h('textarea', { class: 'input', rows: 2, placeholder: 'Write feedback for the student…' }, w.feedback || '');
        return h('div', { class: 'writing-item' }, h('div', { class: 'muted small' }, fmtDate(w.created_at), ' · ', w.word_count, ' words', w.prompt ? ' · ' + w.prompt : ''), h('blockquote', {}, w.body),
          h('div', { class: 'feedback-row' }, ta, h('button', { class: 'btn btn-primary btn-sm', onclick: async () => { try { await api(`/api/teacher/writing/${w.id}/feedback`, { method: 'POST', body: { feedback: ta.value } }); toast('Feedback saved ✓', 'ok'); } catch (e) { toast(e.message, 'error'); } } }, 'Save feedback')));
      }) : h('p', { class: 'muted' }, 'No writing yet.')));
}

// ---------- parent messages ----------
const waNumber = (p) => p.replace(/[^\d]/g, '');

function parentPanel(s, messages, reload) {
  let lang = localStorage.getItem('em_report_lang') || 'sv';
  const phone = h('input', { class: 'input', type: 'tel', placeholder: 'e.g. 070-123 45 67', value: s.parent_phone || '' });
  const ta = h('textarea', { class: 'input report-text', rows: 7 }, '');
  const count = h('small', { class: 'muted' });
  const upd = () => { const n = ta.value.length; count.textContent = `${n} characters · ${Math.max(1, Math.ceil(n / 153))} SMS`; };
  ta.addEventListener('input', upd);
  const loadReport = async () => {
    ta.value = 'Loading…';
    try { const r = await api(`/api/teacher/student/${s.id}/report?lang=${lang}`); ta.value = r.text; } catch (e) { ta.value = ''; toast(e.message, 'error'); }
    upd();
  };
  const langBtns = h('div', { class: 'tabs' }, [['sv', '🇸🇪 Svenska'], ['en', '🇬🇧 English']].map(([k, label]) => h('button', { class: 'tab' + (k === lang ? ' active' : ''), onclick: () => { lang = k; localStorage.setItem('em_report_lang', k); langBtns.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.textContent === label)); loadReport(); } }, label)));
  const savePhone = async () => {
    try { const r = await api(`/api/teacher/student/${s.id}/parent`, { method: 'POST', body: { phone: phone.value } }); s.parent_phone = r.phone; phone.value = r.phone || ''; toast(r.phone ? 'Saved: ' + r.phone : 'Phone removed', 'ok'); reload(); }
    catch (e) { toast(e.message, 'error'); }
  };
  const log = (channel) => api(`/api/teacher/student/${s.id}/message`, { method: 'POST', body: { text: ta.value, channel } }).catch(() => {});
  const need = () => { if (!s.parent_phone) { toast('Save the parent phone number first', 'warn'); phone.focus(); return false; } if (!ta.value.trim()) return false; return true; };
  const viaWhatsApp = () => { if (!need()) return; window.open(`https://wa.me/${waNumber(s.parent_phone)}?text=${encodeURIComponent(ta.value)}`, '_blank'); log('whatsapp'); };
  const viaSmsApp = () => { if (!need()) return; location.href = `sms:${s.parent_phone}?&body=${encodeURIComponent(ta.value)}`; log('sms-app'); };
  const viaElks = async (btn) => {
    if (!need()) return;
    btn.disabled = true;
    try { await api(`/api/teacher/student/${s.id}/message`, { method: 'POST', body: { text: ta.value, channel: 'sms' } }); toast('SMS sent ✓', 'ok'); reload(); }
    catch (e) { toast(e.message, 'error'); btn.disabled = false; }
  };
  loadReport();
  const chName = { sms: '📨 SMS (automatic)', whatsapp: '💬 WhatsApp', 'sms-app': '📱 SMS from phone' };
  return h('div', { class: 'panel parent-panel' },
    h('h3', {}, '👪 Message parent'),
    h('div', { class: 'phone-row' }, phone, h('button', { class: 'btn btn-ghost', onclick: savePhone }, 'Save number')),
    h('p', { class: 'muted small' }, 'Swedish numbers are converted automatically (070… → +4670…). Other countries: start with +.'),
    h('div', { class: 'row-between' }, h('b', {}, 'Progress report'), langBtns),
    ta, count,
    h('div', { class: 'q-actions' },
      h('button', { class: 'btn btn-ghost btn-sm', onclick: loadReport }, '↻ Rebuild report'),
      h('button', { class: 'btn btn-wa', onclick: viaWhatsApp }, '💬 WhatsApp'),
      h('button', { class: 'btn btn-ghost', onclick: viaSmsApp }, '📱 SMS from my phone'),
      store.config.smsEnabled ? h('button', { class: 'btn btn-primary', onclick: (e) => viaElks(e.currentTarget) }, '📨 Send SMS now') : null),
    !store.config.smsEnabled ? h('p', { class: 'muted small' }, 'Tip: connect a 46elks account to send SMS automatically and weekly – see README.') : store.config.weeklySms ? h('p', { class: 'muted small' }, 'Weekly reports are sent automatically every Friday.') : null,
    messages.length ? h('details', { class: 'msg-history' }, h('summary', {}, `Sent messages (${messages.length})`),
      messages.map((m) => h('div', { class: 'msg' }, h('div', { class: 'muted small' }, fmtDate(m.created_at), ' · ', chName[m.channel] || m.channel, ' · ', m.status === 'failed' ? h('span', { class: 'bad-txt' }, 'failed: ' + (m.error || '')) : m.status), h('div', { class: 'msg-body' }, m.body)))) : null);
}

async function smsAll(S) {
  const withPhone = S.filter((s) => s.parent_phone).length;
  if (!withPhone) return toast('No parent numbers saved yet', 'warn');
  let lang = localStorage.getItem('em_report_lang') || 'sv';
  const sel = h('select', { class: 'input', onchange: (e) => (lang = e.target.value) }, h('option', { value: 'sv', selected: lang === 'sv' }, 'Svenska'), h('option', { value: 'en', selected: lang === 'en' }, 'English'));
  const close = modal(h('div', {}, h('h3', {}, '📱 Text all parents'),
    h('p', {}, `Send each parent a personal progress report by SMS (${withPhone} of ${S.length} students have a number).`), sel,
    h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => close() }, 'Cancel'), h('button', { class: 'btn btn-primary', onclick: async (e) => {
      e.currentTarget.disabled = true; e.currentTarget.textContent = 'Sending…';
      try { const r = await api('/api/teacher/sms-all', { method: 'POST', body: { lang } }); toast(`Sent ${r.sent}${r.failed ? `, failed ${r.failed}` : ''}`, r.failed ? 'warn' : 'ok'); close(); }
      catch (err) { toast(err.message, 'error'); close(); }
    } }, `Send ${withPhone} SMS`))));
}
