# Student prerequisite labels (#2733)

The island's node list and its “More details” dialog resolve names with
`visibleRuleNamesOf`. A prerequisite may refer to a node, a unit or a nested
subsection. Both “Requires” and “Still missing” must use the same name map.

## Visibility and contracts

- Section names come from the currently selected roadmap/cohort/group projection.
  No extra catalogue or cross-course request is made.
- An unfinished unit can still be named: completion and visibility are different.
- A section explicitly marked `visible: false` and every descendant are omitted.
- Node titles retain the existing progress rules: locked, hidden, unknown and
  unnamed nodes are not disclosed. System boundaries remain excluded.
- Empty names and unresolved IDs retain the existing translated neutral fallback;
  opaque IDs are never displayed as names.
- Changing the roadmap recomputes the map without retaining previous names.

This change only resolves display names. It does not change eligibility,
completion, node navigation, rule operators, typed `SECTION` leaves, or the HTTP
and Kafka contracts. No flags, permissions or generic UI components are added.

## Regression coverage

- `unit-content.spec.ts`: unfinished units, nested subsections, hidden branches,
  protected node titles, empty names and replacement of the selected roadmap.
- `unit-node-list.component.spec.ts`: a typed section prerequisite appears in
  both the full rule and the missing explanation without an ID fallback.
- `hex-world-page.component.spec.ts`: opening the details of an exam requiring
  another unit displays that unit's name in the actual shared dialog.
- Existing `missing-rule.spec.ts` covers nested AND/OR groups and XP explanations.

## Manual acceptance

Use a dedicated test course and the corrected frontend version:

1. As a professor, configure an exam to require an unfinished visible unit.
2. As a student, open the island, the node list and the exam's “More details”.
3. Confirm “Requires” and “Still missing” name the required unit, rather than
   “another node”. Repeat with a subsection and with mixed node/unit prerequisites.
4. Confirm hidden units and locked node titles do not appear in explanations.
5. Open/close the dialog by keyboard and confirm focus returns to its trigger.

Automated rendered-component tests are not a real-browser or shared-gateway smoke.
Record the tested source SHA and environment separately when manual QA is run.
