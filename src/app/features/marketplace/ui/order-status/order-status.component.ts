import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCallout, GenericSpinner, GenericStatusIcon } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';

import { OrderStatusEvent } from '../../data-access/order-status.models';
import { translateOrderStatus } from '../../data-access/order-status.text';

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
  imports: [GenericBadge, GenericCallout, GenericSpinner, GenericStatusIcon],
  template: `
    <div class="order-status" aria-live="polite" aria-atomic="true">
      @if (view(); as v) {
        <!-- Visual only: the spinner and the callout carry their own live roles, which would
             duplicate the announcement of this region. -->
        @if (compact()) {
          <div class="compact-status" aria-hidden="true">
            <span [class]="'compact-label tone-' + v.calloutTone">
              <generic-status-icon [tone]="v.calloutTone" [size]="20" />
              {{ v.label }}
            </span>
            <!-- A confirmed purchase needs no explanation: only the ones that did not go through. -->
            @if (v.calloutTone !== 'success') {
              <p [title]="v.detail">{{ v.detail }}</p>
            }
          </div>
        } @else if (inline()) {
          <!-- One line beside a heading: the badge, the spinner while busy and why, cut to fit. -->
          <div class="inline-status" aria-hidden="true">
            <generic-badge [tone]="v.badgeTone" appearance="outline" size="sm">
              {{ v.label }}
            </generic-badge>
            @if (v.busy) {
              <generic-spinner size="sm" />
            }
            <p [title]="v.detail">{{ v.detail }}</p>
          </div>
        } @else {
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
        }
        <p class="visually-hidden">{{ v.title }}. {{ v.detail }}</p>
      }
    </div>
  `,
  styleUrl: './order-status.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderStatusComponent {
  private readonly i18n = inject(I18nPort);

  /** Latest order status event, or null while there is no order to show. */
  readonly event = input<OrderStatusEvent | null>(null);
  /** Compact purchase-history row, with the same accessible status announcement. */
  readonly compact = input(false);
  /** Single line with no callout, for a heading row that must not grow (the showcase). */
  readonly inline = input(false);

  readonly view = computed(() => {
    const event = this.event();
    if (!event) return null;
    this.i18n.lang();
    return translateOrderStatus(this.i18n, event, this.compact());
  });
}
