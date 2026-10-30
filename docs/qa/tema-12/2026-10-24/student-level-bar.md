# Student level progress QA

Local browser validation on 2026-10-24, with intercepted API fixtures and UI kit 0.11.1. No shared services or database writes were used.

| Scenario                                                | Expected and observed                                                                                                        |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Total XP 150, current threshold 100, next threshold 200 | Current-level progress is 50/100 XP.                                                                                         |
| Grade and ranking return 503                            | Their cards show their own error; the resolved level and its bar remain visible.                                             |
| Switch Spanish to English                               | The accessible progress name changes from Spanish to English.                                                                |
| Component axe audit                                     | Zero serious or critical findings (WCAG A/AA and 2.2 AA tags).                                                               |
| 320px viewport                                          | The progress component fits. The unchanged global header overflows the page; this is a known limitation of this QA baseline. |

The XP indicator temporarily composes existing `GenericLevelBadge` and `GenericProgress` components because [UI kit #227](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/227) leaves the inner `GenericXpBar` indicator unnamed.

This is browser QA with fixtures, not an integration test against live microservices. A real screen-reader session was not performed.

Manual Nielsen review, severity 0–4 for heuristics 1–10: **0, 0, 0, 0, 0, 0, 2, 1, 0, 0**. The severity-2 limitation is the preexisting global header overflow at 320px. The temporary XP composition repeats the amount in its visible accessible label (severity 1); it uses the kit's public API until #227 is fixed.

![Desktop with partial source failures](student-level-bar-desktop.png)

![320px viewport, including the global header overflow](student-level-bar-320.png)
