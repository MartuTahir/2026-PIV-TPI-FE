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

/** Title and body of each failure kind, shared by every screen that reads the inventory. */
export const INVENTORY_ERROR_COPY: Record<InventoryErrorKind, InventoryErrorCopy> = {
  'not-enrolled': {
    title: 'No estás inscripto en este curso',
    body: 'Por eso no hay inventario para mostrar. Si creés que es un error, avisale al profesor del curso.',
    retryable: false,
  },
  unavailable: {
    title: 'Inventario no disponible',
    body: 'El servicio de inventario no está respondiendo en este momento. Probá de nuevo en unos minutos.',
    retryable: true,
  },
  unknown: {
    title: 'No se pudo cargar el inventario',
    body: 'Volvé a intentar. Si el problema sigue, recargá la página.',
    retryable: true,
  },
};

/** Copy for whatever the port threw, treating a non-inventory error as unknown. */
export function inventoryErrorCopyOf(error: unknown): InventoryErrorCopy {
  return INVENTORY_ERROR_COPY[error instanceof InventoryApiError ? error.kind : 'unknown'];
}
