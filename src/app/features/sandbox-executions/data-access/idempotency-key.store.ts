/**
 * Builds a fresh `Idempotency-Key` (the Sandbox accepts up to 100 characters).
 * `randomUUID` needs a secure context, so a page served over plain HTTP falls back to random bytes.
 * @returns a key that is, for practical purposes, never repeated
 */
export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Keeps one `Idempotency-Key` per regrade action. The key is created the first time an execution is
 * regraded and reused on every retry of that same action, so a retry after a lost answer is a replay
 * for the Sandbox and not a second run. It is released when the action ends, so the next regrade of
 * the same execution is a new action with a new key.
 */
export class IdempotencyKeyStore {
  private readonly keys = new Map<string, string>();

  constructor(private readonly generate: () => string = newIdempotencyKey) {}

  /**
   * The key of the action in progress on an execution.
   * @param executionId execution being regraded
   * @returns the key to send in the `Idempotency-Key` header
   */
  keyFor(executionId: string): string {
    let key = this.keys.get(executionId);
    if (key === undefined) {
      key = this.generate();
      this.keys.set(executionId, key);
    }
    return key;
  }

  /**
   * Ends the action on an execution, so the next one starts with a new key.
   * @param executionId execution whose action ended
   */
  release(executionId: string): void {
    this.keys.delete(executionId);
  }
}
