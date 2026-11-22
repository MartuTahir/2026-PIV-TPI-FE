# Execution and limits: front findings

Objective: close the front findings reported on the "Ejecución y límites" screen that still reproduce on `origin/develop` (b7b0179444). Branch `fix/execution-limits-findings` off `origin/develop`.
Delivery: one PR, `ask-on-risk`. Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN).

## Specs

- S1 (live announcement follows the language). The page status (`saveMessage`, an `aria-live` text) was stored already translated, so after a language switch it kept the old language. It keeps the key and translates when read.
- S2 (custom limit inputs expose the invalid state). The "Otro" inputs of timeout and memory set `aria-invalid="true"` while their error shows, and only then. `aria-describedby` already links the hint and the error (existing test); it stays.
- S3 (leave dialog covers limits). The unsaved-leave dialog said "cambios sin guardar en los archivos: N" even when the change was a limit (limits live in `tests/grading.yml`, so they count as a file change). The `files` and `both` messages use neutral copy in es/en/pt.

## Not reproducible on develop (b7b0179444)

- N1 (`cancelLimitsEditing` does not return focus to «Configurar», button stays disabled): neither `cancelLimitsEditing` nor a «Configurar» button for the limits exist on develop. They lived in the inline edit view of `412459-ANTICO/Refactor-UI` (already merged) and commit 80b3ad6835 replaced it by the always-visible limits form. Not changed.
- N2 (typing 9999 / 999999999 is cut to "999" but the max error stays): `execution-limits-form` sets no `maxlength` and does not trim the value; the typed text stays and the max error matches what is visible (existing specs type '999' only as a value). The deployed environment where it was seen may run a different build. Not changed.

## Tasks

| ID  | Specs | Route  | Status | Evidence                                                                                                                                                                                     |
| --- | ----- | ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | S2    | inline | done   | RED: form spec `marks the custom input invalid only while its error shows` (aria-invalid null); GREEN: `[invalid]` + `[touched]` on both custom inputs                                       |
| T2  | S3    | inline | done   | RED: page spec `words the leave notice without saying "files" when the change is a limit` (received 'en los archivos: 1'); GREEN: es/en/pt `unsavedLeave.message.files                       | both` say 'challenge'; two older specs updated to the new copy |
| T3  | S1    | inline | done   | RED: page spec `translates the page status again when the language changes` (stayed Spanish); GREEN: `saveMessage` stores how to build the sentence (`liveMessage()`) and translates on read |

## Log

- L1 (2026-11-22, coordinator): do S2 and S3 in es/en/pt; S1 only if small and tested; do not invent rows; document N1 and N2 as not reproducible without claiming more than was verified.
- L3 (PR #3087 review): `unsavedLeave.warning.files` / `both` now say "Tus cambios conservan un borrador local..." (es/en/pt) so the second paragraph also fits when the change was a limit.
