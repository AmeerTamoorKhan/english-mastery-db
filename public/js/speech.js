// Text-to-speech, speech recognition and small sound effects (no external services)
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [];
function loadVoices() { voices = synth ? synth.getVoices().filter((v) => /^en[-_]/i.test(v.lang)) : []; }
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

const PERSONA = {
  Ali: { pitch: 1.05, prefer: /(male|daniel|david|guy|james|alex|fred|rishi)/i },
  Sara: { pitch: 1.3, prefer: /(female|samantha|karen|zira|aria|jenny|libby|sonia|victoria|google uk english female)/i },
  default: { pitch: 1.1, prefer: /(google us english|samantha|aria|jenny|zira|female)/i },
};

function chooseVoice(who) {
  if (!voices.length) loadVoices();
  const p = PERSONA[who] || PERSONA.default;
  return voices.find((v) => p.prefer.test(v.name)) || voices.find((v) => /en-(GB|US)/i.test(v.lang)) || voices[0] || null;
}

export const canSpeak = () => !!synth;

export function speak(text, { rate = 0.9, who, onend } = {}) {
  if (!synth) { onend && onend(); return; }
  synth.cancel();
  return speakQueued(text, { rate, who, onend });
}

export function speakQueued(text, { rate = 0.9, who, onend } = {}) {
  if (!synth) { onend && onend(); return; }
  const u = new SpeechSynthesisUtterance(text.replace(/___/g, 'blank'));
  const v = chooseVoice(who);
  if (v) u.voice = v;
  u.lang = v ? v.lang : 'en-GB';
  u.rate = rate;
  u.pitch = (PERSONA[who] || PERSONA.default).pitch;
  u.onend = () => onend && onend();
  u.onerror = () => onend && onend();
  synth.speak(u);
  return u;
}

export const stopSpeaking = () => synth && synth.cancel();

// ---- speech recognition ----
const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const canListen = () => !!SR;

export function listen({ onresult, onerror, onend }) {
  if (!SR) { onerror && onerror('unsupported'); return null; }
  const r = new SR();
  r.lang = 'en-US';
  r.interimResults = false;
  r.maxAlternatives = 3;
  r.onresult = (e) => onresult([...e.results[0]].map((a) => a.transcript));
  r.onerror = (e) => onerror && onerror(e.error);
  r.onend = () => onend && onend();
  r.start();
  return r;
}

export const normalise = (s) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Compare target sentence to what was heard; returns per-word match + score
export function compareSpeech(target, heardAlternatives) {
  const t = normalise(target).split(' ');
  let best = { score: 0, words: t.map((w) => ({ w, ok: false })) };
  for (const h of heardAlternatives) {
    const heard = new Set(normalise(h).split(' '));
    const words = t.map((w) => ({ w, ok: heard.has(w) || heard.has(w.replace(/'/g, '')) }));
    const score = words.filter((x) => x.ok).length / t.length;
    if (score > best.score) best = { score, words, heard: h };
  }
  return best;
}

// ---- sound effects ----
let ctx;
function tone(freq, dur, type = 'sine', when = 0, vol = 0.12) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + when); o.stop(ctx.currentTime + when + dur);
  } catch { /* audio not available */ }
}
let muted = localStorage.getItem('em_muted') === '1';
export const isMuted = () => muted;
export const setMuted = (m) => { muted = m; localStorage.setItem('em_muted', m ? '1' : '0'); };
export const sfx = {
  correct: () => !muted && (tone(660, 0.12), tone(880, 0.18, 'sine', 0.1)),
  wrong: () => !muted && tone(220, 0.25, 'triangle'),
  tap: () => !muted && tone(520, 0.05, 'sine', 0, 0.06),
  win: () => !muted && [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'sine', i * 0.12)),
  flip: () => !muted && tone(400, 0.06, 'triangle', 0, 0.05),
};
