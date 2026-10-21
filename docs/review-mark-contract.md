# Review-mark enum contract

Deploy this consumer update together with backend PR #227's English enum correction.
There is no Spanish-code compatibility fallback: do not mix this frontend with the earlier
backend revision. JSON keys remain `snake_case` on the network and are converted by the
existing case-converter interceptor; enum values are not case-converted or translated.

| Field      | Wire values                                                                           |
| ---------- | ------------------------------------------------------------------------------------- |
| `motive`   | `EXTERNAL_COPY`, `UNDECLARED_AI_USE`, `IMPERSONATION`, `INCOMPLETE_EVIDENCE`, `OTHER` |
| `severity` | `OBSERVATION`, `SUSPICION`, `SERIOUS`                                                 |
| `state`    | `OPEN`, `CONFIRMED`, `DISMISSED`, `APPEALED`                                          |

`review-marks.models.ts` defines these codes. Professor actions submit them unchanged.
The English and Spanish dictionaries use the same codes as lookup keys, so visible labels
remain localized. `SERIOUS` keeps its danger treatment; `OBSERVATION` permits no citations,
while higher severities still need two distinct facts. Only `CONFIRMED` and `APPEALED` are
labeled student-visible. No layout, accessible labels or visible wording changed.

The student route remains a separate server-owned projection: it must never receive
`mark_id`, `created_by` or `evidence_event_ids`. A mark does not change a grade. The full
routes, state transitions, citation limits and V55 deployment requirements are documented
in the backend's `docs/app_doc/attempt-review-marks.md`.

Regression coverage lives beside the review-mark service, professor panel and student warning;
dictionary parity tests guard both languages. No live deployment or browser/backend end-to-end
validation is implied by these local tests.
