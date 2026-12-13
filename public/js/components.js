// Reusable learning components: learn cards, vocabulary, flashcards, dialogue, story, writing
import { h, clear, speakBtn, marked, legend, toast, bar } from './ui.js';
import { plain, parse, shuffle, huntQuestion, lessonCards, pick, getQuestion } from './bank.js';
import { runQuestions, summary } from './engine.js';
import { speak, speakQueued, stopSpeaking, sfx } from './speech.js';
import { api, submitResults, reviewCard, store } from './api.js';

const KNOWN_ORDER = ['n', 'pn', 'v', 'adj', 'art', 'adv', 'prep', 'conj'];

// ---------- Learn ----------
export function learnView(lesson, { onNext } = {}) {
  let colors = true;
  const known = lesson.known;
  const body = h('div', { class: 'learn-cards' });
  const render = () => {
    clear(body);
    lesson.learn.forEach((s, i) => body.append(h('div', { class: 'learn-card pop', style: { animationDelay: i * 0.08 + 's' } },
      h('h3', {}, s.title), h('p', {}, s.text),
      s.examples ? h('ul', { class: 'examples' }, s.examples.map((e) => h('li', {}, marked(e, { colors, known: KNOWN_ORDER.concat('hv') }), speakBtn(plain(e))))) : null,
      s.tip ? h('div', { class: 'tip' }, '💡 ', s.tip) : null)));
  };
  render();
  return h('div', { class: 'step' },
    h('div', { class: 'intro-bubble' }, h('span', { class: 'mascot' }, '🦉'), h('p', {}, lesson.intro), speakBtn(lesson.intro)),
    h('div', { class: 'row-between' }, legend(known.filter((k) => KNOWN_ORDER.includes(k))),
      h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { colors = e.target.checked; render(); } }), ' Grammar colours')),
    body, onNext ? h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-primary', onclick: onNext }, 'Next: New words ➜')) : null);
}

// ---------- Vocabulary ----------
export function vocabView(lesson, { onNext } = {}) {
  return h('div', { class: 'step' },
    h('p', { class: 'lead' }, 'Tap a card to hear the word. Try to use each word in your own sentence!'),
    h('div', { class: 'vocab-grid' }, lesson.vocab.map((v) => h('button', { class: `vocab-card t-${v.t}`, onclick: () => { speak(v.w); setTimeout(() => speakQueued(v.ex), 50); } },
      h('div', { class: 'v-emoji' }, v.e), h('div', { class: 'v-word' }, v.w), h('div', { class: `v-type w w-${v.t}` }, ({ n: 'noun', v: 'verb', pn: 'pronoun', adj: 'adjective', adv: 'adverb', prep: 'preposition', conj: 'conjunction', art: 'article' })[v.t] || ''),
      h('div', { class: 'v-meaning' }, v.m), h('div', { class: 'v-ex' }, '“' + v.ex + '”')))),
    onNext ? h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-primary', onclick: onNext }, 'Next: Flashcards ➜')) : null);
}

// ---------- Flashcards ----------
export function flashDeck(cards, { onDone, title = 'Flashcards' } = {}) {
  const root = h('div', { class: 'step deck' });
  if (!cards.length) { root.append(h('p', { class: 'empty' }, '🎉 No cards to review right now. Come back later!')); return root; }
  let i = 0, mastered = 0;
  const again = [];
  const queue = [...cards];
  const show = () => {
    if (i >= queue.length) {
      clear(root).append(h('div', { class: 'summary pop' }, h('div', { class: 'big-emoji' }, '🃏'), h('h2', {}, 'Deck finished!'),
        h('p', {}, `${mastered} of ${cards.length} cards: "I know it"`), again.length ? h('p', { class: 'muted' }, `${again.length} card(s) will come back soon.`) : null,
        onDone ? h('div', { class: 'q-actions center' }, h('button', { class: 'btn btn-primary', onclick: onDone }, 'Continue ➜')) : null));
      return;
    }
    const c = queue[i];
    const card = h('div', { class: 'flash', tabindex: 0, role: 'button', 'aria-label': 'Flip card', onclick: () => { card.classList.toggle('flipped'); sfx.flip(); } },
      h('div', { class: 'flash-inner' },
        h('div', { class: 'flash-face flash-front' }, h('small', {}, c.kind === 'word' ? 'WORD' : 'QUESTION'), h('div', { class: 'flash-text' }, c.front), h('small', { class: 'muted' }, 'Tap to reveal answer')),
        h('div', { class: 'flash-face flash-back' }, h('small', {}, 'ANSWER'), h('div', { class: 'flash-text' }, c.back))));
    card.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); card.click(); } };
    const rate = async (known) => {
      if (known) mastered++; else again.push(c);
      reviewCard(c.id, known);
      i++; show();
    };
    clear(root).append(
      h('div', { class: 'row-between' }, h('strong', {}, title), h('span', { class: 'muted' }, `${i + 1} / ${queue.length} · ${mastered} mastered`)),
      bar((i / queue.length) * 100), card,
      h('div', { class: 'q-actions center' }, speakBtn(c.say || c.front.replace(/[^\w\s'?.,]/g, '')), h('button', { class: 'btn btn-warn', onclick: () => rate(false) }, '↺ Review again'), h('button', { class: 'btn btn-ok', onclick: () => rate(true) }, '✓ I know it')));
  };
  show();
  return root;
}

export function dueCards(cards, progress, max = 20) {
  const now = Date.now();
  const due = cards.filter((c) => progress.cards[c.id] && progress.cards[c.id].due <= now);
  const fresh = cards.filter((c) => !progress.cards[c.id]);
  return [...shuffle(due), ...fresh.slice(0, 10)].slice(0, max);
}

// ---------- Dialogue ----------
export function dialogueView(lesson, { onDone, standalone = false } = {}) {
  const d = lesson.dialogue;
  const root = h('div', { class: 'step' });
  const speakers = [...new Set(d.lines.map((l) => l[0]))];
  let role = null, shown = 0, playing = false;
  const chat = h('div', { class: 'chat' });
  const side = (who) => (who === speakers[0] ? 'left' : 'right');
  const avatar = (who) => ({ Ali: '👦', Sara: '👧', Teacher: '👩‍🏫', Mother: '👩', Farmer: '👨‍🌾', Baker: '👨‍🍳', Shopkeeper: '🧑‍💼' })[who] || '🙂';

  function bubble(line, idx) {
    const [who, text] = line;
    const mine = role === who;
    const b = h('div', { class: `bubble ${side(who)} ${mine ? 'mine' : ''} pop` }, h('span', { class: 'avatar' }, avatar(who)),
      h('div', {}, h('div', { class: 'who' }, who + (mine ? ' (you)' : '')), h('div', { class: 'said' }, mine ? h('span', { class: 'your-line' }, '🎤 Your line: ', h('b', {}, text)) : text)),
      speakBtn(text, { who }));
    b.dataset.idx = idx;
    return b;
  }
  const renderUpTo = (n) => { clear(chat); d.lines.slice(0, n).forEach((l, k) => chat.append(bubble(l, k))); chat.lastChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const nextLine = () => {
    if (shown >= d.lines.length) return;
    shown++; renderUpTo(shown);
    const [who, text] = d.lines[shown - 1];
    if (role !== who) speak(text, { who });
    if (shown >= d.lines.length) after.classList.remove('hide');
  };
  const playAll = () => {
    if (playing) return; playing = true; stopSpeaking(); shown = 0; renderUpTo(0);
    const step = () => {
      if (shown >= d.lines.length) { playing = false; after.classList.remove('hide'); return; }
      shown++; renderUpTo(shown);
      const [who, text] = d.lines[shown - 1];
      chat.lastChild.classList.add('talking');
      if (role === who) setTimeout(step, 2500 + text.length * 60); // give the student time to say their line
      else speakQueued(text, { who, onend: () => setTimeout(step, 250) });
    };
    step();
  };

  const roleBar = h('div', { class: 'role-bar' }, 'Role-play: ', speakers.map((s) => h('button', { class: 'chip', onclick: (e) => { role = role === s ? null : s; roleBar.querySelectorAll('.chip').forEach((c) => c.classList.toggle('sel', c.textContent === role)); renderUpTo(shown); } }, s)));
  const after = h('div', { class: 'after-dialogue hide' });
  if (d.replies?.length) after.append(h('button', { class: 'btn btn-primary', onclick: () => yourTurn() }, '💬 Your turn: answer like ' + speakers[1] + ' ➜'));
  else if (onDone) after.append(h('button', { class: 'btn btn-primary', onclick: onDone }, 'Continue ➜'));

  function yourTurn() {
    const box = h('div');
    clear(root).append(box);
    runQuestions(box, lesson.replyQs, { title: '💬 Conversation Simulator', onDone: async (results) => {
      const r = await submitResults({ activity: 'dialogue', lessonId: lesson.id, results });
      clear(root).append(summary(results, { title: 'Conversation complete', xp: r?.xp, onContinue: onDone, onRetry: () => yourTurn() }), expressionsView(lesson.expressions));
    } });
  }

  root.append(
    h('div', { class: 'scene' }, h('span', { class: 'scene-tag' }, '📍 ', d.place), h('h3', {}, d.title)),
    h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-big', onclick: playAll }, '▶ Play conversation'), h('button', { class: 'btn btn-ghost', onclick: nextLine }, 'Next line ➜')),
    roleBar, chat, after,
    expressionsView(lesson.expressions));
  if (standalone) nextLine();
  return root;
}

export function expressionsView(list) {
  if (!list?.length) return null;
  return h('div', { class: 'expressions' }, h('h3', {}, '✨ Useful expressions'),
    h('div', { class: 'expr-grid' }, list.map((x) => h('div', { class: 'expr' },
      h('div', { class: 'expr-sit' }, x.s, x.f ? h('span', { class: 'pill' }, x.f) : null),
      h('div', { class: 'expr-row' }, h('span', { class: 'lvl' }, 'Basic'), h('span', {}, x.basic), speakBtn(x.basic)),
      h('div', { class: 'expr-row adv' }, h('span', { class: 'lvl' }, 'Advanced'), h('span', {}, x.adv), speakBtn(x.adv)),
      x.note ? h('div', { class: 'muted small' }, x.note) : null))));
}

// ---------- Story ----------
export function storyQuestions(lesson) {
  const qs = [...lesson.storyQs];
  const types = (lesson.story.hunt || []).filter((k) => lesson.known.includes(k));
  pick(types, 2).forEach((k) => {
    const idxs = lesson.story.text.map((s, i) => [s, i]).filter(([s]) => parse(s).some((t) => t.tag === k || (k === 'v' && t.tag === 'hv')));
    const [s, i] = pick(idxs, 1)[0] || [];
    if (s) qs.push(huntQuestion(s, k, `${lesson.id}:gh:${i}:${k}`, lesson.id));
  });
  if (lesson.seqQ) qs.push(lesson.seqQ);
  return qs.filter(Boolean);
}

export function storyView(lesson, { onDone } = {}) {
  const st = lesson.story;
  let colors = false;
  const root = h('div', { class: 'step' });
  const text = h('div', { class: 'story-text' });
  const renderText = () => { clear(text); st.text.forEach((s, i) => text.append(h('p', { 'data-i': i }, marked(s, { colors, known: lesson.known.concat('hv') }), ' '))); };
  const readAloud = () => {
    stopSpeaking();
    st.text.forEach((s, i) => speakQueued(plain(s), { rate: 0.85, onend: () => { text.querySelector(`[data-i="${i}"]`)?.classList.remove('reading'); text.querySelector(`[data-i="${i + 1}"]`)?.classList.add('reading'); } }));
    text.querySelector('[data-i="0"]')?.classList.add('reading');
  };
  renderText();
  const start = () => {
    stopSpeaking();
    const box = h('div');
    clear(root).append(box);
    runQuestions(box, storyQuestions(lesson), { title: '📖 ' + st.title + ' – questions', onDone: async (results) => {
      const r = await submitResults({ activity: 'story', lessonId: lesson.id, results });
      clear(root).append(summary(results, { title: 'Story complete', xp: r?.xp, onContinue: onDone, onRetry: start }),
        h('div', { class: 'creative' }, h('h3', {}, '✍️ Be creative'), h('p', {}, 'Can you think of a different ending? Tell it to a friend, or write it in the Writing Workshop!')));
    } });
  };
  root.append(
    h('div', { class: 'story-card' },
      h('div', { class: 'story-head' }, h('span', { class: 'story-emoji' }, st.emoji), h('div', {}, h('small', { class: 'muted' }, st.level), h('h2', {}, st.title))),
      h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-big', onclick: readAloud }, '🔊 Read to me'), h('button', { class: 'btn btn-ghost', onclick: stopSpeaking }, '⏹ Stop'),
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', onchange: (e) => { colors = e.target.checked; renderText(); } }), ' Show grammar colours')),
      text, legend(lesson.known)),
    h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-primary', onclick: start }, 'I\'ve read it – ask me questions! ➜')));
  return root;
}

// ---------- Writing ----------
export function checkWriting(text, { min = 5, words = [] } = {}) {
  const t = text.trim();
  const wc = t ? t.split(/\s+/).length : 0;
  const sentences = t.split(/(?<=[.!?])\s+/).filter(Boolean);
  const used = words.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t));
  return [
    { ok: wc >= min, label: `At least ${min} words (${wc})` },
    { ok: sentences.length > 0 && sentences.every((s) => /^["“']?[A-Z0-9]/.test(s)), label: 'Every sentence starts with a capital letter' },
    { ok: /[.!?]["”']?$/.test(t), label: 'Ends with . ! or ?' },
    { ok: !/(^|\s)i(\s|'|’|$)/.test(t), label: 'The word "I" is a capital letter' },
    ...(words.length ? [{ ok: used.length >= 1, label: `Uses a target word (${used.length ? used.join(', ') : 'none yet'})` }] : []),
  ];
}

export function writingPad({ prompt, hint, min = 5, words = [], lessonId = null, onDone }) {
  const root = h('div', { class: 'step writing' });
  const ta = h('textarea', { class: 'input writing-area', rows: 7, placeholder: 'Start writing here…', spellcheck: 'true' });
  const checks = h('ul', { class: 'checklist' });
  const chips = h('div', { class: 'target-words' }, words.map((w) => h('span', { class: 'chip small', 'data-w': w }, w)));
  const update = () => {
    const res = checkWriting(ta.value, { min, words });
    clear(checks).append(...res.map((c) => h('li', { class: c.ok ? 'ok' : '' }, c.ok ? '✅ ' : '⬜ ', c.label)));
    chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('sel', new RegExp(`\\b${c.dataset.w}\\b`, 'i').test(ta.value)));
    return res;
  };
  ta.addEventListener('input', update);
  update();
  const submit = h('button', { class: 'btn btn-primary', onclick: async () => {
    const res = update();
    if (ta.value.trim().split(/\s+/).length < 2) return toast('Write a little more first! ✏️', 'warn');
    submit.disabled = true;
    try {
      await api('/api/writing', { method: 'POST', body: { lessonId, prompt, text: ta.value } });
      const allOk = res.every((c) => c.ok);
      const r = await submitResults({ activity: 'writing', lessonId, results: [{ qid: null, concepts: ['writing'], correct: allOk, prompt }], xp: 20 + (allOk ? 20 : 0) });
      clear(root).append(h('div', { class: 'summary pop' }, h('div', { class: 'big-emoji' }, allOk ? '🏅' : '📝'), h('h2', {}, 'Writing saved!'),
        h('p', {}, allOk ? 'Your writing passed every check. Your teacher can read it now.' : 'Saved! Look at the checklist to make it even better next time.'),
        h('div', { class: 'xp-chip' }, `+${r?.xp || 20} XP`), h('blockquote', { class: 'my-writing' }, ta.value),
        h('div', { class: 'q-actions center' }, speakBtn(ta.value, {}, 'Read my writing'), onDone ? h('button', { class: 'btn btn-primary', onclick: onDone }, 'Continue ➜') : null)));
    } catch (e) { toast(e.message, 'error'); submit.disabled = false; }
  } }, 'Save my writing ✓');
  root.append(h('div', { class: 'prompt-card' }, h('h3', {}, '📝 ', prompt), hint ? h('p', { class: 'muted' }, hint) : null, words.length ? h('div', {}, h('small', {}, 'Try to use: '), chips) : null),
    ta, checks, h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => speak(ta.value || 'Nothing written yet') }, '🔊 Read it back'),
      onDone ? h('button', { class: 'btn btn-ghost', onclick: onDone }, 'Skip for now') : null, submit));
  return root;
}

export { lessonCards };
