
const __cssVarCache = new Map();
function cssColor(name){let v=__cssVarCache.get(name);if(v===undefined){v=getComputedStyle(document.documentElement).getPropertyValue(name).trim();__cssVarCache.set(name,v)}return v}

(function () {
  const MUSCLES = [
    'trapezius', 'front-delts', 'side-delts', 'rear-delts', 'chest', 'lats', 'upper-back', 'serratus',
    'biceps', 'triceps', 'forearm', 'abs', 'obliques', 'lower-back',
    'gluteal', 'quadriceps', 'hamstring', 'adductors', 'hip-flexors', 'calves', 'tibialis'
  ];
  const INERT = ['head', 'hair', 'neck', 'hands', 'feet', 'knees', 'ankles'];
  const NAMES_RU = {
    trapezius: 'Трапеции', 'front-delts': 'Передние дельты', 'side-delts': 'Средние дельты',
    'rear-delts': 'Задние дельты', chest: 'Грудные', lats: 'Широчайшие', 'upper-back': 'Верх спины',
    serratus: 'Зубчатые', biceps: 'Бицепсы', triceps: 'Трицепсы', forearm: 'Предплечья',
    abs: 'Пресс', obliques: 'Косые мышцы', 'lower-back': 'Поясница', gluteal: 'Ягодицы',
    quadriceps: 'Квадрицепсы', hamstring: 'Бицепс бедра', adductors: 'Приводящие',
    'hip-flexors': 'Сгибатели бедра', calves: 'Икры', tibialis: 'Голень'
  };
  const HL_HOURS = {
    trapezius: 30, 'front-delts': 24, 'side-delts': 24, 'rear-delts': 24, chest: 30, lats: 30, 'upper-back': 30,
    serratus: 24, biceps: 24, triceps: 24, forearm: 24, abs: 24, obliques: 24, 'lower-back': 48,
    gluteal: 48, quadriceps: 48, hamstring: 48, adductors: 48, 'hip-flexors': 24, calves: 48, tibialis: 24
  };

  // Realistic multi-source demo fatigue state (Open Gym + Mi Fitness swimming & snowboarding)
  const DATASETS = {
    all: {
      quadriceps: { val: 0.64, eta: '~26 ч', at: 'Завтра 18:30', srcTag: 'Сноуборд + Зал', items: [
        { cls: 'snow', badge: 'Сноуборд', text: 'Вчера 13:10 · 14 спусков (58 акт. мин, ср. ЧСС 146)', dose: '+4.4 экв. подх.' },
        { cls: 'gym', badge: 'Open Gym', text: '2 дн. назад · Приседания со штангой (4×8×100 кг, RIR 2)', dose: '+3.8 экв. подх.' }
      ]},
      lats: { val: 0.44, eta: '~16 ч', at: 'Завтра 08:30', srcTag: 'Плавание + Зал', items: [
        { cls: 'swim', badge: 'Плавание', text: 'Сегодня 08:00 · Бассейн 1800 м (45 мин, ЧСС 138, SWOLF 34)', dose: '+2.3 экв. подх.' },
        { cls: 'gym', badge: 'Open Gym', text: '2 дн. назад · Подтягивания широким хватом (4×10, +10 кг)', dose: '+2.1 экв. подх.' }
      ]},
      calves: { val: 0.39, eta: '~19 ч', at: 'Завтра 11:30', srcTag: 'Сноуборд', items: [
        { cls: 'snow', badge: 'Сноуборд', text: 'Вчера 13:10 · 14 спусков (58 акт. мин, кант/амортизация)', dose: '+2.4 экв. подх.' }
      ]},
      gluteal: { val: 0.34, eta: '~14 ч', at: 'Завтра 06:30', srcTag: 'Сноуборд + Зал', items: [
        { cls: 'snow', badge: 'Сноуборд', text: 'Вчера 13:10 · 14 спусков (58 акт. мин)', dose: '+2.4 экв. подх.' },
        { cls: 'gym', badge: 'Open Gym', text: '2 дн. назад · Приседания (0.4× вторичн.)', dose: '+1.5 экв. подх.' }
      ]},
      'front-delts': { val: 0.31, eta: '~4 ч', at: '20:30', srcTag: 'Плавание', items: [
        { cls: 'swim', badge: 'Плавание', text: 'Сегодня 08:00 · Кроль 1800 м (45 мин)', dose: '+1.4 экв. подх.' }
      ]},
      'upper-back': { val: 0.27, eta: '~2 ч', at: '18:30', srcTag: 'Плавание + Зал', items: [
        { cls: 'swim', badge: 'Плавание', text: 'Сегодня 08:00 · Кроль 1800 м (45 мин)', dose: '+1.0 экв. подх.' },
        { cls: 'gym', badge: 'Open Gym', text: '2 дн. назад · Тяга в наклоне (3×10×70 кг)', dose: '+1.2 экв. подх.' }
      ]},
      'side-delts': { val: 0.23, eta: null, at: null, srcTag: 'Плавание', items: [
        { cls: 'swim', badge: 'Плавание', text: 'Сегодня 08:00 · Кроль 1800 м', dose: '+1.0 экв. подх.' }
      ]},
      triceps: { val: 0.19, eta: null, at: null, srcTag: 'Плавание', items: [
        { cls: 'swim', badge: 'Плавание', text: 'Сегодня 08:00 · Фаза отталкивания в кроле', dose: '+1.0 экв. подх.' }
      ]},
      adductors: { val: 0.29, eta: '~7 ч', at: '23:30', srcTag: 'Сноуборд', items: [
        { cls: 'snow', badge: 'Сноуборд', text: 'Вчера 13:10 · 14 спусков (58 акт. мин)', dose: '+1.9 экв. подх.' }
      ]}
    },
    gym: {
      quadriceps: { val: 0.38, eta: '~16 ч', at: 'Завтра 08:30', srcTag: 'Open Gym', items: [
        { cls: 'gym', badge: 'Open Gym', text: '2 дн. назад · Приседания со штангой (4×8×100 кг, RIR 2)', dose: '+3.8 экв. подх.' }
      ]},
      lats: { val: 0.26, eta: '~2 ч', at: '18:30', srcTag: 'Open Gym', items: [
        { cls: 'gym', badge: 'Open Gym', text: '2 дн. назад · Подтягивания широким хватом (4×10, +10 кг)', dose: '+2.1 экв. подх.' }
      ]},
      gluteal: { val: 0.19, eta: null, at: null, srcTag: 'Open Gym', items: [
        { cls: 'gym', badge: 'Open Gym', text: '2 дн. назад · Приседания (вторичная)', dose: '+1.5 экв. подх.' }
      ]},
      'upper-back': { val: 0.18, eta: null, at: null, srcTag: 'Open Gym', items: [
        { cls: 'gym', badge: 'Open Gym', text: '2 дн. назад · Тяга в наклоне (3×10×70 кг)', dose: '+1.2 экв. подх.' }
      ]}
    },
    sport: {
      quadriceps: { val: 0.45, eta: '~21 ч', at: 'Завтра 13:30', srcTag: 'Сноуборд', items: [
        { cls: 'snow', badge: 'Сноуборд', text: 'Вчера 13:10 · 14 спусков (58 акт. мин, ср. ЧСС 146)', dose: '+4.4 экв. подх.' }
      ]},
      calves: { val: 0.39, eta: '~19 ч', at: 'Завтра 11:30', srcTag: 'Сноуборд', items: [
        { cls: 'snow', badge: 'Сноуборд', text: 'Вчера 13:10 · 14 спусков (58 акт. мин)', dose: '+2.4 экв. подх.' }
      ]},
      lats: { val: 0.31, eta: '~7 ч', at: '23:30', srcTag: 'Плавание', items: [
        { cls: 'swim', badge: 'Плавание', text: 'Сегодня 08:00 · Бассейн 1800 м (45 мин, ЧСС 138)', dose: '+2.3 экв. подх.' }
      ]},
      'front-delts': { val: 0.31, eta: '~4 ч', at: '20:30', srcTag: 'Плавание', items: [
        { cls: 'swim', badge: 'Плавание', text: 'Сегодня 08:00 · Кроль 1800 м', dose: '+1.4 экв. подх.' }
      ]},
      adductors: { val: 0.29, eta: '~7 ч', at: '23:30', srcTag: 'Сноуборд', items: [
        { cls: 'snow', badge: 'Сноуборд', text: 'Вчера 13:10 · 14 спусков', dose: '+1.9 экв. подх.' }
      ]},
      gluteal: { val: 0.26, eta: '~3 ч', at: '19:30', srcTag: 'Сноуборд', items: [
        { cls: 'snow', badge: 'Сноуборд', text: 'Вчера 13:10 · 14 спусков', dose: '+2.4 экв. подх.' }
      ]}
    }
  };

  function levelOf(v) {
    if (v >= 0.55) return 4;
    if (v >= 0.40) return 3;
    if (v >= 0.25) return 2;
    if (v >= 0.15) return 1;
    return 0;
  }

  function stateOf(v) {
    if (v > 0.50) return ['fatigued', 'Утомлена', 'bad'];
    if (v >= 0.25) return ['recovering', 'Восстанавливается', 'warn'];
    return ['ready', 'Готова', 'good'];
  }

  function initMuscleWidget() {
    const host = document.getElementById('muscleBodyMap');
    const etasHost = document.getElementById('muscleReadyEtas');
    const inspHost = document.getElementById('muscleInspector');
    if (!host || !window.OGD_BODY_GEOMETRY) return;

    let filter = 'all';
    let body = 'male';
    let selected = null;

    const render = () => {
      const ds = DATASETS[filter] || DATASETS.all;
      const g = window.OGD_BODY_GEOMETRY[body] || window.OGD_BODY_GEOMETRY.male;
      const levels = {};
      MUSCLES.forEach(m => { levels[m] = levelOf(ds[m]?.val || 0); });

      if (selected && !ds[selected]) selected = null;

      const drawView = (view) => {
        const inertPaths = INERT.map(s => (view.p[s] || []).map(d => `<path class="bm-sil" d="${d}"/>`).join('')).join('');
        const musclePaths = MUSCLES.map(slug => {
          const own = levels[slug] || 0;
          const blend = view.blend && view.blend[slug];
          const lv = blend ? Math.max(own, ...blend.map(m => levels[m] || 0)) : own;
          const selCls = selected === slug ? ' sel' : '';
          return (view.p[slug] || []).map(d => `<path class="bm-m l${lv}${selCls}" data-m="${slug}" d="${d}"><title>${NAMES_RU[slug]}</title></path>`).join('');
        }).join('');
        return `<svg class="bm-v" viewBox="${view.vb}" role="group" aria-label="Карта усталости мышц">${inertPaths}${musclePaths}</svg>`;
      };

      host.innerHTML = drawView(g.front) + drawView(g.back);

      // Ready again list (all muscles >= 0.25)
      const etas = Object.entries(ds)
        .filter(([, info]) => info.val >= 0.25 && info.eta)
        .sort((a, b) => b[1].val - a[1].val);

      if (etasHost) {
        etasHost.innerHTML = etas.length ? etas.map(([slug, info]) => {
          const [st] = stateOf(info.val);
          const dotCls = st === 'fatigued' ? 'fatigued' : 'recovering';
          return `<button type="button" class="rec-eta${selected === slug ? ' on' : ''}" data-m="${slug}">
            <span class="rec-dot ${dotCls}"></span>
            <span class="rec-name-wrap"><span class="rec-name">${NAMES_RU[slug]}</span><span class="rec-src">${info.srcTag}</span></span>
            <span class="rec-dur num">${info.eta}</span>
            <span class="rec-at num">${info.at}</span>
          </button>`;
        }).join('') : `<div class="tiny" style="padding:10px 4px">Все мышцы восстановлены для этого фильтра.</div>`;
      }

      // Inspector: no muscle selected by default -> general summary
      if (inspHost) {
        if (!selected) {
          const loaded = MUSCLES
            .map(slug => ({ slug, val: ds[slug]?.val || 0 }))
            .sort((a, b) => b.val - a.val);
          const fatigued = loaded.filter(x => x.val > 0.5);
          const recovering = loaded.filter(x => x.val >= 0.25 && x.val <= 0.5);
          const readyCount = MUSCLES.length - fatigued.length - recovering.length;
          const top = loaded.filter(x => x.val >= 0.25).slice(0, 3);
          inspHost.innerHTML = `
            <div class="mi-head">
              <div><b>Общая сводка</b> <span class="tiny">· выберите мышцу</span></div>
              <span class="badge info">${fatigued.length + recovering.length} из ${MUSCLES.length} нагружены</span>
            </div>
            <div class="mi-summary">
              <div class="mi-summary-row"><span>Утомлены (&gt;50%)</span><b>${fatigued.length}</b></div>
              <div class="mi-summary-row"><span>Восстанавливаются (25–50%)</span><b>${recovering.length}</b></div>
              <div class="mi-summary-row"><span>Готовы (&lt;25%)</span><b>${readyCount} из ${MUSCLES.length}</b></div>
            </div>
            ${top.length ? `<div class="mi-top-names"><span class="tiny">Сильнее всего нагружены: </span>${top.map(x => `<b>${NAMES_RU[x.slug]} ${Math.round(x.val * 100)}%</b>`).join(', ')}</div>` : ''}
            <div class="mi-sources">
              <p class="mi-hint">Нажмите на мышцу на силуэте или в списке «Снова готово», чтобы увидеть источники нагрузки, полураспад и прогноз готовности.</p>
            </div>`;
        } else {
          const info = ds[selected] || { val: 0, eta: null, at: null, items: [] };
          const pct = Math.round(info.val * 100);
          const [, label, tone] = stateOf(info.val);
          const hl = HL_HOURS[selected] || 30;
          inspHost.innerHTML = `
            <div class="mi-head">
              <div><b>${NAMES_RU[selected] || selected}</b> <span class="tiny">· полураспад t½ = ${hl} ч</span></div>
              <span class="badge ${tone}">${label} · ${pct}%</span>
            </div>
            <div class="mi-bar-wrap">
              <div class="mi-bar"><span></span><span></span><span></span></div>
              <span class="mi-knob" style="left:${Math.min(98, Math.max(2, pct))}%"></span>
            </div>
            <div class="mi-sources">
              ${info.items.length ? info.items.map(it => `<div class="mi-src-row"><span><span class="sport-pill ${it.cls}">${it.badge}</span>${it.text}</span><b>${it.dose}</b></div>`).join('') : `<div class="tiny">Нет недавних нагрузок за последние 7 дней.</div>`}
            </div>`;
        }
      }
    };

    host.addEventListener('click', e => {
      const p = e.target.closest('[data-m]');
      if (!p) return;
      selected = selected === p.dataset.m ? null : p.dataset.m;
      render();
    });
    etasHost?.addEventListener('click', e => {
      const btn = e.target.closest('[data-m]');
      if (!btn) return;
      selected = selected === btn.dataset.m ? null : btn.dataset.m;
      render();
    });
    document.querySelectorAll('#muscleSourceFilter button').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#muscleSourceFilter button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        filter = btn.dataset.filter;
        render();
      });
    });
    render();
  }

  // Scientific SVG charts helper
  function svgChart(hostId, cfg) {
    const host = document.getElementById(hostId);
    if (!host) return;
    const W = 560, H = 205, pad = { t: 14, r: 36, b: 24, l: 38 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const n = cfg.labels.length;
    const X = i => pad.l + (n > 1 ? i / (n - 1) * pw : pw / 2);
    const Y = (v, min, max) => pad.t + (1 - (v - min) / (max - min || 1)) * ph;

    let s = '';
    // Grid
    for (let k = 0; k <= 4; k++) {
      const y = pad.t + (ph / 4) * k;
      const val = cfg.yMax - (cfg.yMax - cfg.yMin) * (k / 4);
      s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="${cssColor('--border')}" stroke-width="1"/>`;
      s += `<text x="${pad.l - 6}" y="${y + 3}" text-anchor="end" fill="${cssColor('--muted')}" font-size="10">${cfg.yFmt ? cfg.yFmt(val) : Math.round(val)}</text>`;
    }
    if (cfg.bands) {
      cfg.bands.forEach(b => {
        const y1 = Y(b.to, cfg.yMin, cfg.yMax), y2 = Y(b.from, cfg.yMin, cfg.yMax);
        s += `<rect x="${pad.l}" y="${Math.min(y1, y2)}" width="${pw}" height="${Math.abs(y2 - y1)}" fill="${b.fill}"/>`;
      });
    }
    if (cfg.hLines) {
      cfg.hLines.forEach(l => {
        const y = Y(l.val, cfg.yMin, cfg.yMax);
        s += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="${l.color}" stroke-width="1.2" stroke-dasharray="${l.dash || '4 4'}"/>`;
        if (l.label) s += `<text x="${W - pad.r + 4}" y="${y + 3}" fill="${l.color}" font-size="9.5" font-weight="600">${l.label}</text>`;
      });
    }
    if (cfg.bars) {
      const bw = Math.max(4, pw / n * 0.56);
      cfg.bars.forEach(b => {
        b.data.forEach((v, i) => {
          if (v == null) return;
          const y0 = Y(b.zero ?? cfg.yMin, cfg.yMin, cfg.yMax);
          const yv = Y(v, cfg.yMin, cfg.yMax);
          const col = typeof b.color === 'function' ? b.color(v, i) : b.color;
          s += `<rect x="${X(i) - bw / 2}" y="${Math.min(y0, yv)}" width="${bw}" height="${Math.max(2, Math.abs(yv - y0))}" rx="2" fill="${col}"/>`;
        });
      });
    }
    if (cfg.lines) {
      cfg.lines.forEach(ln => {
        const min = ln.yMin ?? cfg.yMin, max = ln.yMax ?? cfg.yMax;
        const pts = ln.data.map((v, i) => v == null ? null : `${X(i).toFixed(1)},${Y(v, min, max).toFixed(1)}`).filter(Boolean);
        if (pts.length > 1) {
          s += `<polyline fill="none" stroke="${ln.color}" stroke-width="${ln.width || 2}" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(' ')}"/>`;
        }
        if (ln.dots) {
          ln.data.forEach((v, i) => {
            if (v == null) return;
            const col = typeof ln.dotColor === 'function' ? ln.dotColor(v, i) : ln.color;
            s += `<circle cx="${X(i)}" cy="${Y(v, min, max)}" r="2.6" fill="${col}"/>`;
          });
        }
      });
    }
    // Right axis ticks if provided
    if (cfg.rMin != null && cfg.rMax != null) {
      for (let k = 0; k <= 2; k++) {
        const y = pad.t + (ph / 2) * k;
        const val = cfg.rMax - (cfg.rMax - cfg.rMin) * (k / 2);
        s += `<text x="${W - pad.r + 5}" y="${y + 3}" fill="${cfg.rColor || cssColor('--muted')}" font-size="9.5">${cfg.rFmt ? cfg.rFmt(val) : Math.round(val)}</text>`;
      }
    }
    // X ticks
    const step = Math.max(1, Math.floor(n / 6));
    cfg.labels.forEach((lbl, i) => {
      if (i % step === 0 || i === n - 1) {
        s += `<text x="${X(i)}" y="${H - 5}" text-anchor="middle" fill="${cssColor('--muted')}" font-size="10">${lbl}</text>`;
      }
    });

    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${s}</svg>`;
  }


  const RICH_TIPS = {
  "readiness": {
    "intro": "Готовность организма — интегральный индекс 0–100: 35% вегетатика (RHR, ночной dip, стресс, SpO₂), 35% сон (длительность к OSD, долг, регулярность), 30% баланс нагрузки (ACWR, TSB, монотонность).",
    "variants": [
      {
        "label": "В форме",
        "tone": "good",
        "range": "75–100",
        "text": "Можно тренироваться, включая интенсивные сессии"
      },
      {
        "label": "Умеренно",
        "tone": "warn",
        "range": "55–74",
        "text": "Лучше без интенсивных нагрузок; подойдёт Z2 или среднее кардио"
      },
      {
        "label": "Восстановление",
        "tone": "bad",
        "range": "0–54",
        "text": "Нужен отдых или лёгкая активность"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Недостаточно замеров для расчёта"
      }
    ]
  },
  "acwr": {
    "intro": "ACWR (EWMA 7/28) — отношение острой нагрузки за 7 дней к хронической за 28 дней со сглаживанием.",
    "variants": [
      {
        "label": "Недостаточно",
        "tone": "warn",
        "range": "<0.8",
        "text": "Нагрузка ниже базы, форма может снижаться"
      },
      {
        "label": "Оптимум",
        "tone": "good",
        "range": "0.8–1.3",
        "text": "Безопасный коридор, можно держать план"
      },
      {
        "label": "Внимание",
        "tone": "warn",
        "range": "1.3–1.5",
        "text": "Нагрузка растёт быстрее базы, не увеличивать объём"
      },
      {
        "label": "Риск перегрузки",
        "tone": "bad",
        "range": ">1.5",
        "text": "Резкий скачок (Gabbett), нужны разгрузочные дни"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Недостаточно истории нагрузки"
      }
    ]
  },
  "monotony": {
    "intro": "Монотонность (Foster, 1998) — средняя дневная нагрузка за 7 дней, делённая на её стандартное отклонение; Strain = недельная нагрузка × монотонность.",
    "variants": [
      {
        "label": "Разнообразно",
        "tone": "good",
        "range": "<1.5",
        "text": "Достаточно контраста нагрузок и отдыха"
      },
      {
        "label": "Норма",
        "tone": "good",
        "range": "1.5–2.0",
        "text": "Допустимый микроцикл"
      },
      {
        "label": "Перегрузка",
        "tone": "warn",
        "range": ">2.0",
        "text": "Слишком ровная нагрузка без разгрузочных дней, риск перетренированности"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Недостаточно дней с нагрузкой"
      }
    ]
  },
  "sleepDebt": {
    "intro": "Кумулятивный долг сна (Kitamura, 2016) — накопленный недосып относительно нормы OSD; около 4 дней на компенсацию каждого часа.",
    "variants": [
      {
        "label": "Норма",
        "tone": "good",
        "range": "0–59 мин",
        "text": "Долг небольшой, режим сбалансирован"
      },
      {
        "label": "Умеренный долг",
        "tone": "warn",
        "range": "60–119 мин",
        "text": "Добавьте +25–30 мин сна сегодня"
      },
      {
        "label": "Высокий долг",
        "tone": "bad",
        "range": "≥120 мин",
        "text": "Хронический недосып: приоритет — сон и разгрузка"
      },
      {
        "label": "SJL норма",
        "tone": "good",
        "range": "<30 мин",
        "text": "Стабильный режим сна"
      },
      {
        "label": "SJL умеренный",
        "tone": "warn",
        "range": "30–60 мин",
        "text": "Умеренный сдвиг середины сна"
      },
      {
        "label": "SJL выраженный",
        "tone": "bad",
        "range": ">60 мин",
        "text": "Выраженный социальный джетлаг"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Нет сведений о сне/норме OSD"
      }
    ]
  },
  "nocturnalDip": {
    "intro": "Ночной провал ЧСС (%) = (утренний RHR − минимальный пульс во сне) / утренний RHR × 100.",
    "variants": [
      {
        "label": "Норма",
        "tone": "good",
        "range": "10–20%",
        "text": "Здоровый вегетативный провал"
      },
      {
        "label": "Глубокий",
        "tone": "good",
        "range": ">20%",
        "text": "Обычно при хорошем восстановлении; ориентируйтесь на самочувствие"
      },
      {
        "label": "Сглажен",
        "tone": "bad",
        "range": "<10%",
        "text": "Признак перегрузки, недовосстановления или начинающегося ОРВИ"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Нет ночного пульса"
      }
    ]
  },
  "hints": {
    "intro": "Рекомендации собираются по научным порогам: вегетатика (Buchheit, 2014), ACWR (Gabbett), монотонность (Foster, 1998), долг сна (Kitamura, 2016) и остаточная усталость мышц.",
    "variants": [
      {
        "label": "Зелёная",
        "tone": "good",
        "range": "норма",
        "text": "Всё в пределах нормы: оптимальное окно для нагрузки, ровный фон восстановления или локальная усталость <50%"
      },
      {
        "label": "Жёлтая",
        "tone": "warn",
        "range": "предупреждение",
        "text": "Монотонность >2.0, долг сна ≥60 мин или усталость мышц ≥50%"
      },
      {
        "label": "Красная",
        "tone": "bad",
        "range": "снизить нагрузку",
        "text": "Вегетативный перегруз (dip <10%, SleepHR z >1.5, SpO₂ <94%) или скачок ACWR >1.5"
      }
    ]
  },
  "muscle": {
    "intro": "Остаточная усталость мышц: силовые Open Gym (RIR/%1ПМ) + плавание, сноуборд, бег, теннис из Mi Fitness; спад экспоненциальный, t½ 24–48 ч.",
    "variants": [
      {
        "label": "Готова",
        "tone": "good",
        "range": "<25%",
        "text": "Можно нагружать мышцу"
      },
      {
        "label": "Восстанавливается",
        "tone": "warn",
        "range": "25–50%",
        "text": "Умеренная нагрузка и щадящий объём"
      },
      {
        "label": "Утомлена",
        "tone": "bad",
        "range": ">50%",
        "text": "Тренируйте другие группы или дайте отдых"
      }
    ]
  },
  "pmcChart": {
    "intro": "Модель Banister / Coggan PMC: CTL (фитнес) — 42 дня, ATL (усталость) — 7 дней, TSB (форма) = CTL − ATL. Модельная нагрузка = TRIMP по пульсу + силовой INOL, не TL устройства.",
    "variants": [
      {
        "label": "Свежая форма",
        "tone": "good",
        "range": ">+15",
        "text": "При простое возможна потеря фитнеса"
      },
      {
        "label": "Оптимально",
        "tone": "good",
        "range": "+5…+15",
        "text": "Окно для высокой нагрузки"
      },
      {
        "label": "Нейтрально",
        "tone": "",
        "range": "−5…+5",
        "text": "Плановый тренировочный режим"
      },
      {
        "label": "Усталость",
        "tone": "warn",
        "range": "−15…−5",
        "text": "Снизить интенсивность"
      },
      {
        "label": "Перегрузка",
        "tone": "bad",
        "range": "<−15",
        "text": "Высокая усталость, нужен отдых"
      }
    ]
  },
  "acwrChart": {
    "intro": "EWMA ACWR (Williams и др., 2017): острая нагрузка 7 дней против хронической 28 дней; переключатель «Монотонность» — критерий Foster (1998).",
    "variants": [
      {
        "label": "Недостаточно",
        "tone": "warn",
        "range": "ACWR <0.8",
        "text": "Нагрузка ниже базы"
      },
      {
        "label": "Оптимум",
        "tone": "good",
        "range": "0.8–1.3",
        "text": "Зелёный безопасный коридор"
      },
      {
        "label": "Внимание",
        "tone": "warn",
        "range": "1.3–1.5",
        "text": "Не увеличивать объём"
      },
      {
        "label": "Риск",
        "tone": "bad",
        "range": ">1.5",
        "text": "Резкий скачок, снизить нагрузку"
      },
      {
        "label": "Разнообразно",
        "tone": "good",
        "range": "Монотонность <1.5",
        "text": "Достаточно контраста"
      },
      {
        "label": "Норма",
        "tone": "good",
        "range": "1.5–2.0",
        "text": "Допустимый микроцикл"
      },
      {
        "label": "Перегрузка",
        "tone": "warn",
        "range": ">2.0",
        "text": "Слишком ровная нагрузка"
      }
    ]
  },
  "sleepChart": {
    "intro": "Столбцы — часы сна за ночь; зелёная пунктирная линия — норма OSD; оранжевая — накопленный долг сна (Kitamura, 2016): ~4 дня на компенсацию 1 часа.",
    "variants": [
      {
        "label": "Сон ≥ OSD",
        "tone": "good",
        "range": "норма",
        "text": "Долг не растёт"
      },
      {
        "label": "Сон < OSD",
        "tone": "warn",
        "range": "дефицит",
        "text": "Долг растёт; ~4 дня на компенсацию 1 часа"
      },
      {
        "label": "Долг норма",
        "tone": "good",
        "range": "0–59 мин",
        "text": "Небольшой долг"
      },
      {
        "label": "Долг умеренный",
        "tone": "warn",
        "range": "60–119 мин",
        "text": "Стоит добавить сон"
      },
      {
        "label": "Долг высокий",
        "tone": "bad",
        "range": "≥120 мин",
        "text": "Хронический недосып"
      },
      {
        "label": "SJL норма",
        "tone": "good",
        "range": "<30 мин",
        "text": "Стабильный режим"
      },
      {
        "label": "SJL умеренный",
        "tone": "warn",
        "range": "30–60 мин",
        "text": "Умеренный сдвиг"
      },
      {
        "label": "SJL выраженный",
        "tone": "bad",
        "range": ">60 мин",
        "text": "Выраженный джетлаг"
      },
      {
        "label": "Режим стабилен",
        "tone": "good",
        "range": "SD <30 мин",
        "text": "Регулярный сон"
      },
      {
        "label": "Режим нерегулярен",
        "tone": "bad",
        "range": "SD >60 мин",
        "text": "Большой разброс времени сна"
      }
    ]
  },
  "autonomicChart": {
    "intro": "Вегетативный коридор (Buchheit, 2014): утренний RHR и пульс во сне на фоне 28-дневной нормы μ ± 1 SD.",
    "variants": [
      {
        "label": "Норма",
        "tone": "good",
        "range": "Z-score −1…+1",
        "text": "RHR в личном коридоре"
      },
      {
        "label": "Внимание",
        "tone": "warn",
        "range": "Z-score +1…+1.5",
        "text": "Отклонение выше обычного"
      },
      {
        "label": "Стресс/перегрузка",
        "tone": "bad",
        "range": "Z-score >+1.5",
        "text": "Признак недовосстановления или ОРВИ"
      },
      {
        "label": "Dip норма",
        "tone": "good",
        "range": "10–20%",
        "text": "Здоровый ночной провал"
      },
      {
        "label": "Dip сглажен",
        "tone": "warn",
        "range": "<10%",
        "text": "Вегетативная перегрузка"
      },
      {
        "label": "Dip глубокий",
        "tone": "good",
        "range": ">20%",
        "text": "Хорошее восстановление"
      },
      {
        "label": "SpO₂ норма",
        "tone": "good",
        "range": "≥94%",
        "text": "Нормальное насыщение"
      },
      {
        "label": "SpO₂ низкая",
        "tone": "bad",
        "range": "<94%",
        "text": "Повод снизить нагрузку"
      }
    ]
  }
};
  const RICH_TIP_DC = {"info-readiness": "readiness", "info-acwr": "acwr", "info-monotony": "monotony", "info-sleepDebt": "sleepDebt", "info-nocturnalDip": "nocturnalDip", "info-hints": "hints", "info-muscle": "muscle", "info-pmcChart": "pmcChart", "info-acwrChart": "acwrChart", "info-sleepChart": "sleepChart", "info-autonomicChart": "autonomicChart"};
  const escTip = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function richTipHtml(cfg) {
    const rows = (cfg.variants || []).map(v => `<span class="rec-tip-item"><span class="rec-tip-head"><span class="rec-tip-badge ${escTip(v.tone || '')}">${escTip(v.label)}</span>${v.range ? `<span class="rec-tip-range">${escTip(v.range)}</span>` : ''}</span>${v.text ? `<span class="rec-tip-desc">${escTip(v.text)}</span>` : ''}</span>`).join('');
    return `<span class="rec-tip"><span class="rec-tip-intro">${escTip(cfg.intro)}</span>${rows ? `<span class="rec-tip-section">Возможные варианты</span><span class="rec-tip-list">${rows}</span>` : ''}</span>`;
  }
  function initRichTooltips() {
    document.querySelectorAll('.rec-info-btn[data-dc-id]').forEach(btn => {
      const key = RICH_TIP_DC[btn.dataset.dcId];
      const cfg = RICH_TIPS[key];
      if (!cfg) return;
      const pop = document.createElement('span');
      pop.className = 'rec-tip-pop';
      pop.innerHTML = richTipHtml(cfg);
      btn.classList.add('has-rich-tip');
      btn.appendChild(pop);
    });
  }

  function initCharts() {
    const days = ['19.11','21.11','23.11','25.11','27.11','29.11','01.12','03.12','05.12','07.12','09.12','11.12','13.12','15.12','17.12','18.12'];
    // 1. PMC (CTL 42d, ATL 7d, TSB)
    const ctl = [38,39,40,40,41,42,42,43,44,45,45,46,47,48,48,49];
    const atl = [34,42,37,48,44,39,35,47,53,49,43,40,46,52,44,43];
    const tsb = ctl.map((c, i) => c - atl[i]);
    svgChart('chartPmc', {
      labels: days, yMin: -20, yMax: 65,
      hLines: [{ val: 0, color: cssColor('--border-strong'), dash: '2 3' }],
      bars: [{ data: tsb, zero: 0, color: v => v >= 0 ? cssColor('--cyan')+'38' : cssColor('--red')+'38' }],
      lines: [
        { data: ctl, color: cssColor('--cyan'), width: 2.2 },
        { data: atl, color: cssColor('--pink'), width: 2.2 }
      ]
    });

    // 2. ACWR & Monotony toggle
    const acwr = [0.92,1.08,0.94,1.21,1.07,0.93,0.84,1.10,1.22,1.11,0.96,0.88,1.01,1.14,1.08,1.12];
    const mono = [1.2,1.3,1.25,1.45,1.62,1.55,1.38,1.49,1.72,1.85,1.60,1.42,1.35,1.48,1.40,1.42];
    let acwrMode = 'acwr';
    const renderAcwr = () => {
      if (acwrMode === 'acwr') {
        svgChart('chartAcwr', {
          labels: days, yMin: 0.4, yMax: 1.8, yFmt: v => v.toFixed(1),
          bands: [{ from: 0.8, to: 1.3, fill: cssColor('--cyan')+'14' }],
          hLines: [
            { val: 1.5, color: cssColor('--red'), dash: '4 3', label: '1.5 риск' },
            { val: 0.8, color: cssColor('--cyan'), dash: '3 3', label: '0.8' }
          ],
          lines: [{ data: acwr, color: cssColor('--amber'), width: 2.2, dots: true, dotColor: v => v > 1.5 ? cssColor('--red') : v >= 0.8 && v <= 1.3 ? cssColor('--cyan') : cssColor('--amber') }]
        });
      } else {
        svgChart('chartAcwr', {
          labels: days, yMin: 0.5, yMax: 2.5, yFmt: v => v.toFixed(1),
          hLines: [{ val: 2.0, color: cssColor('--red'), dash: '4 3', label: '2.0 порог' }],
          lines: [{ data: mono, color: cssColor('--purple'), width: 2.2, dots: true, dotColor: v => v > 2.0 ? cssColor('--red') : cssColor('--purple') }]
        });
      }
    };
    renderAcwr();
    document.querySelectorAll('#acwrToggle button').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#acwrToggle button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        acwrMode = btn.dataset.mode;
        renderAcwr();
      });
    });

    // 3. Sleep & Cumulative Sleep Debt (Kitamura)
    const sleepHrs = [7.6,7.1,6.4,6.2,7.8,8.2,7.5,6.8,6.3,7.0,7.9,7.6,6.5,6.9,7.4,7.1];
    const debtMin  = [0,24,72,128,96,42,35,68,118,125,78,56,95,104,78,52];
    svgChart('chartSleepDebt', {
      labels: days, yMin: 0, yMax: 10, yFmt: v => `${v.toFixed(0)}ч`,
      rMin: 0, rMax: 180, rColor: cssColor('--amber'), rFmt: v => `${Math.round(v)}м`,
      hLines: [{ val: 7.5, color: cssColor('--cyan'), dash: '4 4', label: 'OSD 7.5ч' }],
      bars: [{ data: sleepHrs, zero: 0, color: v => v < 7.0 ? cssColor('--purple')+'66' : cssColor('--purple')+'cc' }],
      lines: [{ data: debtMin, yMin: 0, yMax: 180, color: cssColor('--amber'), width: 2.2, dots: true }]
    });

    // 4. Autonomic Z-corridor (Buchheit)
    const rhr = [55,54,56,58,56,54,53,55,57,56,54,53,55,56,55,54];
    const sleepHr = [49,48,50,53,50,48,47,49,51,50,48,47,49,50,48,47];
    svgChart('chartAutonomic', {
      labels: days, yMin: 42, yMax: 64,
      bands: [{ from: 52.5, to: 56.5, fill: cssColor('--foreground')+'0a' }],
      hLines: [{ val: 54.5, color: cssColor('--border-strong'), dash: '2 3', label: 'μ RHR' }],
      lines: [
        { data: rhr, color: cssColor('--red'), width: 2.1, dots: true, dotColor: v => v >= 57 ? cssColor('--red') : cssColor('--cyan') },
        { data: sleepHr, color: cssColor('--purple'), width: 2.0, dots: true }
      ]
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initMuscleWidget();
    initCharts();
    initRichTooltips();
  });
})();
