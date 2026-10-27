# Ejecución y límites — pantalla nueva del autoring de pruebas automáticas

Objective: replace the current "execution limits + test cards" area of the auto-grading page with the screen validated in
the v3 mock (static HTML with the real `@2026-p4-fe/ui` kit). Branch `feature/ejecucion-y-limites-pantalla-nueva` from
`develop`. Runner: Vitest (`npm run test`), gate: `npm run verify`. Local only until the human asks for a push or a PR.
Mock source: `C:\Users\lantieri\orca-handoff\mock-ejecucion-v3-src\` (regenerate with `python -I build_v3.py`).
PR notes (deviations and open points): `C:\Users\lantieri\orca-handoff\PR_NOTES_ejecucion-y-limites-pantalla-nueva.md`.

## Backend facts (verified on `origin/develop` of the Sandbox)

- Custom limits: only `> 0` and `<=` the profile maximum (Java 21: 120 s / 1024 MB; Node 22: 60 s / 1024 MB).
- `POINTS_SUM`, `OVERLAP`, at most 100 methods or classes per suite, suite id `[A-Za-z0-9][A-Za-z0-9._-]*` up to 64.
- `points` is an integer; decimals are out of scope (future change of the Sandbox contract).
- Test order does not affect execution or score, so there is no reorder UI.
- `POST /grading/validate` exists. The 500-method total is a front-only cap (`MAX_TOTAL_METHODS`).

## Decisions taken in the mock

1. Section 1 as today (summary + "Configurar" edit view, destination as two buttons, limits as presets + "Otro" in the
   same row, up to the profile maximum). Limit messages reserve their line, nothing below moves.
2. No numbered sections; the "probar y publicar" section and the "Validar" button are gone (local validation + Sandbox on save).
3. Fixed save bar at the bottom; saving from this screen counts as the editor's global save.
4. Test id hidden and stable; logical delete reserves the id in `tests/grading.retired.json`.
5. Class selector = replica of `app-searchable-select` (`TODO(ui-kit#162)`).
6. Always-visible search, "Solo con errores", "Aplicar a todas" (bulk with undo) at the far right of a fixed filter bar.
7. "Agregar prueba ▾": one per repo class, import from JSON/CSV (`ref` makes it idempotent). Cap 100 tests.
8. Cards: number only, one-line closed rows, accordion (one open), methods in columns that fill before scrolling
   (inner scroll only past ~11 rows). A faint violet left edge per card. No move up/down, no "mover al principio/final".
9. Undo toast for destructive or silent changes, `beforeunload` guard, `aria-disabled` buttons that explain why.
10. YAML panel: status banner, diff against what is saved, destination apart (not in the YAML).

## Tasks (order, each with strict TDD: spec first, then code)

- **E1 — Limits (section 1).** `auto-grading.store.ts` `setTimeoutSec/setMemoryMb` accept any integer in `1..profile max`
  (today only list values). `execution-limits-form`: presets + "Otro", reserved message line, destination as two buttons.
- **E2 — Slice and ids.** `cards.store-slice.ts`: remove `moveCard`; retired ids list; `addCard` skips retired ids;
  duplicate and cap at 100. `slug.ts` untouched.
- **E3 — Retired ids file.** Read and write `tests/grading.retired.json` with the template files; ignore unknown content.
- **E4 — Card UI.** `test-card` + `class-methods-selector`: compact row, accordion, columns, searchable class selector,
  method search, "Marcar todos/Ninguno" over visible methods only, skip methods used by another card (with notice).
- **E5 — List tools.** Search, "Solo con errores", bulk apply with undo, add menu, import (JSON/CSV with preview,
  overlaps, 1 MB cap, text only), "Una por cada clase del repo".
- **E6 — Save bar and YAML panel.** Fixed bar, "Sin cambios/Guardado", YAML drawer with diff and banner.
- **E7 — Texts, a11y, styles.** i18n keys `autoGrading.*` in `es.json` and `en.json`; kit tokens only; focus management
  checked with keyboard; light and dark themes; widths 1024/1280.
- **E8 — Remove the dead code.** Dry-run section and anything the new screen replaces, after E1–E7 are green. The section went away in #1436; its data layer and texts were deleted in #1512 (issue #1454).
- **E9 — Gate before the PR.** Review the whole screen in every appearance: arcade and sober, each in light and dark,
  with the color-blind mode on and off, in Spanish and in English (no missing keys, no clipped or overflowing text,
  nothing moves when messages appear), at widths 1024 and 1280, with keyboard only. Run `npm run ui:review` for the
  module and `npm run verify`. Fix what breaks before any push; the human approves the front first.
- **E10 — PR evidence.** Screenshots of the new screen in the four combinations (arcade/sober x light/dark), in Spanish
  and English, with the states that matter (empty, with errors, importer preview, YAML panel, save bar blocked, undo notice),
  committed under `docs/pr-screenshots/ejecucion-y-limites/` (the repo convention) and linked in the PR description's
  Screenshots / Evidence section. Delivery: one PR for the front and one for the backend, both opened only after E9 passes.

## Open points for the human

- Hints (i): the new and modified texts are proposals, not approved copy.
- "Borrar con confirmación" vs "Deshacer": the mock uses undo.
- Pagination: proposed exception (search and filters instead) — to be approved.
- Native `title` and "×" icons were removed from the mock; the kit has no toast with an action, so the undo toast derives
  from `<generic-toast>` (to note in the PR).

## Done when

`npm run verify` passes on every commit, specs cover each task, the screen matches the mock in both themes, and the human
approves the front (no push, PR or comment before that).

## Follow-up after the review of PR #1436

Found in the second review, each fixed with its spec first:

- After a save the page kept saying "unsaved changes": `isDirty` compares the compiled YAML with the
  baseline, and the baseline was the patched text that is written. The baseline is now the compiled
  YAML of the moment the save was sent.
- Renaming a saved test did not retire its old id. The slice now retires the id a saved card leaves
  (unless another card uses it) and frees a saved id the card goes back to.
- "Undo" stayed offered after a save, which would take a retired id out of the draft. Undo is tied to
  a `revision` that counts loads and saves, so a save or a load of another challenge drops it, also
  when both test lists are empty.
- `markSaved` takes the ids that were sent, not the ones of the moment the save ends.
