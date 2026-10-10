# Teacher My Quiz migration

Visual reference: `#screen-cuestionario-nuevo-profesor`, `#quiz-bank-dialog`,
`js/teacher-quiz.js`, and the untracked local `Panel de Cuestionario Neón
Retro.png` in the `feature/desafios-docente` mock branch.

Ownership was coordinated in frontend issue #270 with the historical G04 owners.
The UI-kit edit/trash icon gap is tracked in UI-kit issue #51.

## Real route and data

The existing route remains `/challenges/theoretical/authoring/:challengeId`.
No routes, backend contracts, DTOs, services, or endpoint paths were changed.

The page continues to use:

- the route's real Motor `challengeId`;
- `GET /api/theoretical-challenge/items` for the paginated, searchable bank;
- `GET /api/theoretical-challenge/items/{itemId}` for an on-demand preview;
- `POST /api/theoretical-challenge/items` for each inline question when the
  questionnaire is saved;
- `POST /api/theoretical-challenge/contents` through the existing
  `ContentCatalogService.compose()` mutation;
- the existing question editor routes for creating and editing bank questions.

No mock bank, mock question, `localStorage`, synthetic backend/domain identifier,
or fallback challenge is included. Ephemeral UI keys exist only in component memory.

## Differences and contract dependencies

| Mock behavior                             | Angular behavior / dependency                                                                                                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editable quiz title                       | Omitted. `ComposeContentRequest`, `ContentSummary`, and `ComposedContent` have no title field.                                                                              |
| Cohort selector                           | Omitted as requested; it is not part of the theoretical-content contract.                                                                                                   |
| Save local draft                          | The existing API composes a content on save; the action is labeled **Guardar cuestionario**, not draft. A server draft lifecycle needs an approved backend contract.        |
| Resume/discard an in-progress quiz        | Omitted. There is no draft identifier, load endpoint, or discard mutation.                                                                                                  |
| Pending question stored in the local quiz | Preserved in component memory. On save, each complete inline question is created through the real bank API before the content is composed. No persistent draft is invented. |
| Mock bank and local duplicate set         | Real server bank; already selected item versions remain visible with an **Agregada** state and disabled action.                                                             |
| Inline mock preview                       | The page loads the real item detail only when its preview is opened.                                                                                                        |
| Three mock question types                 | The UI renders every type already supported by the real bank and shared preview.                                                                                            |

## Presentation

The screen follows the mock's information, question-list, score, and bank-modal
hierarchy while composing only UI-kit controls and tokens. Empty-state actions
replace the header actions until the first question is selected, so there is
never a duplicated action pair. Question rows keep a fixed score column,
keyboard-operable ordering, edit/remove actions, and a read-only disclosure.

The bank stays a `GenericModal` in this page and uses the CDK focus trap. Search,
filters, loading, empty, error, pagination, preview, and duplicate states all use
real data. Inline questions reuse `TheoryItemFormComponent` for their existing
validation and request construction; scoring remains owned by this composition
page and the existing content contract.

Because no server draft contract exists, navigation to the separate Create/Edit
editor cannot preserve the current composition. When the questionnaire contains
questions, a confirmation dialog explicitly warns before the page's Back, Create,
or Edit actions navigate away. The same dialog covers every other way out of the
route (sidebar, navbar, browser Back) through `unsavedCompositionGuard`, a
`canDeactivate` guard that asks the page and resumes the navigation once it is
confirmed. The header back action uses Angular Router navigation instead of a
native `href`.

A save in flight is cancelled when the route is reused for another challenge or
the page is left, and a finished save only navigates to the quiz list while the
page still shows the composition it saved.
