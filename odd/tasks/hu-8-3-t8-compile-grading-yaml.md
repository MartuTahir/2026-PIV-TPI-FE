# HU-8.3-T8 (frontend) — Compile the test cards to the canonical `grading.yml`

Objective: one pure function turns the auto-grading form model into the `schemaVersion: 1` YAML the
Sandbox accepts. Branch `feature/hu-8-3-t8-compile-grading-yaml` (from `develop`). Runner: Vitest
(`npm run test`). Taiga: task ref 9936 (id 9404780). The Taiga description is the spec.

## Specs

- S1 — Signature: `compileGradingYaml(model: { profileId: string; timeoutSec: number | null; memoryMb: number | null; cards: TestCard[] }): string`. "Pura, sin Angular, nunca lanza."
- S2 — "Reglas de salida (texto exacto, LF, 2 espacios, un `\n` final)".
- S3 — "Orden de claves: `schemaVersion`, `profile`, `limits` (`timeoutSec`, `memoryMb`), `suites`. `schemaVersion: 1` entero. **Sin `image`.** Si ambos límites son nulos, se omite `limits`."
- S4 — "Cada suite, en el orden de las tarjetas, con las claves `id`, `name`, `points`, `scoring`, `visibility` (solo si no es `tests`), `select`. Una línea en blanco entre suites."
- S5 — "`select.classes` lleva la clase de la tarjeta. `select.methods` solo para el tipo de métodos específicos. **Una tarjeta de clase completa va sin `methods`**, ni vacía."
- S6 — "Escalares: `name` siempre entre comillas dobles (escapar `\` y `"`, tabulación como `\t`; el resto de Unicode tal cual). `id`, clases, métodos, `profile` y `scoring` van sin comillas **solo si** cumplen `^[A-Za-z][A-Za-z0-9_.-]*$` y no están en `{y, n, yes, no, true, false, on, off, null, ~}` (sin distinguir mayúsculas); si no, entre comillas dobles (cubre `1234`, `1-basic`, `Outer$Inner`, `on`)."
- S7 — "No inventa valores: lo nulo o vacío se omite (`points` nulo, `name` o `id` vacíos) y, si falta la clase, se emite `classes: []`".
- S8 — Golden: the three mockup cards with limits 20 s / 512 MB produce the golden byte for byte (the YAML in the Taiga task, copied verbatim into `FORM_CANONICAL_V1_YAML`, `compile/form-canonical-v1.golden.ts`).
- S9 — Tests: `matchesTheCanonicalExampleOfSection6`, `completeClassCardHasNoMethods`, `neverEmitsImage`, `schemaVersionIsAnInteger`, `quotesAmbiguousScalars` (id `1234`, método `on`, clase `Outer$Inner`), `escapesQuotesAndBackslashInNames`, `omitsVisibilityWhenTests`, `omitsEmptyValues`, `omitsLimitsWhenNull`, `keepsCardOrder`, `isDeterministic`.

Assumptions: the card model is the HU-8.3-T5 `TestCard` (created here, reused by T5). "Métodos
específicos" is the card type id `methods` (catalog id from HU-8.1, see `auto-grading.models.spec.ts`
on Lantieri's branch); any other type id compiles as a whole-class card. Location adjusted to the
repo: `practical-challenges/auto-grading/data-access/` instead of the proposed `…/grading/`.

## Tasks

- [x] T1 — S1-S9: `cards/test-card.model.ts`, `compile/compile-grading-yaml.ts`, `compile/form-canonical-v1.golden.ts`, spec. Route: inline.

## Log

- L1 (16/10/2026, user): "arrancá la HU-8.3-<Tn> en el FRONT. Hacé el protocolo y no escribas nada hasta que charlemos el plan." Then chose "T8 completa".
- L2: HU-8.1-T8 (store) is done on `feature/hu-8-1-auto-grading-front` (unmerged); HU-8.1-T9 (Signal Forms) is not. T8 needs neither: it imports nothing from that branch.
- L3: RED observed: TS2307 on `./compile-grading-yaml` before the implementation. GREEN: focused run 14/14 passed. The Angular CLI needs Node >= 22.22.3; nvm default is now 22.23.3.
- L4: First version loaded a golden `.yml` in the spec, which needed `module: preserve` in `tsconfig.spec.json`, a `*.yml` declaration, a `.prettierignore` entry (Prettier's `singleQuote` rewrites the double quotes) and an `eol=lf` rule in `.gitattributes`. User (16/10/2026): "el prettierignore no debería modificarse". The task only asks for a golden the output matches byte for byte; the cross-repo copy and comparison belong to HU-8.3-T11. The golden is now a TS template literal (`form-canonical-v1.golden.ts`): no shared config changes, Prettier leaves template contents alone, and template literals normalize CRLF to LF, so `autocrlf` cannot break it.
- L5: Verification (first version): full suite `npm run test` 732 files, 9514 passed (1 expected fail, 3 todo, pre-existing); ESLint 0 errors; `check:tokens`, `check:ui-kit`, overlay-focus OK. `npm run verify` stops at `prettier --check .` only because of the untracked `.atl/skill-registry.md` (not part of this change).
- L6 (16/10/2026): Merged `origin/feature/hu-8-1-auto-grading-front` (HU-8.1-T8 and T9, both Ready for test). practical-challenges suite: 70 files, 842 passed (1 expected fail). User approved unblocking the Taiga task ("dale"): `is_blocked` false, blocked note cleared, `bloqueada` tag removed, reason left as a task comment.
