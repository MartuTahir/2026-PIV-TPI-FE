# Unnamed course scope QA

Local browser validation on 2026-10-24, with intercepted API fixtures and UI kit 0.11.1. No shared services or database writes were used.

| Scenario                                    | Expected and observed                                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| COURSE event without a resolved course name | The scope says `Curso sin nombre`.                                                                                         |
| Inspect rendered text and title attributes  | The technical course ID appears in neither.                                                                                |
| Component axe audit                         | Zero serious or critical findings (WCAG A/AA and 2.2 AA tags).                                                             |
| 320px viewport                              | The events component fits. The unchanged global header overflows the page; this is a known limitation of this QA baseline. |

This is browser QA with fixtures, not an integration test against live microservices. A real screen-reader session was not performed.

Manual Nielsen review, severity 0–4 for heuristics 1–10: **0, 0, 0, 0, 0, 0, 2, 0, 0, 0**. The severity-2 limitation is the preexisting global header overflow at 320px; the changed scope column fits and uses readable course vocabulary.

![Desktop scope label](ingestion-unnamed-course-desktop.png)

![320px viewport, including the global header overflow](ingestion-unnamed-course-320.png)
