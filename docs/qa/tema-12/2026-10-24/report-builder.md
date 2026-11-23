# Report builder QA

Local browser validation on 2026-10-24, with intercepted API fixtures and UI kit 0.11.1. No shared services or database writes were used.

| Scenario                                    | Expected and observed                                                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| SYS-05 minimum 2, default 5, maximum 10     | The form starts with an inclusive five-day period.                                                                    |
| Submit a 15-day period                      | The configured ten-day maximum is explained; no report request is sent.                                               |
| Submit a ten-day period                     | One report request is sent and its result is rendered.                                                                |
| Switch to English after generating a report | Metric choices, result and freshness messages translate; edited dates remain unchanged.                               |
| Keyboard                                    | Space selects a metric. Escape closes the template drawer.                                                            |
| Tab semantics                               | The active tab controls the rendered panel and labels it using the kit's public ID helpers.                           |
| Form axe audit                              | Zero serious or critical findings (WCAG A/AA and 2.2 AA tags).                                                        |
| 320px viewport                              | The report form fits. The unchanged global header overflows the page; this is a known limitation of this QA baseline. |

This is browser QA with fixtures, not an integration test against the backend. A real screen-reader session was not performed. Unit tests cover both configured bounds, late settings, template dates, and translated labels in the other findings.

Manual Nielsen review, severity 0–4 for heuristics 1–10: **0, 0, 0, 0, 0, 0, 2, 0, 0, 0**. The severity-2 limitation is the preexisting global header overflow at 320px. The changed form fits, explains configured limits before sending a request, preserves edited dates, and supports keyboard cancellation of the drawer.

![English report and freshness result](report-builder-en-desktop.png)

![320px viewport, including the global header overflow](report-builder-en-320.png)
