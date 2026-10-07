import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericItemIcon,
  GenericOfferCard,
  ViewMode,
} from '@2026-p4-fe/ui';

import { CatalogOfferView } from './catalog-offer-view';

/**
 * One offer of the professor's catalog, drawn as the kit's offer card or, in
 * the `list` view, as a compact row with fixed columns so every row lines up.
 * Presentational: it reports the quick toggle and the edit request upward and
 * never talks to the backend. Expired offers can only be edited: pausing or
 * activating them would change a flag the storefront ignores past the deadline.
 */
@Component({
  selector: 'app-catalog-offer',
  standalone: true,
  imports: [NgTemplateOutlet, GenericBadge, GenericButton, GenericItemIcon, GenericOfferCard],
  template: `
    <ng-template #art>
      <generic-item-icon [kind]="offer().kind" [tier]="offer().tier" [size]="artSize()" />
    </ng-template>

    <ng-template #coin>
      <generic-item-icon kind="coin" [size]="18" />
    </ng-template>

    <ng-template #actions>
      @if (!readOnly()) {
        @if (canToggle()) {
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="busy()"
            [ariaLabel]="toggleLabel()"
            (click)="toggleActive.emit(offer().id)"
          >
            {{ offer().state === 'ACTIVE' ? 'Pausar' : 'Activar' }}
          </generic-button>
        }
        <generic-button
          variant="secondary"
          size="sm"
          [disabled]="busy()"
          [ariaLabel]="'Editar ' + offer().name"
          (click)="edit.emit(offer().id)"
        >
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
          </svg>
          Editar
        </generic-button>
      }
    </ng-template>

    @if (view() === 'list') {
      <article
        class="row tpi-card tpi-studs"
        [class.is-paused]="offer().paused"
        [class]="toneClass()"
      >
        <div class="art"><ng-container [ngTemplateOutlet]="art" /></div>
        <div class="main">
          <div class="meta">
            <generic-badge size="sm" appearance="soft" [tone]="offer().tone">
              {{ offer().typeLabel }}
            </generic-badge>
            <span class="tpi-offer-state" [class.tpi-on]="!offer().paused">
              {{ offer().statusLabel }}
            </span>
          </div>
          <h3 class="name tpi-offer-name">{{ offer().name }}</h3>
          @if (offer().effect) {
            <p class="effect">{{ offer().effect }}</p>
          }
        </div>
        <dl class="facts">
          <div class="price">
            <dt class="visually-hidden">Precio</dt>
            <dd>
              <ng-container [ngTemplateOutlet]="coin" />
              {{ offer().price }}
            </dd>
          </div>
          <div>
            <dt class="visually-hidden">Stock</dt>
            <dd [class.urgent]="offer().stock.urgent">{{ offer().stock.text }}</dd>
          </div>
          <div>
            <dt class="visually-hidden">Ventas</dt>
            <dd>{{ offer().sold }}</dd>
          </div>
          @if (offer().validity; as validity) {
            <div class="validity">
              <dt class="visually-hidden">Vigencia</dt>
              <dd>{{ validity }}</dd>
            </div>
          }
        </dl>
        <div class="actions"><ng-container [ngTemplateOutlet]="actions" /></div>
      </article>
    } @else {
      <generic-offer-card
        [name]="offer().name"
        [typeLabel]="offer().typeLabel"
        [effect]="offer().effect"
        [price]="offer().price"
        [facts]="offer().facts"
        [tone]="offer().tone"
        [paused]="offer().paused"
        [status]="offer().statusLabel"
        priceTerm="Precio"
        factTerm="Dato"
      >
        <ng-container art><ng-container [ngTemplateOutlet]="art" /></ng-container>
        <ng-container coin><ng-container [ngTemplateOutlet]="coin" /></ng-container>
        <ng-container actions><ng-container [ngTemplateOutlet]="actions" /></ng-container>
      </generic-offer-card>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    /* The kit card fills its host (height: 100%), so the host must carry the grid row's height. */
    generic-offer-card {
      height: 100%;
    }

    .icon {
      flex: none;
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* Paused or expired: the art loses its colour, like the mock's paused card. */
    .is-paused .art generic-item-icon {
      filter: grayscale(1);
      opacity: 0.5;
    }

    .row {
      --offer: var(--accent-primary-fill);
      display: grid;
      /* Fixed tracks: an auto one sizes to each row's own content and misaligns the columns. */
      grid-template-columns: 3.5rem minmax(0, 1fr) 24rem 11.5rem;
      align-items: center;
      column-gap: 1.25rem;
      padding: 0;
      overflow: hidden;
    }

    .row.tone-secondary {
      --offer: var(--accent-secondary-fill);
    }

    .row.tone-gold {
      --offer: var(--accent-gold-fill);
    }

    .row.tone-danger {
      --offer: var(--accent-danger-fill);
    }

    .art {
      display: flex;
      align-items: center;
      justify-content: center;
      align-self: stretch;
      background: color-mix(in srgb, var(--offer) 14%, var(--bg-surface-alt));
      border-right: 1px solid var(--border-subtle);
    }

    .main {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
      padding: 0.75rem 0;
    }

    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .name,
    .effect {
      margin: 0;
    }

    .effect {
      font-size: var(--fs-small);
      color: var(--text-primary);
    }

    .facts {
      display: grid;
      /* Price, stock and sold on one line; the validity wraps under them, as in the mock. */
      grid-template-columns: 5rem 9.5rem 6.5rem;
      align-items: center;
      gap: 0 1rem;
      margin: 0;
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .facts dd {
      margin: 0;
      white-space: nowrap;
    }

    .facts .validity {
      grid-column: 1 / -1;
      margin-top: 0.25rem;
    }

    .facts .urgent {
      color: var(--urgent);
      font-weight: 600;
    }

    .facts .price dd {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      font-size: var(--fs-ui);
      font-weight: 700;
      color: var(--accent-gold);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      padding-right: 1rem;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    @media (max-width: 70rem) {
      .row {
        grid-template-columns: 3.5rem minmax(0, 1fr);
        row-gap: 0.5rem;
      }

      .art {
        grid-row: span 3;
      }

      .facts {
        grid-template-columns: repeat(auto-fit, minmax(6.5rem, max-content));
      }

      .facts,
      .actions {
        grid-column: 2;
        padding: 0 1rem 0.75rem 0;
        justify-content: flex-start;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogOfferComponent {
  readonly offer = input.required<CatalogOfferView>();
  readonly view = input<ViewMode>('cards');

  /** Hides the actions: archived cohort or read-only professor. */
  readonly readOnly = input(false);

  /** A change of this offer is in flight: its actions wait for it. */
  readonly busy = input(false);

  /** Quick pause/activate of the offer. */
  readonly toggleActive = output<number>();

  /** Open the offer in the editor. */
  readonly edit = output<number>();

  protected readonly artSize = computed(() => (this.view() === 'list' ? 32 : 44));
  protected readonly toneClass = computed(() => `tone-${this.offer().tone}`);
  /** Starts with the visible label, then names the offer so every card's button is distinct. */
  protected readonly toggleLabel = computed(
    () => `${this.offer().state === 'ACTIVE' ? 'Pausar' : 'Activar'} ${this.offer().name}`,
  );
  protected readonly canToggle = computed(() => this.offer().state !== 'EXPIRED');
}
