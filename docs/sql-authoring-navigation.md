# SQL authoring navigation and loading

## Canonical flow

Creation sends language SQL and type SQL_QUERY to Practical Challenge. The HTTP
adapter converts owned request keys to snake_case. The creation page opens
/challenges/practical/setup/:challengeId once, preserving the existing allowlisted
course context (origin, courseCohortId, sectionId, safe returnUrl, and language).
Java and JavaScript project challenges continue to open edit.

An SQL challenge can also be bug hunting or code completion: the definition card asks for the
modality in SQL too, and those types open setup with the inline answer key editor on
`starter.sql` instead of SqlKeyEditorComponent. See
[inline-challenge-authoring.md](inline-challenge-authoring.md).

ChallengeContentPageComponent owns SQL authoring. It renders SqlKeyEditorComponent,
which edits the schema, visible/hidden datasets, reference solution, comparison rules,
optional verification query, and starter script. This is separate from the student's
SqlAttemptComponent. Legacy edit links send key-authored challenges to setup;
setup must never send an SQL challenge back to edit.

Previously, setup used isInlineType for its redirect while edit used
isKeyAuthoredType. SQL is excluded by the former and included by the latter.
The resulting route cycle recreated both pages, their resources, and the breadcrumb
titles. The breadcrumb change alone is not evidence of concurrent mounting.

## Requests and ownership

The page selects its ID once through ChallengeAuthoringService, which shares
httpResource queries. The initial authoring reads under
/api/practical-challenge/challenges/{id} are:

| Request             | Purpose                                                     |
| ------------------- | ----------------------------------------------------------- |
| GET (challenge URL) | Challenge detail                                            |
| GET /template/files | Authoring files, including the teacher's private answer key |
| GET /content/status | Content readiness, enabled after detail is available        |

Re-rendering does not reload these resources. Changing the ID replaces the resource
requests and cancels obsolete reads. The setup page owns its authoring service, so destroying it destroys the resources and cancels their requests.
Pending import commands are also unsubscribed on ID change, destination change, or
destruction. HTTP failures leave loading and offer the existing explicit retry.
A missing challenge (404) still allows the established Motor hand-off form.

SQL challenges are provisioned with a template repository like every other type, so
a read right after creation can answer a transient `challenge-provisioning` 409.
SQL therefore shares the bounded provisioning poller of project challenges: that
409 is shown as the "preparing" state (not as a load failure) and the resources
reload when the status reaches READY. Other read failures (for example a 500) still
surface the explicit retry.

The poller backs off from 1 to 3 seconds, stops scheduling at READY/FAILED and page
destruction, and ignores stale responses. While the repository is PROVISIONING the
SQL editor is not shown, because saving the answer key needs the repository. No
Java/JavaScript runner or language default is changed.

## Current backend boundary

Read against Practical Challenge develop 7c6fd237:

- SQL has no Node/Java toolchain and is resolved as SQL_QUERY / SQL.
- Authoring still uses the shared template repository APIs. The current creation
  service resolves Git configuration and queues repository provisioning for SQL too.
  Removing this backend storage dependency is a separate architecture change.
- POST /template/sync saves the teacher's draft with the existing observed refs
  and operation identifier. tests/answer-key.yml is private; starter.sql is optional.
  The editor writes the answer key as JSON, which is valid YAML.
- schema_version, type, kind, scoring_mode, schema, datasets, reference,
  optional verify_query, and compare match the existing answer-key parser.
- Content readiness validates the key and runs the reference via SqlKeyReadiness.
  There is no separate teacher SQL preview endpoint in this contract.
- Student SQL execution uses its SQL attempt endpoints; it does not mount the
  teacher editor or the Desktop project flow.

The frontend cannot make an unavailable repository save succeed. While the
repository is being created it waits through the bounded poller; when provisioning
FAILED it reports the refusal and offers an explicit retry.

## Validation

Regression tests cover direct creation navigation, stable SQL rendering with real
Angular HTTP resources, one initial read per authoring endpoint, a transient
provisioning 409 shown as "preparing" with a reload on READY, visible read failures,
and cancellation on ID change/destruction. Existing SQL
save and Java/JavaScript authoring/provisioning suites are retained.

The normal global TypeScript/test compilation on the inspected develop also has
unrelated errors in courses/roadmap, including a missing roadmap stylesheet.
Focused tests can use a temporary tsconfig outside the repository that extends
tsconfig.spec.json and includes only the relevant specs. Do not disable strict
checks or repair unrelated modules to hide those baseline failures.

The focused regression run passed 329 tests across eight suites. The controlled
HTTP test observes one detail request, one files request and one readiness request,
then no further requests over 20 additional render cycles. This is a TestBed
measurement, not a capture from the deployed environment. The initial broad
authoring run also exposed an existing execution-tab fixture mismatch
(AutoGradingStore.retiredIds missing in its mock); that unrelated suite is not
included in the final focused green result. Global verification is not green.
