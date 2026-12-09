/* Демо-данные и мини-графики для прототипов статистики упражнений.
   Текущая тренировка — Full Body B, 9 декабря 2026, 4 463 кг / 20 подходов / 198 повторов. */
const C = {
  pink: '#f74f9e',
  lime: '#9be700',
  green: '#00ceb3',
  amber: '#fe9a00',
  red: '#fb414a',
  purple: '#b48cff',
  cyan: '#39c8ec',
  steps: '#8be63f',
  text: '#e6e6e6',
  body: '#c9c9c9',
  muted: '#8d8d8d',
  faint: '#5c5c5c',
  line: '#1d1d1d',
  surface: '#0c0c0c',
};

const SESSION_META = [
  {date: '2026-11-11', duration: 54},
  {date: '2026-11-18', duration: 58},
  {date: '2026-11-25', duration: 55},
  {date: '2026-12-02', duration: 56},
  {date: '2026-12-09', duration: 57},
];

const GROUP_ORDER = ['Ноги', 'Жим', 'Тяга', 'Руки', 'Плечи'];
const GROUP_COLORS = {Ноги: C.pink, Жим: C.amber, Тяга: C.cyan, Руки: C.lime, Плечи: C.purple};

const EXERCISES = [
  {
    id: 'rdl', name: 'Румынская тяга со штангой', en: 'Romanian deadlift', group: 'Ноги', pattern: 'Тазобедренный шарнир', color: C.pink,
    history: [
      {volume: 1120, sets: 5, reps: 34, topW: 35, topR: 8},
      {volume: 1160, sets: 5, reps: 36, topW: 37.5, topR: 8},
      {volume: 1200, sets: 5, reps: 36, topW: 40, topR: 8},
      {volume: 1240, sets: 5, reps: 36, topW: 40, topR: 8},
      {volume: 1280, sets: 5, reps: 38, topW: 40, topR: 8},
    ],
  },
  {
    id: 'incline', name: 'Жим штанги лёжа на наклонной скамье', en: 'Barbell incline bench press', group: 'Жим', pattern: 'Горизонтальный жим', color: C.amber,
    history: [
      {volume: 980, sets: 4, reps: 36, topW: 30, topR: 9},
      {volume: 1040, sets: 4, reps: 38, topW: 30, topR: 10},
      {volume: 1080, sets: 4, reps: 38, topW: 32.5, topR: 10},
      {volume: 1160, sets: 4, reps: 40, topW: 32.5, topR: 10},
      {volume: 1200, sets: 4, reps: 40, topW: 35, topR: 10},
    ],
  },
  {
    id: 'pulldown', name: 'Тяга сидя на блоке с канатом', en: 'Cable rope seated row', group: 'Тяга', pattern: 'Горизонтальная тяга', color: C.cyan,
    history: [
      {volume: 700, sets: 4, reps: 36, topW: 25, topR: 10},
      {volume: 740, sets: 4, reps: 36, topW: 25, topR: 10},
      {volume: 780, sets: 4, reps: 38, topW: 25, topR: 10},
      {volume: 840, sets: 4, reps: 40, topW: 27.5, topR: 10},
      {volume: 813, sets: 4, reps: 40, topW: 25, topR: 10},
    ],
  },
  {
    id: 'curl', name: 'Сгибание на бицепс стоя широким хватом с EZ-грифом', en: 'EZ-bar standing wide grip biceps curl', group: 'Руки', pattern: 'Сгибание локтя', color: C.lime,
    history: [
      {volume: 360, sets: 3, reps: 33, topW: 12.5, topR: 12},
      {volume: 380, sets: 3, reps: 33, topW: 12.5, topR: 12},
      {volume: 390, sets: 3, reps: 33, topW: 15, topR: 12},
      {volume: 420, sets: 3, reps: 36, topW: 15, topR: 12},
      {volume: 450, sets: 3, reps: 36, topW: 15, topR: 12},
    ],
  },
  {
    id: 'lateral', name: 'Махи гантелями в стороны', en: 'Dumbbell lateral raise', group: 'Плечи', pattern: 'Отведение плеча', color: C.purple,
    history: [
      {volume: 110, sets: 2, reps: 20, topW: 8, topR: 10},
      {volume: 120, sets: 2, reps: 20, topW: 8, topR: 10},
      {volume: 128, sets: 2, reps: 20, topW: 10, topR: 10},
      {volume: 140, sets: 2, reps: 20, topW: 10, topR: 10},
      {volume: 120, sets: 2, reps: 20, topW: 6, topR: 10},
    ],
  },
  {
    id: 'triceps', name: 'Разгибание трицепса на блоке (V-гриф)', en: 'Cable triceps pushdown (v-bar)', group: 'Руки', pattern: 'Разгибание локтя', color: C.lime,
    history: [
      {volume: 480, sets: 2, reps: 24, topW: 20, topR: 12},
      {volume: 500, sets: 2, reps: 24, topW: 20, topR: 12},
      {volume: 520, sets: 2, reps: 24, topW: 22.5, topR: 12},
      {volume: 540, sets: 2, reps: 24, topW: 22.5, topR: 12},
      {volume: 600, sets: 2, reps: 24, topW: 25, topR: 12},
    ],
  },
];

const SESSIONS = SESSION_META.map((meta, idx) => {
  const volume = EXERCISES.reduce((s, e) => s + e.history[idx].volume, 0);
  const sets = EXERCISES.reduce((s, e) => s + e.history[idx].sets, 0);
  const reps = EXERCISES.reduce((s, e) => s + e.history[idx].reps, 0);
  return {...meta, volume, sets, reps};
});
const CURRENT = SESSIONS[SESSIONS.length - 1];
const PREVIOUS = SESSIONS[SESSIONS.length - 2];
const FIRST = SESSIONS[0];

EXERCISES.forEach(e => {
  e.history.forEach(h => {
    h.e1rm = Math.round(h.topW * (1 + h.topR / 30) * 10) / 10;
    h.topSet = h.topW * h.topR;
  });
  e.current = e.history[e.history.length - 1];
  e.previous = e.history[e.history.length - 2];
  e.volumeDelta = e.current.volume - e.previous.volume;
  e.volumePct = e.volumeDelta / e.previous.volume * 100;
  e.e1rmDelta = Math.round((e.current.e1rm - e.previous.e1rm) * 10) / 10;
  e.topDelta = Math.round((e.current.topW - e.previous.topW) * 10) / 10;
  e.volumePr = e.current.volume > Math.max(...e.history.slice(0, -1).map(h => h.volume));
  e.e1rmPr = e.current.e1rm > Math.max(...e.history.slice(0, -1).map(h => h.e1rm));
  e.bestVolume = Math.max(...e.history.map(h => h.volume));
  e.bestE1rm = Math.max(...e.history.map(h => h.e1rm));
  e.trend = e.history.map(h => h.volume);
});

const TOTAL = {
  current: CURRENT.volume,
  previous: PREVIOUS.volume,
  delta: CURRENT.volume - PREVIOUS.volume,
  pct: (CURRENT.volume - PREVIOUS.volume) / PREVIOUS.volume * 100,
  first: FIRST.volume,
  firstPct: (CURRENT.volume - FIRST.volume) / FIRST.volume * 100,
  sets: CURRENT.sets,
  reps: CURRENT.reps,
  setsDelta: CURRENT.sets - PREVIOUS.sets,
  repsDelta: CURRENT.reps - PREVIOUS.reps,
  duration: CURRENT.duration,
  durationDelta: CURRENT.duration - PREVIOUS.duration,
  prCount: EXERCISES.filter(e => e.volumePr).length,
  e1rmPrCount: EXERCISES.filter(e => e.e1rmPr).length,
  bestGrowth: EXERCISES.slice().sort((a, b) => b.volumePct - a.volumePct)[0],
  biggestDrop: EXERCISES.slice().sort((a, b) => a.volumePct - b.volumePct)[0],
};

const GROUPS = GROUP_ORDER.map(name => {
  const list = EXERCISES.filter(e => e.group === name);
  const cur = list.reduce((s, e) => s + e.current.volume, 0);
  const prev = list.reduce((s, e) => s + e.previous.volume, 0);
  return {name, color: GROUP_COLORS[name], current: cur, previous: prev, delta: cur - prev, pct: prev ? (cur - prev) / prev * 100 : null, count: list.length};
});

/* ---------- утилиты ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('ru-RU', {maximumFractionDigits: d, minimumFractionDigits: d});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toDate = iso => new Date(`${iso}T12:00:00Z`);
const dateShort = iso => {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}`;
};
const dateLong = iso => new Intl.DateTimeFormat('ru-RU', {day: 'numeric', month: 'long', timeZone: 'UTC'}).format(toDate(iso));
const weekday = iso => new Intl.DateTimeFormat('ru-RU', {weekday: 'short', timeZone: 'UTC'}).format(toDate(iso)).replace('.', '');
const signed = (n, digits = 0, unit = '') => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n), digits)}${unit}`;
const pctSigned = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n), 1)}%`;

function deltaChip(value, o = {}) {
  if (value == null || !Number.isFinite(Number(value))) return '<span class="delta flat">—</span>';
  const n = Number(value), lower = !!o.lower;
  const tone = n === 0 ? 'flat' : (lower ? n < 0 : n > 0) ? 'good' : 'bad';
  return `<span class="delta ${tone}">${n > 0 ? '↑' : n < 0 ? '↓' : '→'} ${fmt(Math.abs(n), o.digits ?? 0)}${o.unit || ''}</span>`;
}
function badge(text, tone = 'neutral') { return `<span class="badge ${tone}">${esc(text)}</span>`; }
function statusFor(e) {
  if (e.volumePr && e.e1rmPr) return ['PR по объёму и 1ПМ', 'good'];
  if (e.volumePr) return ['PR по объёму', 'good'];
  if (e.volumePct <= -5) return ['ниже прошлого', 'bad'];
  if (e.volumePct < 0) return ['лёгкий спад', 'warn'];
  if (e.volumePct >= 5) return ['рост', 'good'];
  return ['ровно', 'neutral'];
}
function exerciseStatus(e) { return statusFor(e); }
function tableStatus(e) {
  if (e.volumePr) return ['PR', 'good'];
  if (e.volumePct <= -5) return ['ниже', 'bad'];
  if (e.volumePct < 0) return ['спад', 'warn'];
  if (e.volumePct >= 5) return ['рост', 'good'];
  return ['ровно', 'neutral'];
}
function sparkline(values, o = {}) {
  const W = o.w || 106, H = o.h || 30, p = 3;
  const nums = values.map(v => Number(v));
  const min = Math.min(...nums), max = Math.max(...nums);
  const span = max - min || 1;
  const X = i => p + i / Math.max(1, nums.length - 1) * (W - p * 2);
  const Y = v => H - p - (v - min) / span * (H - p * 2);
  const pts = nums.map((v, i) => [X(i), Y(v)]);
  let s = `<path d="${smoothPath(pts)}" fill="none" stroke="${o.color || C.pink}" stroke-width="1.8" stroke-linecap="round"/>`;
  pts.forEach(([x, y], i) => {
    if (i === pts.length - 1) s += `<circle cx="${x}" cy="${y}" r="3.2" fill="${o.color || C.pink}" stroke="#0b0b0b" stroke-width="1.5"/>`;
    else if (i === pts.length - 2) s += `<circle cx="${x}" cy="${y}" r="2" fill="#777"/>`;
  });
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${s}</svg>`;
}
function smoothPath(points) {
  if (!points.length) return '';
  if (points.length < 3) return points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[i + 1];
    d += ` Q${x0.toFixed(1)},${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)},${((y0 + y1) / 2).toFixed(1)}`;
  }
  const last = points[points.length - 1];
  return d + ` L${last[0].toFixed(1)},${last[1].toFixed(1)}`;
}
function lineChart(hostId, values, labels, o = {}) {
  const host = document.getElementById(hostId);
  if (!host) return;
  const W = Math.max(320, host.clientWidth || 700), H = o.height || 180;
  const pad = {l: 44, r: 16, t: 16, b: 26};
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const top = Math.max(...values) * 1.15 || 1;
  let yMin = 0, yMax = top;
  if (o.zoom) {
    const mn = Math.min(...values), mx = Math.max(...values), pad = Math.max(1, (mx - mn) * 0.18);
    yMin = Math.max(0, mn - pad);
    yMax = mx + pad;
  }
  const X = i => pad.l + i / Math.max(1, values.length - 1) * pw;
  const Y = v => pad.t + ph * (1 - (v - yMin) / (yMax - yMin || 1));
  const pts = values.map((v, i) => [X(i), Y(v)]);
  let s = '';
  for (let i = 0; i <= 3; i++) {
    const v = yMin + (yMax - yMin) * i / 3, y = Y(v);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="grid"/>`;
    s += `<text x="${pad.l - 7}" y="${y + 3.5}" text-anchor="end" class="axis">${fmt(Math.round(v))}</text>`;
  }
  const gradId = o.gradId || 'grad1';
  s += `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.color || C.pink}" stop-opacity=".28"/><stop offset="1" stop-color="${o.color || C.pink}" stop-opacity="0"/></linearGradient></defs>`;
  s += `<path d="${smoothPath(pts)} L${pts[pts.length - 1][0]},${pad.t + ph} L${pts[0][0]},${pad.t + ph} Z" fill="url(#${gradId})"/>`;
  s += `<path d="${smoothPath(pts)}" fill="none" stroke="${o.color || C.pink}" stroke-width="2" stroke-linecap="round"/>`;
  pts.forEach(([x, y], i) => {
    s += `<circle cx="${x}" cy="${y}" r="${i === pts.length - 1 ? 4 : 2.6}" fill="${i === pts.length - 1 ? o.color || C.pink : '#777'}" stroke="#0b0b0b" stroke-width="1.5"/>`;
    s += `<text x="${x}" y="${H - 6}" text-anchor="middle" class="axis">${esc(labels[i] || '')}</text>`;
    if (i === pts.length - 1) s += `<text x="${x}" y="${y - 10}" text-anchor="middle" class="value-label" fill="${o.color || C.pink}">${fmt(values[i])} кг</text>`;
  });
  host.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">${s}</svg>`;
}
function miniCompare(current, previous, color, o = {}) {
  const max = Math.max(current, previous, 1);
  return `<span class="mini-compare" title="сейчас ${fmt(current)} · прошлый раз ${fmt(previous)}">
    <span class="mini-compare-row"><i class="prev" style="width:${previous / max * 100}%"></i><small>прошлый</small></span>
    <span class="mini-compare-row"><i class="cur" style="width:${current / max * 100}%;background:${color}"></i><small>сейчас</small></span>
  </span>`;
}
function groupRow(g) {
  const max = Math.max(...GROUPS.map(x => Math.max(x.current, x.previous)), 1);
  return `<div class="group-row">
    <span class="group-name"><i style="background:${g.color}"></i>${g.name}</span>
    <div class="group-tracks">
      <i class="prev" style="width:${g.previous / max * 100}%"></i>
      <i class="cur" style="width:${g.current / max * 100}%;background:${g.color}"></i>
    </div>
    <span class="group-val">${fmt(g.current)} <small>/ ${fmt(g.previous)} кг</small></span>
    ${deltaChip(g.pct, {unit: '%', digits: 1})}
  </div>`;
}
function protoNav(current) {
  const items = [['table', 'A · Таблица'], ['cards', 'B · Карточки'], ['history', 'C · История']];
  return `<div class="proto-topbar">
    <a class="proto-brand" href="index.html"><span class="proto-dot"></span>openGym <span class="proto-sub">тренировка / прототипы</span></a>
    <nav class="proto-switch">${items.map(([id, label]) => `<a href="${id}.html" class="${current === id ? 'active' : ''}">${label}</a>`).join('')}<a href="index.html" class="back">Все</a></nav>
  </div>`;
}
function sessionPill() {
  return `<span class="session-pill"><span class="session-dot"></span>${dateLong(CURRENT.date)} · Full Body B</span>`;
}