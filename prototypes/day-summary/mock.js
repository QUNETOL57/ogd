/* Демо-данные и мини-библиотека графиков для прототипов сводки дня.
   Поля совпадают с /api/dashboard (daily) и /api/workouts. */
const C = {
  accent: '#f74f9e',
  steps: '#8be63f',
  calories: '#ff6b16',
  intensity: '#39c8ec',
  hr: '#f34c68',
  rhr: '#00ceb3',
  sleep: '#8066f4',
  deep: '#8066f4',
  rem: '#9be700',
  light: '#f74f9e',
  stress: '#fe9a00',
  spo2: '#00ceb3',
  text: '#e6e6e6',
  body: '#c9c9c9',
  muted: '#8d8d8d',
  faint: '#5c5c5c',
  line: '#232323',
  surface: '#0e0e0e',
  surface2: '#121212',
  zones: ['#9be700', '#00ceb3', '#fe9a00', '#fb414a', '#b48cff'],
  zoneNames: ['Разминка', 'Жиросжиг.', 'Аэробная', 'Анаэробная', 'Максимум'],
};

const TODAY = '2026-12-07';
const GOALS = {steps: 10000, calories: 600, sleep_minutes: 450, intensity_minutes: 30};
const GOALS_WEEK = {steps: 80000, intensity_minutes: 300, workouts: 4, sleep_minutes: 450};
const WORKOUT_DAYS = new Set(['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-06', TODAY]);

/* 14 дней: предыдущая неделя + текущая, заканчивая TODAY */
const DAILY = [
  {date: '2026-11-24', steps: 11240, calories: 612, intensity: 46, rhr: 56, hr_avg: 74, hr_min: 49, hr_max: 168, stress_avg: 24, spo2_avg: 97.6, sleep_min: 462, sleep_deep: 96, sleep_rem: 82, sleep_bedtime: 23.6, sleep_waketime: 7.4, weight: 78.9},
  {date: '2026-11-25', steps: 6840, calories: 388, intensity: 22, rhr: 57, hr_avg: 76, hr_min: 50, hr_max: 154, stress_avg: 31, spo2_avg: 97.1, sleep_min: 421, sleep_deep: 82, sleep_rem: 71, sleep_bedtime: 24.4, sleep_waketime: 6.9, weight: 78.8},
  {date: '2026-11-26', steps: 10210, calories: 540, intensity: 35, rhr: 55, hr_avg: 73, hr_min: 48, hr_max: 159, stress_avg: 27, spo2_avg: 97.4, sleep_min: 478, sleep_deep: 104, sleep_rem: 88, sleep_bedtime: 23.9, sleep_waketime: 7.7, weight: 78.8},
  {date: '2026-11-27', steps: 9180, calories: 470, intensity: 30, rhr: 56, hr_avg: 75, hr_min: 50, hr_max: 151, stress_avg: 29, spo2_avg: 97.2, sleep_min: 455, sleep_deep: 92, sleep_rem: 80, sleep_bedtime: 24.2, sleep_waketime: 7.5, weight: 78.7},
  {date: '2026-11-28', steps: 12680, calories: 701, intensity: 58, rhr: 54, hr_avg: 78, hr_min: 49, hr_max: 174, stress_avg: 22, spo2_avg: 97.8, sleep_min: 441, sleep_deep: 84, sleep_rem: 76, sleep_bedtime: 24.9, sleep_waketime: 7.1, weight: 78.6},
  {date: '2026-11-29', steps: 14320, calories: 780, intensity: 64, rhr: 53, hr_avg: 77, hr_min: 47, hr_max: 171, stress_avg: 20, spo2_avg: 97.9, sleep_min: 512, sleep_deep: 118, sleep_rem: 96, sleep_bedtime: 25.6, sleep_waketime: 8.9, weight: 78.6},
  {date: '2026-11-30', steps: 7420, calories: 402, intensity: 18, rhr: 57, hr_avg: 72, hr_min: 50, hr_max: 148, stress_avg: 33, spo2_avg: 97.0, sleep_min: 498, sleep_deep: 110, sleep_rem: 90, sleep_bedtime: 24.7, sleep_waketime: 8.1, weight: 78.9},

  {date: '2026-12-01', steps: 10980, calories: 590, intensity: 41, rhr: 55, hr_avg: 73, hr_min: 48, hr_max: 163, stress_avg: 25, spo2_avg: 97.5, sleep_min: 470, sleep_deep: 98, sleep_rem: 84, sleep_bedtime: 23.8, sleep_waketime: 7.6, weight: 78.8},
  {date: '2026-12-02', steps: 8320, calories: 455, intensity: 27, rhr: 56, hr_avg: 74, hr_min: 49, hr_max: 157, stress_avg: 30, spo2_avg: 97.2, sleep_min: 438, sleep_deep: 86, sleep_rem: 72, sleep_bedtime: 24.1, sleep_waketime: 7.0, weight: 78.7},
  {date: '2026-12-03', steps: 11840, calories: 640, intensity: 47, rhr: 54, hr_avg: 76, hr_min: 48, hr_max: 166, stress_avg: 23, spo2_avg: 97.6, sleep_min: 485, sleep_deep: 106, sleep_rem: 88, sleep_bedtime: 23.5, sleep_waketime: 7.8, weight: 78.5},
  {date: '2026-12-04', steps: 9640, calories: 510, intensity: 33, rhr: 55, hr_avg: 72, hr_min: 49, hr_max: 158, stress_avg: 27, spo2_avg: 97.3, sleep_min: 452, sleep_deep: 94, sleep_rem: 78, sleep_bedtime: 24.3, sleep_waketime: 7.3, weight: 78.4},
  {date: '2026-12-05', steps: 13420, calories: 735, intensity: 61, rhr: 53, hr_avg: 77, hr_min: 47, hr_max: 169, stress_avg: 21, spo2_avg: 97.8, sleep_min: 471, sleep_deep: 100, sleep_rem: 86, sleep_bedtime: 23.7, sleep_waketime: 7.9, weight: 78.3},
  {date: '2026-12-06', steps: 15260, calories: 842, intensity: 72, rhr: 52, hr_avg: 79, hr_min: 46, hr_max: 176, stress_avg: 19, spo2_avg: 98.0, sleep_min: 528, sleep_deep: 124, sleep_rem: 102, sleep_bedtime: 25.2, sleep_waketime: 9.2, weight: 78.2},
  {date: '2026-12-07', steps: 8420, calories: 512, intensity: 42, rhr: 54, hr_avg: 88, hr_min: 51, hr_max: 172, stress_avg: 28, spo2_avg: 97.4, sleep_min: 432, sleep_deep: 98, sleep_rem: 84, sleep_bedtime: 23.8, sleep_waketime: 7.25, weight: 78.4},
];
DAILY.forEach(d => d.sleep_light = Math.max(0, d.sleep_min - d.sleep_deep - d.sleep_rem));

const WORKOUTS = [
  {
    id: 'run-1207', name: 'Утренний бег', kind: 'running', source: 'opengym',
    start_min: 492, end_min: 530, start: '08:12', end: '08:50', duration_min: 38,
    distance_m: 6420, calories: 462, avg_hr: 148, min_hr: 92, max_hr: 172,
    zones: [6, 10, 15, 5, 2], load: 142, pace: '5:57', cadence: 172,
    splits: [
      {km: 1, time: '6:02', hr: 132}, {km: 2, time: '5:58', hr: 145}, {km: 3, time: '5:51', hr: 151},
      {km: 4, time: '5:54', hr: 153}, {km: 5, time: '5:56', hr: 156}, {km: 6, time: '5:52', hr: 159},
      {km: '0,42', time: '2:39', hr: 164},
    ],
    detail: 'Open Gym + Mi Fitness · пульс и калории с браслета',
  },
  {
    id: 'gym-1207', name: 'Верх тела', kind: 'strength_training', source: 'opengym',
    start_min: 1114, end_min: 1162, start: '18:34', end: '19:22', duration_min: 48,
    calories: 286, avg_hr: 118, min_hr: 74, max_hr: 150,
    zones: [12, 18, 14, 4, 0], load: 96, volume_kg: 5240, exercises_count: 6,
    exercises: [
      {name: 'Жим лёжа', sets: 4, reps: '8 · 8 · 7 · 6', weight: '70 кг'},
      {name: 'Тяга в наклоне', sets: 4, reps: '10 · 10 · 9 · 8', weight: '55 кг'},
      {name: 'Жим гантелей', sets: 3, reps: '12 · 11 · 10', weight: '24 кг'},
    ],
    detail: 'Open Gym · объём +8% к прошлой неделе',
  },
];

/* ---------- даты и агрегаты ---------- */
const DAY_MS = 86400000;
function toDate(iso) { return new Date(`${iso}T12:00:00Z`); }
function shiftIso(iso, days) { return new Date(toDate(iso).getTime() + days * DAY_MS).toISOString().slice(0, 10); }
function weekdayShort(iso) { return new Intl.DateTimeFormat('ru-RU', {weekday: 'short', timeZone: 'UTC'}).format(toDate(iso)).replace('.', ''); }
function weekdayLong(iso) { return new Intl.DateTimeFormat('ru-RU', {weekday: 'long', timeZone: 'UTC'}).format(toDate(iso)); }
function dateLong(iso) { return new Intl.DateTimeFormat('ru-RU', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).format(toDate(iso)); }
function shortDate(iso) { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y.slice(2)}`; }
function fmt(n, digits = 0) { return Number(n || 0).toLocaleString('ru-RU', {maximumFractionDigits: digits, minimumFractionDigits: digits}); }
function fmtMin(m) { if (m == null) return '—'; const h = Math.floor(m / 60), mm = Math.round(m % 60); return `${h} ч ${String(mm).padStart(2, '0')} м`; }
function fmtClock(v) { if (v == null) return '—'; const h = Math.floor(v) % 24, m = Math.round((v - Math.floor(v)) * 60) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function sumKey(rows, key) { return rows.reduce((s, r) => s + (Number(r[key]) || 0), 0); }
function avgKey(rows, key) { const vals = rows.map(r => Number(r[key])).filter(Number.isFinite); return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null; }
function deltaPct(cur, prev) { return prev ? (cur - prev) / prev * 100 : null; }
function signed(n, digits = 0, suffix = '') { return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n), digits)}${suffix}`; }
function timeOfMin(min) { return `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`; }

const byDate = new Map(DAILY.map(d => [d.date, d]));
const today = byDate.get(TODAY);
const week = DAILY.slice(-7);
const prevWeek = DAILY.slice(-14, -7);
const prevDay = byDate.get(shiftIso(TODAY, -1));

/* индекс готовности: сон 40%, восстановление (RHR) 35%, баланс нагрузки 25% */
function readiness(d) {
  const sleepScore = clamp(Math.round(d.sleep_min / GOALS.sleep_minutes * 100), 20, 100);
  const recovery = clamp(Math.round(100 - (d.rhr - 52) * 4.5), 35, 100);
  const loadScore = clamp(Math.round(100 - Math.abs(d.intensity - 38) * 1.1 - (d.hr_max > 165 ? 8 : 0)), 35, 100);
  return {score: Math.round(sleepScore * .4 + recovery * .35 + loadScore * .25), sleepScore, recovery, loadScore};
}
const READY = readiness(today);

const WEEK_STATS = {
  steps: sumKey(week, 'steps'),
  stepsPrev: sumKey(prevWeek, 'steps'),
  intensity: sumKey(week, 'intensity'),
  intensityPrev: sumKey(prevWeek, 'intensity'),
  workouts: 5,
  workoutsPrev: 4,
  sleepAvg: Math.round(avgKey(week, 'sleep_min')),
  sleepAvgPrev: Math.round(avgKey(prevWeek, 'sleep_min')),
  calories: sumKey(week, 'calories'),
  distance: 18.6,
  load: 612,
  loadPrev: 548,
  goalDays: week.filter(d => d.steps >= GOALS.steps).length,
  bestDay: week.reduce((a, b) => b.steps > a.steps ? b : a),
  sleepDebt: Math.round(7 * GOALS.sleep_minutes - sumKey(week, 'sleep_min')),
  bedSd: 24,
  wakeSd: 18,
};

/* ---------- пульс за день (5-минутные отметки, как /api/day/series) ---------- */
function hrAt(t) {
  let v;
  if (t < 435) {                            // сон 23:48–07:15
    v = 52 + 3.2 * Math.sin(t / 52) + 1.4 * Math.sin(t / 17);
  } else if (t < 492) {                     // утро до пробежки
    v = 66 + 11 * (t - 435) / 57 + 2 * Math.sin(t / 23);
  } else if (t <= 530) {                    // бег 08:12–08:50
    const p = (t - 492) / 38;
    v = 108 + 46 * Math.sin(clamp(p * 1.2, 0, 1) * Math.PI * .82);
    v += 19 * Math.exp(-Math.pow((t - 513) / 13, 2));
    if (t > 522) v -= (t - 522) * 2.1;
  } else if (t < 1114) {                    // день
    v = 71 + 7 * Math.sin(t / 130) + 4 * Math.sin(t / 39);
    if (t < 575) v += (575 - t) * .32;
  } else if (t <= 1162) {                   // силовая 18:34–19:22
    const p = (t - 1114) / 48;
    v = 99 + 29 * Math.sin(clamp(p * 1.25, 0, 1) * Math.PI * .8);
    v += 13 * Math.exp(-Math.pow((t - 1138) / 11, 2));
    if (t > 1152) v -= (t - 1152) * 1.6;
  } else {                                  // вечер
    v = 68 + 5 * Math.sin(t / 95);
    if (t < 1205) v += (1205 - t) * .18;
  }
  return Math.round(clamp(v, 47, 176));
}
function buildHrSeries() {
  const out = [];
  for (let t = 0; t <= 1440; t += 5) out.push({x: t, y: hrAt(t), tip: `${timeOfMin(t)} · ${hrAt(t)} уд/мин`});
  return out;
}
const HR = buildHrSeries();
const HR_STATS = {
  min: Math.min(...HR.map(p => p.y)),
  max: Math.max(...HR.map(p => p.y)),
  avg: Math.round(HR.reduce((s, p) => s + p.y, 0) / HR.length),
};
const WORKOUT_TOTAL = {
  count: WORKOUTS.length,
  minutes: WORKOUTS.reduce((s, w) => s + w.duration_min, 0),
  calories: WORKOUTS.reduce((s, w) => s + w.calories, 0),
  load: WORKOUTS.reduce((s, w) => s + (w.load || 0), 0),
  distance: WORKOUTS.reduce((s, w) => s + (w.distance_m || 0), 0),
  zones: [0, 1, 2, 3, 4].map(i => WORKOUTS.reduce((s, w) => s + (w.zones?.[i] || 0), 0)),
};

/* ---------- SVG / HTML helpers ---------- */
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch])); }
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

function chartSvg(host, w, h, inner) {
  host.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">${inner}</svg>`;
  return host.querySelector('svg');
}
function bindHover(svg, items, onMove) {
  const tip = ensureTip();
  svg.addEventListener('pointermove', ev => {
    const rect = svg.getBoundingClientRect();
    const item = onMove(ev.clientX - rect.left, ev.clientY - rect.top);
    if (!item) { hideTip(); return; }
    tip.innerHTML = item.html;
    tip.style.display = 'block';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = ev.clientX + 14, top = ev.clientY - th - 12;
    if (left + tw > innerWidth - 8) left = ev.clientX - tw - 14;
    if (top < 8) top = ev.clientY + 16;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  });
  svg.addEventListener('pointerleave', hideTip);
}
function ensureTip() {
  let tip = document.querySelector('.viz-tip');
  if (!tip) { tip = document.createElement('div'); tip.className = 'viz-tip'; document.body.appendChild(tip); }
  return tip;
}
function hideTip() { const tip = document.querySelector('.viz-tip'); if (tip) tip.style.display = 'none'; }

function smoothPath(points) {
  if (!points.length) return '';
  if (points.length < 3) return points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[i + 1];
    d += ` Q${x0.toFixed(1)},${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)},${((y0 + y1) / 2).toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L${last[0].toFixed(1)},${last[1].toFixed(1)}`;
  return d;
}

/* Линейный график: сетка, полосы-маркеры тренировок, цель, среднее, тултип */
function lineChart(host, o) {
  const W = Math.max(260, host.clientWidth || 600);
  const H = o.height || 200;
  const pad = Object.assign({l: 36, r: 14, t: 14, b: 22}, o.pad || {});
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const data = o.data;
  const xMin = o.xMin ?? data[0].x, xMax = o.xMax ?? data[data.length - 1].x;
  const ys = data.map(d => d.y);
  let yMin = o.yMin ?? Math.min(...ys), yMax = o.yMax ?? Math.max(...ys);
  const yStep = o.yStep || 20;
  yMin = Math.floor(yMin / yStep) * yStep;
  yMax = Math.ceil(yMax / yStep) * yStep;
  const X = x => pad.l + (x - xMin) / (xMax - xMin) * pw;
  const Y = y => pad.t + ph * (1 - (y - yMin) / (yMax - yMin));
  const id = `grad${++chartUid}`;
  let s = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.color}" stop-opacity=".34"/><stop offset="1" stop-color="${o.color}" stop-opacity="0"/></linearGradient></defs>`;

  for (let i = 0; i <= 4; i++) {
    const val = yMin + (yMax - yMin) * i / 4, y = Y(val);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="grid"/>`;
    s += `<text x="${pad.l - 7}" y="${y + 3.5}" text-anchor="end" class="axis">${Math.round(val)}</text>`;
  }
  (o.bands || []).forEach(b => {
    const x0 = X(Math.max(xMin, b.x0)), x1 = X(Math.min(xMax, b.x1));
    s += `<rect x="${x0}" y="${pad.t}" width="${Math.max(0, x1 - x0)}" height="${ph}" fill="${b.color || 'rgba(255,255,255,.035)'}" rx="4"/>`;
  });
  (o.markers || []).forEach(m => {
    const x0 = X(Math.max(xMin, m.x0)), x1 = X(Math.min(xMax, m.x1));
    s += `<rect x="${x0}" y="${pad.t}" width="${Math.max(2, x1 - x0)}" height="${ph}" fill="${m.color}1c" rx="3"/>`;
    s += `<rect x="${x0}" y="${pad.t}" width="${Math.max(2, x1 - x0)}" height="2.5" fill="${m.color}" rx="1.2"/>`;
    if (m.label && x1 - x0 > 18) s += `<text x="${(x0 + x1) / 2}" y="${pad.t + 13}" text-anchor="middle" class="marker-label" fill="${m.color}">${esc(m.label)}</text>`;
  });
  if (o.goal != null) {
    const y = Y(o.goal);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="goal"/>`;
    s += `<text x="${W - pad.r - 2}" y="${y - 5}" text-anchor="end" class="goal-label">${esc(o.goalLabel || 'цель')}</text>`;
  }
  const pts = data.map(d => [X(d.x), Y(d.y)]);
  const path = smoothPath(pts);
  s += `<path d="${path} L${pts[pts.length - 1][0]},${pad.t + ph} L${pts[0][0]},${pad.t + ph} Z" fill="url(#${id})"/>`;
  s += `<path d="${path}" fill="none" stroke="${o.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  if (o.avg != null) {
    const y = Y(o.avg);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="avg"/>`;
    s += `<text x="${W - pad.r - 2}" y="${y + 12}" text-anchor="end" class="avg-label">ср. ${esc(o.avgLabel || Math.round(o.avg))}</text>`;
  }
  (o.xTicks || []).forEach(t => {
    s += `<line x1="${X(t.x)}" y1="${pad.t + ph}" x2="${X(t.x)}" y2="${pad.t + ph + 4}" class="tick"/>`;
    s += `<text x="${X(t.x)}" y="${H - 4}" text-anchor="middle" class="axis">${esc(t.label)}</text>`;
  });
  s += `<line id="guide" x1="0" y1="${pad.t}" x2="0" y2="${pad.t + ph}" class="guide" style="opacity:0"/>`;
  s += `<circle id="dot" r="4" fill="${o.color}" stroke="#0b0b0b" stroke-width="2" style="opacity:0"/>`;
  const svg = chartSvg(host, W, H, s);
  const guide = svg.querySelector('#guide'), dot = svg.querySelector('#dot');
  bindHover(svg, data, (px, py) => {
    if (px < pad.l - 4 || px > W - pad.r + 4 || py < 0 || py > H) { guide.style.opacity = 0; dot.style.opacity = 0; return null; }
    const xv = xMin + (px - pad.l) / pw * (xMax - xMin);
    let best = 0, bestD = Infinity;
    data.forEach((d, i) => { const dd = Math.abs(d.x - xv); if (dd < bestD) { bestD = dd; best = i; } });
    const p = data[best], x = X(p.x), y = Y(p.y);
    guide.setAttribute('x1', x); guide.setAttribute('x2', x); guide.style.opacity = 1;
    dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.style.opacity = 1;
    return {html: p.tip};
  });
  return {X, Y};
}
let chartUid = 0;

/* Столбцы: текущий период + призрак предыдущего + цель + среднее */
function barsChart(host, o) {
  const W = Math.max(260, host.clientWidth || 600);
  const H = o.height || 180;
  const pad = Object.assign({l: 38, r: 12, t: 16, b: 24}, o.pad || {});
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const data = o.data;
  const max = o.max ?? Math.max(...data.map(d => Math.max(d.value, d.prev || 0)), o.goal || 0);
  const top = max * 1.1;
  const Y = v => pad.t + ph * (1 - v / top);
  const band = pw / data.length;
  const bw = Math.min(o.barWidth || 26, band * .52);
  let s = '';
  for (let i = 0; i <= 4; i++) {
    const val = top * i / 4, y = Y(val);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="grid"/>`;
    s += `<text x="${pad.l - 7}" y="${y + 3.5}" text-anchor="end" class="axis">${o.yFmt ? o.yFmt(val) : fmt(val)}</text>`;
  }
  if (o.goal != null) {
    const y = Y(o.goal);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="goal"/>`;
    s += `<text x="${W - pad.r - 2}" y="${y - 5}" text-anchor="end" class="goal-label">${esc(o.goalLabel || 'цель')}</text>`;
  }
  if (o.avg != null) {
    const y = Y(o.avg);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="avg"/>`;
  }
  data.forEach((d, i) => {
    const cx = pad.l + band * (i + .5);
    if (d.prev != null) {
      const hp = Math.max(2, ph * d.prev / top);
      s += `<rect x="${cx - bw * .78}" y="${pad.t + ph - hp}" width="${bw * .56}" height="${hp}" rx="3" fill="#2a2a2a"/>`;
    }
    const h = Math.max(d.value ? 3 : 1, ph * d.value / top);
    const color = d.color || (d.value >= (o.goal || Infinity) ? o.goalColor || C.steps : o.color || C.steps);
    s += `<rect x="${cx - bw / 2}" y="${pad.t + ph - h}" width="${bw}" height="${h}" rx="4" fill="${color}" opacity="${d.dim ? .45 : 1}"/>`;
    if (o.labelEvery !== false) s += `<text x="${cx}" y="${H - 6}" text-anchor="middle" class="axis${d.today ? ' axis-today' : ''}">${esc(d.label)}</text>`;
    s += `<rect x="${pad.l + band * i}" y="${pad.t}" width="${band}" height="${ph}" fill="transparent" class="bar-hit" data-i="${i}"/>`;
  });
  const svg = chartSvg(host, W, H, s);
  const tip = ensureTip();
  svg.querySelectorAll('.bar-hit').forEach(hit => {
    hit.addEventListener('pointermove', ev => {
      const d = data[Number(hit.dataset.i)];
      tip.innerHTML = d.tip;
      tip.style.display = 'block';
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = ev.clientX + 12, top = ev.clientY - th - 10;
      if (left + tw > innerWidth - 8) left = ev.clientX - tw - 12;
      if (top < 8) top = ev.clientY + 14;
      tip.style.left = `${left}px`; tip.style.top = `${top}px`;
    });
    hit.addEventListener('pointerleave', hideTip);
  });
}

/* Комбинированный график: столбцы (шаги) + линия (пульс покоя) */
function comboChart(host, o) {
  const W = Math.max(280, host.clientWidth || 700);
  const H = o.height || 210;
  const pad = Object.assign({l: 38, r: 34, t: 16, b: 24}, o.pad || {});
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const bars = o.bars, line = o.line;
  const n = bars.length;
  const leftMax = o.leftMax ?? Math.ceil(Math.max(...bars.map(b => b.value), o.goal || 0) / 5000) * 5000 * 1.08;
  const lineVals = line.map(v => v.value).filter(Number.isFinite);
  const rMin = o.rightMin ?? Math.floor((Math.min(...lineVals) - 1) / 2) * 2;
  const rMax = o.rightMax ?? Math.ceil((Math.max(...lineVals) + 1) / 2) * 2;
  const band = pw / n;
  const bw = Math.min(o.barWidth || 22, band * .54);
  const YL = v => pad.t + ph * (1 - v / leftMax);
  const YR = v => pad.t + ph * (1 - (v - rMin) / (rMax - rMin));
  let s = '';
  for (let i = 0; i <= 4; i++) {
    const val = leftMax * i / 4, y = YL(val);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="grid"/>`;
    s += `<text x="${pad.l - 7}" y="${y + 3.5}" text-anchor="end" class="axis">${o.yFmt ? o.yFmt(val) : fmt(val)}</text>`;
  }
  for (let i = 0; i <= 2; i++) {
    const val = rMin + (rMax - rMin) * i / 2, y = YR(val);
    s += `<text x="${W - pad.r + 7}" y="${y + 3.5}" text-anchor="start" class="axis" fill="${o.lineColor || C.rhr}">${Math.round(val)}</text>`;
  }
  if (o.split && o.split < n) {
    const x = pad.l + band * o.split;
    s += `<line x1="${x}" y1="${pad.t}" x2="${x}" y2="${pad.t + ph}" stroke="#3a3a3a" stroke-width="1" stroke-dasharray="3 4"/>`;
    s += `<text x="${x - 5}" y="${pad.t + 10}" text-anchor="end" class="axis">прошлая</text>`;
    s += `<text x="${x + 5}" y="${pad.t + 10}" text-anchor="start" class="axis" fill="${C.pink}">эта</text>`;
  }
  if (o.goal != null) {
    const y = YL(o.goal);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="goal"/>`;
    s += `<text x="${W - pad.r - 2}" y="${y - 5}" text-anchor="end" class="goal-label">${esc(o.goalLabel || 'цель')}</text>`;
  }
  bars.forEach((b, i) => {
    const x = pad.l + band * i + (band - bw) / 2;
    const h = Math.max(b.value ? 2 : 0, ph * b.value / leftMax);
    s += `<rect x="${x}" y="${pad.t + ph - h}" width="${bw}" height="${h}" rx="3" fill="${b.color || (b.value >= (o.goal || Infinity) ? C.steps : '#3a3a3a')}"/>`;
  });
  const pts = line.map((p, i) => [pad.l + band * (i + .5), YR(p.value)]);
  s += `<path d="${smoothPath(pts)}" fill="none" stroke="${o.lineColor || C.rhr}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  pts.forEach(([x, y], i) => {
    if (i === pts.length - 1) s += `<circle cx="${x}" cy="${y}" r="3.6" fill="${o.lineColor || C.rhr}" stroke="#0b0b0b" stroke-width="2"/>`;
  });
  bars.forEach((b, i) => {
    const x = pad.l + band * i;
    s += `<text x="${x + band / 2}" y="${H - 5}" text-anchor="middle" class="axis${i === n - 1 ? ' axis-today' : ''}">${esc(b.label)}</text>`;
    s += `<rect x="${x}" y="${pad.t}" width="${band}" height="${ph}" fill="transparent" class="bar-hit" data-i="${i}"/>`;
  });
  const svg = chartSvg(host, W, H, s);
  const tip = ensureTip();
  svg.querySelectorAll('.bar-hit').forEach(hit => {
    hit.addEventListener('pointermove', ev => {
      tip.innerHTML = o.tip(Number(hit.dataset.i));
      tip.style.display = 'block';
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = ev.clientX + 12, top = ev.clientY - th - 10;
      if (left + tw > innerWidth - 8) left = ev.clientX - tw - 12;
      if (top < 8) top = ev.clientY + 14;
      tip.style.left = `${left}px`; tip.style.top = `${top}px`;
    });
    hit.addEventListener('pointerleave', hideTip);
  });
}

/* Стек по фазам (сон) */
function stackedBars(host, o) {
  const W = Math.max(280, host.clientWidth || 700);
  const H = o.height || 190;
  const pad = Object.assign({l: 36, r: 12, t: 14, b: 24}, o.pad || {});
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const data = o.data;
  const max = o.max ?? Math.max(...data.map(d => d.total), o.goal || 0) * 1.1;
  const band = pw / data.length;
  const bw = Math.min(o.barWidth || 16, band * .58);
  const Y = v => pad.t + ph * (1 - v / max);
  let s = '';
  for (let i = 0; i <= 3; i++) {
    const val = max * i / 3, y = Y(val);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="grid"/>`;
    s += `<text x="${pad.l - 7}" y="${y + 3.5}" text-anchor="end" class="axis">${o.yFmt ? o.yFmt(val) : fmt(val)}</text>`;
  }
  if (o.goal != null) {
    const y = Y(o.goal);
    s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" class="goal"/>`;
    s += `<text x="${W - pad.r - 2}" y="${y - 5}" text-anchor="end" class="goal-label">${esc(o.goalLabel || 'цель')}</text>`;
  }
  data.forEach((d, i) => {
    const x = pad.l + band * i + (band - bw) / 2;
    let y = pad.t + ph;
    d.parts.forEach((p, j) => {
      const h = ph * p / max;
      y -= h;
      s += `<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(0, h)}" fill="${o.colors[j] || C.sleep}" opacity="${d.dim ? .5 : 1}"/>`;
    });
    s += `<text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle" class="axis${d.today ? ' axis-today' : ''}">${esc(d.label)}</text>`;
    s += `<rect x="${pad.l + band * i}" y="${pad.t}" width="${band}" height="${ph}" fill="transparent" class="bar-hit" data-i="${i}"/>`;
  });
  const svg = chartSvg(host, W, H, s);
  const tip = ensureTip();
  svg.querySelectorAll('.bar-hit').forEach(hit => {
    hit.addEventListener('pointermove', ev => {
      tip.innerHTML = data[Number(hit.dataset.i)].tip;
      tip.style.display = 'block';
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = ev.clientX + 12, top = ev.clientY - th - 10;
      if (left + tw > innerWidth - 8) left = ev.clientX - tw - 12;
      if (top < 8) top = ev.clientY + 14;
      tip.style.left = `${left}px`; tip.style.top = `${top}px`;
    });
    hit.addEventListener('pointerleave', hideTip);
  });
}

/* Спарклайн со целью и последней точкой */
function sparkline(values, o = {}) {
  const W = o.w || 104, H = o.h || 30, p = 3;
  const vals = values.filter(Number.isFinite);
  if (!vals.length) return '';
  let min = Math.min(...vals), max = Math.max(...vals);
  if (o.goal != null) max = Math.max(max, o.goal);
  if (max === min) max = min + 1;
  const X = i => p + i / Math.max(1, values.length - 1) * (W - p * 2);
  const Y = v => H - p - (v - min) / (max - min) * (H - p * 2);
  const pts = values.map((v, i) => Number.isFinite(v) ? [X(i), Y(v)] : null).filter(Boolean);
  let s = '';
  if (o.goal != null) {
    const y = Y(o.goal);
    s += `<line x1="${p}" y1="${y}" x2="${W - p}" y2="${y}" stroke="${C.faint}" stroke-width="1" stroke-dasharray="2 3"/>`;
  }
  s += `<path d="${smoothPath(pts)}" fill="none" stroke="${o.color || C.steps}" stroke-width="1.7" stroke-linecap="round"/>`;
  const last = pts[pts.length - 1];
  s += `<circle cx="${last[0]}" cy="${last[1]}" r="2.4" fill="${o.color || C.steps}"/>`;
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${s}</svg>`;
}

function ring(percent, o = {}) {
  const size = o.size || 96, sw = o.stroke || 8, r = (size - sw) / 2, c = 2 * Math.PI * r;
  const pct = clamp(percent, 0, 100);
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="${sw}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${o.color || C.accent}" stroke-width="${sw}" stroke-linecap="round"
      stroke-dasharray="${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="${size / 2}" y="${size / 2 + (o.sub ? -3 : 5)}" text-anchor="middle" class="ring-value" fill="${C.text}">${o.label ?? Math.round(pct)}</text>
    ${o.sub ? `<text x="${size / 2}" y="${size / 2 + 14}" text-anchor="middle" class="ring-sub">${esc(o.sub)}</text>` : ''}
  </svg>`;
}

function zoneBar(zones, o = {}) {
  const total = zones.reduce((a, b) => a + b, 0) || 1;
  return `<span class="zone-bar">${zones.map((m, i) => m > 0 ? `<i style="width:${(m / total * 100).toFixed(2)}%;background:${C.zones[i]}" title="${C.zoneNames[i]}: ${m} мин"></i>` : '').join('')}</span>`;
}
function zoneLegend(zones) {
  return C.zoneNames.map((n, i) => `<span class="zone-item"><i style="background:${C.zones[i]}"></i>${n} <b>${zones[i]}</b></span>`).join('');
}

function badge(text, tone = 'neutral') { return `<span class="badge ${tone}">${esc(text)}</span>`; }
function deltaChip(n, o = {}) {
  const good = o.lower ? n < 0 : n > 0;
  const tone = n === 0 ? 'flat' : good ? 'good' : 'bad';
  return `<span class="delta ${tone}">${n > 0 ? '↑' : n < 0 ? '↓' : '→'} ${fmt(Math.abs(n), o.digits || 0)}${esc(o.unit || '')}</span>`;
}
function statusBar(pct, color) {
  return `<span class="mini-track"><i style="width:${clamp(pct, 0, 100)}%;background:${color}"></i></span>`;
}

function icon(kind) {
  const paths = {
    running: '<circle cx="14.5" cy="4.5" r="2.1"/><path d="M12.8 8 9.7 11.6l2.7 2.6-1.9 5.3M12.8 8l3.6 1.8 2.8 4.4M9.7 11.6 5.4 10.9M11.5 18.6 7 20"/>',
    strength_training: '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>',
    swimming: '<path d="M2.5 17.5c2 0 2-1.4 4-1.4s2 1.4 4 1.4 2-1.4 4-1.4 2 1.4 4 1.4M2.5 13c2 0 2-1.4 4-1.4s2 1.4 4 1.4 2-1.4 4-1.4 2 1.4 4 1.4"/><circle cx="17" cy="7" r="1.8"/><path d="m6 10 4-2 4 2"/>',
    sleep: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',
    steps: '<path d="M8 20c-1.6 0-2.6-1.2-2.6-2.7V9.3C5.4 7.5 6.5 6 8.6 6c2.1 0 3.2 1.5 3.2 3.3v8c0 1.5-1 2.7-2.6 2.7Zm8-8c-1.6 0-2.6-1.2-2.6-2.7V4.7C13.4 2.9 14.5 2 16.6 2c2.1 0 3.2 1.5 3.2 3.3v6c0 1.5-1 2.7-2.6 2.7Z"/>',
    flame: '<path d="M12 22c4 0 6.5-2.6 6.5-6.2 0-4.6-4.4-6.1-4.4-10.3-2.6 1.4-4 3.4-4 5.6 0 1.4.5 2.3.5 3.1 0 1-.7 1.8-1.6 1.8-1 0-1.7-.8-1.7-2C5.9 16.4 8 22 12 22Z"/>',
    heart: '<path d="M12 20.5S4 15.4 4 9.9A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 8 2.9c0 5.5-8 10.6-8 10.6Z"/>',
    intensity: '<path d="M13 2 4.5 13.5H10L9 22l8.5-11.5H12L13 2Z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[kind] || paths.strength_training}</svg>`;
}

/* навигация между прототипами */
function protoNav(current) {
  const items = [['bento', 'A · Бенто'], ['timeline', 'B · День по часам'], ['coach', 'C · Тренер']];
  return `<div class="proto-topbar">
    <a class="proto-brand" href="index.html"><span class="proto-dot"></span>openGym <span class="proto-sub">сводка дня / прототипы</span></a>
    <nav class="proto-switch">${items.map(([id, label]) => `<a href="${id}.html" class="${current === id ? 'active' : ''}">${label}</a>`).join('')}<a href="index.html" class="back">Все</a></nav>
  </div>`;
}