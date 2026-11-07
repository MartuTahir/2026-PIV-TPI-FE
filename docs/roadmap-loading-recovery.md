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
