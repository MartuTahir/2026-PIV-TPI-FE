# Auto-grading authoring UX fixes

Objective: three fixes on the "Ejecución y límites" authoring screen. Branch `fix/auto-grading-authoring-ux` off `origin/develop` (4c76bf6375).
Delivery: one PR, `ask-on-risk`. Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN).

## Specs

- S1 (equal split). "cuando hay mas de una prueba y toco el boton de repartir en partes iguales, [...] por mas que en los porcentajes salga el 50% en los numeros sale solo 1. El numero del input deberia ser igual al que tiene a la derecha."
  - Resolved by L7: the split gives every card 100 divided by the count, rounded to 2 decimals (33.33 for 3), so the input shows the same number as its effective percentage. Supersedes the weight-1 decision of `722-points-as-weights-front.md`.
- S2 (profile and limits layout). "todo lo de perfil, destino de ejecucion, limite de memoria etc deberia estar a la derecha del titulo de Perfil y limites para ahorrar espacio [...] en la version real queda bien que este todo en la misma row digamos."
  - On hold by L9: `generic-edit-view` (ui-kit) has no slot beside the title. Out of this PR.
- S5 (undo notice). "este aviso deberia cerrarse solo como los demas de la plataforma, deberia tener solo el boton de deshacer y borrarse solo."
  - The notice keeps only "Deshacer" (no "Cerrar aviso").
  - It closes by itself after the platform toast duration (6000 ms, `ToastService.show` default), and then nothing is left to undo, the same as closing it before.
  - Assumption: like the kit toasts (WCAG 2.2.1), the countdown waits while the pointer or the focus is on the notice, and a new undoable action restarts it.

## Tasks

| ID  | Specs | Route  | Status                  | Evidence |
| --- | ----- | ------ | ----------------------- | -------- |
| T1  | S5    | inline | done                    | L4       |
| T2  | S1    | inline | done                    | L5, L7   |
| T3  | S2    | inline | on hold (L9)            | L6       |

## Log

- L1 (2026-11-16, user, verbatim): "mira pasa una cosa cuando hay mas de una prueba y toco el boton de repartir en partes iguales, y es que por mas que en los porcentajes salga el 50% en los numeros sale solo 1. El numero del input deberia ser igual al que tiene a la derecha. despues, en esta parte: todo lo de perfil, destino de ejecucion, limite de memoria etc deberia estar a la derecha del titulo de Perfil y limites para ahorrar espacio, en este mock por algun motivo lo dejaste mas compactado de lo que esta (se ve que no usaste origin/develop del front), pero en la version real queda bien que este todo en la misma row digamos. [...] tambien este aviso deberia cerrarse solo como los demas de la plataforma, deberia tener solo el boton de deshacer y borrarse solo."
- L2 (2026-11-16, user, verbatim): "si, implementa esos cambios desde una rama off origin/develop actualizado y hacelo con ODD y TDD estricto."
- L3: the mock ran on 18402bceea; `auto-grading/` has no diff against 4c76bf6375, so the layout difference came from the preview container width (72rem), not from an older front.
- L4 (T1): the kit `ToastService` has no action buttons, so the notice stays inline in `test-cards-section` with only "Deshacer" and a countdown of `TOAST_DURATION_MS` (now exported by `core/services/toast.service.ts`, same 6000 ms default). The countdown waits while the pointer or the focus is on it (tracked apart, so the focus keeps it waiting after the pointer leaves) and restarts on each new undoable action. `autoGrading.listTools.undo.closeAriaLabel` removed in es/en/pt (no other use). RED: 4 failing, then 1 more for pointer+focus; GREEN: auto-grading + toast suites 43 files / 813 tests passed; `npm run lint:all` exit 0 (0 errors).
- L5 (T2): open conflict with `722-points-as-weights-front.md` (weight 1 per card, approved 2026-11-04). The front accepts decimal weights >= 1, so an exact split of 100 in hundredths is possible (e.g. 33.34/33.33/33.33).
- L6 (T3): `generic-edit-view` renders the title and summary above the default content and has no slot beside the title (only a badge slot and `[aside]`).
- L7 (2026-11-16, user, verbatim): "Sobre el punto 1, me chupa un huevo lo que haya hecho Martin, quiero que en el input se vea el número redondeado a 2 decimales, tipo 33,33. Es eso posible?"
- L8 (T2): `splitEvenly(n)` returns `n` times `round(100 / n, 2)`. Equal weights keep every card worth exactly the same; the weights add up to about 100 (99.99 for 3) and the Sandbox normalizes them. Min weight is 1 at 100 cards. RED: 4 failing (grading-totals, test-totals, test-cards-section incl. the input value equal to the percentage); GREEN: auto-grading suite 42 files / 801 tests passed. No help text mentioned weight 1.
- L9 (2026-11-16, user, verbatim): "dejemos eso en stand by por el momento. Pushea y abri PR contra develop con los cambios nuevos del 33.33 y lo del aviso". T3 on hold; the PR holds T1 and T2.
