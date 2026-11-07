# Roadmap loading and navigation recovery

## Challenge pool retries

Practical and theoretical catalogs expose their own loading, error, empty or ready state. A reload hides the old choices and prioritizes loading over any error retained from the preceding request. Once the request settles, the new result determines the state. The retry does not turn an empty catalog into an error, and choices from one modality never appear in the other.

The store continues to use the existing HTTP resources, permission checks, course identity and request cancellation. Changing this presentation order does not introduce a manual subscription or change the backend contract.

## Return position storage

The return pose is optional navigation state. Blocking browser storage must not prevent the student from leaving a world or returning to it. Both acquiring sessionStorage and calling its methods belong inside the error boundary: browsers may throw SecurityError while evaluating the getter itself.

With storage available, consuming a pose still removes it once and validates finite coordinates and rotation. With storage unavailable, saving is best effort and consuming returns null; the caller uses its normal initial position. An explicitly supplied Storage remains usable without touching the browser getter. No student identity, balance, life count or credential is stored by this helper.

## Asynchronous archipelago initialization

Window resize events during initialization are deferred because the engine is not yet ready. After init resolves, the page reads the current canvas dimensions and resizes the renderer before applying selection and the latest progress. It does not reuse dimensions captured at the start of loading. Later resize events keep the existing behavior.

If the page was destroyed while initialization was pending, its existing teardown guard runs before the resize and no operation is sent to the destroyed engine. This lifecycle correction does not change shader compilation, WebGL feature detection, camera controls or route contracts.

## Primary roadmap action

An OWN roadmap cannot become the course primary roadmap. Hiding its action in both list and card views is complemented by a guard in makePrimary, so a stale/programmatic invocation also sends no write. Existing protections for pending saves, read-only courses and an already-primary roadmap remain in place. Server-side authorization is still authoritative.

## Regression coverage

- ChallengePoolStore: error to loading to success for each modality, with the other modality refreshed independently.
- return-position: denied browser getter on save and consume, plus injected storage retaining one-shot semantics while browser access is denied.
- WorldsPageComponent: multiple size changes while initialization is pending, synchronization to the latest size, later resize events and no resize after teardown.
- CourseRoadmapsPageComponent: visible OWN actions remain absent in list/cards; direct primary invocation produces no HTTP write. The previously duplicated UI assertion is replaced by this different scenario.

These tests cover behavior without a real GPU or a shared-service outage. They do not certify a production build, deployed flags or browser accessibility.

## Checking recovery in a browser

| Flow                   | Setup                                                                                                                                                                             | Expected result                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Challenge selection    | Block the catalog request in DevTools, open the existing challenge selector, then unblock the request and choose **Reintentar**. Repeat for practical and theoretical challenges. | The error gives way to loading. The settled result shows the choices for that modality or its empty state.                          |
| Map sizing             | With the map still initializing, resize the window and maximize it before loading ends.                                                                                           | The canvas fits the final size when the map appears. Resizing again continues to update the canvas.                                 |
| Return from an attempt | In a browser profile that denies site storage, open an attempt from a world and return to it.                                                                                     | The world opens at its initial position when it cannot restore a pose.                                                              |
| Primary roadmap        | In course roadmap management, inspect an OWN roadmap in both views.                                                                                                               | Neither view offers the make-primary action. The component spec separately checks that invoking the action directly sends no write. |

A return pose belongs to a single course and section in the current browser session. Consuming that pose leaves other courses and sections untouched. If storage allows reading but rejects removal, the helper falls back to the initial position to preserve one-shot restoration.

## Interpreting the results

- Keep the catalog request blocked during a retry to reproduce a second failure. The error should reappear after the request settles. The other modality can finish loading independently.
- With storage enabled, return to the same course and section to check that the saved pose is used once. Open another section first to check that it uses its own pose and leaves the original one available.
- Resize once more after the map appears to distinguish the startup correction from ordinary window resizing. If the map is left during loading, the component test verifies that the destroyed renderer receives no resize.
- The OWN guard and server authorization cover different entry points. The component test verifies that Roadmap suppresses the write. The backend still decides whether a request received from a client is allowed.
