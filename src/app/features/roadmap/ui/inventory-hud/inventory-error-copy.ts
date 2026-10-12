import {
  InventoryApiError,
  type InventoryErrorKind,
} from '../../data-access/inventory/inventory-error';

export interface InventoryErrorCopy {
  readonly title: string;
  readonly body: string;
  /** A retry only makes sense when the failure can pass; enrolment cannot. */
  readonly retryable: boolean;
}

/** Dictionary keys of the title and body of each failure kind, shared by every screen that reads the inventory. */
export const INVENTORY_ERROR_COPY: Record<InventoryErrorKind, InventoryErrorCopy> = {
  'not-enrolled': {
    title: 'inventoryRm.error.notEnrolledTitle',
    body: 'inventoryRm.error.notEnrolledBody',
    retryable: false,
  },
  unavailable: {
    title: 'inventoryRm.error.unavailableTitle',
    body: 'inventoryRm.error.unavailableBody',
    retryable: true,
  },
  unknown: {
    title: 'inventoryRm.error.unknownTitle',
    body: 'inventoryRm.error.unknownBody',
    retryable: true,
  },
};

/** Copy for whatever the port threw, treating a non-inventory error as unknown. */
export function inventoryErrorCopyOf(error: unknown): InventoryErrorCopy {
  return INVENTORY_ERROR_COPY[error instanceof InventoryApiError ? error.kind : 'unknown'];
}
