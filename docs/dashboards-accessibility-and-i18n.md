# Accessibility and i18n guide for the dashboards (F6)

> **Owner:** Regina Cerasulo (Dev 7 / Dev 8) · **Support:** Joaquín Cortez
> **Context:** cross-cutting task `F6` of the dashboards plan (`docs/Contracts/dashboards/dashboards-plan.md` and `dashboards-reparto.md`, which live in the `2026-P4-BE/tpi-backoffice` repository).
> **Applies to:** modules A (Mateo), B (Damián), C (Joaquín), D (Damián), E (Mateo), F (Regina), G (Regina), H (Luciano).

---

## 1. Rules: WCAG 2.2 AA in charts

The project accessibility rules (`docs/skills/accessibility/SKILL.md`) and WCAG 2.2 AA require:

1. **Never convey information by color alone.** The series of `GenericChart` and `GenericTimeChart` use color, so each chart needs its values in text (labels, a caption, a table) and risk levels, states and the like go with a text label.
2. **A caption and a table alternative for every chart.** `GenericChart` draws an `<svg role="img">` whose accessible name lists every point up to 24 and, from 25 on, only the number of points and the maximum (a summary), and it draws a `<figcaption>` with the `caption`. That is a start, not a replacement: the data must also be reachable as a table, which can be read cell by cell and navigated with the keyboard.
3. **Kit first, native semantics second.** Use the accessible component of `@2026-p4-fe/ui` when one fits the need. When the kit has none, use native HTML elements with the right semantics (`<button>` for actions, `<table>` for tabular data). WCAG does not forbid native controls.
4. **Every text goes through the dictionaries.** No hardcoded Spanish or English in templates, `aria-label`, `title`, placeholders, toasts or messages, including the texts of the kit that the wrapper can override (see section 3).

To avoid re-solving this in every module there is a wrapper component:
`DashboardAccessibleChartComponent` (`src/app/features/dashboard/ui/dashboard-accessible-chart/`).

---

## 2. Using `DashboardAccessibleChartComponent`

It wraps `<generic-chart>` and, with `<generic-view-toggle size="control">`, switches to a `<generic-table>` built from the same points, so the two views cannot disagree. Its `caption` is required and names both the chart and the table.

### Minimal example

The table is derived from `chartData`; the labels follow the language because they come from `I18nPort.translate()` (the reactive API).

```typescript
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericChartPoint } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { DashboardAccessibleChartComponent } from '../../ui/dashboard-accessible-chart/dashboard-accessible-chart.component';

@Component({
  selector: 'app-my-xp-chart',
  imports: [DashboardAccessibleChartComponent],
  template: `
    <app-dashboard-accessible-chart
      chartType="line"
      [heading]="heading()"
      [caption]="caption()"
      [chartData]="points()"
      [height]="280"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyXpChartComponent {
  private readonly i18n = inject(I18nPort);

  protected readonly heading = this.i18n.translate('dashboards.myProgress.charts.xpHistory.title');
  protected readonly caption = this.i18n.translate(
    'dashboards.myProgress.charts.xpHistory.caption',
  );

  // Labels and values come from the service; format dates with `i18n.locale()`.
  protected readonly points = computed<GenericChartPoint[]>(() => [
    { label: 'W1', value: 100 },
    { label: 'W2', value: 250 },
  ]);
}
```

### Inputs

| Input                       | Required | Description                                                                                                       |
| --------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| `chartType`                 | yes      | `'bar'`, `'line'` or `'donut'`.                                                                                   |
| `caption`                   | yes      | Accessible name of the chart and the table: what the data is and for which period.                                |
| `chartData`                 | yes      | `GenericChartPoint[]`. Also the source of the default table.                                                      |
| `heading`, `headingLevel`   | no       | Heading of the block and its level (`1`, `2` or `3`, default `3`). Omit it when the page already names the chart. |
| `valueFormat`               | no       | Formats the values of the chart and of the default table, so both show the same text.                             |
| `height`                    | no       | Fixed chart height in px. The kit keeps its aspect ratio when omitted.                                            |
| `tableColumns`, `tableRows` | no       | Only when the table needs more columns than label and value. Pass both together (see the example below).          |
| `pageSize`                  | no       | Rows per page of the table. Without it every row is on one page (see the limitation below).                       |

When the table needs extra columns, pass the columns **and** the rows, and build the rows explicitly (a `GenericChartPoint` is not a `GenericTableRow`). The default rows use the keys `label` and `value`, so `tableRows` without `tableColumns` would render the default headers over empty cells:

```typescript
protected readonly columns = computed<GenericTableColumn[]>(() => [
  { key: 'week', header: this.weekHeader() },
  { key: 'xp', header: this.xpHeader(), align: 'right' },
  { key: 'streak', header: this.streakHeader(), align: 'right' },
]);

protected readonly rows = computed<GenericTableRow[]>(() =>
  this.points().map(point => ({ week: point.label, xp: point.value, streak: 3 })),
);
```

```html
<app-dashboard-accessible-chart
  chartType="line"
  [caption]="caption()"
  [chartData]="points()"
  [tableColumns]="columns()"
  [tableRows]="rows()"
/>
```

The `*Header()` fields come from `this.i18n.translate(...)`. If `tableRows` is empty while `chartData` has points, the table shows the translated `dashboards.common.empty` text instead of the kit default.

### What it gives for free

- **Accessible toggle:** "Chart" / "Accessible table" buttons with `aria-pressed`, translated labels and tooltips.
- **Screen reader notice:** a `tpi-sr-only` paragraph that says the same data is also available as a table.
- **Empty state:** `GenericEmptyState` with the text of `dashboards.common.empty` when `chartData` is empty (the toggle disappears).
- **Language changes:** every label, tooltip, table header and the summary the kit reads for a chart with more than 24 points follow the active language.

### Known limitations

- **Pagination labels are Spanish-only in the kit.** `GenericTable` draws `generic-pagination` with the summary "Mostrando … de … filas" and the accessible names "Paginación de filas", "Página anterior", "Página siguiente" and "Página N", and does not let the wrapper translate them. That is why the table shows every row by default; a consumer that passes `pageSize` accepts those labels until the kit exposes them (a UI-kit issue is needed and is not opened yet, so the code carries no valid `ui-kit#N` tag).
- **Other kit defaults in custom columns.** A `filterable` column adds a Spanish "todos" option and a `sortable` column sorts with the Spanish locale. The default table has neither; avoid them in `tableColumns` until the kit exposes the texts.
- **`GenericTimeChart` is not wrapped.** For a time chart, put a `GenericTable` with the same data next to it and a `GenericViewToggle` yourself, following the same rules.

---

## 3. i18n key catalog (`src/assets/i18n/{es,en}.json`)

All the keys of the module live under the root namespace `"dashboards"` (the existing `dashboard.*` namespace is a different one and is not touched).

| Section                      | Description                                  | Main keys                                                                                                                                                                                                                     |
| ---------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dashboards.common.*`        | General texts, load states and chart wrapper | `loading`, `loadError`, `retry`, `empty`, `period`, `from`, `to`, `filter`, `all`, `chartView`, `tableView`, `toggleViewLabel`, `chartViewTitle`, `tableViewTitle`, `chartSummary`, `labelColumn`, `valueColumn`, `actions.*` |
| `dashboards.myProgress.*`    | Student metrics and charts (module A)        | `cards.xp.*`, `cards.streak.*`, `cards.lives.*`, `cards.coins.*`, `cards.grade.*`, `cards.ranking.*`, `cards.attendance.*`, `charts.xpHistory.*`, `charts.gradeBreakdown.*`                                                   |
| `dashboards.studentDetail.*` | Individual detail seen by staff (module B)   | `title`, `cohortComparison`, `riskStatus.*`, `attendanceDetail.*`                                                                                                                                                             |
| `dashboards.course.*`        | Course and cohort metrics (modules C–F)      | `kpis.*`, `charts.gradeDistribution.*`, `charts.weeklyActivity.*`, `charts.riskBreakdown.*`, `charts.aiConsumption.*`, `charts.economy.*`, `charts.survey.*`                                                                  |
| `dashboards.platform.*`      | Institutional aggregates (modules G, H)      | `users.*`, `cohorts.*`, `globalAi.*`, `globalEconomy.*`                                                                                                                                                                       |
| `dashboards.a11y.*`          | Notices for screen readers                   | `chartDescriptionNotice`, `tableSummary`, `valueAxisLabel`, `categoryAxisLabel`                                                                                                                                               |

Notes for the texts:

- Interpolation uses `{{ name }}` (for example `chartSummary` takes `count` and `max`, and `cards.grade.passingThreshold` takes `grade`: format the number with the locale that `I18nPort.locale()` returns (for example with `Intl.NumberFormat`) and do not write it in the text).
- A `caption` must describe the data that its table shows (same unit, same scope: one student or the whole course).

---

## 4. Checklist for dashboard pull requests

Before opening a PR with a new dashboard or chart:

- [ ] Every chart uses `DashboardAccessibleChartComponent`, or has an equivalent table made with `GenericTable` and a caption.
- [ ] No color is the only indicator (risk levels, states and trends come with a text label).
- [ ] The new i18n keys exist in `es.json` and `en.json` with the same placeholders and no empty values, and nothing is hardcoded in templates, `aria-label` or `title`.
- [ ] Labels in components follow a language change (`i18n.translate()`, not `t()` alone) and a spec switches the language.
- [ ] These pass:
  ```powershell
  npm run check:fast
  npm run check:ui-kit
  npm run check:tokens
  npx ng test --no-watch --include="src/app/core/i18n/dictionaries.spec.ts"
  ```
  If `ng test` fails to compile with an out-of-memory error, run it with `$env:NODE_OPTIONS = '--max-old-space-size=6144'`.
