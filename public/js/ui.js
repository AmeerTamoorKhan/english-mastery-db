// Tiny DOM helpers + shared UI pieces
import { parse } from './bank.js';
import { WORD_TYPES } from './content/library.js';
import { speak } from './speech.js';

export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const clear = (el) => { el.replaceChildren(); return el; };

export function toast(msg, kind = 'info') {
  const t = h('div', { class: `toast toast-${kind}`, role: 'status' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 2600);
}

export function confetti(n = 80) {
  const colors = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#c77dff', '#ff9f43'];
  const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    box.append(h('i', { style: { left: Math.random() * 100 + '%', background: colors[i % colors.length], animationDelay: Math.random() * 0.6 + 's', animationDuration: 1.8 + Math.random() * 1.4 + 's', transform: `rotate(${Math.random() * 360}deg)` } }));
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3800);
}

export function speakBtn(text, opts = {}, label = '') {
  return h('button', { class: 'icon-btn speak', type: 'button', title: 'Listen', 'aria-label': 'Listen: ' + text, onclick: (e) => { e.stopPropagation(); speak(text, opts); } }, '🔊', label ? ' ' + label : '');
}

// Render marked-up text (word_tag). If colors is true, words get their part-of-speech colour.
export function marked(text, { colors = false, known = null, clickable = true } = {}) {
  const span = h('span', { class: 'marked' + (colors ? ' colors' : '') });
  for (const seg of parse(text)) {
    if (seg.tag && (!known || known.includes(seg.tag === 'hv' ? 'v' : seg.tag))) {
      const t = WORD_TYPES[seg.tag];
      span.append(h('span', { class: `w w-${seg.tag}`, title: t.label, onclick: clickable ? () => speak(seg.text) : null }, seg.text));
    } else span.append(seg.text);
  }
  return span;
}

export function legend(types) {
  return h('div', { class: 'legend' }, types.map((k) => h('span', { class: `w w-${k}` }, WORD_TYPES[k].label)));
}

export function modal(content, { onclose } = {}) {
  const close = () => { wrap.remove(); onclose && onclose(); };
  const wrap = h('div', { class: 'modal-wrap', onclick: (e) => e.target === wrap && close() },
    h('div', { class: 'modal', role: 'dialog' }, h('button', { class: 'icon-btn modal-x', 'aria-label': 'Close', onclick: close }, '✕'), content));
  document.body.append(wrap);
  return close;
}

export function bar(pct, cls = '') {
  return h('div', { class: 'bar ' + cls }, h('div', { class: 'bar-fill', style: { width: Math.max(0, Math.min(100, pct)) + '%' } }));
}

export const stars = (n, max = 3) => h('span', { class: 'stars', 'aria-label': `${n} of ${max} stars` }, Array.from({ length: max }, (_, i) => h('span', { class: i < n ? 'on' : 'off' }, '★')));

export const fmtDate = (ms) => ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const fmtAgo = (ms) => {
  if (!ms) return 'never';
  const d = (Date.now() - ms) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return Math.floor(d / 60) + ' min ago';
  if (d < 86400) return Math.floor(d / 3600) + ' h ago';
  if (d < 86400 * 30) return Math.floor(d / 86400) + ' days ago';
  return fmtDate(ms);
};
