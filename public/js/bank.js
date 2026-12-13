// Course index, markup parser, question bank, generators and the cumulative (spiral) selection logic
import g1 from './content/lessons-g1.js';
import g2 from './content/lessons-g2.js';
import g3 from './content/lessons-g3.js';
import { VERBS, WORD_TYPES } from './content/library.js';

export const LESSONS = [...g1, ...g2, ...g3];
export const LESSON_BY_ID = Object.fromEntries(LESSONS.map((l, i) => [l.id, Object.assign(l, { index: i })]));

// ---------- helpers ----------
export const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const pick = (a, n) => shuffle(a).slice(0, n);
export const uniq = (a) => [...new Set(a)];

// ---------- markup: word_tag ----------
const TAG_RE = /([A-Za-z0-9'’~-]+)_(adj|adv|prep|art|conj|int|pn|hv|n|v)(?![A-Za-z])/g;
export function parse(text) {
  const out = []; let last = 0; let m;
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[1].replace(/~/g, ' '), tag: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
export const plain = (text) => parse(text).map((s) => s.text).join('');
const sameType = (tag, k) => tag === k || (k === 'v' && tag === 'hv');

// ---------- normalise authored questions ----------
function norm(q, lessonId, section, i) {
  const n = { ...q, id: `${lessonId}:${section}:${i}`, lessonId };
  n.t = n.t || 'mcq';
  if (n.t === 'fill') n.t = 'mcq', n.blank = true;
  n.c = n.c && n.c.length ? n.c : ['vocabulary'];
  return n;
}

// ---------- generators ----------
export function huntQuestion(sentence, k, id, lessonId, extraConcepts = []) {
  const toks = parse(sentence);
  if (!toks.some((t) => t.tag && sameType(t.tag, k))) return null;
  const concept = { n: 'noun', pn: 'pronoun', v: 'verb', hv: 'verb', adj: 'adjective', adv: 'adverb', prep: 'preposition', art: 'article', conj: 'conjunction', int: 'pos' }[k];
  return { t: 'hunt', s: sentence, k, id, lessonId, c: uniq([concept, ...extraConcepts]) };
}

function whichWordQuestion(sentence, id, lessonId, known, seed = 0) {
  const toks = parse(sentence).filter((t) => t.tag);
  const types = uniq(toks.map((t) => (t.tag === 'hv' ? 'v' : t.tag))).filter((k) => known.includes(k));
  if (types.length < 2) return null;
  const k = types[seed % types.length];
  const right = toks.filter((t) => sameType(t.tag, k));
  const wrong = toks.filter((t) => !sameType(t.tag, k));
  if (!right.length || wrong.length < 2) return null;
  const a = right[0].text;
  return { t: 'mcq', id, lessonId, q: `In "${plain(sentence)}", which word is ${WORD_TYPES[k].label.startsWith('A') ? 'an' : 'a'} ${WORD_TYPES[k].label.toLowerCase()}?`,
    o: uniq([a, ...pick(wrong.map((w) => w.text), 2)]), a, c: [{ n: 'noun', pn: 'pronoun', v: 'verb', adj: 'adjective', adv: 'adverb', prep: 'preposition', art: 'article', conj: 'conjunction' }[k] || 'pos'] };
}

const ALL_VOCAB = [];
function vocabQuestions(lesson) {
  return lesson.vocab.map((v, i) => {
    const others = ALL_VOCAB.filter((x) => x.w !== v.w).map((x) => x.m);
    return { t: 'mcq', id: `${lesson.id}:vocab:${i}`, lessonId: lesson.id, q: `${v.e}  What does "${v.w}" mean?`, o: [v.m, ...pick(others, 2)], a: v.m, c: ['vocabulary'], say: v.w };
  });
}

export function verbQuestion(v, form) {
  const labels = { v2: 'V2 (past simple)', v3: 'V3 (past participle)', v4: 'V4 (-ing form)', v5: 'V5 (-s form)' };
  const wrong = uniq([v.v1 + 'ed', v.v1 + 's', v.v2, v.v3, v.v4, v.v1 + 'en', v.v1]).filter((x) => x !== v[form]);
  return { t: 'mcq', id: `verb:${v.v1}:${form}`, lessonId: null, q: `What is the ${labels[form]} of "${v.v1}"?`, o: [v[form], ...pick(wrong, 2)], a: v[form], c: ['verb-forms'], x: `${v.v1} · ${v.v2} · ${v.v3} · ${v.v4} · ${v.v5}` };
}

// ---------- build banks ----------
export const QUESTIONS = new Map();
const add = (q) => { if (q) QUESTIONS.set(q.id, q); return q; };

for (const l of LESSONS) ALL_VOCAB.push(...l.vocab);
for (const l of LESSONS) {
  l.practiceQs = l.practice.map((q, i) => add(norm(q, l.id, 'p', i)));
  l.quizQs = l.quiz.map((q, i) => add(norm(q, l.id, 'q', i)));
  l.storyQs = l.story.questions.map((q, i) => add(norm({ c: ['comprehension'], ...q }, l.id, 's', i)));
  l.replyQs = (l.dialogue.replies || []).map((q, i) => add(norm({ c: ['conversation'], ...q }, l.id, 'd', i)));
  l.vocabQs = vocabQuestions(l).map(add);
  l.genQs = [];
  const sentences = [...l.story.text, ...l.learn.flatMap((s) => s.examples || []).filter((e) => /[.!?]$/.test(e.trim()))];
  sentences.forEach((s, i) => {
    for (const k of l.story.hunt || l.known) l.genQs.push(add(huntQuestion(s, k, `${l.id}:gh:${i}:${k}`, l.id)));
    l.genQs.push(add(whichWordQuestion(s, `${l.id}:gw:${i}`, l.id, l.known, i)));
  });
  l.genQs = l.genQs.filter(Boolean);
  if (l.story.sequence) l.seqQ = add({ t: 'sequence', id: `${l.id}:seq`, lessonId: l.id, items: l.story.text.map(plain), c: ['comprehension'], q: 'Put the story in the right order.' });
  l.bank = [...l.practiceQs, ...l.quizQs, ...l.storyQs, ...l.replyQs, ...l.vocabQs, ...l.genQs].filter((q) => q.t !== 'type' && q.t !== 'speak');
}
for (const v of VERBS) for (const f of ['v2', 'v3', 'v4', 'v5']) add(verbQuestion(v, f));

export const getQuestion = (id) => QUESTIONS.get(id);

// ---------- flashcards ----------
export function lessonCards(l) {
  return [
    ...l.cards.map((c) => ({ id: `${l.id}:${c.id}`, front: c.f, back: c.b, lessonId: l.id, kind: 'rule' })),
    ...l.vocab.map((v) => ({ id: `${l.id}:w:${v.w}`, front: `${v.e} ${v.w}`, back: `${v.m}\n“${v.ex}”`, say: v.w, lessonId: l.id, kind: 'word' })),
  ];
}

// ---------- progress helpers ----------
export function startedLessons(progress) {
  const done = LESSONS.filter((l) => progress.lessons[l.id]);
  return done.length ? done : [LESSONS[0]];
}
export function nextLesson(progress) {
  return LESSONS.find((l) => !progress.lessons[l.id]) || LESSONS[LESSONS.length - 1];
}
export function mastery(stat) {
  if (!stat || !stat.total) return null;
  return { pct: Math.round(stat.ema * 100), total: stat.total, mastered: stat.total >= 5 && stat.ema >= 0.85, weak: stat.total >= 2 && stat.ema < 0.6 };
}
export function weakConcepts(progress, n = 3) {
  return Object.entries(progress.concepts)
    .filter(([, s]) => s.total >= 2 && s.ema < 0.8)
    .sort((a, b) => a[1].ema - b[1].ema)
    .slice(0, n).map(([c]) => c);
}

// Questions across a set of lessons, biased toward weak concepts, never repeating ids.
function drawFrom(lessons, n, weak, used) {
  const pool = lessons.flatMap((l) => l.bank).filter((q) => !used.has(q.id));
  const weakPool = shuffle(pool.filter((q) => q.c.some((c) => weak.includes(c))));
  const rest = shuffle(pool.filter((q) => !q.c.some((c) => weak.includes(c))));
  const out = [];
  let hunts = 0;
  const ordered = [...weakPool.slice(0, Math.ceil(n / 2)), ...rest, ...weakPool.slice(Math.ceil(n / 2))];
  for (const pass of [0, 1]) for (const q of ordered) {
    if (out.length >= n) break;
    if (used.has(q.id)) continue;
    if (pass === 0 && q.t === 'hunt' && hunts >= Math.max(1, Math.floor(n * 0.35))) continue;
    if (q.t === 'hunt') hunts++;
    out.push(q); used.add(q.id);
  }
  return out;
}

// Warm-up: short revision of earlier lessons
export function warmup(lesson, progress, n = 4) {
  const prev = LESSONS.slice(0, lesson.index);
  if (!prev.length) return [];
  return drawFrom(prev, n, weakConcepts(progress, 4), new Set());
}

// Cumulative quiz: ~40% new · 30% recent · 30% older (adjusted for weak concepts)
export function cumulativeQuiz(lesson, progress) {
  const used = new Set();
  const weak = weakConcepts(progress, 4);
  const prev = LESSONS.slice(0, lesson.index);
  const recent = prev.slice(-2), older = prev.slice(0, -2);
  const fresh = [...lesson.quizQs];
  fresh.forEach((q) => used.add(q.id));
  if (!prev.length) return [...shuffle(fresh), ...drawFrom([{ bank: lesson.practiceQs.concat(lesson.genQs) }], 4, weak, used)];
  const nRecent = older.length ? 3 : 4, nOlder = older.length ? 3 : 0;
  return [...shuffle([...fresh, ...drawFrom(recent, nRecent, weak, used), ...drawFrom(older, nOlder, weak, used)])];
}

export function mixedTest(progress, n = 15) {
  return drawFrom(startedLessons(progress), n, weakConcepts(progress, 4), new Set());
}

export function practiceConcepts(progress, concepts, n = 10) {
  const lessons = LESSONS.slice(0, Math.max(...startedLessons(progress).map((l) => l.index)) + 2);
  const pool = shuffle(lessons.flatMap((l) => l.bank).filter((q) => q.c.some((c) => concepts.includes(c))));
  if (concepts.includes('verb-forms')) pool.push(...pick(VERBS.slice(0, 40), 6).map((v) => QUESTIONS.get(`verb:${v.v1}:${pick(['v2', 'v3'], 1)[0]}`)));
  return shuffle(pool).slice(0, n);
}

export function mistakeQuestions(progress, n = 12) {
  return progress.mistakes.map((m) => getQuestion(m.qid)).filter(Boolean).slice(0, n);
}

export function verbDrill(n = 10, upto = 60) {
  return pick(VERBS.slice(0, upto), n).map((v) => QUESTIONS.get(`verb:${v.v1}:${pick(['v2', 'v3', 'v2', 'v4', 'v5'], 1)[0]}`));
}
