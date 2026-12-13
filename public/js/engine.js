// Activity engine: renders any list of questions one at a time, gives feedback, collects results.
import { h, clear, speakBtn, marked, bar, confetti } from './ui.js';
import { parse, plain, shuffle } from './bank.js';
import { WORD_TYPES, CONCEPTS } from './content/library.js';
import { speak, sfx, canListen, listen, compareSpeech, normalise } from './speech.js';

const PRAISE = ['Great job! 🌟', 'Brilliant! 🎉', 'Well done! 👏', 'Super! 🚀', 'Excellent! 🏅', 'You got it! ✨', 'Fantastic! 🌈', 'Correct! 💪'];
const ENCOURAGE = ['Not quite – keep going! 💪', 'Almost! Let\'s learn from this. 🙂', 'Good try! Look at the answer. 👀', 'Mistakes help us learn! 🌱'];
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const sameType = (tag, k) => tag === k || (k === 'v' && tag === 'hv');

export function runQuestions(root, questions, opts = {}) {
  const { title = 'Practice', mode = 'practice', onDone, timer = 0, autoNext = false } = opts;
  const qs = questions.filter(Boolean);
  const results = [];
  let i = 0, timeLeft = timer, tick = null, finished = false;

  const counter = h('span', { class: 'q-counter' });
  const scoreEl = h('span', { class: 'q-score' });
  const timerEl = timer ? h('span', { class: 'q-timer' }) : null;
  const progress = bar(0, 'q-progress');
  const stage = h('div', { class: 'q-stage' });
  const wrap = h('div', { class: 'activity' },
    h('div', { class: 'q-head' }, h('strong', { class: 'q-title' }, title), h('span', { class: 'q-meta' }, timerEl, scoreEl, counter)),
    progress, stage);
  clear(root).append(wrap);

  if (timer) {
    tick = setInterval(() => {
      timeLeft--; timerEl.textContent = `⏱ ${timeLeft}s`;
      if (timeLeft <= 10) timerEl.classList.add('hurry');
      if (timeLeft <= 0) finish();
    }, 1000);
    timerEl.textContent = `⏱ ${timeLeft}s`;
  }

  function finish() {
    if (finished) return;
    finished = true;
    clearInterval(tick);
    onDone && onDone(results);
  }

  function show() {
    if (finished) return;
    if (i >= qs.length) return finish();
    const q = qs[i];
    counter.textContent = `${i + 1} / ${qs.length}`;
    const right = results.filter((r) => r.correct).length;
    scoreEl.textContent = `⭐ ${right}`;
    progress.firstChild.style.width = (i / qs.length) * 100 + '%';
    const area = h('div', { class: 'q-area' });
    const feedback = h('div', { class: 'q-feedback', 'aria-live': 'polite' });
    const hintBox = h('div', { class: 'q-hint' });
    const card = h('div', { class: 'q-card pop' }, area, hintBox, feedback);
    clear(stage).append(card);
    if (q.h && mode === 'practice') hintBox.append(h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => { e.target.replaceWith(h('span', {}, '💡 ' + q.h)); } }, '💡 Need a hint?'));

    let answered = false;
    const answer = (correct, given = '', expected = '') => {
      if (answered) return; answered = true;
      if (correct !== null) results.push({ qid: q.id, lessonId: q.lessonId, concepts: q.c, correct: !!correct, given: String(given), expected: String(expected), prompt: promptText(q) });
      hintBox.remove();
      if (correct) sfx.correct(); else if (correct === false) sfx.wrong();
      const why = !correct && q.why && q.why[given];
      clear(feedback).classList.add(correct ? 'ok' : correct === false ? 'bad' : 'neutral');
      feedback.append(
        h('div', { class: 'fb-title' }, correct ? rand(PRAISE) : correct === false ? rand(ENCOURAGE) : 'Nice speaking! 🎤'),
        correct === false && expected ? h('div', { class: 'fb-answer' }, 'Answer: ', h('b', {}, expected)) : null,
        why ? h('div', { class: 'fb-why' }, '🔎 ', why) : null,
        q.x ? h('div', { class: 'fb-x' }, '📘 ', q.x) : null,
        correct === false && q.c ? h('div', { class: 'fb-concepts' }, 'Skill: ', q.c.map((c) => CONCEPTS[c]?.label || c).join(', '), ' – added to your Smart Revision.') : null,
      );
      const next = () => { i++; show(); };
      if (autoNext) setTimeout(next, correct ? 500 : 1300);
      else {
        const nb = h('button', { class: 'btn btn-primary btn-next', onclick: next }, i + 1 < qs.length ? 'Next ➜' : 'Finish 🏁');
        feedback.append(nb); setTimeout(() => nb.focus({ preventScroll: true }), 50);
      }
    };
    (RENDER[q.t] || RENDER.mcq)(q, area, answer);
  }
  show();
  return { stop: () => { finished = true; clearInterval(tick); } };
}

export function promptText(q) {
  if (q.t === 'hunt') return `Find the ${WORD_TYPES[q.k].plural}: ${plain(q.s)}`;
  if (q.t === 'order') return `Build: ${q.s}`;
  if (q.t === 'type') return `Listen and type: ${q.s}`;
  if (q.t === 'speak') return `Say: ${q.s}`;
  if (q.t === 'scramble') return `Spell: ${q.w}`;
  if (q.t === 'match') return q.q || 'Match the pairs';
  if (q.t === 'sequence') return q.q || 'Put in order';
  return q.q;
}

function promptEl(q) {
  if (!q.blank) return h('span', {}, q.q);
  const parts = q.q.split('___');
  return h('span', {}, parts.flatMap((p, j) => (j ? [h('span', { class: 'blank' }, '?'), p] : [p])));
}

const RENDER = {
  mcq(q, area, answer) {
    const p = promptEl(q);
    area.append(h('div', { class: 'q-prompt' }, p, speakBtn(q.say || q.q.replace(/___/g, 'blank'))));
    const grid = h('div', { class: 'options' });
    for (const o of shuffle(q.o)) {
      const b = h('button', { class: 'option', onclick: () => {
        grid.querySelectorAll('button').forEach((x) => { x.disabled = true; if (x.dataset.v === q.a) x.classList.add('correct'); });
        if (o !== q.a) b.classList.add('wrong');
        const blank = p.querySelector('.blank'); if (blank) { blank.textContent = q.a; blank.classList.add('filled'); }
        answer(o === q.a, o, q.a);
      } }, o);
      b.dataset.v = o;
      grid.append(b);
    }
    area.append(grid);
  },

  hunt(q, area, answer) {
    const t = WORD_TYPES[q.k];
    area.append(h('div', { class: 'q-prompt' }, '🔍 Word Hunter: tap all the ', h('b', { class: `w w-${q.k}` }, t.plural), '!', h('div', { class: 'q-sub' }, `(${t.label}: ${t.q})`)));
    const line = h('div', { class: 'hunt-line' });
    const chips = [];
    for (const seg of parse(q.s)) {
      if (seg.tag) chips.push(addChip(seg.text, sameType(seg.tag, q.k)));
      else for (const part of seg.text.split(/(\s+)/)) {
        const m = part.match(/^([^A-Za-z0-9]*)([A-Za-z0-9'’-]+)([^A-Za-z0-9]*)$/);
        if (m) { if (m[1]) line.append(m[1]); chips.push(addChip(m[2], false)); if (m[3]) line.append(m[3]); }
        else line.append(part);
      }
    }
    function addChip(text, target) {
      const c = h('button', { class: 'chip', onclick: () => { c.classList.toggle('sel'); sfx.tap(); } }, text);
      c.dataset.target = target ? '1' : '';
      line.append(c);
      return c;
    }
    const check = h('button', { class: 'btn btn-primary', onclick: () => {
      check.remove();
      let ok = true;
      for (const c of chips) {
        c.disabled = true;
        const sel = c.classList.contains('sel'), tgt = !!c.dataset.target;
        if (sel && tgt) c.classList.add('correct');
        else if (sel && !tgt) { c.classList.add('wrong'); ok = false; }
        else if (!sel && tgt) { c.classList.add('missed'); ok = false; }
      }
      answer(ok, chips.filter((c) => c.classList.contains('sel')).map((c) => c.textContent).join(', ') || '(none)', chips.filter((c) => c.dataset.target).map((c) => c.textContent).join(', '));
    } }, 'Check ✓');
    area.append(line, h('div', { class: 'q-actions' }, speakBtn(plain(q.s), {}, 'Listen'), check));
  },

  order(q, area, answer) { orderLike(q, area, answer, q.s.split(' '), ' ', '🧱 Sentence Builder: tap the words in the right order.', q.s); },

  sequence(q, area, answer) { orderLike(q, area, answer, q.items, '\n', '📚 ' + (q.q || 'Put the events in order.'), q.items.join('\n'), true); },

  match(q, area, answer) {
    area.append(h('div', { class: 'q-prompt' }, '🃏 ', q.q || 'Match the pairs.'));
    const L = h('div', { class: 'match-col' }), R = h('div', { class: 'match-col' });
    let selL = null, mistakes = 0, done = 0;
    const tryPair = (rb) => {
      if (!selL) { rb.classList.add('shake'); setTimeout(() => rb.classList.remove('shake'), 400); return; }
      if (selL.dataset.k === rb.dataset.k) {
        sfx.correct(); selL.classList.replace('sel', 'correct'); rb.classList.add('correct'); selL.disabled = rb.disabled = true; selL = null; done++;
        if (done === q.pairs.length) answer(mistakes === 0, mistakes ? `${mistakes} wrong tries` : 'all matched', q.pairs.map((p) => p.join(' = ')).join(', '));
      } else { sfx.wrong(); mistakes++; rb.classList.add('wrong'); setTimeout(() => rb.classList.remove('wrong'), 500); }
    };
    shuffle(q.pairs).forEach(([a, b]) => { const x = h('button', { class: 'chip big', onclick: () => { L.querySelectorAll('.sel').forEach((e) => e.classList.remove('sel')); x.classList.add('sel'); selL = x; speak(a); } }, a); x.dataset.k = a + '|' + b; L.append(x); });
    shuffle(q.pairs).forEach(([a, b]) => { const y = h('button', { class: 'chip big', onclick: () => tryPair(y) }, b); y.dataset.k = a + '|' + b; R.append(y); });
    area.append(h('div', { class: 'match' }, L, R));
  },

  scramble(q, area, answer) {
    area.append(h('div', { class: 'q-prompt' }, '🔤 Word Scramble: spell the word.', h('div', { class: 'q-sub' }, '💡 ', q.h || ''), speakBtn(q.w)));
    let letters = shuffle(q.w.split(''));
    if (letters.join('') === q.w && q.w.length > 1) letters = letters.reverse();
    const out = h('div', { class: 'build-line letters' }), bank = h('div', { class: 'build-bank letters' });
    const built = [];
    letters.forEach((ch) => {
      const b = h('button', { class: 'tile', onclick: () => { if (b.parentNode === bank) { out.append(b); built.push(b); } else { bank.append(b); built.splice(built.indexOf(b), 1); } sfx.tap(); check.disabled = built.length !== letters.length; } }, ch);
      bank.append(b);
    });
    const check = h('button', { class: 'btn btn-primary', disabled: true, onclick: () => {
      const word = built.map((b) => b.textContent).join('');
      check.remove(); [...out.children, ...bank.children].forEach((b) => (b.disabled = true));
      out.classList.add(word === q.w ? 'ok' : 'bad');
      answer(word === q.w, word, q.w);
    } }, 'Check ✓');
    area.append(out, bank, h('div', { class: 'q-actions' }, check));
  },

  type(q, area, answer) {
    const play = () => speak(q.s, { rate: 0.85 });
    const input = h('input', { class: 'input big', type: 'text', placeholder: 'Type what you hear…', autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'false', onkeydown: (e) => e.key === 'Enter' && check.click() });
    const check = h('button', { class: 'btn btn-primary', onclick: () => {
      const val = input.value.trim(); if (!val) return input.focus();
      input.disabled = true; check.remove();
      const ok = normalise(val) === normalise(q.s);
      const tw = normalise(q.s).split(' '), gw = new Set(normalise(val).split(' '));
      area.append(h('div', { class: 'diff' }, tw.map((w) => h('span', { class: gw.has(w) ? 'ok' : 'miss' }, w)).reduce((a, b) => [...a, ' ', b], [])));
      answer(ok, val, q.s);
    } }, 'Check ✓');
    area.append(h('div', { class: 'q-prompt' }, '🎧 Listen and type the sentence.'),
      h('div', { class: 'q-actions center' }, h('button', { class: 'btn btn-big', onclick: play }, '🔊 Play'), h('button', { class: 'btn btn-ghost', onclick: () => speak(q.s, { rate: 0.6 }) }, '🐢 Slow')),
      input, h('div', { class: 'q-actions' }, check));
    setTimeout(play, 350);
  },

  speak(q, area, answer) {
    area.append(h('div', { class: 'q-prompt' }, '🎤 Speak and Repeat: listen, then say it!'),
      h('div', { class: 'say-text' }, q.s), h('div', { class: 'q-actions center' }, speakBtn(q.s, {}, 'Listen'), h('button', { class: 'btn btn-ghost btn-sm', onclick: () => speak(q.s, { rate: 0.6 }) }, '🐢 Slow')));
    const res = h('div', { class: 'speak-result' });
    if (!canListen()) {
      area.append(h('p', { class: 'muted' }, 'Your browser cannot hear you (try Chrome or Edge). Say the sentence out loud, then tap the button.'),
        h('div', { class: 'q-actions' }, h('button', { class: 'btn btn-primary', onclick: () => answer(null) }, 'I said it! ✓')));
      return;
    }
    let tries = 0;
    const mic = h('button', { class: 'btn btn-big mic', onclick: () => {
      mic.disabled = true; mic.classList.add('listening'); mic.textContent = '👂 Listening…';
      listen({
        onresult: (alts) => {
          tries++;
          const r = compareSpeech(q.s, alts);
          clear(res).append(h('div', { class: 'diff' }, r.words.map((w) => h('span', { class: w.ok ? 'ok' : 'miss' }, w.w)).reduce((a, b) => [...a, ' ', b], [])), h('div', { class: 'muted' }, `I heard: “${r.heard || alts[0]}”`));
          if (r.score >= 0.7) answer(true, r.heard || alts[0], q.s);
          else if (tries >= 3) answer(false, r.heard || alts[0], q.s);
          else res.append(h('div', { class: 'muted' }, `${Math.round(r.score * 100)}% – try again! (${3 - tries} tries left)`));
        },
        onerror: (err) => { clear(res).append(h('div', { class: 'muted' }, err === 'not-allowed' ? 'Please allow the microphone, or skip.' : 'I could not hear you. Try again!')); },
        onend: () => { mic.disabled = false; mic.classList.remove('listening'); mic.textContent = '🎤 Tap and speak'; },
      });
    } }, '🎤 Tap and speak');
    area.append(h('div', { class: 'q-actions center' }, mic, h('button', { class: 'btn btn-ghost btn-sm', onclick: () => answer(null) }, 'Skip')), res);
  },
};

function orderLike(q, area, answer, pieces, joiner, title, expected, vertical = false) {
  area.append(h('div', { class: 'q-prompt' }, title));
  let tiles = shuffle(pieces);
  for (let k = 0; k < 5 && tiles.join(joiner) === pieces.join(joiner) && pieces.length > 1; k++) tiles = shuffle(pieces);
  const out = h('div', { class: 'build-line' + (vertical ? ' vertical' : '') }, h('span', { class: 'placeholder' }, 'Your answer appears here…'));
  const bank = h('div', { class: 'build-bank' + (vertical ? ' vertical' : '') });
  const built = [];
  tiles.forEach((w) => {
    const b = h('button', { class: 'tile' + (vertical ? ' long' : ''), onclick: () => {
      if (b.parentNode === bank) { out.append(b); built.push(b); } else { bank.append(b); built.splice(built.indexOf(b), 1); }
      out.querySelector('.placeholder')?.classList.toggle('hide', built.length > 0);
      sfx.tap(); check.disabled = built.length !== pieces.length;
    } }, w);
    bank.append(b);
  });
  const reset = h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { built.splice(0).forEach((b) => bank.append(b)); check.disabled = true; out.querySelector('.placeholder')?.classList.remove('hide'); } }, '↺ Reset');
  const check = h('button', { class: 'btn btn-primary', disabled: true, onclick: () => {
    const given = built.map((b) => b.textContent).join(joiner);
    const ok = given === pieces.join(joiner);
    check.remove(); reset.remove(); [...out.querySelectorAll('.tile'), ...bank.children].forEach((b) => (b.disabled = true));
    out.classList.add(ok ? 'ok' : 'bad');
    answer(ok, given.replace(/\n/g, ' / '), expected.replace(/\n/g, ' / '));
  } }, 'Check ✓');
  area.append(out, bank, h('div', { class: 'q-actions' }, reset, check));
}

// ---------- results summary ----------
export function summary(results, { title = 'Results', xp, onRetry, onContinue, continueLabel = 'Continue ➜' } = {}) {
  const right = results.filter((r) => r.correct).length;
  const total = results.length;
  const pct = total ? Math.round((right / total) * 100) : 100;
  const starsN = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
  if (pct >= 70) { confetti(); sfx.win(); }
  const byConcept = {};
  for (const r of results) for (const c of r.concepts || []) { (byConcept[c] ||= { ok: 0, n: 0 }); byConcept[c].n++; if (r.correct) byConcept[c].ok++; }
  const wrong = results.filter((r) => !r.correct);
  return h('div', { class: 'summary pop' },
    h('div', { class: 'summary-head' },
      h('div', { class: 'big-emoji' }, pct >= 90 ? '🏆' : pct >= 70 ? '🎉' : pct >= 40 ? '👍' : '🌱'),
      h('h2', {}, title),
      h('div', { class: 'summary-score' }, `${right} / ${total} correct · ${pct}%`),
      h('div', { class: 'stars big' }, [0, 1, 2].map((k) => h('span', { class: k < starsN ? 'on' : 'off' }, '★'))),
      xp ? h('div', { class: 'xp-chip' }, `+${xp} XP`) : null,
    ),
    Object.keys(byConcept).length ? h('div', { class: 'summary-concepts' }, h('h3', {}, 'Skills in this activity'),
      Object.entries(byConcept).map(([c, s]) => h('div', { class: 'concept-row' }, h('span', {}, CONCEPTS[c]?.label || c), bar((s.ok / s.n) * 100, s.ok === s.n ? 'good' : s.ok / s.n >= 0.5 ? 'mid' : 'low'), h('span', { class: 'muted' }, `${s.ok}/${s.n}`)))) : null,
    wrong.length ? h('div', { class: 'summary-mistakes' }, h('h3', {}, '🔎 Let\'s look at the mistakes'),
      wrong.map((r) => h('div', { class: 'mistake' }, h('div', { class: 'm-prompt' }, r.prompt), h('div', {}, h('span', { class: 'bad-txt' }, '✗ ', r.given), '  ', h('span', { class: 'ok-txt' }, '✓ ', r.expected)))),
      h('p', { class: 'muted' }, 'These are saved in Smart Revision so you can practise them again.')) : h('p', { class: 'muted center' }, 'No mistakes – amazing! 🌟'),
    h('div', { class: 'q-actions center' }, onRetry ? h('button', { class: 'btn btn-ghost', onclick: onRetry }, '↺ Try again') : null, onContinue ? h('button', { class: 'btn btn-primary', onclick: onContinue }, continueLabel) : null),
  );
}
