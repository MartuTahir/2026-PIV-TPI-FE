# Teacher panel CSAT (H-09)

The teacher panel reads the existing course-scoped survey KPI endpoint after access to the course
has succeeded. It never computes a score from individual students or downloads the platform KPI
collection for this section. The backend remains responsible for course authorization, PAR-18
and survey visibility.

The section uses `GenericSectionCard`, `GenericStat`, callouts, empty states and skeletons from the
institutional kit. It reuses the existing KPI translations and formats values through
`RegionalFormatService`. A stable course signal prevents a panel refresh from issuing a second
CSAT request. CSAT refreshes with the minute-level panel refresh, with no five-second CSAT poll.

## Validation

- Directed tests cover hidden privacy states even when a response contains numeric values,
  an absent course, encoded course identifiers, permission denial and independent error/retry.
- Existing teacher-panel tests also answer the new optional read, including the snake-case lives
  boundary. Student rows remain available when the survey read fails.
- Tests of the teacher panel and supporting H/G dashboards: **742 passed, 3 existing todo**, on
  develop `a6cff1eb3`. The test tsconfig lives outside the repository and includes the complete
  three slices; it does not alter the repository test configuration.
- Final lint, UI review and commit checks are recorded in the pull request.

## UI review

Static review: no new modal or drawer, no new primary action, no native replacement for a kit
component, no new help definition, no per-student survey data and no additional global error
toast. A failed optional read has a local callout and retry button. Status is communicated with
text, not color alone. The stat group stacks at the standard narrow breakpoint.

Nielsen static scores (0 means no issue identified): status 0, vocabulary 0, user control 0,
consistency 0, error prevention 0, recognition 0, efficiency 0, minimalism 0, recovery 0, help 0.
These are code-review scores, not evidence of a completed browser audit.

Human UI-review checklist: H-01/H-02 no added overlay or primary action; H-03/H-04 local failure
and retry; H-05 textual states; H-06/H-07 kit components; H-08 not a collection; H-09 kit button and
heading semantics checked statically; **H-10 and runtime keyboard/contrast remain unverified**.
The Impeccable command is unavailable in this environment; the manual static review is documented
instead of claiming that command ran.

## Pending before readiness

The real Angular app was started with simulated APIs for visual checks, but Windows exhausted
virtual memory with C: nearly full. Those attempts are not accepted screenshots or passing axe
results. All temporary development configuration was restored before gates. Keep the PR a draft
until browser checks at 1360/640/320 px, Spanish/English, light/dark, keyboard and axe are completed.
The authenticated shared-server flow and a real screen reader also remain unverified.
