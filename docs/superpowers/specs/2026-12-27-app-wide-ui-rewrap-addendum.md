# Addendum — App-wide UI structure, fluid layout, and dark mode

- Date: 2026-12-27
- Decision: D-073
- Scope: UI only (no API/DB/schema/security change); VERSION/tags unchanged (1.0.3.0).

## Goals
One visual and structural language across every route, one fluid layout mechanism, and a
system/light/dark theme — without a per-route rewrite or new dependencies.

## Behavior
- Global warm editorial tokens (`tokens.css`): bone canvas, ink text, hairlines, one green accent,
  pale green/red chips, diffuse shadows; serif only for identity/money display.
- Fluid shell: `--app-content-max: clamp(42rem, 92vw, 96rem)`, `--app-gutter: clamp(1rem, 4vw, 3rem)`;
  spacing scale uses `clamp()`; list uses a `100ch` reading measure; receipt/form split uses
  `@container (min-width: 44rem)` with `minmax(0, 32%) minmax(0, 1fr)`.
- Dark mode: `:root[data-theme='dark']` tokens + `color-scheme`; preference `system|light|dark` in
  localStorage (`farmer-theme`); first-paint script sets the attribute and `theme-color`; Settings →
  General has a Theme segmented control. System preference is followed until the user chooses.
- Route structure:
  - Dashboard: editorial summary hero (count + serif grand total) keeping the `Summary` region and
    all test labels; range/search/pagination behavior unchanged.
  - Capture: shared card dropzone; queue rows and sections use `.card`; sticky `ActionBar` replaces
    the fixed 688px extract bar and spacer.
  - Settings: one responsive nav (segmented row on narrow, vertical list on wide), fluid grid,
    shared inputs, Theme control, and copy corrected to “search on the Dashboard”.
  - Auth and NotFound use the shared card/empty-state.
- Shared `NumericInput` uses the global `.input` class; duplicated inline input/card styles removed.

## Constraints
- Preserve all test hooks/labels (`Summary` region, table columns, capture labels, settings
  sections, voucher test ids).
- Reduced motion respected; focus rings retained; WCAG AA contrast checked in both themes.
