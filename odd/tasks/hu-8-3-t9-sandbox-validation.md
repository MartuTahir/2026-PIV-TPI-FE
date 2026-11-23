# HU-8.3-T9 Validate against the Sandbox and show the errors under each field

Objective: the teacher validates the grading configuration against the Sandbox and each error shows as text under the
field that failed. Branch `feature/hu-8-3-t9-sandbox-validation-2` (carries HU-8.3-T13 and T9, develop merged in, see
L9). Delivery: work-unit commits; the user opens the PR to `develop` (L9). Runner: Vitest via
`npx ng test --watch=false --include=<glob>`; full gate `NODE_OPTIONS=--max-old-space-size=6144 npm run verify`.

## Specs

Taiga task 9404781 (ref 9937) is the source; quotes are verbatim.

- S1 Call: "`POST /api/sandbox/grading/config/validate` con `{ "grading_config": <compileGradingYaml(model)> }`".
  Amended by the user (L2): the body is the saved `tests/grading.yml` text as is (the page `gradingYaml` input), not a
  recompiled YAML, because the Sandbox validates those same bytes when it dispatches (L3 §2).
- S2 Triggers: "(a) botón "Validar" (botón del kit, secundario, junto a los contadores; decisión de UX, ver Notas para
  revisión) y (b) automáticamente 1000 ms después del último cambio, solo si no hay errores locales. Una llamada en
  vuelo se descarta cuando llega un cambio; una respuesta cuyo YAML ya no es el actual se ignora (comparar el YAML
  enviado con el actual)."
- S3 State: "`{ status: 'idle' | 'validating' | 'valid' | 'invalid' | 'error', yaml: string | null, errors:
ServerFieldError[] }`; `yaml` es el último YAML validado (lo usan HU-9.2 y HU-9.3 para "100/100 sobre la
  configuración actual")."
- S4 Field mapping: "`suites[i].id|name|points|scoring|visibility` → el campo de la tarjeta `i`;
  `suites[i].select.classes` → el selector de clase; `suites[i].select.methods` → el de métodos; `suites[i].select` →
  el selector; `suites` → debajo de los contadores; `profile`, `limits.timeoutSec`, `limits.memoryMb` → debajo del
  control de la sección 1; `schemaVersion`, `grading_config`, `UNSPECIFIED` o una ruta que no se reconoce → lista de
  errores generales en texto arriba de las pruebas. **Ningún error se descarta en silencio.**" Additions from the
  Sandbox code (L3 §3), so no error is lost: `suites[i]` → its card (card-level text); `suites[i].<unknownKey>` and
  `suites[i].select.<unknownKey>` → its card; `image`, `limits`, `limits.<unknownKey>`, any other root key → general
  errors. `suites[i].visibility` has no control on the card yet → card-level text.
- S5 Text: "clave i18n `grading.errors.<RULE>` (todas las reglas de la tabla de T3, en `es.json` y `en.json`), con
  parámetros `max`, `min`, `expected`, `actual`, `allowed` y `otherSuiteIndex` (se muestra como "prueba
  {otherSuiteIndex + 1}"). Un error se borra al editar el campo que señala y se reemplaza en la próxima validación. Si
  la tarjeta está contraída, el encabezado cuenta sus errores (HU-8.3-T5)." The rule is read from
  `errors[].params.rule` (L3 §1); `errors[].code` is ignored. Never show any server `detail`.
- S6 Other states: "`200` → `valid`, sin errores (las `warnings` no se muestran); `400` → "La solicitud no es
  válida"; `401` y `403` → "No tenés permiso para validar la corrección"; red o 5xx → "No se pudo validar; reintentá"
  (no bloquea la edición). El indicador "Solapamientos" de T7 pasa a `ninguno` si es válida o a `{k}` con la cantidad
  de `OVERLAP`." When the 422 `params.errorCount` is above the errors received (cap 50), say how many more there are.
- S7 Tests: "`field-error-map.spec.ts`: cada ruta de la tabla de T3 cae en el control correcto; una ruta desconocida
  cae en errores generales; `suites[0].id` y `suites[1].id` se separan." "`grading-validation.service.spec.ts` (con el
  cliente HTTP simulado): arma el body con `grading_config`; 200 → `valid`; 422 con tres errores → tres errores en el
  estado; 403, 400 y 500 → los estados de arriba; una respuesta vieja se ignora; el debounce espera 1000 ms y no
  dispara con errores locales." "`validation-errors.component.spec.ts`: el error de `POINTS_SUM` aparece bajo el
  contador con `expected` y `actual`; `OVERLAP` dice "prueba 1" para `otherSuiteIndex: 0`; el texto sale por el pipe
  `t`."
- S8 Done: "Una configuración con puntaje 90 muestra el error de `POINTS_SUM` debajo del contador y ninguna otra cosa
  rota." "Un solapamiento aparece en la tarjeta correcta y nombra la otra prueba." "Ningún error del Sandbox se pierde;
  ningún texto sale del `detail` del servidor." "Textos en es y en; solo componentes del kit."
- S9 Out of scope: "el dry-run (HU-9.2); habilitar "Publicar" (HU-9.3-T4); el acceso de servicio de G05 (HU-9.3-T1)."
  The dev proxy rule for `/api/sandbox` (L3 §4) was later added to `proxy.conf.json` (`localhost:8092` with the
  `X-Principal-Type`/`X-User-Id`/`X-User-Roles: PROFESSOR` headers, 4a7429e25), so dev calls reach the real Sandbox.
- S10 Mock server for grading execution & limits (removed in c23302c62, see L10; kept here as history):
  Mock endpoints implemented according to pattern (`mock-server/auto-grading-api.mjs`, `mock-server/server.mjs`,
  `proxy.conf.auto-grading.cjs`, `dev:auto-grading` npm script):
  - `GET /api/sandbox/grading/profiles` (`GradingProfilesWire` with `java21-junit` supporting both `class` and `methods`).
  - `POST /api/sandbox/grading/config/validate` (200, 422 with `SANDBOX_INVALID_GRADING_CONFIG`, `params.errorCount`,
    `errors[].params.rule`, 400, 401, 403, 500).
  - `GET .../challenges/:id/template/files` and `POST .../challenges/:id/template/sync`.
  - Challenge ID variants: valid, `authoring-sum-90` (POINTS_SUM 422), `authoring-overlap` (OVERLAP 422),
    `authoring-403`, `authoring-500`, `authoring-slow` (3000ms delay).
- S11 Issue #847 resolution:
  - (1) Action priority: "Agregar prueba" is primary (`variant="primary"`); "Repartir puntos" is secondary
    (`variant="secondary"`). Single cardType adds directly without dropdown; multiple cardTypes retain accessible
    keyboard dropdown.
  - (2) No premature errors: freshly added cards do not display required errors until touched or on validate/save
    attempt (`touched` state). Expanded card has no red border (`emphasis="none"`). Collapsed card retains error badge.
    Validation/save reveals all pending errors (`allTouched`) and focuses the first invalid element.
  - (3) Actionable points text: "Las pruebas suman 101 puntos. Reducí 1 punto para poder guardar." / "Las pruebas suman
    90 puntos. Sumá 10 puntos para poder guardar." in `es.json` and `en.json`, replacing "faltan N" / "se pasa por N".
  - (4) Obsolete since L12 (the user: Sandbox errors appear when validating, not when saving; Save only stays
    disabled for an invalid grading.yml, and "Validar" stays disabled until the points add up to 100). Original
    text kept as history. Save blocking rule: "Guardar" in `TemplateAuthoringV2PageComponent` is disabled while grading configuration is
    not valid (local card/section errors, points != 100, or latest Sandbox validation returned `invalid`). Button
    explains reason with text and focus moves to first invalid field. Reason and validity exposed from
    `AutoGradingStore` (`canSaveGradingConfig`, `saveDisabledReason`). If `suitesUnsupported`, Sandbox validation decides.

### Sandbox contract (L3, verified in `tpi-sandbox` origin/develop 216c150d)

422 body: `{type, title, status, detail, instance, code: "SANDBOX_INVALID_GRADING_CONFIG", params: {errorCount},
errors: [{field, code, params: {rule, ...}}], timestamp}`; at most 50 errors, `errorCount` is the total before the cut;
order root → suites by index and field → global (`suites`); one entry per (field, rule). Example:
`{"errors":[{"field":"suites[1].select.classes","code":"VALIDATION_INVALID_VALUE","params":{"rule":"OVERLAP","otherSuiteIndex":0}},{"field":"suites","code":"VALIDATION_INVALID_VALUE","params":{"actual":90,"expected":100,"rule":"POINTS_SUM"}}]}`.
200: `{valid: true, warnings: [{field, code}]}`. 401 `UNAUTHENTICATED`, 403 `FORBIDDEN` (problem+json). Wire key
`grading_config` (the case-converter interceptor turns `gradingConfig` into it; the profiles call uses
`skipCaseConversion()` instead).

| Rule                                 | fields                                                                                                                                                           | params                      |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| YAML_SYNTAX                          | `grading_config`                                                                                                                                                 | `line`, `column` (optional) |
| REQUIRED                             | `schemaVersion`, `profile`, `suites`, `suites[i]`, `suites[i].id/name/points/scoring/select`, `.select.classes`, `.select.methods`                               | —                           |
| INVALID_FORMAT                       | `schemaVersion`, `profile`, `image`, `limits`, `limits.timeoutSec/memoryMb`, `suites`, `suites[i]`, `suites[i].id/name/points/select`, `.select.classes/methods` | —                           |
| TOO_LONG                             | `grading_config` (max), `suites[i].id` (max), `.select.classes/methods` (max), `suites` (max, actual, scope `total_classes`/`total_methods`)                     | `max` (+ above)             |
| UNKNOWN_KEY                          | `<key>`, `limits.<key>`, `suites[i].<key>`, `suites[i].select.<key>`                                                                                             | —                           |
| UNSUPPORTED_SCHEMA_VERSION           | `schemaVersion`                                                                                                                                                  | `supported`                 |
| UNSUPPORTED_PROFILE                  | `profile`                                                                                                                                                        | —                           |
| NON_POSITIVE                         | `suites[i].points`, `limits.timeoutSec/memoryMb`                                                                                                                 | `min`                       |
| LIMIT_EXCEEDED                       | `limits.timeoutSec/memoryMb`                                                                                                                                     | `max`                       |
| UNKNOWN_SCORING / UNKNOWN_VISIBILITY | `suites[i].scoring` / `.visibility`                                                                                                                              | `allowed` (string array)    |
| DUPLICATE_ID                         | `suites[i].id`                                                                                                                                                   | `otherSuiteIndex`           |
| DUPLICATE_ENTRY                      | `.select.classes/methods`                                                                                                                                        | —                           |
| OVERLAP                              | `.select.classes/methods`, else `suites[i].select`                                                                                                               | `otherSuiteIndex`           |
| METHODS_NEED_ONE_CLASS               | `.select.methods`                                                                                                                                                | —                           |
| POINTS_SUM                           | `suites`                                                                                                                                                         | `expected`, `actual`        |
| UNSPECIFIED                          | `suites[i].<field>`, `<field>` or `grading_config`                                                                                                               | —                           |

## Tasks

| ID                                                                                                                                                           | Specs         | Route                                     | Status                                                       | Commit |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | ----------------------------------------- | ------------------------------------------------------------ | ------ |
| U1 data-access: `field-error-map.ts`, validation service + store slice (status, yaml, errors, debounce, stale) + specs                                       | S1-S4, S6, S7 | delegated (context backstop)              | done (RED: modules missing; GREEN 1636 practical-challenges) | see L5 |
| U2 UI: errors under card fields, class/methods selector, totals, section 1, general list, overlaps indicator, "Validar" button, i18n es/en + component specs | S4-S8         | inline (fresh session, no writer trigger) | done (RED per spec; GREEN 1667 practical-challenges)         | see L6 |
| U3 Mock: `mock-server/auto-grading-api.mjs`, `proxy.conf.auto-grading.cjs`, `package.json` (`dev:auto-grading`) + specs                                      | S10           | inline                                    | removed (replaced by the `/api/sandbox` proxy rule, L10)     | see L8 |
| U4 Issue #847: Action priority, touched state without premature errors, actionable points copy, save disabled rule with reason + specs                       | S11           | inline                                    | done (RED per spec; GREEN)                                   | see L8 |

Route evidence: U2 needs U1 (not independent), so they run one after the other. Each one is delegated only because
the parent session is past the ~150k context backstop, not for size.

Risk: item 6 is not met (each mapping has a spec); none of items 1-5 apply (read-only call, no stored data, no shared
contract changed). Risk: none. U2 diff check: the changed card, selector, totals and limits components are only used inside
`auto-grading`, and every new input is optional with an empty default, so existing callers keep their behavior.

## Log

- L1 (20/10/2026, user): "Pushea, pero no hagas la PR, mantenemos esa regla. Luego, encaramos las tasks que quedan de
  la HU 8.3"
- L2 (20/10/2026, user): "Si el dilema es únicamente si validar el tets/grading.yml tal cual está guardado o el yaml
  compilado que pide la tarea, únicamente porque el código y la tarea no dicen lo mismo, yo optaría por lo que me
  recomendas." Decision: validate the saved file as is (S1).
- L3 (20/10/2026): back agent answer, verified against the code of `tpi-sandbox` origin/develop 216c150d and a real
  MockMvc run: the 422 shape and the rules table above; a real job validates the bytes of `<tests_path>/grading.yml`
  from the tarball (`PendingJobStep.java:114-126`); the dev Sandbox listens on `localhost:8092/api/sandbox` and trusts
  `X-Principal-Type: user`, `X-User-Id`, `X-User-Roles: PROFESSOR`; `proxy.conf.json` has no `/api/sandbox` rule, so
  dev calls go to the gateway fallback (`localhost:8080`).
- L4 (20/10/2026): Taiga T9 moved to In progress.
- L5 (20/10/2026): U1 done by a delegated writer, diff inside its surface, parent re-ran
  `ng test --include=practical-challenges/**` → 118 files, 1636 passed. API for U2: `mapServerErrors`, `errorsForTarget`,
  `targetKey` (`data-access/validation/field-error-map.ts`); `store.validation()` `{status, yaml, errors, errorKind,
errorCount}`; `validateGradingYaml()` (button), `gradingYamlChanged(yaml)` (page effect, 1000 ms debounce),
  `clearServerErrors(target)` (S5), `resetValidation()`. Deviations accepted: the service is a function
  (`validateGradingConfig(http, text)`) because store specs build it with `Injector.create`; `SANDBOX_API_PATH` moved to
  `auto-grading.models.ts`; a suite index with no card goes to general; class/method selector errors do not block
  auto-validation; a failed call keeps the previous `yaml`/`errors`; loading a new file clears the result. Full `npm run
verify` not run yet. Paused here (user's weekly usage low). Next: U2 (UI + i18n), then full verify, push only when
  asked, never the PR.
- L6 (20/10/2026): U2 done inline in a fresh session (the previous one was past the context backstop). The user's
  hand-off asked to finish U2, then: "Luego de que termines eso tirá el verify de gentle-ai, y si da todo bien hace el
  push a remoto, sin hacer la PR." What changed: `ui/validation-errors` lists Sandbox errors through the `t` pipe
  (`grading.errors.<RULE>`, never `detail`; an unknown rule uses `UNSPECIFIED`; `otherSuiteIndex` shown 1-based;
  `allowed` joined); `server-error-text.ts` holds the key/params helpers. `test-card` shows server errors under name, id,
  points and scoring (local error first), card-level and `select` errors with their path, and counts the shown ones in
  the header; `class-methods-selector` takes the class/methods texts. `test-totals` got the secondary "Validar" button
  (disabled with "Validando…" while validating), the overlaps indicator (sin validar / ninguno / k) replacing the fixed
  callout, the result in a polite status, the 400/401-403/5xx texts and the `suites` errors. `execution-limits-form`
  and the section 1 summary show the `profile` and `limits.*` errors. The section shows the general list above the tests
  plus "Hay N errores más" when `errorCount` exceeds the errors received; while the suites cannot be cards the `suites`
  errors join that list. Editing a field calls `clearServerErrors` with its target (class or methods also clear
  `select`), and `clearServerErrors` now lowers `errorCount` by the cleared errors so the hidden count stays right.
  Keys removed: `autoGrading.totals.overlapsNotValidatedTitle/Description`. Evidence: each spec observed RED first;
  `ng test --include=practical-challenges/**` → 119 files, 1667 passed (1 expected fail). Next: full `npm run verify`
  through the pre-push hook, push, no PR.
- L7 (20/10/2026): Back agent query (G05): Practical Challenges `POST /challenges/:id/template/sync` commits files
  directly into Git; it does NOT validate `grading.yml` on sync. Validation runs in Sandbox during execution dispatch.
- L8 (20/10/2026): Part A (mock endpoints + proxy + tests) and Part B (Issue #847) completed. Action priority updated
  (primary "Agregar prueba", secondary "Repartir puntos", single cardType adds directly without menu), card touched state
  suppresses premature errors until blur/change/validation with `emphasis="none"` on expanded cards, actionable points
  status copy implemented ("Las pruebas suman 101 puntos. Reducí 1 punto para poder guardar." / "Las pruebas suman 90
  puntos. Sumá 10 puntos para poder guardar."), and authoring page blocks save when grading config is invalid with clear
  reason message and focus on first invalid field. All tests RED then GREEN. Verified locally with `check:fast` and full
  verification gate.
- L9 (21/10/2026, user): "Resolvé los conflictos con develop, resolvé los menores (odd desactualizado) y cuando termines
  todo tira un review con gentle-ai. Después de eso recién hago la PR, la revisa un compañero y con su approve mergeamos
  con develop."
- L10 (21/10/2026): 4a7429e25 added the `/api/sandbox` rule to `proxy.conf.json` and c23302c62 removed the U3 mock
  (`mock-server/auto-grading-api.mjs` + spec, its `server.mjs` hook, `proxy.conf.auto-grading.cjs`, `dev:auto-grading`)
  and the `image` field from the auto-grading UI; S9, S10 and U3 updated. Merged `origin/develop` (69 commits): six
  conflicts, all kept both sides (develop's `setLanguage`/`languageCode` filter next to T9's `markAllTouched`, imports,
  store mocks in specs, and the `grading` and `breadcrumb` i18n blocks). Evidence: `tsc` app and spec clean;
  `ng test --include=practical-challenges/**/*.spec.ts` → 129 files, 1769 passed (1 expected fail).
- L11 (21/10/2026): gentle-ai review in four slices (the whole branch exceeded the reviewer context budget). T13,
  T9 U1+U2 and the mock cleanup approved and acknowledged; the #847 slice opened a correction for a corroborated
  CRITICAL: with a grading file, Save stayed disabled for every file whenever the Sandbox profiles were loading or
  failed (no profile selected). The native correction stopped with `corrupted_or_unverifiable_authority`, so the fix
  went on HEAD. User (on blocking Save only for real local errors or a Sandbox `invalid`): "dale." Fix: while the
  profiles are not `loaded` the form edits nothing, so only an invalid YAML or a Sandbox `invalid` blocks Save (same
  rule as `suitesUnsupported`). RED: 2 new store specs failed; GREEN: 129 files, 1772 passed.
- L12 (21/10/2026, user): "Sobre el "validar"; no. Dejalo inactivo, mi justificación es que de esta forma reducimos
  las llamadas al backend para validar grading.yml inválidos por cosas que se pueden evaluar en el front. Lo que si
  debe estar bloqueado es guardar un grading.yml que sea inválido. Entiendo la contradicción de S11, pero los errores
  no surgen cuando guardamos, surgen cuando se valida el grading, y me parece lo mas correcto en el flujo. Así que S11
  queda obsoleto." Then: "Cuando termines todo (fix, lint, tests, ODD, commit y push (con pre-push terminado, el
  verify y todo eso), apagá la computadora [...] No hagas push ni PR, y no me hagas preguntas: si queda algo
  pendiente, anotalo y apagá igual." Read as: no push (the explicit prohibition wins), run the full verify instead.
- L13 (21/10/2026): the L11 fix let an invalid grading.yml be saved while the profiles failed, and the grading.yml can
  also be edited as text in the code editor (`editContent`), which breaks L12. Corrected: only the profile check and
  the card `typeId: 'unavailable'` error (both judged against the profiles) wait for the profiles to be `loaded`;
  invalid YAML, card field errors, missing class/methods, limits, points != 100 and a Sandbox `invalid` still block
  Save. The local-errors rule is now one shared computed for `canSaveGradingConfig` and `saveDisabledReason`. RED: the
  90-points spec failed; GREEN: 129 files, 1773 passed (1 expected fail).
- L14 (21/10/2026, user): "Dale, hacelo en el orden que me propusiste." (merge develop, gentle-ai review, verify,
  push to `feature/hu-8-3-t9-sandbox-validation` as a fast-forward). Merged `origin/develop` again (4b58a0c0d): one
  conflict in the template-authoring Save; develop moved Save to `canSave()` with a focusable `aria-disabled` button
  that `save()` guards, so the grading rule now lives in `canSave()` (`gradingBlocksSave`), with a page spec (RED
  without it, GREEN with it). gentle-ai reviewed the save fixes (a78fa64b6..e758d885e) and the conflict resolution
  (a scratch base without it) separately: both approved. Follow-ups from them: two characterization specs (card type
  judged only with loaded profiles, idle status) in 797d3f747; and a real bug: without `configureAutoGrading` the
  grading form never mounts, the store stays empty (0 points) and Save was blocked for every file. Now the grading
  rule only applies with that permission (RED spec first), and the reason text reads the same condition.
- Pending (for the user, not done in this session): (a) the gentle-ai lineage `review-c0aab0f60690ab08` (#847 slice)
  stays in `correction_required` in the shared `.git/gentle-ai` store, because its STATUS stopped with
  `corrupted_or_unverifiable_authority` while `inspect-authority` reported it valid; the L11/L13 fix has no gentle-ai
  review. (b) The template-authoring page spec mocks `AutoGradingStore`, so no page+real-store test covers saving
  while the profiles fail. (c) Non-blocking review findings (flow root without `suites`, focus on server errors after
  "Validar" only covers local errors, dead i18n keys, stale T13 S5) are left as follow-ups. (d) 10 specs in `ranking`
  and `roadmap` also fail on a clean `develop`; `.atl/skill-registry.md` (local, untracked) fails Prettier in
  `lint:all`. (e) No push and no PR (user's decision).
- L15 (21/10/2026, user): "No, pushear con --no-verify precisamente es lo que rompe develop [...] Revisa si ya
  actualizaron develop resolviendo eso." The pre-push failed only on `check-back-links` (`<generic-back-link>` in the
  admin ingestion monitor, from `ae7879cf4` on develop). PR #955 removed it; a comment there asked to keep that side
  when resolving its develop conflicts. Once #955 merged, `origin/develop` merged cleanly (1694be056) and the push to
  `feature/hu-8-3-t9-sandbox-validation` passed the full pre-push (16128 tests). Pending (d) and (e) are closed: the
  ranking/roadmap specs pass on develop and `.atl/` was removed.
- L16 (21/10/2026, user): "tu /goal es poder hacer la PR a develop y dar por cerrada la HU 8.3". T12 checklist:
  `ui:review:pr` flagged UI-004 (the `::ng-deep` that gives the add-test dropdown its primary look, since
  `GenericDropdown` has no trigger variant) and UI-035 (three primary add buttons, each in an exclusive `@if` branch).
  Both are now justified with `ui-review:` comments; the old comment cited a `ui-kit#847` that does not exist (#847 is
  a front issue). `/impeccable audit` on auto-grading: detector clean, no P0/P1; scores go in the PR. Still manual:
  the visual check in arcade/sober and light/dark.
