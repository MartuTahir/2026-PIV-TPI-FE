import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericCallout,
  GenericSpinner,
  GenericStatusTone,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';

import { OrderStatusEvent, isFinalOrderStatus } from '../../data-access/order-status.models';

/** Student-facing description of an order status, ready to render. */
export interface OrderStatusView {
  /** Kit tone of the status badge. */
  readonly badgeTone: Extract<Tone, 'primary' | 'success' | 'danger'>;
  /** Kit tone of the callout. */
  readonly calloutTone: Extract<GenericStatusTone, 'info' | 'success' | 'danger'>;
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
  badgeTone: 'primary',
  calloutTone: 'info',
  label: 'En proceso',
  title: 'Compra en proceso',
  detail: 'Tu compra está en proceso…',
  busy: true,
};

const CONFIRMED_VIEW: OrderStatusView = {
  badgeTone: 'success',
  calloutTone: 'success',
  label: 'Confirmada',
  title: '¡Compra confirmada!',
  detail: 'El ítem ya está en tu inventario.',
  busy: false,
};

/** Rejected, cancelled and expired orders all end without the purchase being completed. */
const REJECTED_VIEW: OrderStatusView = {
  badgeTone: 'danger',
  calloutTone: 'danger',
  label: 'Rechazada',
  title: 'La compra fue rechazada',
  detail: GENERIC_FAILURE_DETAIL,
  busy: false,
};

const EXPIRED_VIEW: OrderStatusView = {
  badgeTone: 'danger',
  calloutTone: 'danger',
  label: 'Expirada',
  title: 'La reserva expiró',
  detail: 'La reserva de monedas expiró. No se te cobró nada, intentá de nuevo.',
  busy: false,
};

const CANCELLED_BY_STUDENT_VIEW: OrderStatusView = {
  badgeTone: 'danger',
  calloutTone: 'danger',
  label: 'Cancelada',
  title: 'La compra fue cancelada',
  detail: 'Cancelaste la compra. Las monedas reservadas vuelven a tu saldo.',
  busy: false,
};

const CANCELLED_HOLD_NOT_SETTLED_VIEW: OrderStatusView = {
  badgeTone: 'danger',
  calloutTone: 'danger',
  label: 'Cancelada',
  title: 'La compra fue cancelada',
  detail: 'La compra no se completó y no se descontaron monedas.',
  busy: false,
};

const CANCELLED_PROVISION_FAILED_VIEW: OrderStatusView = {
  badgeTone: 'danger',
  calloutTone: 'danger',
  label: 'Cancelada',
  title: 'La compra fue cancelada',
  detail: 'No se pudo entregar el ítem. Te devolvimos las monedas.',
  busy: false,
};

const CANCELLED_GENERIC_VIEW: OrderStatusView = {
  badgeTone: 'danger',
  calloutTone: 'danger',
  label: 'Cancelada',
  title: 'La compra fue cancelada',
  detail: 'La compra no se pudo completar. Podés intentar de nuevo.',
  busy: false,
};

/** Coins were debited but the item was not credited, so the "nothing charged" copy would be false. */
const SETTLED_UNCREDITED_VIEW: OrderStatusView = {
  badgeTone: 'danger',
  calloutTone: 'danger',
  label: 'Cobrada sin ítem',
  title: 'No pudimos entregarte el ítem',
  detail:
    'Se descontaron las monedas pero el ítem no se pudo acreditar. Contactá a un docente. No vuelvas a comprar el mismo ítem.',
  busy: false,
};

const STATUS_TEXT_KEYS: Record<string, string> = {
  'En proceso': 'marketplace.orderStatus.processingLabel',
  'Compra en proceso': 'marketplace.orderStatus.processingTitle',
  'Tu compra está en proceso…': 'marketplace.orderStatus.processingDetail',
  Confirmada: 'marketplace.orderStatus.confirmedLabel',
  '¡Compra confirmada!': 'marketplace.orderStatus.confirmedTitle',
  'El ítem ya está en tu inventario.': 'marketplace.orderStatus.confirmedDetail',
  Rechazada: 'marketplace.orderStatus.rejectedLabel',
  'La compra fue rechazada': 'marketplace.orderStatus.rejectedTitle',
  'No pudimos completar la compra. No se te cobró nada.': 'marketplace.orderStatus.genericFailure',
  Expirada: 'marketplace.orderStatus.expiredLabel',
  'La reserva expiró': 'marketplace.orderStatus.expiredTitle',
  'La reserva de monedas expiró. No se te cobró nada, intentá de nuevo.':
    'marketplace.orderStatus.expiredDetail',
  Cancelada: 'marketplace.orderStatus.cancelledLabel',
  'La compra fue cancelada': 'marketplace.orderStatus.cancelledTitle',
  'Cancelaste la compra. Las monedas reservadas vuelven a tu saldo.':
    'marketplace.orderStatus.cancelledByStudentDetail',
  'La compra no se completó y no se descontaron monedas.': 'marketplace.orderStatus.notCharged',
  'No se pudo entregar el ítem. Te devolvimos las monedas.': 'marketplace.orderStatus.refunded',
  'La compra no se pudo completar. Podés intentar de nuevo.':
    'marketplace.orderStatus.cancelledDetail',
  'Cobrada sin ítem': 'marketplace.orderStatus.uncreditedLabel',
  'No pudimos entregarte el ítem': 'marketplace.orderStatus.uncreditedTitle',
  'Se descontaron las monedas pero el ítem no se pudo acreditar. Contactá a un docente. No vuelvas a comprar el mismo ítem.':
    'marketplace.orderStatus.uncreditedDetail',
  'No te alcanzan las monedas. No se te cobró nada.': 'marketplace.orderStatus.insufficient',
};

const FAILURE_DETAILS: Record<string, string> = {
  INSUFFICIENT_FUNDS: 'No te alcanzan las monedas. No se te cobró nada.',
  ITEM_PROVISION_FAILED: 'No se pudo entregar el ítem. Te devolvimos las monedas.',
  ITEM_PROVISION_FAILED_FUNDS_RELEASED: 'No se pudo entregar el ítem. Te devolvimos las monedas.',
  HOLD_NOT_SETTLED: 'La compra no se completó y no se descontaron monedas.',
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
  if (event.status === 'CONFIRMED') {
    return CONFIRMED_VIEW;
  }
  if (event.status === 'SETTLED_UNCREDITED') {
    return SETTLED_UNCREDITED_VIEW;
  }
  if (!isFinalOrderStatus(event.status)) {
    return PROCESSING_VIEW;
  }
  if (event.status === 'EXPIRED') {
    return EXPIRED_VIEW;
  }
  if (event.status === 'CANCELLED') {
    if (event.reason === 'CANCELLED_BY_STUDENT') {
      return CANCELLED_BY_STUDENT_VIEW;
    }

    const isHoldNotSettled =
      event.reason === 'HOLD_NOT_SETTLED' ||
      (event.message != null &&
        (event.message.includes('no se descontaron monedas') ||
          event.message.includes('HOLD_NOT_SETTLED')));
    if (isHoldNotSettled) {
      return CANCELLED_HOLD_NOT_SETTLED_VIEW;
    }

    const isProvisionFailed =
      event.reason === 'ITEM_PROVISION_FAILED' ||
      event.reason === 'ITEM_PROVISION_FAILED_FUNDS_RELEASED' ||
      (event.message != null &&
        (event.message.includes('devolvieron las monedas') ||
          event.message.includes('ITEM_PROVISION_FAILED')));
    if (isProvisionFailed) {
      return CANCELLED_PROVISION_FAILED_VIEW;
    }

    return CANCELLED_GENERIC_VIEW;
  }
  return { ...REJECTED_VIEW, detail: failureDetail(event.reason) };
}

/**
 * Shows the status of a Marketplace order in plain language (US-138).
 *
 * The polite live region is always rendered, even without an event, so screen
 * readers announce every status change. It is the only region exposed to assistive
 * technology: the badge, the spinner and the callout are visual only, because the
 * spinner and the callout carry their own `role="status"`/`role="alert"`, which would
 * duplicate the announcement. A visually hidden paragraph states the title and detail.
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
        <!-- Visual only: the spinner and the callout carry their own live roles, which would
             duplicate the announcement of this region. -->
        <div class="order-status-visual" aria-hidden="true">
          <div class="order-status-header">
            <!-- Outline keeps the badge secondary: the tinted callout below carries the emphasis. -->
            <generic-badge [tone]="v.badgeTone" appearance="outline" size="sm">
              {{ v.label }}
            </generic-badge>
            @if (v.busy) {
              <generic-spinner size="sm" />
            }
          </div>
          <generic-callout [tone]="v.calloutTone" [title]="v.title">
            <p>{{ v.detail }}</p>
          </generic-callout>
        </div>
        <p class="visually-hidden">{{ v.title }}. {{ v.detail }}</p>
      }
    </div>
  `,
  styleUrl: './order-status.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderStatusComponent {
  private readonly i18n = inject(I18nPort);
  private readonly translatedTexts = Object.fromEntries(
    Object.entries(STATUS_TEXT_KEYS).map(([text, key]) => [text, this.i18n.translate(key)]),
  );

  /** Latest order status event, or null while there is no order to show. */
  readonly event = input<OrderStatusEvent | null>(null);

  readonly view = computed(() => {
    const event = this.event();
    if (!event) return null;
    this.i18n.lang();
    const view = describeOrderStatus(event);
    return {
      ...view,
      label: this.translatedTexts[view.label]?.() ?? view.label,
      title: this.translatedTexts[view.title]?.() ?? view.title,
      detail: this.translatedTexts[view.detail]?.() ?? view.detail,
    };
  });
}
