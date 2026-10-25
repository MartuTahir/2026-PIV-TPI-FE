# T17 - Course budget validation feedback

> Historical implementation: this describes commit `80c0d57bf`. Develop subsequently removed the administrator course-pools editor and `set-course-budget-drawer` in `9ce140c3f` (`show AI usage by course instead of by student and drop the course pools`). The integration preserves that intentional removal; the implementation remains recoverable in Git history. The current monthly-ceiling drawer is a different operation and must not inherit course-allocation minimum rules. The old drawer/page test instructions below apply only to the historical implementation. The service contract regression tests remain in `ai-consumption.service.spec.ts`.

Scope: the administrator's **AI consumption / Users and course total / Set course total** drawer. No backend or course-teacher allocation rules are changed.

The QA plan in `correcciones-llm.pdf` (pages 36 and 44) identifies an expected 422 from `PUT /api/llm/admin/courses/{id}/ai-budget` when the total cannot cover existing allocations and the course floor. The frontend must explain the rejection rather than treating it as an unavailable service.

The existing consumption error parser reads structured `invalid_amount` / `minimumUsd` and `invalid_parameter` / `parameter` fields after the HTTP case converter. A known total or reason rejection appears beside its control, receives focus, and is cleared when that field is edited. A minimum rejection remains applicable until the amount meets it; retrying below that minimum does not open the confirmation. Unknown validation errors use a translated recovery message. Raw backend detail and unknown field identifiers are not rendered.

All rejected submissions preserve the entered total and reason, keep the drawer open, leave the displayed pool unchanged and emit no success notification. A corrected, confirmed request updates the pool only after success. USD amounts remain exact decimal strings; backend minimums are formatted for the selected locale. Existing confirmation, ceiling validation and generic non-422 failures are preserved.

Focused validation:

```sh
npm test -- --include="src/app/features/admin/slices/17-ai-consumption/data-access/ai-consumption.service.spec.ts" --include="src/app/features/admin/slices/17-ai-consumption/ui/set-course-budget-drawer/set-course-budget-drawer.component.spec.ts" --include="src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.spec.ts" --include="src/app/core/i18n/dictionaries.spec.ts"
npm run check:fast
```

The specs cover real UI-kit controls and confirmation clicks with simulated HTTP failures, including the server's snake_case fields and an ApiError wrapper. They do not change any production budget or certify live deployment, browser reflow or a screen reader pass.
