# SQL authoring integration (PR #1586)

## Verified revisions and scope

- Original frontend PR HEAD: 182a8846ddbca62e8d7cdbc3962eb20d8862dab2, branch feature/sql-challenge-mock-redesign, base develop.
- Updated frontend develop first integrated at 3d064cf4abadce83d7f8b8ff417cbbd23c876d7f, then at 755946594b6f6ddd3edbe3dd4f8c98d608bada71 with the upstream regression-test fixes. Merge-base before integration: 98ff773282b13d236a898a612be56d253e9662a9. No history was rewritten; the isolated auxiliary branch preserves the author's commits.
- Backend develop inspected read-only: 9d857421a176f1d6184fa67994000bdbb113d97d.
- Preserve the three-step design, existing components and task options. No new optional controls, hidden dataset editor, SQL/JavaScript default or Sandbox setting changes.

## Exercise matrix

All variants have language SQL and challenge type SQL_QUERY. The internal kind is selected explicitly; it is never inferred from the SQL text.

| Internal kind | Visible required fields                                                        | Key fields                                             | Comparison                                                                                                             |
| ------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| QUERY         | Exercise name, statement, initial schema, reference query                      | kind: QUERY, schema, datasets (1–5 entries), reference | Rows returned by the reference versus rows returned by the student's query on each dataset                             |
| DML           | Exercise name, statement, initial schema, reference script, verification query | kind: DML, schema, datasets, reference, verify_query   | Run each script separately from the same initial schema/seed; compare the rows of verify_query on the resulting states |
| DDL           | Exercise name, statement, initial schema, reference script, verification query | kind: DDL, schema, datasets, reference, verify_query   | Same final-state comparison; the verification can inspect the catalog of the created structures                        |

The private JSON document uses schema_version: 1, type: SQL_QUERY, kind, scoring_mode, schema, datasets: [{ id, seed }], reference, verify_query (required for DML/DDL, retained if already entered for QUERY), and compare: { ordered, column_names, numeric_tolerance }.

The visible dataset already present in the model satisfies the required collection. Its seed can be empty. QUERY keeps its existing visible INSERT editor. Following the requested scope, DML/DDL gain no optional seed controls and no hidden-dataset editor is added. Existing dataset records, seeds and comparison settings remain intact across type changes and round trips. Only the first dataset is public to the student.

Reference rules: QUERY allows SELECT/WITH; DML additionally allows INSERT/UPDATE/DELETE; DDL additionally allows CREATE/ALTER/DROP. Schema and seed allow CREATE/ALTER/INSERT. Verification is a single SELECT/WITH query; it is required only for DML/DDL. Client validation covers required fields and scalar limits; SQL parsing, policy checks and execution remain backend responsibilities.

Limits checked locally mirror SqlKeyValidator/SqlLimits: schema 20,000 characters; reference and verification 10,000; dataset seed 100,000; 1–5 datasets with unique identifiers matching [A-Za-z0-9_-]{1,40}; finite nonnegative numeric tolerance. The backend also enforces statement/literal/nesting limits and supported constructs. Readiness executes the reference against every dataset, rejects failures and truncated results, and requires at least one nonempty result across the datasets. No score, result table or expected rows are fabricated by the frontend.

## End-to-end data flow

1. Challenge creation fixes SQL to SQL_QUERY and navigates to /challenges/practical/setup/:challengeId with the existing authoring context. Course, cohort, section, unit and safe return URL use the shared context adapter. Existing Java/JavaScript paths are unchanged.
2. Practical materialization uses POST /practical-challenge/challenges. Teacher detail uses GET /practical-challenge/challenges/{id}; name/version/opening data come from the existing Motor title adapter. SQL stays on the setup route rather than entering the Java/JS project editor.
3. GET /practical-challenge/challenges/{id}/template/files loads the authoring snapshot. The key is JSON (valid YAML) at tests/answer-key.yml, the statement is represented by README.md and the optional student starter is starter.sql. A hand-written non-JSON key stays untouched in the existing raw authoring fallback. Known backend kind names hydrate case-insensitively; unknown kinds are never silently converted into QUERY.
4. Saving validates required fields before mutations. The existing adapter renames in Motor if needed, PATCHes the Practical statement if edited, then POSTs /practical-challenge/challenges/{id}/template/sync with files, deleted_paths and expected_refs. JSON inside file.content retains the exact snake_case key names. The backend validates the prospective full snapshot before committing it and separates the private answer key onto the hidden tests branch.
5. Success refreshes template files, refs and GET /practical-challenge/challenges/{id}/content/status. A save in flight blocks duplicate submits. Edits made after the submitted snapshot remain unsaved and prevent automatic navigation away. HTTP failures release loading, retain the working copy and allow recovery. Recognized backend field names map to localized teacher guidance; raw backend detail is not rendered by the SQL wizard.
6. Publication/availability stays under existing Motor lifecycle and Practical completeness/readiness; saving does not bypass either. The student GET /practical-challenge/attempts/{attemptId}/sql projection exposes the statement, kind, initial schema, first dataset, starter and answer, never reference, verify_query or hidden datasets. Trial execution remains POST /attempts/{attemptId}/sql/run; no student Git workspace is introduced. Teacher template provisioning is still legitimate when the backend explicitly reports it; READY SQL authoring does not enter project polling.

## Observed failure and confirmed findings

The reported error names a DDL answer key missing schema and verify_query. At the original PR HEAD, the verification control for DML/DDL had already been restored, but saving still intentionally allowed every field to be empty. There was no client SQL completeness validation. Therefore a seemingly finished wizard could submit a structurally incomplete key and receive the backend rejection.

The inspected mapping writes the schema field to schema, dataset INSERT statements to datasets[].seed and the reference solution to reference. No evidence was found that SELECT text is automatically classified as DDL. The actual deployed request that produced the report was not captured, so this review does not assert what the teacher selected or typed in that session.

Additional integration fixes preserve a previously entered verification query when QUERY temporarily hides it, refuse unknown persisted kinds instead of changing them to QUERY, prevent duplicate in-flight saves, and retain edits made while an older snapshot is saving. The original layout remains; visual additions are required markers and field/summary validation messages only.

## Backend limitation: DDL from an empty database

SqlKeyValidator requires nonblank schema for every kind, including DDL. SqlPolicy.checkSetup also rejects whitespace or comments without executable statements. The frontend therefore cannot correctly represent a DDL exercise that must start from a completely empty database under this contract. It must not insert a dummy table, copy the target solution into schema, or claim an empty schema is supported.

For exercises with genuine initial structures, provide only those structures in schema and keep the target DDL private in reference. Completely empty-start DDL requires an explicitly approved backend contract change: permit absent/empty schema only for DDL and skip initial schema execution consistently in validator, readiness, grading, visible tables and trial execution. No backend code or configuration was changed.

## Verification and remaining limits

Unit/component tests exercise every supported kind, exact serialized file content, required fields, metadata hydration, type switching and preservation, save/reopen/save, completion/HTTP errors, loading recovery, duplicate suppression and edits during save. Existing tests cover SQL routes, creation hand-off, course context, Java/JavaScript and private student projections. Browser evidence uses local Chromium with intercepted API responses, not a running backend or deployment. Local screenshots and request logs are kept outside the repository.

The initial run exposed five existing failures (the Java frontend label and four evidence telemetry assertions). Their fixes arrived on develop during this task and were integrated by a normal merge; the final suite has no failing tests.

## Actual verification results

- Final expanded Angular suite (practical challenges, creation page and definition card): **218 files passed; 3,340 tests passed and 1 expected failure (3,341 total)**. The final run includes all three SQL kinds, exact HTTP wire payloads, completion/503 recovery, save/reopen/save, duplicate suppression, edits during save, creation, Java/JavaScript, student privacy and the upstream regression fixes.
- Direct pure contract/serialization tests: 20 passed, including invalid-tolerance round trips. Invalid local numeric text is preserved for validation instead of silently becoming zero.
- check:fast and all commit hooks passed. ui:review:pr reported no new blockers or suggestions on changed lines; the Impeccable mechanical scan reported no primary findings. The normal push hook runs the complete verify for the final commit without bypasses.
- Local Chrome/Playwright run with intercepted API responses passed QUERY, DML and DDL: complete required fields, save, reopen, preserve schema/data/reference, reject then recover, switch kind without deleting verification, and keep reference/verification out of the student preview. Four save requests included one deliberately rejected request. No JavaScript page exceptions remained. Auxiliary authentication-refresh/chat requests produced mock/network warnings; this run does not verify those integrations. Desktop and 390-pixel screenshots and request/key logs are under the temporary sql-authoring-pr1586-browser directory, not committed.
- No ng build, new dependency, backend execution, deployment or deployed end-to-end test was performed. Actual SQL execution/readiness and publication/student availability must still be checked against the running backend after deployment. No screen-reader or complete keyboard-only audit is claimed.
