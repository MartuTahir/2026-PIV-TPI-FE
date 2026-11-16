# Auto-grading profile minimum limits

Objective: on the "Ejecución y límites" screen, the professor cannot choose or type a memory or timeout below the selected profile's minimum, and sees why. Branch `feat/auto-grading-profile-minimums` off `origin/develop` (c352077352).
Delivery: one PR, `ask-on-risk`. Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN). Depends on tpi-sandbox `feat/profile-minimum-limits`, which adds `limits.min_memory_mb` and `limits.min_timeout_sec` to the profile response.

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

## Tasks

| ID  | Specs | Route                      | Status | Evidence                                                                                                                                                     |
| --- | ----- | -------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T1  | S1-S4 | delegated (writer, Sonnet) | done   | e85805ef9d; RED: models/store/form specs failed to compile (no `minTimeoutSec`/`timeoutMin`), GREEN: auto-grading 814 tests, practical-challenges 5709 tests |

## Log

- L1 (2026-11-16, user, verbatim): "Mira, lo que me gustaría hacer en el front es mantener la configuración, es decir, dejar que el profe pueda seleccionar o, modificar a través de input los límites o cuánto quiere que tenga de memoria y segundos, pero que cuando baje de lo mínimo le tire un aviso y no lo deje hacerlo por perfil. Obviamente. En el sentido de que, por ejemplo, si está utilizando la imagen o el perfil de Spring y está haciendo un desafío de Spring, que no lo deje seleccionar menos de 320 megas porque no va a funcionar. Lo mismo con los segundos. Ya después el máximo de memoria es 1024, así que eso lo podemos dejar como está. Y tema segundos, también estaría bueno poner tal vez un mínimo por perfil para que no tire timeout porque el profe decidió poner muy pocos segundos, ¿se entiende? Me gustaría poder implementar esto en el front para que sea un poco más descriptivo y se pueda saber y que un profe no configure un desafío y se dé cuenta sobre la marcha que lo configuró erróneamente." Decision (user): the minimum comes from the Sandbox profile. Then: "dale, arrancá con las tres PRs con ODD y TDD mandando writers con sonnet 5.5".
- L2: the profile limits are read in `auto-grading/data-access/auto-grading.models.ts` (`profile.limits.default_timeout_sec` ... mapped around line 127); the form is `auto-grading/ui/execution-limits-form` (custom "Otro" inputs with an error, e.g. `timeoutCustomError`).
- L3 (writer): minimums are optional on the wire and in the domain (`minTimeoutSec?`, `minMemoryMb?`); `validOptions` and `isLimitWithinMax` take an optional `min`, so options, `setTimeoutSec`/`setMemoryMb` and `resolveProfileLimits` (profile change re-check) share one rule. The form gets `timeoutMin`/`memoryMin` inputs, reuses the `*CustomError` pattern with `autoGrading.limitMinTimeout|Memory`, and shows `autoGrading.limitMinHint` next to the max hint. The mock has a single profile (`java21-junit`: 256 MB / 5 s); the other profiles of the task brief do not exist in the mock.
