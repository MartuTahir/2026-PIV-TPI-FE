import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { OrderStatusEvent, isFinalOrderStatus } from '../../data-access/order-status.models';

/** Student-facing description of an order status, ready to render. */
export interface OrderStatusView {
  /** Kit tone shared by the badge and the callout. */
  readonly tone: 'cyan' | 'green' | 'red';
  /** Short badge text. */
  readonly label: string;
  /** Callout title. */
  readonly title: string;
  /** Plain-language explanation of what happened with the purchase. */
  readonly detail: string;
  /** True while the order is still being processed. */
  readonly busy: boolean;
}

/** Market only debits coins on confirmation, so no failed order was ever charged. */
const GENERIC_FAILURE_DETAIL = 'No pudimos completar la compra. No se te cobró nada.';

const PROCESSING_VIEW: OrderStatusView = {
  tone: 'cyan',
  label: 'En proceso',
  title: 'Compra en proceso',
  detail: 'Tu compra está en proceso…',
  busy: true,
};

const CONFIRMED_VIEW: OrderStatusView = {
  tone: 'green',
  label: 'Confirmada',
  title: '¡Compra confirmada!',
  detail: 'El ítem ya está en tu inventario.',
  busy: false,
};

/** Rejected, cancelled and expired orders all end without the purchase being completed. */
const FAILED_VIEW: OrderStatusView = {
  tone: 'red',
  label: 'Rechazada',
  title: 'La compra fue rechazada',
  detail: GENERIC_FAILURE_DETAIL,
  busy: false,
};

const FAILURE_DETAILS: Record<string, string> = {
  INSUFFICIENT_FUNDS: 'No te alcanzan las monedas. No se te cobró nada.',
  ITEM_PROVISION_FAILED_FUNDS_RELEASED: 'No se pudo entregar el ítem. Te devolvimos las monedas.',
};

function failureDetail(reason: string | undefined): string {
  return reason !== undefined && Object.hasOwn(FAILURE_DETAILS, reason)
    ? FAILURE_DETAILS[reason]
    : GENERIC_FAILURE_DETAIL;
}

/**
 * Translates an order status event into student-facing texts.
 *
 * The texts are written for students: the backend `message` and the raw `reason`
 * code are never shown, and unknown reasons fall back to a generic explanation.
 * They live here because this component is their only consumer; if another screen
 * needs them, extract them to a `*.text.ts` file like `data-access/offer-effect.text.ts`.
 */
export function describeOrderStatus(event: OrderStatusEvent): OrderStatusView {
  if (event.status === 'SETTLED_UNCREDITED') {
    return {
      tone: 'red',
      label: 'Entrega pendiente',
      title: 'Compra cobrada, entrega pendiente',
      detail: 'Contactá al docente con el número de tu compra. No vuelvas a comprar el mismo ítem.',
      busy: false,
    };
  }
  if (event.status === 'CONFIRMED') {
    return CONFIRMED_VIEW;
  }
  if (!isFinalOrderStatus(event.status)) {
    return PROCESSING_VIEW;
  }
  const label =
    event.status === 'CANCELLED'
      ? 'Cancelada'
      : event.status === 'EXPIRED'
        ? 'Vencida'
        : 'Rechazada';
  return {
    ...FAILED_VIEW,
    label,
    title:
      event.status === 'CANCELLED'
        ? 'Compra cancelada'
        : event.status === 'EXPIRED'
          ? 'Compra vencida'
          : FAILED_VIEW.title,
    detail: failureDetail(event.reason),
  };
}

/**
 * Shows the status of a Marketplace order in plain language (US-138).
 *
 * The polite live region is always rendered, even without an event, so screen
 * readers announce every status change. The badge and the spinner are hidden from
 * assistive technology: the callout title already states the status, and the
 * spinner's own `role="status"` would duplicate the announcement.
 *
 * Presentational component: the container feeds it the latest order status event.
 */
@Component({
  selector: 'app-order-status',
  standalone: true,
  imports: [GenericBadge, GenericCallout, GenericSpinner],
  template: `
    <div class="order-status" aria-live="polite" aria-atomic="true">
      @if (view(); as v) {
        <!-- Visual only: the callout title already announces the status, and the spinner's
             own role="status" would duplicate the announcement. -->
        <div class="order-status__header" aria-hidden="true">
          <!-- Outline keeps the badge secondary: the tinted callout below carries the emphasis. -->
          <generic-badge [tone]="v.tone" appearance="outline" size="sm">
            {{ v.label }}
          </generic-badge>
          @if (v.busy) {
            <generic-spinner size="sm" />
          }
        </div>
        <generic-callout [tone]="v.tone" [title]="v.title">
          <p>{{ v.detail }}</p>
        </generic-callout>
      }
    </div>
  `,
  styles: `
    .order-status {
      display: grid;
      gap: 0.5rem;
    }

    .order-status__header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    p {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderStatusComponent {
  /** Latest order status event, or null while there is no order to show. */
  readonly event = input<OrderStatusEvent | null>(null);

  readonly view = computed(() => {
    const event = this.event();
    return event ? describeOrderStatus(event) : null;
  });
}
