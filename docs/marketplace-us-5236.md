# Marketplace purchase journey (US-5236)

## Scope

The student storefront shows active, non-expired course publications, including sold-out offers with their stock state. The backend remains authoritative for publication expiry, stock, enrollment and prices.

A purchase uses one idempotency key per course/offer intent. Double clicks are blocked synchronously. Network failures, timeouts and server errors retain the key; a definitive rejection or accepted order releases it. Changing courses cannot apply a late response to the new course.

## Progress and recovery

Acceptance is not confirmation. The course storefront listens to the named `order-status` SSE event while reading the student's own order detail through an Angular HTTP resource. The GET fallback refreshes every three seconds, at most sixty times, because the current backend stream may close after its first snapshot.

Terminal outcomes release the purchase lock and refresh the catalog without reloading the browser. A monitoring timeout leaves the purchase blocked and offers **Consultar estado**; this retries only status lookup, never another POST. A charged but uncredited settlement is explicitly shown as delivery pending, not as a successful delivery.

## Own purchase history

`/marketplace/course/:courseId/orders` shows ten purchases per page, newest first as ordered by the backend. UI pages start at one; Spring wire pages start at zero. Responses are raw `{content, page}` objects, not platform response envelopes. Identity and ownership are enforced by the gateway and Market; no user-id or role headers are fabricated in the browser.

## Errors and accessibility

Purchase failures keep the confirmation dialog and selected offer open. Friendly messages remain, with the server's RFC 9457 detail and validated field errors displayed as escaped Angular text. Course closure and enrollment notices preserve their existing behavior. Terminal statuses use the existing atomic polite live region and institutional UI components. History pagination is keyboard accessible and disabled while loading.

## Verification

Run `npm run verify` using a Node runtime accepted by the installed Angular CLI. Do not run a local production build. Focused regression specs cover expiry boundaries, idempotency intent isolation, one-shot SSE fallback, bounded monitoring, terminal unlock, raw history pagination and malformed field errors.
