# Auto-grading authoring UX fixes

Objective: three fixes on the "Ejecución y límites" authoring screen. Branch `fix/auto-grading-authoring-ux` off `origin/develop` (4c76bf6375).
Delivery: one PR, `ask-on-risk`. Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN).

## Specs

- S1 (equal split). "cuando hay mas de una prueba y toco el boton de repartir en partes iguales, [...] por mas que en los porcentajes salga el 50% en los numeros sale solo 1. El numero del input deberia ser igual al que tiene a la derecha."
  - Conflict: `odd/tasks/722-points-as-weights-front.md` decided (approved 2026-11-04, "not reopened") that the split sets weight `1` in every card. Waiting for the user's decision.
- S2 (profile and limits layout). "todo lo de perfil, destino de ejecucion, limite de memoria etc deberia estar a la derecha del titulo de Perfil y limites para ahorrar espacio [...] en la version real queda bien que este todo en la misma row digamos."
  - Open: `generic-edit-view` (ui-kit) has no slot beside the title. Waiting for the user's decision.
- S5 (undo notice). "este aviso deberia cerrarse solo como los demas de la plataforma, deberia tener solo el boton de deshacer y borrarse solo."
  - The notice keeps only "Deshacer" (no "Cerrar aviso").
  - It closes by itself after the platform toast duration (6000 ms, `ToastService.show` default), and then nothing is left to undo, the same as closing it before.
  - Assumption: like the kit toasts (WCAG 2.2.1), the countdown waits while the pointer or the focus is on the notice, and a new undoable action restarts it.

## Tasks

| ID  | Specs | Route  | Status                  | Evidence |
| --- | ----- | ------ | ----------------------- | -------- |
| T1  | S5    | inline | done                    | L4       |
| T2  | S1    | inline | blocked (user decision) | L5       |
| T3  | S2    | inline | blocked (user decision) | L6       |

## Log

- L1 (2026-11-16, user, verbatim): "mira pasa una cosa cuando hay mas de una prueba y toco el boton de repartir en partes iguales, y es que por mas que en los porcentajes salga el 50% en los numeros sale solo 1. El numero del input deberia ser igual al que tiene a la derecha. despues, en esta parte: todo lo de perfil, destino de ejecucion, limite de memoria etc deberia estar a la derecha del titulo de Perfil y limites para ahorrar espacio, en este mock por algun motivo lo dejaste mas compactado de lo que esta (se ve que no usaste origin/develop del front), pero en la version real queda bien que este todo en la misma row digamos. [...] tambien este aviso deberia cerrarse solo como los demas de la plataforma, deberia tener solo el boton de deshacer y borrarse solo."
- L2 (2026-11-16, user, verbatim): "si, implementa esos cambios desde una rama off origin/develop actualizado y hacelo con ODD y TDD estricto."
- L3: the mock ran on 18402bceea; `auto-grading/` has no diff against 4c76bf6375, so the layout difference came from the preview container width (72rem), not from an older front.
- L4 (T1): the kit `ToastService` has no action buttons, so the notice stays inline in `test-cards-section` with only "Deshacer" and a countdown of `TOAST_DURATION_MS` (now exported by `core/services/toast.service.ts`, same 6000 ms default). The countdown waits while the pointer or the focus is on it (tracked apart, so the focus keeps it waiting after the pointer leaves) and restarts on each new undoable action. `autoGrading.listTools.undo.closeAriaLabel` removed in es/en/pt (no other use). RED: 4 failing, then 1 more for pointer+focus; GREEN: auto-grading + toast suites 43 files / 813 tests passed; `npm run lint:all` exit 0 (0 errors).
- L5 (T2): open conflict with `722-points-as-weights-front.md` (weight 1 per card, approved 2026-11-04). The front accepts decimal weights >= 1, so an exact split of 100 in hundredths is possible (e.g. 33.34/33.33/33.33).
- L6 (T3): `generic-edit-view` renders the title and summary above the default content and has no slot beside the title (only a badge slot and `[aside]`).
