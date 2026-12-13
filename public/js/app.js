// English Mastery – app shell, routing and the learning worlds
import { h, clear, toast, speakBtn, bar, stars, marked, legend, fmtAgo, fmtDate, modal } from './ui.js';
import { LESSONS, LESSON_BY_ID, QUESTIONS, getQuestion, nextLesson, startedLessons, weakConcepts, mastery, mixedTest, practiceConcepts, mistakeQuestions, verbDrill, cumulativeQuiz, lessonCards, shuffle, pick, plain, uniq } from './bank.js';
import { runQuestions, summary } from './engine.js';
import { flashDeck, dueCards, dialogueView, storyView, writingPad, expressionsView } from './components.js';
import { lessonPlayer } from './lesson.js';
import { store, api, loadMe, submitResults, onChange, flushQueue } from './api.js';
import { CONCEPTS, VERBS, IDIOMS, PHRASAL, EXPRESSIONS, CONFUSABLES, MODULES, GRADES, WORD_TYPES } from './content/library.js';
import { isMuted, setMuted, stopSpeaking, canListen } from './speech.js';
import { teacherOverview, teacherStudent } from './teacher.js';

const app = document.getElementById('app');
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

export const WORLDS = [
  { k: 'academy', name: 'English Academy', e: '🏫', d: 'Step-by-step lessons from parts of speech upward', c: '#4d96ff' },
  { k: 'talk', name: 'Conversation World', e: '💬', d: 'Real-life dialogues and role-play', c: '#ff9f43' },
  { k: 'stories', name: 'Story Land', e: '📚', d: 'Stories that grow with you', c: '#c77dff' },
  { k: 'cards', name: 'Flashcard Factory', e: '🃏', d: 'Smart flashcards that come back when needed', c: '#ff6b6b' },
  { k: 'play', name: 'English Playground', e: '🎮', d: 'Games, puzzles and challenges', c: '#6bcb77' },
  { k: 'speak', name: 'Speaking Studio', e: '🎤', d: 'Listen, repeat and speak', c: '#00b8a9' },
  { k: 'library', name: 'Word Library', e: '📖', d: 'Words, verb forms, idioms, expressions', c: '#a1887f' },
  { k: 'write', name: 'Writing Workshop', e: '✍️', d: 'Sentences, paragraphs and stories', c: '#f78fb3' },
  { k: 'quiz', name: 'Quiz Arena', e: '🏆', d: 'Mixed tests and mastery challenges', c: '#ffc93c' },
  { k: 'revision', name: 'Smart Revision', e: '🧠', d: 'Practise what you find tricky', c: '#546de5' },
];

// ---------- shell ----------
function topbar() {
  const u = store.user;
  const isTeacher = u.role === 'teacher';
  const menu = h('div', { class: 'user-menu hide' },
    h('a', { href: '#/me' }, '📊 My progress'),
    isTeacher ? h('a', { href: '#/teacher' }, '👩‍🏫 Teacher dashboard') : null,
    h('a', { href: '#/password' }, '🔑 Change password'),
    h('button', { onclick: async () => { await api('/api/logout', { method: 'POST' }).catch(() => {}); store.user = null; go('#/login'); } }, '🚪 Log out'));
  const mute = h('button', { class: 'icon-btn', title: 'Sound effects', onclick: () => { setMuted(!isMuted()); mute.textContent = isMuted() ? '🔇' : '🔔'; } }, isMuted() ? '🔇' : '🔔');
  return h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: isTeacher ? '#/teacher' : '#/home' }, h('span', { class: 'logo' }, '🦉'), h('span', { class: 'brand-text' }, 'English ', h('b', {}, 'Mastery'))),
    h('nav', { class: 'top-nav' },
      isTeacher ? h('a', { href: '#/teacher' }, 'Dashboard') : null,
      h('a', { href: '#/home' }, isTeacher ? 'Student view' : 'Home'), h('a', { href: '#/academy' }, 'Lessons'), h('a', { href: '#/revision' }, 'Revision')),
    h('div', { class: 'top-stats' },
      !isTeacher ? h('span', { class: 'stat-pill', id: 'pill-streak', title: 'Day streak' }, '🔥 ', u.streak || 0) : null,
      !isTeacher ? h('span', { class: 'stat-pill', id: 'pill-xp', title: 'Experience points' }, '⭐ ', u.xp || 0) : null,
      mute,
      h('button', { class: 'avatar-btn', onclick: () => menu.classList.toggle('hide'), 'aria-label': 'Account menu' }, (u.name || '?')[0].toUpperCase()), menu));
}

function page(...children) {
  stopSpeaking();
  clear(app).append(topbar(), h('main', { class: 'main' }, ...children));
  document.addEventListener('click', (e) => { if (!e.target.closest('.avatar-btn') && !e.target.closest('.user-menu')) document.querySelector('.user-menu')?.classList.add('hide'); }, { once: true });
}

const back = (href = '#/home', label = '← Home') => h('a', { class: 'btn btn-ghost btn-sm back', href }, label);
const worldHeader = (k) => { const w = WORLDS.find((x) => x.k === k); return h('div', { class: 'world-header', style: { '--wc': w.c } }, back(), h('div', { class: 'world-title' }, h('span', { class: 'world-emoji' }, w.e), h('div', {}, h('h1', {}, w.name), h('p', { class: 'muted' }, w.d)))); };

// Run a set of questions as a standalone activity, record results, show summary
function activity(root, title, questions, activityKey, opts = {}) {
  const run = () => {
    const qs = typeof questions === 'function' ? questions() : questions;
    if (!qs.length) { clear(root).append(h('p', { class: 'empty' }, opts.empty || 'Nothing to practise here yet – finish a lesson first!')); return; }
    runQuestions(root, qs, { title, ...opts, onDone: async (results) => {
      const r = await submitResults({ activity: activityKey, lessonId: opts.lessonId || null, results, completed: !!opts.completes });
      clear(root).append(summary(results, { title: opts.doneTitle || 'Finished!', xp: r?.xp, onRetry: run, onContinue: opts.onContinue || (() => route()), continueLabel: opts.continueLabel || 'Done ✓' }));
    } });
  };
  run();
}

// ---------- auth ----------
function authView(mode, asTeacher = false) {
  const isSignup = mode === 'signup';
  const err = h('div', { class: 'form-error', role: 'alert' });
  const f = {
    name: h('input', { class: 'input', name: 'name', placeholder: 'e.g. Ali Khan', autocomplete: 'name', maxlength: 50 }),
    username: h('input', { class: 'input', name: 'username', placeholder: 'e.g. ali_k', autocomplete: 'username', autocapitalize: 'none', maxlength: 20 }),
    password: h('input', { class: 'input', name: 'password', type: 'password', placeholder: 'At least 4 characters', autocomplete: isSignup ? 'new-password' : 'current-password' }),
    classCode: h('input', { class: 'input', name: 'classCode', placeholder: 'From your teacher' }),
    teacherCode: h('input', { class: 'input', name: 'teacherCode', type: 'password', placeholder: 'Only for teachers' }),
    parentPhone: h('input', { class: 'input', name: 'parentPhone', type: 'tel', placeholder: 'e.g. 070-123 45 67', autocomplete: 'tel', maxlength: 25 }),
  };
  const teacherBox = h('div', { class: asTeacher ? 'teacher-box' : 'hide' }, h('label', {}, '👩‍🏫 Teacher code', f.teacherCode), h('p', { class: 'muted small' }, 'This is the TEACHER_CODE secret you set in Cloudflare.'));
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, isSignup ? 'Create my account 🚀' : 'Log in ➜');
  const form = h('form', { class: 'auth-form', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    const body = { username: f.username.value.trim().toLowerCase(), password: f.password.value };
    if (isSignup) Object.assign(body, { name: f.name.value.trim(), classCode: f.classCode.value.trim(), teacherCode: f.teacherCode.value.trim() || undefined, parentPhone: f.teacherCode.value.trim() ? undefined : f.parentPhone.value.trim() || undefined });
    try {
      await api(isSignup ? '/api/signup' : '/api/login', { method: 'POST', body });
      await loadMe(); flushQueue();
      toast(isSignup ? `Welcome, ${store.user.name}! 🎉` : `Welcome back, ${store.user.name}! 👋`, 'ok');
      go(store.user.role === 'teacher' ? '#/teacher' : '#/home');
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  } },
    isSignup ? h('label', {}, 'Your name', f.name) : null,
    h('label', {}, 'Username', f.username),
    h('label', {}, 'Password', f.password),
    isSignup && store.config.classCodeRequired ? h('label', {}, 'Class code', f.classCode) : null,
    isSignup && !asTeacher ? h('label', { class: 'parent-field' }, 'Parent\'s phone ', h('span', { class: 'muted small' }, '(optional – for progress messages)'), f.parentPhone) : null,
    isSignup ? teacherBox : null,
    err, btn,
    h('p', { class: 'center' }, isSignup ? h('span', {}, 'Already have an account? ', h('a', { href: '#/login' }, 'Log in')) : h('span', {}, 'New here? ', h('a', { href: '#/signup' }, 'Create an account'))),
    isSignup && !asTeacher ? h('p', { class: 'center' }, h('a', { href: 'javascript:void 0', onclick: (e) => { teacherBox.classList.remove('hide'); form.querySelector('.parent-field')?.remove(); e.target.closest('p').remove(); f.teacherCode.focus(); } }, '👩‍🏫 I am a teacher')) : null,
    !isSignup ? h('p', { class: 'center' }, h('a', { href: '#/signup/teacher' }, '👩‍🏫 Teacher? Create a teacher account')) : null);
  clear(app).append(h('div', { class: 'auth-page' },
    h('div', { class: 'auth-hero' },
      h('div', { class: 'hero-owl' }, '🦉'), h('h1', {}, 'English ', h('b', {}, 'Mastery')),
      h('p', {}, 'Learn to understand, think, speak, read and write in English – one fun step at a time.'),
      h('div', { class: 'hero-worlds' }, WORLDS.map((w) => h('span', { title: w.name }, w.e)))),
    h('div', { class: 'auth-card pop' }, h('h2', {}, isSignup ? (asTeacher ? 'Create a teacher account 👩‍🏫' : 'Join the class ✨') : 'Welcome back! 👋'), form)));
  (isSignup ? f.name : f.username).focus();
}

// ---------- home ----------
function homeView() {
  const p = store.progress, u = store.user;
  const nxt = nextLesson(p);
  const doneCount = Object.keys(p.lessons).length;
  const allCards = startedLessons(p).flatMap(lessonCards);
  const due = dueCards(allCards, p).length;
  const weak = weakConcepts(p, 3);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  page(
    h('section', { class: 'hello' },
      h('div', {}, h('h1', {}, `${greet}, ${u.name.split(' ')[0]}! 👋`), h('p', { class: 'muted' }, doneCount ? `You have finished ${doneCount} of ${LESSONS.length} lessons. Keep going!` : 'Ready for your first English adventure?')),
      h('div', { class: 'hello-stats' },
        h('div', { class: 'stat' }, h('b', {}, '🔥 ', u.streak || 0), h('small', {}, 'day streak')),
        h('div', { class: 'stat' }, h('b', {}, '⭐ ', u.xp || 0), h('small', {}, 'XP')),
        h('div', { class: 'stat' }, h('b', {}, '🏅 ', Object.values(p.lessons).reduce((a, l) => a + l.stars, 0)), h('small', {}, 'stars')))),
    h('section', { class: 'continue-card', onclick: () => go(`#/lesson/${nxt.id}`) },
      h('div', { class: 'cc-emoji' }, nxt.emoji),
      h('div', { class: 'cc-body' }, h('small', {}, p.lessons[nxt.id] ? 'PRACTISE AGAIN' : doneCount ? 'CONTINUE LEARNING' : 'START HERE'), h('h2', {}, nxt.title), h('p', {}, `Grade ${nxt.grade} · ${nxt.topic}`)),
      h('button', { class: 'btn btn-big btn-light' }, '▶ Play')),
    h('section', { class: 'quick-row' },
      h('a', { class: 'quick', href: '#/revision/daily' }, h('span', {}, '📅'), h('b', {}, 'Daily Challenge'), h('small', {}, '10 mixed questions')),
      h('a', { class: 'quick', href: '#/cards' }, h('span', {}, '🃏'), h('b', {}, `${due} cards due`), h('small', {}, 'Flashcard review')),
      h('a', { class: 'quick', href: '#/revision' }, h('span', {}, '🧠'), h('b', {}, weak.length ? 'Tricky: ' + CONCEPTS[weak[0]]?.label : 'Smart Revision'), h('small', {}, `${p.mistakes.length} mistakes to fix`))),
    h('h2', { class: 'section-title' }, 'Choose a world'),
    h('section', { class: 'worlds' }, WORLDS.map((w, i) => h('a', { class: 'world pop', href: `#/${w.k}`, style: { '--wc': w.c, animationDelay: i * 0.04 + 's' } }, h('span', { class: 'world-emoji' }, w.e), h('b', {}, w.name), h('small', {}, w.d)))),
  );
}

// ---------- academy ----------
function academyView() {
  const p = store.progress;
  const nxt = nextLesson(p);
  const byGrade = {};
  LESSONS.forEach((l) => (byGrade[l.grade] ||= []).push(l));
  page(worldHeader('academy'),
    ...GRADES.map(([g, grammar, practical]) => h('section', { class: 'grade-block' + (byGrade[g] ? '' : ' future') },
      h('div', { class: 'grade-head' }, h('span', { class: 'grade-badge' }, 'Grade ', g), h('div', {}, h('b', {}, grammar), h('small', { class: 'muted' }, practical))),
      byGrade[g] ? h('div', { class: 'lesson-path' }, byGrade[g].map((l) => {
        const lp = p.lessons[l.id];
        return h('a', { class: `lesson-node ${lp ? 'done' : ''} ${l.id === nxt.id ? 'current' : ''}`, href: `#/lesson/${l.id}` },
          h('span', { class: 'ln-emoji' }, l.emoji), h('div', { class: 'ln-body' }, h('b', {}, l.title), h('small', {}, l.topic)),
          lp ? stars(lp.stars) : l.id === nxt.id ? h('span', { class: 'pill pill-go' }, 'Next') : null);
      })) : h('p', { class: 'muted small' }, 'Coming soon – your teacher will unlock more lessons.'))),
    h('details', { class: 'curriculum' }, h('summary', {}, '🗺️ See the full course map (62 modules)'),
      MODULES.map(([sec, name, mods], si) => {
        const offset = MODULES.slice(0, si).reduce((a, m) => a + m[2].length, 0);
        return h('div', { class: 'mod-sec' }, h('h3', {}, `Section ${sec}: ${name}`), h('ol', { start: offset + 1 }, mods.map((m, i) => {
          const has = LESSONS.filter((l) => l.module === offset + i + 1);
          return h('li', { class: has.length ? 'has' : '' }, m, has.length ? h('span', { class: 'pill' }, has.length + ' lesson' + (has.length > 1 ? 's' : '')) : null);
        })));
      })));
}

// ---------- story land ----------
function storiesView(id) {
  if (id) {
    const l = LESSON_BY_ID[id]; if (!l) return go('#/stories');
    const box = h('div');
    page(back('#/stories', '← Story Land'), box);
    box.append(storyView(l, { onDone: () => go('#/stories') }));
    return;
  }
  page(worldHeader('stories'), h('p', { class: 'lead' }, 'Follow Ali, Sara and Ginger the cat. The stories get longer and more exciting as you learn more English!'),
    h('div', { class: 'card-grid' }, LESSONS.map((l) => h('a', { class: 'tile-card', href: `#/stories/${l.id}` },
      h('div', { class: 'tc-emoji' }, l.story.emoji), h('b', {}, l.story.title), h('small', { class: 'muted' }, `${l.story.level} · after “${l.title}”`),
      store.progress.lessons[l.id] ? h('span', { class: 'pill pill-ok' }, '✓ lesson done') : null))));
}

// ---------- conversation world ----------
function talkView(id) {
  if (id) {
    const l = LESSON_BY_ID[id]; if (!l) return go('#/talk');
    page(back('#/talk', '← Conversation World'), dialogueView(l, { standalone: true, onDone: () => go('#/talk') }));
    return;
  }
  page(worldHeader('talk'), h('p', { class: 'lead' }, 'Listen to real conversations, then take a role and speak your lines!'),
    h('div', { class: 'card-grid' }, LESSONS.map((l) => h('a', { class: 'tile-card', href: `#/talk/${l.id}` },
      h('div', { class: 'tc-emoji' }, '💬'), h('b', {}, l.dialogue.title), h('small', { class: 'muted' }, '📍 ' + l.dialogue.place)))),
    h('h2', { class: 'section-title' }, 'Basic → Advanced expressions'),
    expressionsView(EXPRESSIONS));
}

// ---------- flashcards ----------
function cardsView(mode) {
  const p = store.progress;
  const all = uniq([...startedLessons(p), nextLesson(p)]).flatMap(lessonCards);
  const box = h('div');
  if (mode === 'all') {
    page(back('#/cards', '← Flashcard Factory'), box);
    box.append(flashDeck(shuffle(all).slice(0, 25), { onDone: () => go('#/cards'), title: '🃏 All cards' }));
    return;
  }
  if (mode === 'review') {
    page(back('#/cards', '← Flashcard Factory'), box);
    box.append(flashDeck(dueCards(all, p), { onDone: () => go('#/cards'), title: '🃏 Due today' }));
    return;
  }
  const due = dueCards(all, p).length;
  const boxes = [0, 0, 0, 0, 0, 0];
  all.forEach((c) => { const s = p.cards[c.id]; if (s) boxes[s.box]++; });
  page(worldHeader('cards'),
    h('div', { class: 'big-actions' },
      h('a', { class: 'big-action', href: '#/cards/review' }, h('span', {}, '📅'), h('b', {}, `Review ${due} card${due === 1 ? '' : 's'}`), h('small', {}, 'Cards due today + new cards')),
      h('a', { class: 'big-action', href: '#/cards/all' }, h('span', {}, '🔀'), h('b', {}, 'Shuffle all'), h('small', {}, `${all.length} cards from your lessons`))),
    h('div', { class: 'panel' }, h('h3', {}, 'How well do you know your cards?'),
      h('div', { class: 'leitner' }, ['New / again', '1 day', '3 days', '1 week', '2 weeks', 'Mastered'].map((lbl, i) => h('div', { class: 'lbox' }, h('b', {}, boxes[i]), h('small', {}, lbl)))),
      h('p', { class: 'muted small' }, 'Every time you say "I know it", a card waits longer before coming back. If you forget it, it comes back tomorrow. This is called spaced repetition.')));
}

// ---------- playground ----------
const GAMES = [
  { k: 'builder', e: '🧱', n: 'Sentence Builder', d: 'Put words in the right order' },
  { k: 'hunter', e: '🔍', n: 'Word Hunter', d: 'Find nouns, verbs and more' },
  { k: 'verbs', e: '👑', n: 'Verb Master', d: 'V1, V2, V3, V4, V5' },
  { k: 'scramble', e: '🔤', n: 'Word Scramble', d: 'Unscramble the letters' },
  { k: 'match', e: '🃏', n: 'Match the Cards', d: 'Match words and pictures' },
  { k: 'guess', e: '❓', n: 'Guess the Word', d: 'Read the clue, find the word' },
  { k: 'expression', e: '✨', n: 'Expression Challenge', d: 'Pick the best thing to say' },
  { k: 'battle', e: '⚔️', n: 'Grammar Battle', d: '60 seconds – how many can you get?' },
];

function gameQuestions(k) {
  const ls = startedLessons(store.progress);
  const pool = ls.concat(LESSONS[Math.max(...ls.map((l) => l.index)) + 1] || []);
  const vocab = pool.flatMap((l) => l.vocab);
  switch (k) {
    case 'builder': return pick(pool.flatMap((l) => [...l.game.items || [], ...l.listen, ...l.speak.filter((s) => s.split(' ').length <= 9)]), 6).map((s, i) => ({ t: 'order', s, id: `game:builder:${plain(s)}`, c: ['sentence'] }));
    case 'hunter': return pick(pool.flatMap((l) => l.bank.filter((q) => q.t === 'hunt')), 8);
    case 'verbs': return verbDrill(10, 40 + ls.length * 3);
    case 'scramble': return pick(vocab.filter((v) => /^[a-z]+$/.test(v.w)), 6).map((v) => ({ t: 'scramble', w: v.w, h: `${v.e} ${v.m}`, id: `game:scramble:${v.w}`, c: ['spelling'] }));
    case 'match': return [0, 1, 2].map((r) => ({ t: 'match', q: 'Match each word to its picture.', pairs: pick(vocab, 4).map((v) => [v.w, v.e]), id: `game:match:${r}`, c: ['vocabulary'] }));
    case 'guess': return pick(vocab, 8).map((v) => ({ t: 'mcq', q: `I am ${WORD_TYPES[v.t]?.label.startsWith('A') ? 'an' : 'a'} ${(WORD_TYPES[v.t]?.label || 'word').toLowerCase()}. I mean “${v.m}”. I start with “${v.w[0]}”. What am I?`, o: uniq([v.w, ...pick(vocab.filter((x) => x.w !== v.w), 2).map((x) => x.w)]), a: v.w, id: `game:guess:${v.w}`, c: ['vocabulary'] }));
    case 'expression': {
      const all = [...EXPRESSIONS, ...LESSONS.flatMap((l) => l.expressions)];
      return pick(all, 8).map((x) => ({ t: 'mcq', q: `Which is a more advanced way to say: “${x.basic}”?`, o: uniq([x.adv, ...pick(all.filter((y) => y.adv !== x.adv), 2).map((y) => y.adv)]), a: x.adv, id: `game:expr:${x.basic}`, c: ['expressions'], x: x.note || `${x.s}: “${x.adv}”` }));
    }
    case 'battle': return mixedTest(store.progress, 40).filter((q) => q.t === 'mcq');
  }
  return [];
}

function playView(k) {
  if (k) {
    const g = GAMES.find((x) => x.k === k); if (!g) return go('#/play');
    const box = h('div');
    page(back('#/play', '← Playground'), h('h1', {}, g.e, ' ', g.n), box);
    activity(box, g.e + ' ' + g.n, () => gameQuestions(k), 'game:' + k, k === 'battle' ? { timer: 60, autoNext: true, mode: 'quiz', doneTitle: '⚔️ Battle over!' } : { doneTitle: g.n + ' complete!' });
    return;
  }
  page(worldHeader('play'), h('div', { class: 'card-grid' }, GAMES.map((g) => h('a', { class: 'tile-card game', href: `#/play/${g.k}` }, h('div', { class: 'tc-emoji' }, g.e), h('b', {}, g.n), h('small', { class: 'muted' }, g.d)))));
}

// ---------- speaking studio ----------
function speakView(k) {
  const ls = startedLessons(store.progress);
  if (k) {
    const box = h('div');
    page(back('#/speak', '← Speaking Studio'), box);
    if (k === 'repeat') activity(box, '🎤 Speak and Repeat', () => pick([...ls.flatMap((l) => l.speak), ...pick(EXPRESSIONS.map((e) => e.adv), 2)], 6).map((s) => ({ t: 'speak', s, id: `speak:${s}`, c: ['speaking'] })), 'speaking');
    else activity(box, '🎧 Listen and Type', () => pick(ls.flatMap((l) => [...l.listen, ...l.story.text.map(plain)]), 6).map((s) => ({ t: 'type', s, id: `listen:${s}`, c: ['listening'] })), 'listening');
    return;
  }
  page(worldHeader('speak'),
    !canListen() ? h('div', { class: 'notice' }, '💡 Speech recognition works best in Google Chrome or Microsoft Edge. You can still listen and practise saying the sentences aloud.') : null,
    h('div', { class: 'big-actions' },
      h('a', { class: 'big-action', href: '#/speak/repeat' }, h('span', {}, '🎤'), h('b', {}, 'Speak and Repeat'), h('small', {}, 'Listen, then say it. I will check your words!')),
      h('a', { class: 'big-action', href: '#/speak/listen' }, h('span', {}, '🎧'), h('b', {}, 'Listen and Type'), h('small', {}, 'English dictation'))),
    h('h2', { class: 'section-title' }, 'Role-play a conversation'),
    h('div', { class: 'card-grid' }, ls.map((l) => h('a', { class: 'tile-card', href: `#/talk/${l.id}` }, h('div', { class: 'tc-emoji' }, '🎭'), h('b', {}, l.dialogue.title), h('small', { class: 'muted' }, 'Choose a role and speak your lines')))));
}

// ---------- word library ----------
function libraryView() {
  const tabs = ['Words', 'Verbs V1–V5', 'Expressions', 'Idioms & Proverbs', 'Phrasal verbs', 'Confusing words'];
  let tab = 0, q = '';
  const list = h('div', { class: 'lib-list' });
  const search = h('input', { class: 'input', type: 'search', placeholder: '🔎 Search…', oninput: (e) => { q = e.target.value.toLowerCase(); render(); } });
  const tabBar = h('div', { class: 'tabs' }, tabs.map((t, i) => h('button', { class: i === 0 ? 'tab active' : 'tab', onclick: (e) => { tab = i; tabBar.querySelectorAll('.tab').forEach((b, j) => b.classList.toggle('active', j === i)); render(); } }, t)));
  const match = (...s) => !q || s.join(' ').toLowerCase().includes(q);
  const entry = (word, meaning, ex, extra) => h('div', { class: 'lib-entry' }, h('div', { class: 'lib-word' }, word, speakBtn(word)), h('div', {}, meaning), ex ? h('div', { class: 'muted small' }, '“', ex, '”') : null, extra);
  function render() {
    clear(list);
    if (tab === 0) LESSONS.flatMap((l) => l.vocab.map((v) => ({ ...v, l }))).filter((v) => match(v.w, v.m)).forEach((v) => list.append(entry(h('span', {}, v.e, ' ', v.w, ' ', h('span', { class: `w w-${v.t} small` }, WORD_TYPES[v.t]?.label)), v.m, v.ex)));
    if (tab === 1) {
      const rows = VERBS.filter((v) => match(v.v1, v.v2, v.v3));
      list.append(h('div', { class: 'table-wrap' }, h('table', { class: 'verb-table' }, h('thead', {}, h('tr', {}, ['V1 base', 'V2 past', 'V3 past participle', 'V4 -ing', 'V5 -s', ''].map((x) => h('th', {}, x)))),
        h('tbody', {}, rows.map((v) => h('tr', { class: v.irregular ? 'irr' : '' }, h('td', {}, h('b', {}, v.v1)), h('td', {}, v.v2), h('td', {}, v.v3), h('td', {}, v.v4), h('td', {}, v.v5), h('td', {}, speakBtn(`${v.v1}, ${v.v2}, ${v.v3}`))))))),
        h('p', { class: 'muted small' }, 'Highlighted rows are irregular verbs – learn them by heart!'));
    }
    if (tab === 2) [...EXPRESSIONS, ...LESSONS.flatMap((l) => l.expressions)].filter((x) => match(x.s, x.basic, x.adv)).forEach((x) => list.append(entry(x.s, h('span', {}, 'Basic: ', h('b', {}, x.basic), ' → Advanced: ', h('b', {}, x.adv)), x.note)));
    if (tab === 3) IDIOMS.filter((x) => match(x.w, x.m)).forEach((x) => list.append(entry(x.w, h('span', {}, h('span', { class: 'pill' }, x.k), ' ', x.m), x.ex)));
    if (tab === 4) PHRASAL.filter((x) => match(x.w, x.m)).forEach((x) => list.append(entry(x.w, x.m, x.ex)));
    if (tab === 5) CONFUSABLES.filter((x) => match(x.w, x.m)).forEach((x) => list.append(entry(x.w, x.m)));
    if (!list.children.length) list.append(h('p', { class: 'empty' }, 'No results.'));
  }
  render();
  page(worldHeader('library'), h('div', { class: 'lib-controls' }, tabBar, search), list);
}

// ---------- writing workshop ----------
function writeView(arg) {
  const p = store.progress;
  if (arg) {
    const prompts = writingPrompts();
    const pr = prompts[+arg]; if (!pr) return go('#/write');
    page(back('#/write', '← Writing Workshop'), writingPad({ ...pr, onDone: () => go('#/write') }));
    return;
  }
  page(worldHeader('write'),
    h('h2', { class: 'section-title' }, 'Choose a writing challenge'),
    h('div', { class: 'card-grid' }, writingPrompts().map((pr, i) => h('a', { class: 'tile-card', href: `#/write/${i}` }, h('div', { class: 'tc-emoji' }, pr.e || '📝'), h('b', {}, pr.title), h('small', { class: 'muted' }, pr.prompt)))),
    h('h2', { class: 'section-title' }, 'My writing'),
    p.writings.length ? h('div', { class: 'writings' }, p.writings.map((w) => h('div', { class: 'writing-item' },
      h('div', { class: 'muted small' }, fmtDate(w.created_at), ' · ', w.word_count, ' words', w.prompt ? ' · ' + w.prompt : ''),
      h('blockquote', {}, w.body),
      w.feedback ? h('div', { class: 'teacher-feedback' }, '👩‍🏫 Teacher: ', w.feedback) : h('div', { class: 'muted small' }, 'Waiting for teacher feedback…'))))
      : h('p', { class: 'empty' }, 'You have not written anything yet. Pick a challenge above!'));
}

function writingPrompts() {
  const ls = startedLessons(store.progress);
  return [
    { e: '🖊️', title: 'Free writing', prompt: 'Write about anything you like!', hint: 'Remember capital letters and full stops.', min: 10, words: [] },
    { e: '🌅', title: 'My day', prompt: 'Describe your day from morning to night.', hint: 'Use first, then, after that, finally.', min: 25, words: ['first', 'then', 'finally'] },
    { e: '🐾', title: 'Unfinished story', prompt: 'Ginger saw a strange light in the garden. She walked closer and…', hint: 'What happened next? Use past verbs.', min: 30, words: ['saw', 'went', 'suddenly'] },
    { e: '🖼️', title: 'Picture description', prompt: 'Imagine a busy park. Describe what people are doing.', hint: 'Use adjectives and prepositions: a tall man next to the lake…', min: 25, words: ['next to', 'under', 'big'] },
    ...ls.map((l) => ({ e: l.emoji, title: l.title, ...l.write, lessonId: l.id })),
  ];
}

// ---------- quiz arena ----------
function quizView(arg) {
  const p = store.progress;
  if (arg) {
    const box = h('div');
    if (arg === 'mixed') { page(back('#/quiz', '← Quiz Arena'), box); return activity(box, '🏆 Mixed test', () => mixedTest(p, 15), 'mixed', { mode: 'quiz', doneTitle: 'Mixed test complete!' }); }
    if (arg === 'mastery') {
      page(back('#/quiz', '← Quiz Arena'), box);
      return activity(box, '🎓 Mastery challenge', () => [...mixedTest(p, 20), ...verbDrill(5)], 'mastery', { mode: 'quiz', doneTitle: 'Mastery challenge complete!' });
    }
    const l = LESSON_BY_ID[arg]; if (!l) return go('#/quiz');
    page(back('#/quiz', '← Quiz Arena'), box);
    return activity(box, `🏆 ${l.title} quiz`, () => cumulativeQuiz(l, store.progress), 'quiz', { mode: 'quiz', lessonId: l.id, completes: true, doneTitle: 'Quiz complete!' });
  }
  page(worldHeader('quiz'),
    h('div', { class: 'big-actions' },
      h('a', { class: 'big-action', href: '#/quiz/mixed' }, h('span', {}, '🔀'), h('b', {}, 'Mixed test'), h('small', {}, '15 questions from all your lessons')),
      h('a', { class: 'big-action', href: '#/play/battle' }, h('span', {}, '⚔️'), h('b', {}, 'Grammar Battle'), h('small', {}, '60-second timed challenge')),
      h('a', { class: 'big-action', href: '#/quiz/mastery' }, h('span', {}, '🎓'), h('b', {}, 'Mastery challenge'), h('small', {}, '25 cumulative questions'))),
    h('h2', { class: 'section-title' }, 'Lesson quizzes'),
    h('div', { class: 'card-grid' }, LESSONS.map((l) => { const lp = p.lessons[l.id]; return h('a', { class: 'tile-card', href: `#/quiz/${l.id}` }, h('div', { class: 'tc-emoji' }, l.emoji), h('b', {}, l.title), lp ? h('div', {}, stars(lp.stars), h('small', { class: 'muted' }, ` best ${lp.best}%`)) : h('small', { class: 'muted' }, 'Not taken yet')); })));
}

// ---------- smart revision ----------
function revisionView(arg) {
  const p = store.progress;
  if (arg) {
    const box = h('div');
    page(back('#/revision', '← Smart Revision'), box);
    if (arg === 'mistakes') return activity(box, '🔧 Fix my mistakes', () => mistakeQuestions(store.progress, 12), 'revision:mistakes', { empty: '🎉 No mistakes to fix – great work!', doneTitle: 'Mistakes practised!' });
    if (arg === 'daily') return activity(box, '📅 Daily Challenge', () => mixedTest(store.progress, 10), 'daily', { doneTitle: 'Daily Challenge complete!' });
    if (arg === 'weak') return activity(box, '🎯 Practise weak spots', () => practiceConcepts(store.progress, weakConcepts(store.progress, 3).length ? weakConcepts(store.progress, 3) : ['noun', 'verb'], 10), 'revision:weak', { doneTitle: 'Weak spots practised!' });
    if (CONCEPTS[arg]) return activity(box, `🎯 ${CONCEPTS[arg].label}`, () => practiceConcepts(store.progress, [arg], 10), 'revision:' + arg, { doneTitle: 'Practice complete!' });
    return go('#/revision');
  }
  const weak = weakConcepts(p, 5);
  page(worldHeader('revision'),
    h('div', { class: 'big-actions' },
      h('a', { class: 'big-action', href: '#/revision/mistakes' }, h('span', {}, '🔧'), h('b', {}, `Fix my mistakes (${p.mistakes.length})`), h('small', {}, 'Answer them correctly to clear them')),
      h('a', { class: 'big-action', href: '#/revision/weak' }, h('span', {}, '🎯'), h('b', {}, 'Practise weak spots'), h('small', {}, weak.length ? weak.map((c) => CONCEPTS[c]?.label).join(', ') : 'No weak spots yet!')),
      h('a', { class: 'big-action', href: '#/revision/daily' }, h('span', {}, '📅'), h('b', {}, 'Daily Challenge'), h('small', {}, 'Mixed questions from completed lessons'))),
    knowledgeProfile(p, { link: true }));
}

export function knowledgeProfile(p, { link = false } = {}) {
  const groups = {};
  for (const [c, meta] of Object.entries(CONCEPTS)) {
    const m = mastery(p.concepts[c]);
    if (!m) continue;
    (groups[meta.group] ||= []).push([c, meta, m]);
  }
  const weak = weakConcepts(p, 2);
  if (!Object.keys(groups).length) return h('div', { class: 'panel' }, h('h3', {}, '📊 Knowledge profile'), h('p', { class: 'muted' }, 'Your skills will appear here after your first activity.'));
  return h('div', { class: 'panel' }, h('h3', {}, '📊 Knowledge profile'),
    ...Object.entries(groups).map(([g, items]) => h('div', { class: 'kp-group' }, h('h4', {}, g), items.sort((a, b) => a[2].pct - b[2].pct).map(([c, meta, m]) =>
      h(link ? 'a' : 'div', { class: 'concept-row', href: link ? `#/revision/${c}` : null },
        h('span', {}, meta.label, m.mastered ? ' 🏅' : ''), bar(m.pct, m.pct >= 80 ? 'good' : m.pct >= 55 ? 'mid' : 'low'), h('span', { class: 'muted' }, `${m.pct}%`))))),
    weak.length ? h('p', { class: 'recommend' }, '💡 Recommended revision: ', h('b', {}, weak.map((c) => CONCEPTS[c]?.label).join(' and ')), '.') : null,
    h('p', { class: 'muted small' }, 'A skill is mastered 🏅 only after many correct answers over time – one lucky answer is not enough!'));
}

// ---------- my progress ----------
function meView() {
  const p = store.progress, u = store.user;
  page(back(), h('h1', {}, '📊 My progress'),
    h('div', { class: 'hello-stats wide' },
      h('div', { class: 'stat' }, h('b', {}, Object.keys(p.lessons).length, ' / ', LESSONS.length), h('small', {}, 'lessons')),
      h('div', { class: 'stat' }, h('b', {}, '⭐ ', u.xp), h('small', {}, 'XP')),
      h('div', { class: 'stat' }, h('b', {}, '🔥 ', u.streak), h('small', {}, 'day streak')),
      h('div', { class: 'stat' }, h('b', {}, Object.keys(p.cards).length), h('small', {}, 'cards studied'))),
    knowledgeProfile(p, { link: true }),
    h('div', { class: 'panel' }, h('h3', {}, '🕒 Recent activity'),
      p.recent.length ? h('ul', { class: 'activity-list' }, p.recent.slice(0, 12).map((a) => h('li', {}, h('span', {}, activityName(a.activity), a.lesson_id && LESSON_BY_ID[a.lesson_id] ? ' · ' + LESSON_BY_ID[a.lesson_id].title : ''), h('span', { class: 'muted' }, `${a.score}/${a.total} · ${fmtAgo(a.created_at)}`)))) : h('p', { class: 'muted' }, 'Nothing yet.')));
}

export const activityName = (a) => ({ warmup: '🔄 Warm-up', practice: '✏️ Practice', game: '🎮 Game', listen: '🎧 Listen & Speak', quiz: '🏆 Quiz', story: '📖 Story', dialogue: '💬 Dialogue', writing: '📝 Writing', mixed: '🔀 Mixed test', daily: '📅 Daily challenge', mastery: '🎓 Mastery', speaking: '🎤 Speaking', listening: '🎧 Listening' })[a] || (a.startsWith('game:') ? '🎮 ' + (GAMES.find((g) => 'game:' + g.k === a)?.n || 'Game') : a.startsWith('revision') ? '🧠 Revision' : a);

function passwordView() {
  const err = h('div', { class: 'form-error' });
  const o = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' }), n = h('input', { class: 'input', type: 'password', autocomplete: 'new-password' });
  page(back(), h('div', { class: 'auth-card narrow' }, h('h2', {}, '🔑 Change password'), h('form', { class: 'auth-form', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    try { await api('/api/password', { method: 'POST', body: { oldPassword: o.value, newPassword: n.value } }); toast('Password changed ✓', 'ok'); go('#/home'); } catch (ex) { err.textContent = ex.message; }
  } }, h('label', {}, 'Old password', o), h('label', {}, 'New password', n), err, h('button', { class: 'btn btn-primary btn-block' }, 'Save'))));
}

// ---------- router ----------
async function route() {
  const [, view = '', arg = '', arg2] = location.hash.replace(/^#\/?/, '#/').split('/');
  if (!store.user) return authView(view === 'signup' ? 'signup' : 'login', arg === 'teacher');
  if (!store.progress) await loadMe();
  const isTeacher = store.user.role === 'teacher';
  switch (view) {
    case '': case 'login': case 'signup': return go(isTeacher ? '#/teacher' : '#/home');
    case 'home': return homeView();
    case 'academy': return academyView();
    case 'lesson': { const l = LESSON_BY_ID[arg]; if (!l) return go('#/academy'); const box = h('div', { class: 'lesson' }); page(box); return lessonPlayer(box, l, { go }); }
    case 'stories': return storiesView(arg);
    case 'talk': return talkView(arg);
    case 'cards': return cardsView(arg);
    case 'play': return playView(arg);
    case 'speak': return speakView(arg);
    case 'library': return libraryView();
    case 'write': return writeView(arg);
    case 'quiz': return quizView(arg);
    case 'revision': return revisionView(arg);
    case 'me': return meView();
    case 'password': return passwordView();
    case 'teacher':
      if (!isTeacher) return go('#/home');
      if (arg === 'student' && arg2) { page(h('div', { id: 'teacher' })); return teacherStudent(document.getElementById('teacher'), +arg2, { go }); }
      page(h('div', { id: 'teacher' })); return teacherOverview(document.getElementById('teacher'), { go });
    default: return go('#/home');
  }
}

window.addEventListener('hashchange', route);
onChange((st) => {
  if (!st.user) return;
  const x = document.getElementById('pill-xp'), k = document.getElementById('pill-streak');
  if (x) x.textContent = '⭐ ' + (st.user.xp || 0);
  if (k) k.textContent = '🔥 ' + (st.user.streak || 0);
});

(async function boot() {
  app.append(h('div', { class: 'boot' }, h('div', { class: 'hero-owl bounce' }, '🦉'), h('p', {}, 'Loading…')));
  store.config = await api('/api/config').catch(() => ({}));
  await loadMe();
  if (store.user) flushQueue();
  route();
})();
