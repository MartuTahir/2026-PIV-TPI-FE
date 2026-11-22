# Launch wizard button label evidence

Both captures show the same screen of the practical challenge launch wizard (link stage,
_Conectar_) in the same state: the repository is ready (`Repositorio: Listo`) and the attempt is
still waiting for the desktop app to connect (phase `waitingDesktop`, so `waitingForActivation()`
is true). They were taken at 1920x1080 in the dark theme against the real backend, through the
local dev server (`ng serve --port 4200 --proxy-config proxy.remote.json`). The crops show the
left column only, so the pairing code and the launch command are not part of the evidence.

| State                                                              | Evidence                    |
| ------------------------------------------------------------------ | --------------------------- |
| Before: the button label is the whole sentence                     | [Broken button](before.png) |
| After: the label is the action and the wait moved to a status line | [Fixed button](after.png)   |

**Before.** `GenericButton` renders `.tpi-btn` with `white-space: nowrap` and a fixed height, so
the sentence _"Esperá a que el intento esté listo para generar el código."_ never wrapped. It
overflowed the 290px column of the stage on both sides and kept the button's own text colour
outside the blue fill, where it was unreadable on the dark background.

**After.** The label is always the action (`Generar código de vinculación`, or
`Generar otro código` when the previous code expired) and the explanation moved to the status
line under the button, next to the `waitRepo` and `preGen` lines that were already there. The
button keeps its `disabled` state while the attempt activates.

To take the "before" capture the label expression was temporarily reverted in the working tree
and restored right after; the dev server rebuilt and pushed the change, and the file was verified
byte-identical to the fixed version afterwards. The behaviour is covered by
`launch-wizard.component.spec.ts`.
