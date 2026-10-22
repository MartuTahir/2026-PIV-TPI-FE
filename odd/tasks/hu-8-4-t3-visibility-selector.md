# HU-8.4-T3 (frontend) — Visibility selector per test card

Objective: the teacher picks what the student sees of each test card with a `GenericRadioGroup` and
`grading.yml` carries the chosen value. Branch `feature/hu-8-4-t3-visibility-selector` (from
`develop`). Runner: Vitest (`npm run test`). The Taiga description is the spec.

## Specs

- S1 — Control: label "Visibilidad para el alumno" (L5, was "Qué ve el alumno" in the Taiga spec); "opciones "Detalle por test" → `tests`, "Solo estado" → `status`, "Solo puntaje" → `score`; valor inicial `tests`."
- S2 — Help text per option (shown as each radio's description): `tests` "El alumno ve el estado de cada test."; `status` "El alumno ve si la prueba está aprobada y su puntaje, no cada test."; `score` "El alumno ve solo el puntaje de la prueba: no sabe qué evalúa (tests ocultos)."
- S3 — "Los valores de wire viven en una sola constante `VISIBILITY_VALUES = ['tests', 'status', 'score'] as const`".
- S4 — "Compilación: usar la de HU-8.3-T8 (`visibility` solo si no es `tests`). No se duplica la lógica."
- S5 — "Un error `suites[i].visibility` del Sandbox (regla `UNKNOWN_VISIBILITY`) aparece debajo del control (mapa de campos de HU-8.3-T9). La tarjeta contraída muestra la visibilidad elegida, como texto, si no es `tests`." Collapsed text (L5): "Visibilidad: solo estado" / "Visibilidad: solo puntaje".
- S6 — Slice: `setVisibility(uid, value)`; duplicating copies the value. i18n keys `grading.visibility.*` in `es.json` and `en.json`; only kit components.
- S7 — The control is a `GenericRadioGroup` with one radio group per card (L3). Deviation from the
  Taiga spec, which names `GenericSegmented`; no ui-kit issue is needed.

- S8 — HU-8.4-T6 (UI verification, decision 18): "el control de visibilidad cumple el checklist de la
  decisión 18, con evidencia en la PR." Checklist (1)-(6) of the Taiga task; the specific review ("se opera
  con teclado y anuncia su valor; el texto de ayuda se asocia al control; la diferencia entre las tres
  opciones no depende del color") applies to the `GenericRadioGroup` (L3). "No agrega código."

- S9 — Position (L5): "mové la visibilidad al final de la tarjeta": order name/id/points/scoring →
  class and methods → visibility. The radio group stays vertical (L5 design decision).

Location adjusted to the repo: `auto-grading/ui/visibility-selector/` instead of the proposed
`…/grading/cards/`.

## Tasks

- [x] T1 — S1-S6: `VISIBILITY_VALUES` in `test-card.model.ts` (parser reuses it), `setVisibility` in
      the cards slice, `visibility` in the HU-8.3-T9 field map, `ui/visibility-selector/`, wiring in
      `test-card` and `test-cards-section`, i18n, specs. Route: delegated writer (single unit). Commit `cf932ca06`.
- [x] T2 — S1, S2, S5, S7: `ui/visibility-selector/` on `GenericRadioGroup` (name from the card uid,
      per-option descriptions, kit error with `aria-invalid`/`aria-describedby`); specs updated.
      Route: delegated writer. Commit `1f56e4d1a`.
- [ ] T3 — S8: HU-8.4-T6 UI verification. Route: delegated worker (per-action). Done: (1), (2), (3),
      (4), `lint:all` + `npm run verify` (L4). Pending: visual check in arcade/sober x light/dark, and
      `local-verify` (`verify:push`) published with the push.
- [x] T4 — S1, S5, S9: label "Visibilidad para el alumno", collapsed "Visibilidad: solo …" texts
      (`grading.visibility.summary.*`), visibility field moved after the class/methods selector.
      Route: delegated writer. Commit: the `fix(auto-grading)` commit right after `86690f915`.

## Log

- L1 (21/10/2026, user via orchestrator): implement Taiga HU-8.4-T3 in the front-end worktree.
- L2: `GenericSegmented` (kit 0.10.0) has no `aria-describedby`, visible label, hint or error
  inputs; the help text uses `aria-live="polite"` and a visible `aria-hidden` label copy (the
  `account-preferences` pattern). Reported as a kit gap, no native control was built.
- L3 (21/10/2026, user): "Cambiemos a genericradiogroup, sin issue al kit. Tu análisis me parece
  acertado y coincido." Rationale: `standards.md` §7 maps "2 to 5 in a form" to
  `GenericRadioGroup` and "2 to 4 that switch a view or mode" to `GenericSegmented`; this value is a
  form field (persisted to YAML, validated by the Sandbox, with errors). `GenericRadioGroup` brings a
  visible legend, per-option `description`, `error` with `aria-invalid` + `aria-describedby` and
  native radio keyboard behaviour, so the L2 workarounds were removed and no kit gap remains.
- L4 (21/10/2026, HU-8.4-T6 verification, no code changes). (1) Kit only: the HU-8.4 templates use
  `generic-radio-group` and plain text; no native control, colour or font; no CSS added;
  `check:ui-kit` and `check:tokens` OK. (2) `npm run ui:review -- challenges --out
docs/skills/ui-review/reports/challenges-2026-10-21.md` (kit 0.10.0; the report header says
  2026-10-22, UTC): 112 frozen harness blockers (0 new), 424 suggestions, none in the HU-8.4 files.
  The only auto-grading rows are two UI-080 on `pages/auto-grading-page/auto-grading-page.component.html`
  lines 72 and 86 (HU-8.1; the regex reads the `@let` lines as fixed text, a false positive; out of
  scope). The reports folder is git-ignored, so the report is attached to the PR, not committed.
  (3) `/impeccable audit` (code level, no PRODUCT.md, no browser): detector on `ui/visibility-selector`
  and `ui/test-card` clean (regex rules only). Specific review: native radios in a `fieldset` with a
  `legend` ("Qué ve el alumno"); arrow keys move and select, the checked state and "n of 3" are
  announced; each help text sits inside its radio's `label`, so it is part of the accessible name;
  the Sandbox error is tied with `aria-invalid` + `aria-describedby`; options differ by text, not
  colour; the group `name` comes from the card uid. No accessibility fix needed. Scores:
  Accessibility 3 (P3: the collapsed text "Solo estado"/"Solo puntaje" has no label; kit focus ring
  and touch size not measured in a browser), Performance 4, Theming 4, Responsive 3 (not measured),
  Implementation Integrity 4: 18/20, Excellent. Nielsen severity (0 none, 4 catastrophe): 1-0, 2-0,
  3-0, 4-0, 5-0 (constrained control, default `tests`), 6-1 (collapsed text without its label),
  7-0, 8-1 (three help texts always visible in every card), 9-0 (error under the control, cleared on
  change), 10-0 (in-context help). No 3-4. (4) `grading.visibility.*`: 7 keys in `es.json` and 7 in
  `en.json`, same paths; the legend uses the `t` pipe and the option, help and collapsed texts use
  `I18nPort.t` in computed signals (no fixed text). (5) `git fetch origin && npm run ui:review:pr`:
  no new harness blockers, no suggestions on the branch lines. The branch is 105 commits behind
  `origin/develop`; rerun before the PR. Visual check in the four themes: pending (no Sandbox
  back-end here). (6) `NODE_OPTIONS=--max-old-space-size=6144 npm run verify` (Node 24.22.0, it runs
  `lint:all` first): exit 0; lint 0 errors, 97 warnings, none in auto-grading; `check:tokens`,
  `check:ui-kit`, `check:commits` OK; 1153 test files, 16705 passed (1 expected fail, 3 todo).
  `local-verify` (`verify:push`) is pending: it publishes a status and runs with the push.
- L5 (22/10/2026, user, after the visual review): "1. si, totalmente de acuerdo, mové la visibilidad
  al final de la tarjeta. 2. Dale, "Visibilidad para el alumno". 3. Podría ser "Visibilidad: solo
  estado"." And: "Por mientras nos quedamos con la orientación actual y al final de la tarjeta."
  Design decision: the radio group stays vertical. The kit `.tpi-radio-group` is
  `flex-direction: column` (kit.css:2752-2757) and `GenericRadioGroup` has no orientation input, so
  a horizontal layout would need a kit change; no kit issue is filed. Help (i) buttons are deferred
  until the help texts are approved. en texts: "Visibility for the student", "Visibility: status
  only", "Visibility: score only".
