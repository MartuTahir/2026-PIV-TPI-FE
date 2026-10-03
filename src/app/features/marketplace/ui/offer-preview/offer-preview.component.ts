import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericBadge, GenericIcon } from '@2026-p4-fe/ui';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { OfferCardComponent } from '../offer-card/offer-card.component';
import { OfferCardAdministration } from '../offer-card/offer-card-view';

/**
 * Live preview of an offer as the student sees it in the course vitrina.
 * Renders the real storefront card, so the preview can never drift from it;
 * the purchase action has no listener here, so it does nothing.
 */
@Component({
  selector: 'app-offer-preview',
  standalone: true,
  imports: [GenericBadge, GenericIcon, OfferCardComponent],
  template: `
    <div class="preview-sticky">
      <div class="preview-header">
        <generic-badge tone="gold" appearance="solid" size="sm">
          <span class="badge-content">
            <generic-icon name="chest" [size]="12" />
            VISTA PREVIA EN VIVO
          </span>
        </generic-badge>
        <h3>Así la ve el alumno</h3>
        <p>Así se muestra la tarjeta en la vitrina del mercado</p>
      </div>

      <app-offer-card [offer]="offer()" [administration]="administration()" />
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }

    .preview-sticky {
      position: sticky;
      top: 1.5rem;
      display: grid;
      gap: 1rem;
    }

    .preview-header {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .preview-header h3 {
      margin: 0.25rem 0 0;
      font-size: 1rem;
      font-weight: 700;
      color: var(--text-primary);
      font-family: var(--font-retro), sans-serif;
    }

    .preview-header p {
      margin: 0;
      font-size: 0.8rem;
      color: var(--text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferPreviewComponent {
  readonly offer = input.required<MarketplaceOffer>();
  readonly administration = input<OfferCardAdministration>();
}
