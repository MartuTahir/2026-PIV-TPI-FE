/**
 * Failure contract of the student inventory gateway (HU-40, T-40.3).
 *
 * Lives outside `inventory-http.adapter.ts` on purpose: the page consumes the port, so
 * both the HTTP adapter and the in-memory adapter can raise the same error without the
 * container ever importing an HTTP implementation.
 */

/**
 * What the inventory screen can say about a failure.
 *
 * - `not-enrolled`: the student is not on the course roster, so retrying cannot help.
 * - `unavailable`: Accounting or the gateway is down and there is no previous reading yet.
 * - `unknown`: anything else, including transport failures (`status` 0).
 */
export type InventoryErrorKind = 'not-enrolled' | 'unavailable' | 'unknown';

/** Thrown by any `InventoryDataPort` implementation when the inventory cannot be read. */
export class InventoryApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly kind: InventoryErrorKind,
  ) {
    super(message);
    this.name = 'InventoryApiError';
  }
}

/**
 * Maps an HTTP status to the kind the UI branches on.
 *
 * The backend builds its ProblemDetail with `ProblemDetail.forStatus(...)`, which leaves
 * `type` at `about:blank`; only the message resolver would have produced `error.<code>`.
 * So the `type` URI carries no code and must not be parsed for one: the status is the only
 * stable signal the FE can rely on.
 */
export function inventoryErrorKindFor(status: number): InventoryErrorKind {
  if (status === 403) return 'not-enrolled';
  if (status === 503) return 'unavailable';
  return 'unknown';
}
