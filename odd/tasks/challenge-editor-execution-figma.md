# Challenge editor · "Ejecución y límites" tab to Figma 7.1

Objective: restyle the practical-challenge editor tab "Ejecución y límites" to match Figma frame 7.1 (`MihlHSEem2X17zWXlAuJBn`, node `2075:7224`) while keeping every existing feature.
Branch: `feature/challenge-editor-execution-figma` (off `origin/develop` a689c7ec86). Delivery: single PR (`ask-on-risk`). Test runner: Vitest (`npm run test -- <path>`).

## Specs

- **S1 Scope.** Only the tab body changes: `auto-grading-page`, `test-cards-section`, `test-card`, `test-totals`, `test-list-filter` (and `visibility-selector` only if needed for the inline row). The shared editor shell (`template-authoring-v2-page`: breadcrumbs, title, Clonar/Guardar, tabs) is NOT touched. User decision: "Only tab body".
- **S2 Keep every feature.** User decision: "Keep, restyle" — match Figma's layout and look, but keep every existing feature (Ver YAML y cambios, search / Solo con errores / Aplicar a todas, Agregar prueba dropdown, sandbox status, methods count, ≈% hint, help hints, validation errors, edit view, YAML drawer, save bar, undo, dialogs). No behavior change.
- **S3 Execution heading.** The visible section heading reads "Ejecución" (16px semibold equivalent from the kit), replacing the visible "Ejecución y límites" title inside the tab body. The page landmark keeps its accessible name.
- **S4 Execution card.** One surface card (`--tpi-surface`, `--tpi-border`, radius 12, padding 16/20, gap 16, items centered) with:
  - Primary line (14 semibold): "Java 21 + Spring Boot · 60 segundos · 512 MB de memoria" → `<profile> · <N> segundos · <M> MB de memoria`. Missing values keep today's fallbacks (`autoGrading.notConfigured`, `autoGrading.summary.notSet`).
  - Secondary line (13 regular, `--tpi-text-secondary`): "Se ejecuta en Jenkins. Con «Configurar» cambiás el perfil y los límites." → `Se ejecuta en <target>.` is omitted when there is no target summary.
  - Help hints stay, inline: profile hint after the profile, limits hint after the memory, target hint after the target.
  - Existing per-field validation errors (`executionErrors().profile|timeoutSec|memoryMb`) stay rendered inside the card, below the lines.
- **S5 Execution actions.** Right side of the card: "Configurar" as `GenericButton variant="secondary"` (disabled while editing, as today) followed by a ⋮ icon-only `GenericDropdown` whose item "Ver YAML y cambios" opens the YAML drawer (replaces the standalone button).
- **S6 Pruebas header.** Left: "Pruebas" heading (16 semibold, help hint kept) with a 13px secondary subtitle carrying today's totals info (tests count, methods count, total weight, sandbox status) in Figma's "1 prueba · vale 100 puntos" style. Right: "Repartir en partes iguales" (secondary, existing split behavior and disabled state) and "Agregar prueba" (primary, with a leading "+" kit icon when there is a single card type; the multi-type dropdown and the "more ways" dropdown stay).
- **S7 Filter row.** Search, "Solo con errores" and "Aplicar a todas" stay, restyled with tokens to sit between the header and the cards; no behavior change.
- **S8 Test card.** Card surface on the white/canvas token used by the kit, `--tpi-border`, radius 12, padding 16/20, gap 16.
  - Header row: chevron toggle (16), number (13 semibold, secondary, no boxed badge), name (14 semibold), "StudentPrefixHiddenTest · api" (13 secondary: simple class name · component), spacer, ⋮ menu.
  - Fields row (gap 24, proportions of Figma 420 / 560 / 140 / 300 at full width, wraps on narrow widths): Nombre *, Clase de test * (label "Clase de test" with required asterisk instead of "(obligatorio)"; helper below the select: "ar.edu.utn.hidden.StudentPrefixHiddenTest · componente api" → `<FQN> · componente <component>`), Peso * (≈% hint kept), Modo de puntaje * (helper below: description of the selected mode, e.g. "Suma según las pruebas que pasan."; reuse existing copy when it exists).
  - "Qué ve el alumno" as an inline row: label then the three radios ("Todo el detalle", "Solo si pasó o falló", "Solo el puntaje"), gap 20.
  - Collapsed summary line, error badge, methods block and server errors stay.
- **S9 Rules.** AGENTS.md is binding: only `@2026-p4-fe/ui` components and `--tpi-*` tokens (no hex/rgb, no literal font-size/font-family), signals, no Tailwind. New copy goes through i18n in `es.json`, `en.json`, `pt.json`. Missing kit piece → report it, never hardcode.
- **S10 Review fixes (done inline).** Help hints move from the execution summary into the "Perfil y límites" panel, beside profile, target, time and memory ("no me gusta que los hints esten ahi, deberian estar al lado de estos cuando abro el panel de configuracion"). Several test cards can be expanded at once ("si hay 2 pruebas no me deja expandir las dos"). Opening a card with an error badge shows its errors ("si expando no se ve nada para saber de donde es el error"). The card header shows its test type ("si agregalo").
- **S11 Weights are percentages that add up to 100.** User: "me parece un poco rara la relacion entre los pesos y los porcentajes, porque en los porcentajes de 0 a 100 pero los pesos podes poner cualquier numero". Decision: option B, "si, mandale con esa".
  - The weight field reads "Peso (%)"; what the teacher types is exactly the share of the grade. Each weight is > 0 and ≤ 100, up to 2 decimals (today's minimum of 1 stays). The "≈ X %" helper under the field goes away (it would repeat the value).
  - The section validates the sum: when it is not 100 it shows an error with how much is over or missing (es: "Los pesos suman 101 %: sobra 1 %." / "Los pesos suman 95 %: faltan 5 %."), and saving is blocked, like any other local error. Agreed example: two tests with 51 and 50 → error, cannot save.
  - Rounding tolerance only: a sum within ±0.01 of 100 is valid (33,33 + 33,33 + 33,33 = 99,99 passes). A whole point off, like 101, does not.
  - "Repartir en partes iguales" makes the weights add up to exactly 100 with 2 decimals (3 tests → 33,34 / 33,33 / 33,33).
  - A saved grading.yml whose weights do not add up to 100 is shown as is (no silent conversion) and the sum error tells the teacher to fix it.
  - One vocabulary: "Peso" everywhere this tab talks about the weight of a test (field, errors, totals, help texts, import table/errors, "Una por cada clase" help), in es/en/pt. Help texts stop saying weights are relative/normalized.
  - Collapsed card summary shows "Peso 40 %" (no "≈").
  - The grading.yml contract is unchanged: `points` keeps holding the weight; the Sandbox normalization is a no-op when they add up to 100.
- **S12 Card type names translated by the front.** User: "si hacelo" (translate in the front). Evidence (tpi-sandbox origin/develop 02010a9a migrations): profile `card_types[].label` is free text in one language per profile — Java "Clase completa" / "Métodos específicos de una clase", Vitest "Archivo completo" / "Archivo de tests", .NET (V58) "Whole class" / "Specific methods".
  - The front names the known card type ids itself, through i18n in es/en/pt, choosing file wording only for the Vitest selector kind (`selectorKind()`), class wording otherwise (a Java class typed by hand, with no test tree, is still a class): `class` → es "Clase completa" / "Archivo completo", en "Whole class" / "Whole file", pt "Classe completa" / "Arquivo completo"; `methods` → es "Métodos específicos" / "Tests específicos", en "Specific methods" / "Specific tests", pt "Métodos específicos" / "Testes específicos".
  - An unknown id keeps showing the backend `label` as is.
  - Applies everywhere the type name is shown: the card header badge (`typeLabels`) and the "Agregar prueba" type menu (`addItems`). The language switch rewrites them.
- **S13 Adjust to 100 keeping the proportions (PR #2927 review, point 2).** Reviewer: "Desafíos ya guardados con pesos relativos (ej. 3, 2, 1) se abren con "Los pesos suman 6 %: faltan 94 %" y no dejan guardar ni un cambio ajeno a los pesos hasta corregirlos." User: "si, corregilos".
  - When the weights-sum error is shown, it offers an action "Ajustar a 100 manteniendo proporciones" (es; en "Adjust to 100 keeping proportions"; pt "Ajustar para 100 mantendo as proporções").
  - It rescales every weight to `weight × 100 / sum`, rounded to 2 decimals, and the result adds up to exactly 100 (the rounding remainder goes in cents to the weights with the largest dropped fraction, ties to the first card). Example: 3 / 2 / 1 → 50 / 33,33 / 16,67.
  - It is offered only while there is a sum error and every weight is a valid number above 0; nothing changes until the teacher clicks it (no silent conversion).
  - It is one undoable step, like "Repartir en partes iguales", with its own undo text.
  - A rescaled weight below 1 is still applied; the existing per-card minimum error then tells the teacher.
- **S14 "Una por cada clase" splits in cents (review point 3).** The new tests share `100 − current total` in hundredths so the total is exactly 100 (66,67 already used + 1 new class → 33,33). When less than 1 per new test remains (for example the total is already 100), each new test keeps today's weight of 1 and the sum error shows (no change to that case).
- **S15 Import accepts up to 2 decimals (review point 4).** An imported weight is a number from 1 to 100 with up to 2 decimals (`33.33` valid; `33.333`, `0`, `101` invalid). Error text es: "Peso: ingresá un número de 1 a 100, con hasta 2 decimales." (en/pt equivalent).
- **S16 Template alias (review point 5).** In `test-totals.component.html`, the `@if (weightsErrorText(); as weightsText)` alias no longer shadows the `weightsText` computed (rename the alias). No visible change.

## Tasks

| ID  | Specs              | Route                                            | Status | Evidence                                                                                       |
| --- | ------------------ | ------------------------------------------------ | ------ | ---------------------------------------------------------------------------------------------- |
| T1  | S1–S9              | delegated (user asked: writer, Sonnet 5.5)       | done   | auto-grading specs 841/841 green; RED→GREEN per writer report; commit: see git log             |
| T2  | S10                | inline (small review fixes)                      | done   | RED→GREEN per fix; auto-grading 843/843; uncommitted                                           |
| T3  | S11                | delegated (user preference: writer)              | done   | auto-grading 858/858; lint:all exit 0; parent spot check of weightsSumError; commit 6b2a695fe0 |
| T4  | S12                | delegated (user preference: writer) + parent fix | done   | auto-grading 863/863; parent RED→GREEN for Java without tree; commit 1a0bc56478                |
| T5  | S13, S16, S15 copy | delegated writer A (parallel)                    | done   | RED (compile) → GREEN; seam check 873/873                                                      |
| T6  | S14, S15           | delegated writer B (parallel)                    | done   | RED → GREEN; seam check 873/873                                                                |

## Log

- **L1 (2026-11-18, user):** "okay, hoy la pantalla de ejecucion y limites se ve tal que asi: [Image #3]. Tenemos que en base a lo que esta en el figma adaptarla y que quede tal cual como esta en el el figma. Quiero que lo implementes de una rama off origin/develop actualizado, con ODD y TDD, lanzando un writer con contexto acotado y con el modelo Sonnet 5.5, si tenes alguna duda decime ya"
- **L2 (2026-11-18, user decision):** features missing from Figma → "Keep, restyle (Recommended)".
- **L3 (2026-11-18, user decision):** header scope → "Only tab body (Recommended)".
- **L4:** Figma frame located: `2075:7224` "7.1 Editor del práctico · Ejecución y límites / Alta fidelidad · Sobrio". Note: the mock's subtitle "Frontend: JavaScript" contradicts its "Java 21 + Spring Boot" execution (mock data only, header out of scope).
- **L5 (2026-11-18):** Writer finished T1 (S1–S9). Parent review removed 3 `::ng-deep` overrides it added (GenericTitle 16px, GenericCard 16/20 padding) because `docs/design/SKILL.md` forbids overriding `Generic*` internals; kit title size (`--fs-h2`) and kit card padding (`md`, 20px) stay. These are ui-kit gaps (no `GenericTitle` size input, no 16/20 card padding), not filed yet.
- **L6 (2026-11-18):** Verification: `ng test` auto-grading = 841 passed; `npm run lint:all` exit 0; differential run of the other failing specs (teacher-panel, dictionaries, topbar, users-list, draft-review, cohort-practical-summary, harbor, character-navigation-guide, world-3d) = 36 failures with and without the change, none new. `template-authoring-v2-page` 67 failures pre-exist on develop (writer stash check).
- **L7 (2026-11-20, user, mock review):** hints in the summary → move to config panel; cannot expand two tests; error badge with nothing shown when expanded; "si agregalo" (type in header). Done inline as T2.
- **L8 (2026-11-20, user):** "yo creo que deberia marcarlo como error o algo asi, me parece un poco rara la relacion entre los pesos y los porcentajes, porque en los porcentajes de 0 a 100 pero los pesos podes poner cualquier numero y nose si tiene mucho sentido, me entendes? Como podriamos corregirlo"
- **L9 (2026-11-20, user):** "en el caso b, si tengo 2 pruebas y a una le pongo 51 y la otra 50, tira error?" → answered yes (blocks, rounding tolerance only). User: "si, mandale con esa".
- **L10 (2026-11-20):** Writer finished T3. Parent check: auto-grading 858 passed, ESLint 0 errors (1 pre-existing warning), Stylelint/Prettier/i18n OK. Advisories: by-class still splits integers (may leave a sum error when other weights are fractional); `check:tokens` asks for a baseline update (1 violation fixed); RED not observed first for 3 tests (import <=100, store 51+50, store loaded 30+30).
- **L11 (2026-11-20):** T2+T3 committed together as 6b2a695fe0 (user: "commitea todo"); proxy.conf.community-local.cjs left out (pre-existing, unrelated).
- **L12 (2026-11-20, user):** "verifica en origin/develop del repo tpi-sandbox a ver como lo manda" → labels per profile, mixed languages (see S12). User: "si hacelo".
- **L13 (2026-11-20):** Writer finished T4. Parent found the `namesClasses()` choice named Java-without-tree types as files (RED: expected "Archivo completo" to be "Clase completa"); fixed to use `selectorKind()`; S12 updated. Checks: 863 passed, ESLint/Prettier/i18n OK.
- **L14 (2026-11-20):** PR #2927 opened. Review by Lantieri-Martin: no blockers, 5 observations; CI red checks have 0 steps and no runner (infra). User: "si, corregilos mandando workers con ODD y TDD" → S13–S16; point 1 (criteria change) answered in the PR, no code.
- **L15 (2026-11-20):** Writers A and B finished in parallel with disjoint surfaces. Seam check: auto-grading 873 passed, ESLint 0 errors, Stylelint/Prettier/i18n OK.
