# Auto-grading profile minimum limits

Objective: on the "Ejecución y límites" screen, the professor cannot choose or type a memory or timeout below the selected profile's minimum, and sees why. Branch `feature/auto-grading-profile-minimums` (renamed from `feat/`, L4) off `origin/develop` (c352077352).
Delivery: one PR, `ask-on-risk`. Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN). Depends on tpi-sandbox `feature/profile-minimum-limits` (merged in #775), which adds `limits.min_memory_mb` and `limits.min_timeout_sec` to the profile response.

## Specs

- S1 (keep the configuration). "mantener la configuración, es decir, dejar que el profe pueda seleccionar o, modificar a través de input los límites o cuánto quiere que tenga de memoria y segundos"
  - The selector and the "Otro" input stay, for memory and timeout.
- S2 (minimum per profile). "que cuando baje de lo mínimo le tire un aviso y no lo deje hacerlo por perfil. [...] si está utilizando la imagen o el perfil de Spring y está haciendo un desafío de Spring, que no lo deje seleccionar menos de 320 megas porque no va a funcionar. Lo mismo con los segundos."
  - The minimum comes from the profile (`limits.min_memory_mb`, `limits.min_timeout_sec`), mapped to `minMemoryMb` / `minTimeoutSec`.
  - Options below the minimum are not offered.
  - A value typed in "Otro" below the minimum shows an inline error that names the minimum and why (the tests would not run), and the value is not applied or saved, the same way the existing above-max error works.
  - Changing the profile re-checks the current values against the new profile's minimum.
  - If the response has no minimum (older Sandbox), the screen behaves as today (no minimum).
- S3 (maximum unchanged). "Ya después el máximo de memoria es 1024, así que eso lo podemos dejar como está."
- S4 (purpose). "para que sea un poco más descriptivo y se pueda saber y que un profe no configure un desafío y se dé cuenta sobre la marcha que lo configuró erróneamente."
  - The help or hint next to each limit states the profile's minimum.

- S5 (no profile-change note). "no un aviso gigante abajo que me diga cambiaste el perfil a node 22": changing the profile shows no note in "Perfil y límites"; the min/max hints and the field errors guide the professor. Removes the `profileNote` callout that was already on develop.

- S6 (review). "Marcá esa normalización como cambio pendiente o conservá como baseline el YAML recibido, y agrega una prueba de página que confirme que se puede guardar el valor ajustado.": when the load raises a saved limit to the minimum, the page has a pending change (save bar ready, leaving asks) until that value is saved.

## Tasks

| ID  | Specs | Route                      | Status | Evidence                                                                                                                                                     |
| --- | ----- | -------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T1  | S1-S4 | delegated (writer, Sonnet) | done   | e85805ef9d; RED: models/store/form specs failed to compile (no `minTimeoutSec`/`timeoutMin`), GREEN: auto-grading 814 tests, practical-challenges 5709 tests |
| T2  | S5    | inline                     | done   | RED: page spec `shows no note when the profile changes` failed (info callout present); GREEN: auto-grading 42 files / 820 tests, `npm run lint:all` exit 0   |
| T3  | S6    | inline                     | done   | RED: page spec `has a pending change when the load raised a saved limit` failed (`isDirty` false); GREEN: auto-grading suite, `npm run lint:all` exit 0      |

## Log

- L1 (2026-11-16, user, verbatim): "Mira, lo que me gustaría hacer en el front es mantener la configuración, es decir, dejar que el profe pueda seleccionar o, modificar a través de input los límites o cuánto quiere que tenga de memoria y segundos, pero que cuando baje de lo mínimo le tire un aviso y no lo deje hacerlo por perfil. Obviamente. En el sentido de que, por ejemplo, si está utilizando la imagen o el perfil de Spring y está haciendo un desafío de Spring, que no lo deje seleccionar menos de 320 megas porque no va a funcionar. Lo mismo con los segundos. Ya después el máximo de memoria es 1024, así que eso lo podemos dejar como está. Y tema segundos, también estaría bueno poner tal vez un mínimo por perfil para que no tire timeout porque el profe decidió poner muy pocos segundos, ¿se entiende? Me gustaría poder implementar esto en el front para que sea un poco más descriptivo y se pueda saber y que un profe no configure un desafío y se dé cuenta sobre la marcha que lo configuró erróneamente." Decision (user): the minimum comes from the Sandbox profile. Then: "dale, arrancá con las tres PRs con ODD y TDD mandando writers con sonnet 5.5".
- L2: the profile limits are read in `auto-grading/data-access/auto-grading.models.ts` (`profile.limits.default_timeout_sec` ... mapped around line 127); the form is `auto-grading/ui/execution-limits-form` (custom "Otro" inputs with an error, e.g. `timeoutCustomError`).
- L3 (writer): minimums are optional on the wire and in the domain (`minTimeoutSec?`, `minMemoryMb?`); `validOptions` and `isLimitWithinMax` take an optional `min`, so options, `setTimeoutSec`/`setMemoryMb` and `resolveProfileLimits` (profile change re-check) share one rule. The form gets `timeoutMin`/`memoryMin` inputs, reuses the `*CustomError` pattern with `autoGrading.limitMinTimeout|Memory`, and shows `autoGrading.limitMinHint` next to the max hint. The mock has a single profile (`java21-junit`: 256 MB / 5 s); the other profiles of the task brief do not exist in the mock.
- L4 (2026-11-16, review https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/2781#pullrequestreview-5928940339): all six items addressed.
  - 1: Prettier run on this document (commit `style(odd)`).
  - 2: `LIMIT_BELOW_MINIMUM` added to `KNOWN_SERVER_RULES` with `grading.errors.LIMIT_BELOW_MINIMUM` in es/en/pt; RED: `server-error-text.spec.ts` failed on `toContain`, GREEN after the rule and texts.
  - 3: hydrating a saved value below the minimum still falls back to the default, now flagged by `store.limitsRaised()` and shown as a warning callout (`limits-raised-notice`) in the limits form; cleared when the professor picks a value or profile. RED: 2 store assertions failed (`expected false to be true`) and the form notice test failed; GREEN with tests for below-min (replaced and flagged) and at-min (kept, no flag).
  - 4: the minimum hint has its own `limit-min` class and renders before the maximum ("mín. 5 s · máx. 120 s").
  - 5: removed the duplicated "still explains the maximum" test.
  - 6: the "Otro" inputs are described by the min/max hint id, plus the error id when shown (WCAG 3.3.2); tested.
- L5 (2026-11-16, user, verbatim): "Me gustaría que el botón de aplicar cuando estoy poniendo ya sea un límite de memoria o un límite de tiempo inferior al que está establecido, que no me deje aplicar directamente, no que me deje aplicar y aplique otro cambio o otro valor. Quiero que me bloquee el botón de aplicar. Después, no sé qué tanto me gusta este aviso que incluiste cuando cambias de perfil. [...] no un aviso gigante abajo que me diga cambiaste el perfil a node 22." Then: "1-Publica la issue en el kit 2-Si sacalo a la bosta".
- L6: "Aplicar" is the save button of the kit `generic-edit-view` (0.20.0), disabled only by `!dirty()`; `dirty` also drives the discard confirmation, so it cannot block saving without dropping that confirmation. Requested `saveDisabled` in https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/535; blocking the button waits for that release (ui-kit#535). S5 done in T2.
- L7 (2026-11-17, review https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/2786, verbatim from the changes request): "Solicito corregir el estado de cambios cuando al cargar una configuración guardada se elevan límites por debajo del mínimo. El aviso indica «revisá y guardá de nuevo», pero `savedYaml` se captura después de la normalización y `isDirty()` queda falso". Fix: the page records `limitsRaisedOnLoad` when it captures the baseline and counts it as a pending change until a save succeeds or another challenge loads; the baseline stays the compiled YAML. The notice stays inside the limits editor (not added to the collapsed summary, given L5 against extra callouts). Header branch names updated.
