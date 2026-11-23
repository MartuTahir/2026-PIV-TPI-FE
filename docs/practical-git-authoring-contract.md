# Practical Git authoring: commit messages and eligibility errors

This page records the frontend consumer contract for saving a practical challenge template and for
the Git prerequisite refusals of creation and saving. It describes what this repository sends and
what it expects back; it does not define the backend implementation.

## Sending template files

`POST /api/practical-challenge/challenges/{challengeId}/template/sync` takes a JSON body:

```json
{
  "files": [{ "path": "src/main/java/ar/edu/utn/Main.java", "content": "..." }],
  "deleted_paths": ["old/path.java"],
  "expected_refs": [{ "ref": "refs/heads/main", "sha": "..." }],
  "operation_id": "optional continuation id",
  "commit_message": "Message written by the professor"
}
```

- `commit_message` is required and nonblank. The editor (`/challenges/practical/edit`) validates it
  before sending and never invents a default, trims the text or clips it. A missing or blank
  message sends no request. The explicit temporary setup exception is described under Screens.
- The message travels only in the JSON body. `?message=` is not part of the contract and never
  satisfies the requirement.
- The frontend keeps camelCase in TypeScript; the shared case-converter interceptor emits the
  snake_case wire keys above. No global interceptor change is involved.
- `expected_refs` keeps the compare-and-swap behaviour of the editor: a save is refused when the
  branch moved since the editor loaded it.
- The request captures one deep snapshot of files, deleted paths, refs and message. If the professor
  keeps editing while the save is in flight, the operation in progress does not change.

A save that starts an execution answers `202` with `validation_id` and `operation_id`. The existing
poll and continuation remain: the editor polls the validation, then resends the same snapshot plus
`operation_id`. The backend revalidates the Git identity on that continuation. A rejection keeps the
draft and the message in the editor.

## Editing only the statement

`PATCH /api/practical-challenge/challenges/{challengeId}` still takes only `{ "statement": "..." }`.
It does not require `commit_message` and does not become a template save. The backend may still
refuse it with a Git identity error when the challenge has a Git template.

## Git refusals

The UI branches on the stable contract `code`, never on the backend `detail` or `title`:

| Operation                       | Status | Code                                          | UI meaning                                                                                                   |
| ------------------------------- | ------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Save / create (Practical)       | 422    | `PRACTICAL_PROFESSOR_GIT_NOT_CONFIGURED`      | The professor has no usable Git account or author email. Explain how to link Git and keep the form or draft. |
| Create (Motor preflight)        | 503    | `PRACTICAL_AUTHORING_ELIGIBILITY_UNAVAILABLE` | The eligibility dependency could not be checked. Offer a recoverable retry.                                  |
| Save identity check (Practical) | 503    | `SERVICE_UNAVAILABLE`                         | The identity dependency failed. Use the existing generic unavailable/retry message.                          |
| Save with invalid body          | 400    | `VALIDATION_ERROR`                            | `errors[]` names `commit_message`; the UI should not reach this state because it validates first.            |

The dedicated Motor code and the generic Practical save `503` are different operations, not aliases.
The helper `challengeGitAuthoringErrorKey` maps only the two agreed Git codes; another `503` keeps the
existing unavailable behaviour. A blank message is rejected locally, so its `400` is defensive only.

The frontend never calls the internal service-to-service endpoint
`GET /api/practical-challenge/internal/professors/{professor_id}/git-authoring-eligibility`, never
obtains a service token, never queries Users to rebuild the author identity, and never parses or
recomputes repository names. The backend resolves the author and the persisted repository reference.

## Screens

- `/challenges/practical/edit/{id}` asks for the commit message with the user-designed anchored
  popover on the save action. No screen, modal or unrelated layout is added by this contract.
- Secondary file-save paths of that editor must open the same popover and preserve their callback
  intent; they must not synthesize a message.
- The setup screen keeps its temporary, user-authorized generic commit message
  (`Update challenge content`) for now. Replacing it with a professor-entered message is recorded as
  pending; see `/home/kron/TUP/code/prog_4/tpi/PENDIENTES.md` outside this repository.

## Backend status and limitations

The frontend was built against the accepted contract and explicit mocks; there was no deployed
integration or smoke test. The delivered backend contract now freezes Practical
`6b9e10c2a26c5dd1b8c176655bda28c8ec701059` and Motor
`d772865a5ef795eb91bdaa546e2912590a07995b`. Read-only source confirms the Motor creation refusal
exposes `422 PRACTICAL_PROFESSOR_GIT_NOT_CONFIGURED` and
`503 PRACTICAL_AUTHORING_ELIGIBILITY_UNAVAILABLE`, and the Practical documentation now describes the
body-only required/verbatim `commit_message`, the `202` snapshot binding and the unchanged `PATCH`
exemption, matching this consumer. Both backend PRs remain pending their gates and audit; no
deployed integration is claimed.

`mock-server/practical-authoring-api.md` documents the mock scenarios, including the required body
message, ignored query message, `202` continuation and message-free `PATCH`.
