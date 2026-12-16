# Design Canvas Layout

This workspace uses BB's `design-canvas` plugin (`design/canvas.json`).

## Conventions
- Each group lives under `design/<slug>/` with standalone, self-contained HTML artboard files (local CSS/assets only; network requests are blocked on the canvas).
- Every element that may be moved or commented on carries a `data-dc-id` attribute.
- Tunable CSS custom properties are exposed via `tweaks.css` linked last in `<head>`.
- Typical artboard groups for `ogd`:
  - **Pages (3 viewports each)**: Desktop (`1440px`), Tablet (`960px` / `768px`), Mobile (`390px`) across Login (`#auth`), Обзор (`#view-dashboard`), Статистика (`#view-statistics`), Тренировки (`#view-workouts`), Детали тренировки (`#view-workout`), Сравнение (`#view-compare`), Настройки (`#view-settings`).
  - **Component & Chart Catalog**: numbered cards/charts (`#1`..`#N`) with all states and variants documented for reuse.
