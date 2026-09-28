import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericCard } from '@2026-p4-fe/ui';

import { StorefrontOffer } from '../../data-access/offer-detail.models';
import {
  describeItemType,
  describeOfferEffect,
  describePrice,
  describeStock,
} from '../../data-access/offer-effect.text';

/** One term and its definition in the offer data list. */
interface OfferDetailRow {
  readonly label: string;
  readonly value: string;
}

/**
 * Detail of a Marketplace offer with its effect explained in plain language (US-98 · Task #972).
 *
 * Presentational component: it knows nothing about routing or services, so it can be
 * reused by a future storefront or a modal. It owns the page heading (`<h1>`) and lists
 * the data in a definition list so screen readers read every term with its value.
 */
@Component({
  selector: 'app-offer-detail',
  standalone: true,
  imports: [GenericBadge, GenericCard],
  template: `
    <generic-card>
      <article class="offer-detail">
        <header class="header">
          <h1>{{ offer().name }}</h1>
          <generic-badge tone="cyan">{{ itemTypeLabel() }}</generic-badge>
        </header>

        @if (description(); as text) {
          <p class="description">{{ text }}</p>
        }

        <dl class="rows">
          @for (row of rows(); track row.label) {
            <dt>{{ row.label }}</dt>
            <dd>{{ row.value }}</dd>
          }
        </dl>
      </article>
    </generic-card>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .offer-detail {
        display: grid;
        gap: 1rem;
      }

      .header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
      }

      h1 {
        margin: 0;
        color: var(--text-primary);
        font-size: 1.5rem;
      }

      .description {
        margin: 0;
        color: var(--text-muted);
      }

      .rows {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 0.5rem 1.5rem;
        margin: 0;
      }

      dt {
        color: var(--text-muted);
      }

      dd {
        margin: 0;
        color: var(--text-primary);
      }

      @media (max-width: 30rem) {
        .rows {
          grid-template-columns: 1fr;
          gap: 0.125rem;
        }

        dd {
          margin-bottom: 0.5rem;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferDetailComponent {
  /** Offer to show. */
  readonly offer = input.required<StorefrontOffer>();

  protected readonly itemTypeLabel = computed(() => describeItemType(this.offer().itemType));

  /** Description without surrounding spaces, or undefined when there is nothing to show. */
  protected readonly description = computed(() => {
    const text = this.offer().description?.trim();
    return text === '' ? undefined : text;
  });

  protected readonly rows = computed<readonly OfferDetailRow[]>(() => {
    const offer = this.offer();
    const rows: OfferDetailRow[] = [
      { label: 'Precio', value: describePrice(offer.coinPrice) },
      { label: 'Disponibilidad', value: describeStock(offer) },
      ...describeOfferEffect(offer),
    ];
    // The backend summary complements the explained parameters, it never replaces them.
    const summary = offer.configuration.effectSummary?.trim();
    if (summary) {
      rows.push({ label: 'Resumen', value: summary });
    }
    return rows;
  });
}
