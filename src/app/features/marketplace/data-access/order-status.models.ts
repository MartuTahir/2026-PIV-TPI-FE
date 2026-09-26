/**
 * Order statuses streamed by Market over SSE.
 * Contract: CONTRATOS-COMUNICACION-SPRINT1.md §1.2 and
 * Comunicacion/Grupo-08-Banco/flujo-comunicacion-banco.md (docs repo).
 */
export type OrderStatus = 'PROCESSING' | 'CONFIRMED' | 'FAILED';

/**
 * Message pushed by `GET /api/v1/market/orders/stream/{orderId}`.
 * Examples from the contract:
 * `{ step: 2, status: 'PROCESSING', message: 'FUNDS_HELD_SUCCESSFULLY' }`
 * `{ step: 2, status: 'FAILED', reason: 'INSUFFICIENT_FUNDS' }`
 * `{ step: 4, status: 'CONFIRMED', message: 'PURCHASE_COMPLETED_SUCCESSFULLY', inventoryItemId: 'inv-8812' }`
 */
export interface OrderStatusEvent {
  readonly step: number;
  readonly status: OrderStatus;
  readonly message?: string;
  readonly reason?: string;
  readonly inventoryItemId?: string;
}

const ORDER_STATUSES: readonly OrderStatus[] = ['PROCESSING', 'CONFIRMED', 'FAILED'];

/** Type guard for untrusted SSE payloads. */
export function isOrderStatusEvent(value: unknown): value is OrderStatusEvent {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['step'] === 'number' &&
    ORDER_STATUSES.includes(candidate['status'] as OrderStatus)
  );
}

/** An order stops being "in progress" once it leaves PROCESSING (confirmed or failed). */
export function isFinalOrderStatus(status: OrderStatus): boolean {
  return status !== 'PROCESSING';
}
