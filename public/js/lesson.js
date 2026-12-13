// Lesson player – the 16 learning components grouped into 12 short steps
import { h, clear, speakBtn, toast, confetti } from './ui.js';
import { LESSONS, warmup, cumulativeQuiz, lessonCards, getQuestion } from './bank.js';
import { runQuestions, summary } from './engine.js';
import { learnView, vocabView, flashDeck, dialogueView, storyView, writingPad } from './components.js';
import { store, submitResults } from './api.js';
import { CONCEPTS } from './content/library.js';
import { stopSpeaking } from './speech.js';

export const STEPS = [
  { key: 'warmup', label: 'Warm-up', icon: '🔄', info: 'Previous knowledge revision' },
  { key: 'learn', label: 'Learn', icon: '💡', info: 'Concept, explanation & visuals' },
  { key: 'words', label: 'Words', icon: '🔤', info: 'Vocabulary builder' },
  { key: 'cards', label: 'Cards', icon: '🃏', info: 'Flashcards – old and new' },
  { key: 'talk', label: 'Talk', icon: '💬', info: 'Dialogue & expressions' },
  { key: 'story', label: 'Story', icon: '📖', info: 'Story time' },
  { key: 'practice', label: 'Practice', icon: '✏️', info: 'Guided practice with hints' },
  { key: 'game', label: 'Game', icon: '🎮', info: 'Educational game' },
  { key: 'listen', label: 'Listen & Speak', icon: '🎧', info: 'Listening & speaking practice' },
  { key: 'write', label: 'Write', icon: '📝', info: 'Writing practice' },
  { key: 'quiz', label: 'Quiz', icon: '🏆', info: 'Cumulative quiz' },
  { key: 'results', label: 'Results', icon: '⭐', info: 'Personalised feedback' },
];

const posKey = (lesson) => `em_pos_${store.user?.id}_${lesson.id}`;

export function lessonPlayer(root, lesson, { go }) {
  let step = Math.min(+localStorage.getItem(posKey(lesson)) || 0, STEPS.length - 1);
  const sessionResults = [];
  let quizResults = null;
  const doneSteps = new Set(JSON.parse(localStorage.getItem(posKey(lesson) + '_done') || '[]'));

  const stepper = h('nav', { class: 'stepper', 'aria-label': 'Lesson steps' });
  const stage = h('div', { class: 'lesson-stage' });
  const header = h('div', { class: 'lesson-header' },
    h('button', { class: 'btn btn-ghost btn-sm', onclick: () => go('#/academy') }, '← Course'),
    h('div', {}, h('small', { class: 'muted' }, `Grade ${lesson.grade} · Module ${lesson.module} · ${lesson.topic}`), h('h1', {}, lesson.emoji, ' ', lesson.title)));
  clear(root).append(header, stepper, stage);

  const markDone = (k) => { doneSteps.add(k); localStorage.setItem(posKey(lesson) + '_done', JSON.stringify([...doneSteps])); };
  const next = () => { markDone(STEPS[step].key); goto(step + 1); };

  function renderStepper() {
    clear(stepper).append(...STEPS.map((s, i) => h('button', { class: `step-dot ${i === step ? 'active' : ''} ${doneSteps.has(s.key) ? 'done' : ''}`, title: s.info, onclick: () => goto(i) },
      h('span', { class: 'step-icon' }, doneSteps.has(s.key) && i !== step ? '✓' : s.icon), h('span', { class: 'step-label' }, s.label))));
    stepper.querySelector('.active')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }

  function goto(i) {
    stopSpeaking();
    step = Math.max(0, Math.min(i, STEPS.length - 1));
    localStorage.setItem(posKey(lesson), step);
    renderStepper();
    clear(stage);
    const s = STEPS[step];
    stage.append(h('div', { class: 'step-title' }, h('span', {}, s.icon), h('div', {}, h('h2', {}, s.label), h('small', { class: 'muted' }, s.info))));
    const box = h('div', { class: 'step-box' });
    stage.append(box);
    RENDER[s.key](box);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const quizStep = (box, key, title, questions, opts = {}) => {
    if (!questions.length) { box.append(h('p', { class: 'empty' }, opts.empty || 'Nothing here yet.'), h('button', { class: 'btn btn-primary', onclick: next }, 'Continue ➜')); return; }
    const run = () => runQuestions(box, questions, { title, mode: opts.mode || 'practice', onDone: async (results) => {
      sessionResults.push(...results);
      const r = await submitResults({ activity: key, lessonId: lesson.id, results, completed: !!opts.completes, xp: opts.completes ? undefined : undefined });
      if (opts.onResults) return opts.onResults(results, r);
      clear(box).append(summary(results, { title: opts.doneTitle || 'Well done!', xp: r?.xp, onRetry: run, onContinue: next }));
    } });
    run();
  };

  const RENDER = {
    warmup(box) {
      const qs = warmup(lesson, store.progress);
      if (!qs.length) {
        box.append(h('div', { class: 'intro-bubble' }, h('span', { class: 'mascot' }, '🦉'), h('div', {}, h('p', {}, 'Welcome to your very first lesson! There is nothing to revise yet.'), h('p', {}, 'In every new lesson we start by remembering what we learnt before – so nothing is ever forgotten.'))),
          h('button', { class: 'btn btn-primary', onclick: next }, 'Let\'s start ➜'));
        return;
      }
      box.append(h('p', { class: 'lead' }, 'Let\'s remember what we learnt before! These questions come from earlier lessons.'));
      const inner = h('div'); box.append(inner);
      quizStep(inner, 'warmup', '🔄 Warm-up', qs, { doneTitle: 'Warm-up done!' });
    },
    learn(box) { box.append(learnView(lesson, { onNext: next })); },
    words(box) { box.append(vocabView(lesson, { onNext: next })); },
    cards(box) {
      const prev = LESSONS.slice(Math.max(0, lesson.index - 3), lesson.index).flatMap(lessonCards);
      const deck = [...lessonCards(lesson).filter((c) => c.kind === 'rule'), ...lessonCards(lesson).filter((c) => c.kind === 'word').slice(0, 3), ...prev.sort(() => Math.random() - 0.5).slice(0, 3)];
      box.append(h('p', { class: 'lead' }, 'New cards from this lesson plus a few old ones, so you never forget!'), flashDeck(deck, { onDone: next, title: '🃏 Flashcards' }));
    },
    talk(box) { box.append(dialogueView(lesson, { onDone: next })); },
    story(box) { box.append(storyView(lesson, { onDone: next })); },
    practice(box) { quizStep(box, 'practice', '✏️ Guided practice', lesson.practiceQs, { doneTitle: 'Practice complete!' }); },
    game(box) {
      const g = lesson.game;
      let qs;
      if (g.type === 'verbs') {
        qs = ['go', 'see', 'eat', 'write', 'find', 'come', 'take', 'buy'].flatMap((v) => [getQuestion(`verb:${v}:v2`), getQuestion(`verb:${v}:v3`)]).sort(() => Math.random() - 0.5).slice(0, 10);
        box.append(h('p', { class: 'lead' }, '👑 Verb Master: choose the right verb form, fast!'));
      } else {
        qs = g.items.map((s, i) => ({ t: 'order', s, id: `${lesson.id}:game:${i}`, lessonId: lesson.id, c: ['sentence'] }));
        box.append(h('p', { class: 'lead' }, '🧱 Sentence Builder: tap the words to build each sentence.'));
      }
      const inner = h('div'); box.append(inner);
      quizStep(inner, 'game', '🎮 Game', qs, { doneTitle: 'Game over – great playing!' });
    },
    listen(box) {
      const qs = [
        ...lesson.listen.map((s, i) => ({ t: 'type', s, id: `${lesson.id}:listen:${i}`, lessonId: lesson.id, c: ['listening'] })),
        ...lesson.speak.map((s, i) => ({ t: 'speak', s, id: `${lesson.id}:speak:${i}`, lessonId: lesson.id, c: ['speaking'] })),
      ];
      quizStep(box, 'listen', '🎧 Listen & Speak', qs, { doneTitle: 'Great listening and speaking!' });
    },
    write(box) { box.append(writingPad({ ...lesson.write, lessonId: lesson.id, onDone: next })); },
    quiz(box) {
      const qs = cumulativeQuiz(lesson, store.progress);
      box.append(h('p', { class: 'lead' }, `This quiz mixes today's lesson with earlier lessons (${qs.length} questions). Do your best!`));
      const inner = h('div'); box.append(inner);
      quizStep(inner, 'quiz', '🏆 Cumulative quiz', qs, { mode: 'quiz', completes: true, onResults: (results) => { quizResults = results; markDone('quiz'); goto(step + 1); } });
    },
    results(box) {
      const all = quizResults || [];
      if (!quizResults) {
        const p = store.progress.lessons[lesson.id];
        box.append(p ? h('div', { class: 'summary' }, h('div', { class: 'big-emoji' }, '⭐'), h('h2', {}, 'You finished this lesson before'), h('p', {}, `Best score: ${p.best}% · Stars: ${'★'.repeat(p.stars)}${'☆'.repeat(3 - p.stars)}`),
          h('p', { class: 'muted' }, 'Take the quiz again to improve your score.'), h('button', { class: 'btn btn-primary', onclick: () => goto(STEPS.findIndex((s) => s.key === 'quiz')) }, 'Go to quiz ➜'))
          : h('div', { class: 'summary' }, h('p', {}, 'Finish the quiz to see your results.'), h('button', { class: 'btn btn-primary', onclick: () => goto(STEPS.findIndex((s) => s.key === 'quiz')) }, 'Go to quiz ➜')));
        return;
      }
      const wrongConcepts = {};
      for (const r of [...sessionResults]) if (!r.correct) for (const c of r.concepts || []) wrongConcepts[c] = (wrongConcepts[c] || 0) + 1;
      const focus = Object.entries(wrongConcepts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => CONCEPTS[c]?.label || c);
      const nxt = LESSONS[lesson.index + 1];
      box.append(summary(all, { title: `${lesson.title} – complete!`, continueLabel: nxt ? `Next lesson: ${nxt.title} ➜` : 'Back to course ➜', onContinue: () => go(nxt ? `#/lesson/${nxt.id}` : '#/academy'), onRetry: () => goto(STEPS.findIndex((s) => s.key === 'quiz')) }),
        h('div', { class: 'feedback-card' }, h('h3', {}, '🦉 Ollie\'s feedback'),
          focus.length ? h('p', {}, 'In this lesson you found these a bit tricky: ', h('b', {}, focus.join(', ')), '. Don\'t worry – they will come back in your warm-ups, quizzes and Smart Revision until you master them.')
            : h('p', {}, 'You did not make any mistakes in this lesson. Superstar! 🌟 Older topics will still come back now and then so you never forget them.'),
          h('p', {}, 'Your new flashcards are in the Flashcard Factory. Review them tomorrow!'),
          h('div', { class: 'q-actions' }, h('a', { class: 'btn btn-ghost', href: '#/revision' }, '🧠 Smart Revision'), h('a', { class: 'btn btn-ghost', href: '#/cards' }, '🃏 Flashcards'))));
    },
  };

  goto(step);
}
