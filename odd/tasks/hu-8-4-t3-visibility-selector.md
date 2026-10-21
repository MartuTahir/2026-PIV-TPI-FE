# HU-8.4-T3 (frontend) — Visibility selector per test card

Objective: the teacher picks what the student sees of each test card with a `GenericSegmented` and
`grading.yml` carries the chosen value. Branch `feature/hu-8-4-t3-visibility-selector` (from
`develop`). Runner: Vitest (`npm run test`). The Taiga description is the spec.

## Specs

- S1 — Control: "etiqueta "Qué ve el alumno"; opciones "Detalle por test" → `tests`, "Solo estado" → `status`, "Solo puntaje" → `score`; valor inicial `tests`."
- S2 — Help text under the control: `tests` "El alumno ve el estado de cada test."; `status` "El alumno ve si la prueba está aprobada y su puntaje, no cada test."; `score` "El alumno ve solo el puntaje de la prueba: no sabe qué evalúa (tests ocultos)."
- S3 — "Los valores de wire viven en una sola constante `VISIBILITY_VALUES = ['tests', 'status', 'score'] as const`".
- S4 — "Compilación: usar la de HU-8.3-T8 (`visibility` solo si no es `tests`). No se duplica la lógica."
- S5 — "Un error `suites[i].visibility` del Sandbox (regla `UNKNOWN_VISIBILITY`) aparece debajo del control (mapa de campos de HU-8.3-T9). La tarjeta contraída muestra la visibilidad elegida, como texto, si no es `tests`."
- S6 — Slice: `setVisibility(uid, value)`; duplicating copies the value. i18n keys `grading.visibility.*` in `es.json` and `en.json`; only kit components.

Location adjusted to the repo: `auto-grading/ui/visibility-selector/` instead of the proposed
`…/grading/cards/`.

## Tasks

- [x] T1 — S1-S6: `VISIBILITY_VALUES` in `test-card.model.ts` (parser reuses it), `setVisibility` in
      the cards slice, `visibility` in the HU-8.3-T9 field map, `ui/visibility-selector/`, wiring in
      `test-card` and `test-cards-section`, i18n, specs. Route: delegated writer (single unit).

## Log

- L1 (21/10/2026, user via orchestrator): implement Taiga HU-8.4-T3 in the front-end worktree.
- L2: `GenericSegmented` (kit 0.10.0) has no `aria-describedby`, visible label, hint or error
  inputs; the help text uses `aria-live="polite"` and a visible `aria-hidden` label copy (the
  `account-preferences` pattern). Reported as a kit gap, no native control was built.
