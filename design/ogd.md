# Design record: ogd

- **Tier**: Review
- **Aesthetic**: A high-contrast pitch-black personal fitness & strength-training telemetry dashboard with crisp flat `#0e0e0e` cards, `#191919` hairline borders, tabular numerals, and restrained neon telemetry accents without decorative gradients.
- **Brief**: [ogd.md](briefs/ogd.md) (hash `2c2d4d975c69`)
- **Configuration**: `acp-antigravity/gemini-4-hydrogen/high`
- **Baseline**: `4/10` (spread `0`, 4-4 over 3 repeats)

## Critic history

| Round | Date | Tier | Configuration | Median | Spread | Rules passed | Top gaps |
|---|---|---|---|---|---|---|---|
| 1 | 2026-12-17 | Review | `acp-antigravity/gemini-4-hydrogen/high` | 4/10 | 0 (4-4) | 0/5 | Multi-section coach card, chart encoding mismatch, faint historical bars, gradient/tinted washes |
| 2 | 2026-12-17 | Review | `acp-antigravity/gemini-4-hydrogen/high` | 4/10 | 1 (4-5) | 1/5 | Centered readiness donut, KPI card sparkline+bar redundancy, remaining tinted `Обзор`/`Средне` pills |

## What was cut / unified

- Removed all CSS `linear-gradient` and `radial-gradient` backgrounds across [styles.css](../app/static/styles.css) and [extras.css](../app/static/extras.css): `.wo-hero`, `.bento-coach-side`, `.bento-wo-block.primary`, `.gym-cmp-card`, `.wo-swim-avg-big`, `.wo-snow-avg .wo-swim-avg-big`, `.auth-wrap`.
- Removed glow shadows (`box-shadow` on `.bento-ready-ring::after` and `.bento-streak-day.on i`) and deleted dead `.wo-hr-range*` styles.
- Unified `.bento-coach-side` and `.bento-next-icon` onto flat `#141414` / `#0e0e0e` surfaces with `1px solid #191919`.
- Fixed `#bentoWeekChart` legend and bar contrast (`#4a4a4a` below-goal, `#262626` previous week, centered bar pairs) and fixed `-15 мин активности` badge tone + removed `TL` shorthand in `renderBentoCoach`.

## Lighthouse

- `http://localhost:8000`: skipped/failed (`lighthouse produced no report` — app is gated behind session authentication).

## Spot log

| Date | Surface | Pair verdict | Rules passed | Top nudge | Screenshot |
|---|---|---|---|---|---|
| 2026-12-17 | `/` | — | 1/5 | Replace centered readiness ring with flush-left readout | [ogd-after.jpg](refs/ogd-after.jpg) |
