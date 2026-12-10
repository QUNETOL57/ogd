/* Демо-данные и мини-графики для прототипов экрана плавания.
   Текущий заплыв — 10 декабря 2026, 825 м, 57:10, SWOLF 113. */
const C = {
  swim: '#00ceb3',
  swim2: '#39c8ec',
  pink: '#f74f9e',
  lime: '#9be700',
  amber: '#fe9a00',
  red: '#fb414a',
  purple: '#b48cff',
  text: '#e6e6e6',
  body: '#c9c9c9',
  muted: '#8d8d8d',
  faint: '#5c5c5c',
  line: '#1d1d1d',
  surface: '#0c0c0c',
};
const ZONE_NAMES = ['Разминка', 'Жиросжиг.', 'Аэробная', 'Анаэробная', 'Максимум'];
const ZONE_COLORS = ['#9be700', '#00ceb3', '#fe9a00', '#fb414a', '#b48cff'];

const HR_CURRENT = [103,110,117,111,119,136,119,101,99,93,105,102,122,117,114,107,120,111,119,120,149,145,116,104,123,132,121,127,136,136,103,96,98,97,96,99,116,98,110,121,107,111,128,100,123,97,101,134,126,133,111,105,155,120,161,131,136];
const HR_PREVIOUS = [108,90,100,112,131,124,127,100,98,132,127,137,100,130,124,144,106,133,141,143,108,105,138,148,128,112,122,124,119,122,100,103,131,127,146,146,121,110,150,137,114,109,124,134,132,128,127,128,122,125,136,122,125,120,123,121,103,118,119];

const RAW_HISTORY = [
  {date:'2026-11-12', start:'08:03', distance:850, duration:3439, swolf:111, strokes:323, turns:34, avgHr:131, maxHr:148, minHr:87, load:57, vitality:15, recovery:8, calories:287, totalCalories:312, trainEffect:2.1, anaerobic:1.0, zones:[9.3,21.0,22.6,3.0,0.2], style:'Вольный', strokeFreq:5, maxStrokeFreq:22},
  {date:'2026-11-19', start:'08:02', distance:800, duration:3953, swolf:135, strokes:362, turns:32, avgHr:127, maxHr:150, minHr:80, load:58, vitality:19, recovery:9, calories:316, totalCalories:342, trainEffect:2.0, anaerobic:1.0, zones:[8.2,28.8,21.6,2.3,0.3], style:'Вольный', strokeFreq:5, maxStrokeFreq:23},
  {date:'2026-11-26', start:'07:59', distance:875, duration:3882, swolf:119, strokes:380, turns:35, avgHr:112, maxHr:142, minHr:78, load:31, vitality:25, recovery:7, calories:348, totalCalories:371, trainEffect:1.9, anaerobic:0.8, zones:[19.1,18.2,7.7,1.3,0.0], style:'Вольный', strokeFreq:5, maxStrokeFreq:21},
  {date:'2026-12-04', start:'08:02', distance:1000, duration:3499, swolf:94, strokes:352, turns:40, avgHr:123, maxHr:166, minHr:85, load:43, vitality:11, recovery:14, calories:361, totalCalories:392, trainEffect:2.4, anaerobic:1.1, zones:[14.3,31.4,9.8,1.3,0.0], style:'Смешанный', strokeFreq:6, maxStrokeFreq:25},
  {date:'2026-12-10', start:'08:05', distance:825, duration:3430, swolf:113, strokes:319, turns:33, avgHr:116, maxHr:162, minHr:89, load:31, vitality:4, recovery:11, calories:350, totalCalories:378, trainEffect:2.1, anaerobic:1.1, zones:[29.0,18.6,6.7,0.3,0.0], style:'Смешанный', strokeFreq:5, maxStrokeFreq:24},
];

RAW_HISTORY.forEach(s => {
  s.pace = s.duration / s.distance * 100;
  s.strokeLength = s.distance / s.strokes;
  s.strokesPerLength = s.strokes / s.turns;
  s.poolLength = Math.round(s.distance / s.turns);
  s.hr = s.date === '2026-12-10' ? HR_CURRENT : s.date === '2026-12-04' ? HR_PREVIOUS : null;
  s.zoneTotal = s.zones.reduce((a,b) => a + b, 0);
});

const HISTORY = RAW_HISTORY;
const CURRENT = HISTORY[HISTORY.length - 1];
const PREVIOUS = HISTORY[HISTORY.length - 2];
const FIRST = HISTORY[0];

const TOTAL = {
  distance: CURRENT.distance,
  distanceDelta: CURRENT.distance - PREVIOUS.distance,
  distancePct: (CURRENT.distance - PREVIOUS.distance) / PREVIOUS.distance * 100,
  pace: CURRENT.pace,
  paceDelta: CURRENT.pace - PREVIOUS.pace,
  pacePct: (CURRENT.pace - PREVIOUS.pace) / PREVIOUS.pace * 100,
  swolf: CURRENT.swolf,
  swolfDelta: CURRENT.swolf - PREVIOUS.swolf,
  swolfPct: (CURRENT.swolf - PREVIOUS.swolf) / PREVIOUS.swolf * 100,
  duration: CURRENT.duration,
  durationDelta: CURRENT.duration - PREVIOUS.duration,
  strokes: CURRENT.strokes,
  strokesDelta: CURRENT.strokes - PREVIOUS.strokes,
  strokesPerLength: CURRENT.strokesPerLength,
  strokesPerLengthDelta: CURRENT.strokesPerLength - PREVIOUS.strokesPerLength,
  strokeLength: CURRENT.strokeLength,
  strokeLengthDelta: CURRENT.strokeLength - PREVIOUS.strokeLength,
  avgHr: CURRENT.avgHr,
  avgHrDelta: CURRENT.avgHr - PREVIOUS.avgHr,
  load: CURRENT.load,
  loadDelta: CURRENT.load - PREVIOUS.load,
  calories: CURRENT.calories,
  caloriesDelta: CURRENT.calories - PREVIOUS.calories,
  firstPaceDelta: (CURRENT.pace - FIRST.pace) / FIRST.pace * 100,
  bestPace: Math.min(...HISTORY.map(s => s.pace)),
  bestSwolf: Math.min(...HISTORY.map(s => s.swolf)),
  bestDate: HISTORY.slice().sort((a,b) => a.swolf - b.swolf)[0].date,
};

/* ---------- утилиты ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('ru-RU', {maximumFractionDigits: d, minimumFractionDigits: d});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad = n => String(Math.round(n)).padStart(2, '0');
const fmtClock = sec => { const s = Math.round(sec); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const fmtTime = sec => { const s = Math.round(sec); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return h ? `${h}:${pad(m)}:${pad(ss)}` : `${m}:${pad(ss)}`; };
const fmtPace = sec => `${Math.floor(sec / 60)}:${pad(sec % 60)}`;
const fmtSignedPace = sec => `${sec > 0 ? '+' : sec < 0 ? '−' : ''}${fmtClock(Math.abs(sec))}`;
const dateShort = iso => { const [y,m,d] = iso.split('-'); return `${d}.${m}`; };
const dateLong = iso => new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'long', timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`));
const weekday = iso => new Intl.DateTimeFormat('ru-RU', {weekday:'short', timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`)).replace('.', '');
const timeAt = (start, minutes) => { const [h,m] = start.split(':').map(Number); const total = h * 60 + m + minutes; return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`; };

function deltaChip(value, o = {}) {
  if (value == null || !Number.isFinite(Number(value))) return '<span class="delta flat">—</span>';
  const n = Number(value), lower = !!o.lower, neutral = !!o.neutral;
  const tone = neutral || n === 0 ? 'flat' : (lower ? n < 0 : n > 0) ? 'good' : 'bad';
  const text = o.pace ? fmtClock(Math.abs(n)) : `${fmt(Math.abs(n), o.digits ?? 0)}${o.unit || ''}`;
  return `<span class="delta ${tone}">${n > 0 ? '↑' : n < 0 ? '↓' : '→'} ${text}</span>`;
}
function badge(text, tone = 'neutral') { return `<span class="badge ${tone}">${esc(text)}</span>`; }
function sparkline(values, o = {}) {
  const W = o.w || 120, H = o.h || 30, p = 3;
  const nums = values.map(Number), min = Math.min(...nums), max = Math.max(...nums), span = max - min || 1;
  const X = i => p + i / Math.max(1, nums.length - 1) * (W - p * 2);
  const Y = v => H - p - (v - min) / span * (H - p * 2);
  const pts = nums.map((v, i) => [X(i), Y(v)]);
  let s = `<path d="${smoothPath(pts)}" fill="none" stroke="${o.color || C.swim}" stroke-width="1.8" stroke-linecap="round"/>`;
  pts.forEach(([x,y],i) => { if (i === pts.length - 1) s += `<circle cx="${x}" cy="${y}" r="3.2" fill="${o.color || C.swim}" stroke="#0b0b0b" stroke-width="1.5"/>`; else if (i === pts.length - 2) s += `<circle cx="${x}" cy="${y}" r="2" fill="#777"/>`; });
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${s}</svg>`;
}
function smoothPath(points) {
  if (!points.length) return '';
  if (points.length < 3) return points.map((p,i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x0,y0] = points[i], [x1,y1] = points[i+1];
    d += ` Q${x0.toFixed(1)},${y0.toFixed(1)} ${((x0+x1)/2).toFixed(1)},${((y0+y1)/2).toFixed(1)}`;
  }
  const last = points[points.length - 1];
  return d + ` L${last[0].toFixed(1)},${last[1].toFixed(1)}`;
}

function ensureTip() {
  let tip = document.querySelector('.viz-tip');
  if (!tip) { tip = document.createElement('div'); tip.className = 'viz-tip'; document.body.appendChild(tip); }
  return tip;
}
function bindSvgHover(svg, onMove) {
  const tip = ensureTip();
  svg.addEventListener('pointermove', e => {
    const item = onMove(e);
    if (!item) { tip.style.display = 'none'; return; }
    tip.innerHTML = item;
    tip.style.display = 'block';
    const r = tip.getBoundingClientRect();
    let left = e.clientX + 12, top = e.clientY - r.height - 10;
    if (left + r.width > innerWidth - 8) left = e.clientX - r.width - 12;
    if (top < 8) top = e.clientY + 14;
    tip.style.left = `${left}px`; tip.style.top = `${top}px`;
  });
  svg.addEventListener('pointerleave', () => { tip.style.display = 'none'; });
}

function lineChart(hostId, series, labels, o = {}) {
  const host = document.getElementById(hostId);
  if (!host) return;
  const W = Math.max(320, host.clientWidth || 720), H = o.height || 210;
  const padL = 44, padR = 16, padT = 16, padB = 26;
  const pw = W - padL - padR, ph = H - padT - padB;
  const all = series.flatMap(s => s.values).filter(Number.isFinite);
  let yMin = o.yMin ?? Math.min(...all), yMax = o.yMax ?? Math.max(...all);
  if (o.yMin == null || o.yMax == null) { const p = Math.max(1, (yMax - yMin) * .15); yMin = Math.max(0, yMin - p); yMax = yMax + p; }
  const n = Math.max(...series.map(s => s.values.length));
  const X = i => padL + i / Math.max(1, n - 1) * pw;
  const Y = v => padT + ph * (1 - (v - yMin) / (yMax - yMin || 1));
  let s = '';
  for (let i = 0; i <= 4; i++) {
    const v = yMin + (yMax - yMin) * i / 4, y = Y(v);
    s += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="grid"/>`;
    s += `<text x="${padL - 7}" y="${y + 3.5}" text-anchor="end" class="axis">${o.yFmt ? o.yFmt(v) : Math.round(v)}</text>`;
  }
  series.forEach((ser, si) => {
    const pts = ser.values.map((v,i) => [X(i), Y(v)]).filter(([x,y]) => Number.isFinite(y));
    if (!pts.length) return;
    if (ser.area) {
      const id = `swGrad${si}`;
      s += `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ser.color}" stop-opacity=".26"/><stop offset="1" stop-color="${ser.color}" stop-opacity="0"/></linearGradient></defs>`;
      s += `<path d="${smoothPath(pts)} L${pts[pts.length-1][0]},${padT+ph} L${pts[0][0]},${padT+ph} Z" fill="url(#${id})"/>`;
    }
    s += `<path d="${smoothPath(pts)}" fill="none" stroke="${ser.color}" stroke-width="${ser.width || 2}" ${ser.dashed ? 'stroke-dasharray="4 4"' : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
    if (ser.dots !== false) pts.forEach(([x,y],i) => { if (i === pts.length - 1) s += `<circle cx="${x}" cy="${y}" r="3.6" fill="${ser.color}" stroke="#0b0b0b" stroke-width="1.5"/>`; });
  });
  const ticks = o.xTicks || labels.map((l,i) => ({i, label:l}));
  ticks.forEach(t => {
    s += `<text x="${X(t.i)}" y="${H - 6}" text-anchor="middle" class="axis">${esc(t.label)}</text>`;
  });
  s += `<line id="sw-guide" x1="0" y1="${padT}" x2="0" y2="${padT+ph}" class="guide" style="opacity:0"/>`;
  host.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">${s}</svg>`;
  const svg = host.querySelector('svg'), guide = svg.querySelector('#sw-guide');
  bindSvgHover(svg, e => {
    const rect = svg.getBoundingClientRect(), px = e.clientX - rect.left;
    if (px < padL || px > W - padR) { guide.style.opacity = 0; return null; }
    const idx = Math.round((px - padL) / pw * (n - 1)), x = X(idx);
    guide.setAttribute('x1', x); guide.setAttribute('x2', x); guide.style.opacity = 1;
    const label = labels[idx] || '';
    const rows = series.map(ser => `${esc(ser.label || '')}: ${ser.values[idx] != null ? (ser.format ? ser.format(ser.values[idx]) : fmt(ser.values[idx], o.digits || 0)) : '—'}${o.unit || ''}`);
    return `<b>${esc(label)}</b>\n${rows.join('\n')}`;
  });
}

function zoneBar(zones, h = 10) {
  const total = zones.reduce((a,b) => a + Number(b || 0), 0) || 1;
  return `<span class="zone-bar" style="height:${h}px">${zones.map((m,i) => m > 0 ? `<i style="width:${(m / total * 100).toFixed(2)}%;background:${ZONE_COLORS[i]}"></i>` : '').join('')}</span>`;
}
function zoneLegend(zones) {
  return ZONE_NAMES.map((n,i) => `<span class="zone-item"><i style="background:${ZONE_COLORS[i]}"></i>${n} <b>${fmt(zones[i], zones[i] % 1 ? 1 : 0)}</b><small>мин</small></span>`).join('');
}
function protoNav(current) {
  const items = [['overview', 'A · Сводка'], ['technique', 'B · Техника'], ['compare', 'C · Сравнение']];
  return `<div class="proto-topbar">
    <a class="proto-brand" href="index.html"><span class="proto-dot"></span>openGym <span class="proto-sub">плавание / прототипы</span></a>
    <nav class="proto-switch">${items.map(([id,label]) => `<a href="${id}.html" class="${current === id ? 'active' : ''}">${label}</a>`).join('')}<a href="index.html" class="back">Все</a></nav>
  </div>`;
}
function poolLabel(s) { return `${s.poolLength} м бассейн · ${s.turns} отрезков`; }
function swimIcon() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="16" cy="6.5" r="2"/><path d="M4.5 13.5l4.5-3 4 2.5 3.5-2.8 3.5 1.8"/><path d="M3 17.2c1.5 1.1 3 1.1 4.5 0s3-1.1 4.5 0 3 1.1 4.5 0 3-1.1 4.5 0"/><path d="M3 20.4c1.5 1.1 3 1.1 4.5 0s3-1.1 4.5 0 3 1.1 4.5 0 3-1.1 4.5 0"/></svg>`;
}
