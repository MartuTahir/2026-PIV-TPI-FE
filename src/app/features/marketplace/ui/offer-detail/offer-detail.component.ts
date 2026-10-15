import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCard, GenericItemIcon, ItemKind, Tone } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { StorefrontOffer, formatPublicationExpiry } from '../../data-access/offer-detail.models';
import {
  describeItemType,
  describeOfferEffect,
  describePrice,
  describeStock,
} from '../../data-access/offer-effect.text';
import { TYPE_KINDS, TYPE_TONES, clamp } from '../catalog-offer/catalog-offer-view';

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
  imports: [GenericBadge, GenericCard, GenericItemIcon],
  template: `
    <generic-card>
      <article class="offer-detail">
        <header class="header">
          <generic-item-icon [kind]="itemKind()" [tier]="itemTier()" [size]="44" />
          <div class="header-titles">
            <h1>{{ offer().name }}</h1>
            <generic-badge [tone]="itemTone()">{{ badgeText() }}</generic-badge>
          </div>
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
        gap: 1rem;
      }

      .header-titles {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
      }

      h1 {
        margin: 0;
        color: var(--text-primary);
        font-size: 1.5rem;
        overflow-wrap: anywhere;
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
  private readonly i18n = inject(I18nPort);

  /** Offer to show. */
  readonly offer = input.required<StorefrontOffer>();

  protected readonly itemTypeLabel = computed(() => {
    this.i18n.lang();
    return describeItemType(this.i18n, this.offer().itemType);
  });

  protected readonly itemKind = computed<ItemKind>(() => {
    const icon = this.offer().icon?.toLowerCase();
    if (icon === 'shield' || icon === 'xp-boost' || icon === 'coins-boost' || icon === 'heart') {
      return icon;
    }
    return TYPE_KINDS[this.offer().itemType] ?? 'shield';
  });

  protected readonly itemTone = computed<Tone>(() => {
    return TYPE_TONES[this.offer().itemType] ?? 'primary';
  });

  protected readonly itemTier = computed<number>(() => {
    const config = this.offer().configuration;
    switch (this.offer().itemType) {
      case 'SHIELD':
        return clamp(config?.charges ?? 1, 4);
      case 'LIFE':
        return clamp(config?.livesGranted ?? 1, 3);
      case 'BOOST_XP':
      case 'BOOST_COINS': {
        const multiplier = config?.multiplier ?? 1;
        return multiplier <= 1.25 ? 1 : multiplier <= 1.75 ? 2 : 3;
      }
      default:
        return 1;
    }
  });

  protected readonly badgeText = computed(() => {
    const label = this.offer().badgeLabel;
    if (label && label.trim().length > 0) {
      return label.trim();
    }
    return this.itemTypeLabel();
  });

  /** Description without surrounding spaces, or undefined when there is nothing to show. */
  protected readonly description = computed(() => {
    const text = this.offer().description?.trim();
    return text === '' ? undefined : text;
  });

  protected readonly rows = computed<readonly OfferDetailRow[]>(() => {
    this.i18n.lang();
    const i18n = this.i18n;
    const offer = this.offer();
    const rows: OfferDetailRow[] = [
      { label: i18n.t('marketplace.shop.rowPrice'), value: describePrice(i18n, offer.coinPrice) },
      {
        label: i18n.t('marketplace.shop.rowAvailability'),
        value: describeStock(i18n, offer),
      },
      ...describeOfferEffect(i18n, offer),
    ];
    const expiry = formatPublicationExpiry(i18n, offer.publicationExpiresAt);
    if (expiry) {
      rows.push({ label: i18n.t('marketplace.shop.rowValidity'), value: expiry });
    }
    // The backend summary complements the explained parameters, it never replaces them.
    const summary = offer.configuration.effectSummary?.trim();
    if (summary) {
      rows.push({ label: i18n.t('marketplace.shop.rowSummary'), value: summary });
    }
    return rows;
  });
}
