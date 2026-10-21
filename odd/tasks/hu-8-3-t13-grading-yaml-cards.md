# HU-8.3-T13 Load the test cards from `grading.yml` and write them back

Objective: the auto-grading tab reads the `suites` of `tests/grading.yml` into test cards and writes the cards back
to that file, so an existing configuration is shown and edited instead of starting empty.
Branch: `feature/hu-8-3-t13-grading-yaml-cards` (from `origin/develop` 727b5fa3a). Delivery: ask-on-risk; no PR from
this branch (front rule: Martín Lantieri integrates). Runner: Vitest through `ng test` (`npm run test`), full gate `npm run verify`.

## Specs

- S1 — Problem (Martín, 19/10/2026): "en la T8 aclarás que leer un grading.yml con suites y volcarlo a tarjetas no tiene
  tarea. Hoy eso hace que un archivo que ya trae pruebas se vea con la lista vacía en la pestaña, y las tarjetas nuevas
  tampoco se escriben al archivo." and "necesitamos el cableado de las tarjetas con el grading.yml (guardarlas y cargarlas)".
- S2 — Scope agreed with the user (19/10/2026): "En caso de que el grading.yml ya exista y tenga cargadas las suites,
  pasarlas a tarjetas del front cargando su información (nombre, id, puntos, etc). Cargar lo que el profesor configura en
  las tarjetas en el grading.yml."
- S3 — Read (pure function, no Angular, never throws): `readGradingSuites(text: string | null)` in
  `auto-grading/data-access/cards/grading-yaml-to-cards.ts` returns `{ cards: TestCardDraft[]; unsupported: boolean }`.
  Per suite: `id`, `name` (strings, empty when missing), `points` (integer or `null`), `scoring` (`proportional` |
  `all_or_nothing`), `visibility` (`tests` | `status` | `score`, `tests` when missing), `className` = the single entry of
  `select.classes` (empty when missing or `[]`), `methods` = `select.methods` (strings, source order), `typeId` =
  `METHODS_CARD_TYPE_ID` when `select.methods` has at least one entry, otherwise `class`. Cards are in suite order.
  Missing `suites`, `suites: []`, empty text or `null` → no cards, `unsupported: false`.
- S4 — Loaded cards keep their ids: `idEdited: true` (renaming a loaded card does not change its suite id, which
  results already reference); `collapsed: false`; new client `uid` from `TEST_CARD_UID_FACTORY` or `crypto.randomUUID()`.
- S5 — A suite the card model cannot represent makes the read `unsupported: true` and no card is created: more than one
  class in `select.classes`; a `select` key other than `classes` and `methods`; `scoring` or `visibility` outside the
  allowed values; `points` that is not an integer; a suite or `suites` that is not a mapping/list; a non-string id, name,
  class or method. Also (L4, same never-lose-data rule): a missing `scoring`; a suite key outside `id`, `name`,
  `points`, `scoring`, `visibility`, `select`; a root key outside `schemaVersion`, `profile`, `limits`, `suites`; a
  `limits` key outside `timeoutSec`, `memoryMb`; an unquoted YAML 1.1 keyword (`yes`, `on`, `null`...) where text is
  expected, because the Sandbox (SnakeYAML) reads it as a boolean or null. Assumption (to confirm with the
  user/Martín): the Sandbox also accepts several classes per suite; the form never rewrites such a file.
- S6 — Store: the cards slice gains `loadCards(drafts)` that replaces `cards` with the drafts (uids assigned there).
  `AutoGradingStore.applyGradingYaml(yaml)` also loads the cards from the same text and exposes `suitesUnsupported`.
  `reset()` keeps clearing the cards.
- S7 — Write: every card change (add, duplicate, remove, move, edit, even split) emits through the existing
  `gradingYamlChange` output the text of `compileGradingYaml({ profileId, timeoutSec, memoryMb, cards })` (the single
  compile point of T8). The authoring page already puts it into `draftFiles` and saves it with "Guardar"
  (`syncTemplate`); no new HTTP call.
- S8 — Nothing is written when: no profile is selected yet; the YAML is invalid (`yamlInvalid`); the read was
  `unsupported`; or the compiled text equals the current `gradingYaml` input. Opening the tab never marks the template
  as modified (no emission caused by loading).
- S9 — Round trip: `compileGradingYaml` of the cards read from the T8 golden (`form-canonical-v1.golden.ts`) with its
  profile and limits returns the golden byte for byte.
- S10 — Unsupported warning: when `unsupported` is true the tests section shows a `GenericCallout` (tone warning) with
  i18n keys `autoGrading.cards.unsupportedTitle` / `autoGrading.cards.unsupportedDescription` in `es.json` and
  `en.json`, card editing is disabled, and the file is left untouched. Proposed text (es): "Este grading.yml tiene
  pruebas que el formulario no puede editar" / "Editalo desde el archivo tests/grading.yml; el formulario no lo va a
  sobrescribir." Only kit components and `--tpi-*` tokens.
- S11 — Limits keep working: changing profile, timeout or memory still patches the file with `patchGradingExecution`,
  and the existing `suites` stay in the emitted YAML.
- S12 — Docs: the T8 Taiga note ("leer un YAML y volcarlo a tarjetas (no hay tarea)") and the `TODO(follow-up)` of
  `AutoGradingPageComponent.canLeave` point to this task; the last T8 criterion ("Un solo punto de compilación para
  validar, probar y publicar") gets its write side here (validation stays in T9).

Out of scope: validation against the Sandbox (T9), dry-run (HU-9.2-T8), YAML panel (HU-9.3-T3), the visibility control
(HU-8.4-T3), saving to the server (already done by the authoring page).

## Tasks

| ID                                                                                    | Specs          | Route  | Status                                                                      | Commit    |
| ------------------------------------------------------------------------------------- | -------------- | ------ | --------------------------------------------------------------------------- | --------- |
| U1 read: `readGradingSuites` + spec (golden round trip, S5 cases)                     | S3, S4, S5, S9 | inline | done (RED: module missing; GREEN 171/171 data-access)                       | 1a3fb9485 |
| U2 store: `loadCards`, `applyGradingYaml` loads cards, `suitesUnsupported` + specs    | S4, S6         | inline | done (RED: loadCards/suitesUnsupported missing; GREEN 263/263 auto-grading) | 386056959 |
| U3 write: page emits compiled YAML on card changes, guards of S8, limits kept + specs | S7, S8, S11    | inline | done (RED: 3 emission specs failed; GREEN 271/271 auto-grading)             | b013d7ff9 |
| U4 UI: unsupported callout, editing disabled, i18n es/en + component spec             | S10            | inline | done (RED: warning spec failed; GREEN 272/272 auto-grading)                 | 5736e80f7 |
| U5 docs and Taiga: TODO, T8 note, T11 blocked note, full `npm run verify`             | S12            | inline | done (TODO rewritten; Taiga: comment on T8, T13 added to T11 blocked note)  | 90c072841 |

Route evidence: one behaviour (read and write go together, S2), units in order (U2 needs U1, U3 needs U2), each under
~200 lines: no Writer trigger, all inline. Forecast ~600-700 authored lines; commits per unit.

## Plan detail

1. U1 (RED first): spec cases — empty/null/no suites; the golden's three suites map to the expected drafts; a
   whole-class suite has `typeId: 'class'` and no methods; missing visibility → `tests`; quoted ambiguous scalars
   (`'1234'`, `on`, `Outer$Inner`) come back as strings; each S5 case → `unsupported: true` and `cards: []`; round trip
   with the golden. Parse with `parseOrThrow` from `grading-yaml.util.ts` (reuse it; on `GradingYamlParseError` return
   no cards and let `yamlInvalid` keep reporting it).
2. U2: `loadCards` in `cards.store-slice.ts` reuses `newUid`; `applyGradingYaml` in `auto-grading.store.ts` calls
   `readGradingSuites` once per text. Slice spec without TestBed (existing pattern); store spec for load + reset.
3. U3: in `AutoGradingPageComponent`, an `effect` on `store.cards()` (plus profile/limits) compiles and emits, skipping
   the S8 cases. Set `lastEmittedYaml` before emitting so the input echo does not reload the cards (existing guard of
   the second effect). Specs: adding a card emits YAML with the suite; opening with suites does not emit; a limits
   change keeps the suites; invalid or unsupported YAML never emits.
4. U4: callout in `test-cards-section` (container) fed by `store.suitesUnsupported()`; disable add/duplicate/edit.
5. U5: update the TODO comment, Taiga notes; run `npm run verify` once at the end.

Risk: item 1 (it changes the stored `tests/grading.yml` of existing challenges: a wrong mapping would overwrite the
teacher's suites). Mitigations: S5 never rewrites what it cannot represent, S8 no write on load, S9 round trip test.
Independent verifier at the end of the feature (Verification trigger).

## Log

- L1 (19/10/2026, user): "Hace el análisis, armá el plan de implementación de esa feature, crea la task en taiga con un
  formato similar al de resto de tasks con ese nivel técnico (podes basarte en alguna de la HU 8.3 que tienen alcances
  similares) y después arrancala. Martín ya sabe que lo voy a hacer yo a eso." Then: "hace todo eso que te pedí y dejá
  el plan escrito en algún lado y dame un prompt para empezar la ejecución de la tarea en otra sesión limpia."
- L2 (analysis on develop 727b5fa3a): `compileGradingYaml` has no production caller. The store reads only `profile` and
  `limits` (`readGradingExecution`, `auto-grading.store.ts:93,150`); `suites` are ignored, so the cards start empty.
  The page writes only `profile`/`limits` through `patchGradingExecution` (`auto-grading-page.component.ts:152-176`),
  which keeps existing `suites`. Cards live only in the store. Saving to the server already exists:
  `template-authoring-v2-page.component.ts:405-409` binds `(gradingYamlChange)="editContent($event, file.path)"`
  for `tests/grading.yml`; `editContent` (:942) updates `draftFiles`, `isDirty` and the leave guard cover it, and
  `save()` (:964) calls `syncTemplate`. Card type ids from the profile catalog: `methods` and `class`.
- L3 (19/10/2026): Taiga task HU-8.3-T13 created: id 9414156, ref 11168, status New (move it to In progress at the
  first source write). Execution starts in a new session.
- L4 (19/10/2026, execution): branch rebased on `origin/develop` ee4401079 (17 commits, none in `auto-grading/`);
  Taiga T13 → In progress. U1 found that `compileGradingYaml` rebuilds the whole file, so any key it does not write
  (root `image`, extra suite/limits keys, a missing `scoring`) would be dropped on the next card change: S5 extended
  to mark those unsupported. The `yaml` parser reads plain `yes` as text (1.2) while SnakeYAML reads a boolean:
  unquoted 1.1 keywords are unsupported too (`YAML_KEYWORDS` now exported from the compiler and reused).
- L5 (19/10/2026, user): "no hagas la pr. Y recorda este flujo:" + the front PR circuit (branch pushed and validated
  by an auditor with `ui:review:pr`, `NODE_OPTIONS=--max-old-space-size=6144 npm run verify` and the diff list, then
  the PR in a 2-hour window). No PR from this session.
- L6 (19/10/2026, verification): first `npm run verify` (Node 24.22, `NODE_OPTIONS=--max-old-space-size=6144`)
  failed only on Prettier for this plan file. Independent verifier: S3-S7, S9-S12 pass; S8 partial. Blocker B1:
  collapsing a card (client-only `collapsed`) rewrote a non-canonical file. Fix: the page writes only when the
  persisted fields of the cards change (`suitesOf`), spec `collapsingACardDoesNotEmit` (RED then GREEN). Advisories
  taken: `schemaVersion` other than 1, `limits` that is not a mapping, integers not written the same in YAML 1.1
  and 1.2 (`017`) and plain number-like or date text (`12_34`, `2026-10-19`) are unsupported (5 specs, RED then
  GREEN; 278/278 auto-grading). Left as advisories: canonical normalizations on a real edit (`30.0` → `30`,
  explicit `visibility: tests` and `methods: []` dropped, comments dropped), cards added while the YAML is invalid
  are not written.
- L7 (19/10/2026, verification): second `verify` failed in `template-authoring-v2-page.component.spec.ts` (its
  `AutoGradingStore` mock had no `cards`/`suitesUnsupported`); mock completed in e0d8315d0 (70/70). Third
  `verify`: lint 0 errors (60 pre-existing warnings, none in touched files), 13082 tests passed, 2 failed in
  `courses/ui/invitation-code-chip` (clipboard), untouched by this branch; that spec passes alone (5/5), so it is
  flaky under the full run. Not pushed; no PR (L5). Next: push when the user says so and ask for validation.
- L8 (19/10/2026, back agent, tpi-sandbox origin/develop 3baf0497, read-only, verified with code and a SnakeYAML
  probe): the Sandbox parses with SnakeYAML 2.5 (YAML 1.1 API, SafeConstructor, default Resolver, no duplicate
  keys; `GradingYamlParser.java:169-173`). Plain `017` is read as 15; `12_34` as an integer, `2026-10-19` as a date
  and `yes`/`on` as booleans (id/name errors). A suite accepts several classes (max 100, 500 per file), but exactly
  one when `methods` is not empty (`GradingSelect.java:85-90`): the S5 assumption holds and those files stay
  unsupported. `methods: []` equals no `methods`; missing `visibility` equals `tests`; `classes: []` and missing
  `classes` are both errors; `points: 30.0` is an error; missing `scoring` is `REQUIRED` with no default;
  `schemaVersion` accepts only the integer 1; unknown keys are rejected at root, `limits`, suite and `select`. The
  root also accepts `image` (ignored in favour of the profile image, decision 14), which the reader marks unsupported.
- L9 (19/10/2026, user): "Avancemos con alinear el front entonces, me parece muy correcto tu análisis." Decision: the
  front reads and writes `grading.yml` as YAML 1.1 like the Sandbox (`yaml` option `version: '1.1'` in
  `parseOrThrow` and the new-document path of `patchGradingExecution`; same package version, only the two
  `auto-grading` files import `yaml`). Moving the Sandbox to 1.2 was discarded for now: new dependency (SnakeYAML
  Engine), 4 production files and the T8 contract tests, and it would change the meaning of stored files. The
  heuristic guards of L6 are removed; `points: 017` is now editable (15, as the Sandbox reads it). Kept guard:
  integers must match the SnakeYAML 1.1 int forms (`08`, `30.0`, `1e2` stay unsupported). Differential check of
  `patchGradingExecution` against the base commit: same output except `points: 017` in a suite, which develop
  rewrote as 17 (15 → 17 for the Sandbox, a pre-existing bug) and now stays `017`, and limits written in octal,
  now overwritten in decimal. Specs: RED then GREEN, 283/283 auto-grading.
- L10 (19/10/2026, back agent and user): decision 14 of the proposal v3.3 (`doc-sandbox/arquitectura/11-frontend-configuracion-desafios.md` §1.1:62, `02-arquitectura.md:454`): the profile of the catalog defines the image; `image` stays optional and deprecated, ignored with a warning to keep existing files working. `GET /grading/profiles` (teacher) lists the active profiles with `image`; there is no way to pick another image. User: "estoy totalmente de acuerdo con el uso de perfiles y mantener el campo image temporalmente por retrocompatibilidad. Trabaja en base a su respuesta." Change: a file with a text `image` is editable as cards; the compiler keeps never emitting it, so it is dropped on the next card change (the Sandbox ignores it). A non-text `image` stays unsupported (the Sandbox rejects it). Specs RED then GREEN, 285/285 auto-grading.
- L11 (20/10/2026, user): "Hacelo y después sigamos con las tareas que tenemos pendientes." Decision: the tab rewrites only `suites` of an existing file (`patchGradingSuites` + `compileSuitesYaml`, the compiler stays the single place that writes a suite); the whole compiled file is written only when there is no file. Comments, formatting, `profile`, `limits`, `image` and unknown root keys are kept byte for byte, so the reader no longer checks the root keys nor `limits` (only `schemaVersion` 1 and the suites). This supersedes the L10 note that `image` is dropped on the next card change: it is now kept, and the Sandbox keeps ignoring it. Specs RED then GREEN, 294/294 auto-grading.
- L12 (20/10/2026): independent verifier on b8476e1cd..2a9c336d3: L9, L10, L11 pass, no blockers. User: "Cerra los casos 1 y 2. Por las dudas, nos evitaría recibir esos casos y que se rompa todo." Change: a file whose root is a flow mapping, or whose suites declare an anchor, is unsupported (the suites cut would drop the closing brace or leave aliases undefined). Specs RED then GREEN, 297/297 auto-grading. Advisory kept: a comment on the `suites:` line or indented after the last suite is replaced with the block.
