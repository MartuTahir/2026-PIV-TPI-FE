import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  WritableSignal,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';

import { parseEnrollmentError } from '../../data-access/enrollment-notice.models';
import {
  MARKETPLACE_ITEM_TYPES,
  MarketplaceItemType,
  MarketplaceOffer,
} from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { CourseEnrollmentNoticeComponent } from '../../ui/course-enrollment-notice';
import { OfferCardComponent } from '../../ui/offer-card/offer-card.component';
import { OfferDetailModalComponent } from '../../ui/offer-detail-modal/offer-detail-modal.component';

interface CatalogFilter {
  readonly value: MarketplaceItemType | undefined;
  readonly label: string;
}

const CATALOG_FILTERS: readonly CatalogFilter[] = [
  { value: undefined, label: 'Todo' },
  { value: 'SHIELD', label: 'Escudos' },
  { value: 'BOOST_XP', label: 'XP' },
  { value: 'BOOST_COINS', label: 'Monedas' },
  { value: 'LIFE', label: 'Vidas' },
];

/**
 * Message for storefront failures that are not about enrollment (those are
 * rendered by `app-course-enrollment-notice`). Branches on `ApiError.slug`,
 * never on the HTTP status alone.
 */
export function catalogErrorMessage(error: unknown): string {
  const slug = error instanceof ApiError ? error.slug : null;

  if (slug === 'access-denied') {
    return 'Tu rol no tiene acceso a la vitrina de alumnos. Si sos docente, gestioná el catálogo desde el curso.';
  }
  if (slug === 'service-unavailable') {
    return 'Mercado no está disponible en este momento. Probá más tarde.';
  }
  return 'No pudimos abrir la vitrina. Volvé a intentarlo.';
}

/** UI state scoped to one course: it goes back to `initial` whenever the course changes. */
function perCourseState<T>(courseId: Signal<string | undefined>, initial: T): WritableSignal<T> {
  return linkedSignal({ source: courseId, computation: () => initial });
}

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    CourseEnrollmentNoticeComponent,
    OfferCardComponent,
    OfferDetailModalComponent,
  ],
  template: `
    <section class="market-shell">
      <header class="market-hero">
        <div>
          <p class="kicker">VITRINA DEL CURSO</p>
          <h1>Equipate para tu próxima misión</h1>
          <p class="intro">
            Explorá recompensas, compará sus efectos y elegí cómo potenciar tu recorrido.
          </p>
        </div>
        <div class="hero-mark" aria-hidden="true">◆</div>
      </header>

      @if (actionEnrollmentNotice(); as notice) {
        <app-course-enrollment-notice
          [status]="notice.status"
          [title]="notice.title"
          [message]="notice.message"
          [detail]="notice.detail"
          (retry)="clearActionError()"
        />
      }

      @if (!courseId()) {
        <generic-empty-state
          title="Elegí un curso para abrir su vitrina"
          description="Cada curso tiene su propia vitrina. Entrá a Mis cursos y elegí “Abrir vitrina”."
        >
          <generic-button action variant="gold" size="sm" routerLink="/roadmap/student">
            Ver mis cursos
          </generic-button>
        </generic-empty-state>
      } @else {
        <nav class="filters" aria-label="Filtrar ofertas por categoría">
          @for (filter of filters; track filter.label) {
            <generic-button
              size="sm"
              [variant]="selectedItemType() === filter.value ? 'gold' : 'ghost'"
              [attr.aria-pressed]="selectedItemType() === filter.value"
              (click)="selectFilter(filter.value)"
            >
              {{ filter.label }}
            </generic-button>
          }
        </nav>

        @if (catalog.isLoading()) {
          <div class="state" aria-busy="true">
            <generic-spinner label="Abriendo la vitrina..." />
          </div>
        } @else if (catalog.error()) {
          @if (catalogEnrollmentNotice(); as notice) {
            <app-course-enrollment-notice
              [status]="notice.status"
              [title]="notice.title"
              [message]="notice.message"
              [detail]="notice.detail"
              (retry)="catalog.reload()"
            />
          } @else {
            <generic-empty-state title="No pudimos abrir la vitrina" [description]="errorMessage()">
              <generic-button action variant="ghost" size="sm" (click)="catalog.reload()">
                Reintentar
              </generic-button>
            </generic-empty-state>
          }
        } @else if (offers().length === 0) {
          <generic-empty-state
            title="No hay recompensas en esta categoría"
            description="Probá con otra categoría o volvé más tarde."
          />
        } @else {
          <div class="catalog-heading">
            <p>{{ offers().length }} recompensas disponibles</p>
            <span>Los precios están expresados en monedas del curso.</span>
          </div>

          <div class="offer-grid" aria-live="polite">
            @for (offer of offers(); track offer.id) {
              <app-offer-card
                [offer]="offer"
                (details)="openDetails($event)"
                (purchase)="registerPurchaseIntent($event)"
              />
            }
          </div>
        }
      }

      @if (purchaseIntent(); as intendedOffer) {
        <generic-callout tone="neutral" title="Compra todavía no disponible">
          <p>
            Seleccionaste “{{ intendedOffer.name }}”. El flujo de compra se integrará en una tarea
            posterior.
          </p>
          <generic-button variant="ghost" size="sm" (click)="clearPurchaseIntent()">
            Entendido
          </generic-button>
        </generic-callout>
      }
    </section>

    <app-offer-detail-modal [offer]="selectedOffer()" [(open)]="isDetailOpen" />
  `,
  styles: `
    :host {
      display: block;
      min-height: 100%;
      background: radial-gradient(circle at 85% 5%, rgb(255 198 70 / 9%), transparent 26%);
    }

    .market-shell {
      display: grid;
      gap: 1.5rem;
      max-width: 74rem;
      padding: 2rem;
      margin: 0 auto;
    }

    .market-hero {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1.75rem 2rem;
      overflow: hidden;
      border: 1px solid rgb(255 215 94 / 28%);
      background: linear-gradient(120deg, #171321, #21172a 65%, #382520);
      box-shadow: 0 16px 45px rgb(0 0 0 / 24%);
    }

    .market-hero::after {
      position: absolute;
      right: -3rem;
      bottom: -5rem;
      width: 13rem;
      height: 13rem;
      content: '';
      border: 1px solid rgb(255 214 90 / 20%);
      transform: rotate(45deg);
    }

    .kicker {
      margin: 0 0 0.45rem;
      color: #ffd65d;
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.18em;
    }

    h1 {
      margin: 0;
      color: #fff5d4;
      font-family: var(--font-retro);
      font-size: 2.5rem;
      line-height: 1.05;
    }

    .intro {
      max-width: 42rem;
      margin: 0.75rem 0 0;
      color: #c5bed2;
    }

    .hero-mark {
      z-index: 1;
      color: #ffd65d;
      font-size: 4rem;
      filter: drop-shadow(0 0 18px rgb(255 197 61 / 55%));
    }

    .filters,
    .catalog-heading {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .filters {
      padding-bottom: 1rem;
      border-bottom: 1px solid rgb(255 255 255 / 10%);
    }

    .catalog-heading {
      justify-content: space-between;
      color: #aeb4c5;
    }

    .catalog-heading p {
      margin: 0;
      color: #f7e5ac;
      font-weight: 700;
    }

    .offer-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }

    .state {
      display: grid;
      min-height: 14rem;
      place-items: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPageComponent {
  private readonly marketplace = inject(MarketplaceService);

  readonly courseId = input<string>();
  readonly selectedItemType = signal<MarketplaceItemType | undefined>(undefined);
  readonly catalog = this.marketplace.catalog(this.courseId, this.selectedItemType);
  readonly offers = computed(() => this.catalog.value() ?? []);
  readonly errorMessage = computed(() => catalogErrorMessage(this.catalog.error()));

  /** Parsed enrollment notice when the catalog query fails due to enrollment checks. */
  readonly catalogEnrollmentNotice = computed(() => parseEnrollmentError(this.catalog.error()));

  /** Captured action error during interactions or purchase flows. */
  readonly actionError = perCourseState<unknown>(this.courseId, null);

  /** Parsed enrollment notice when an explicit user action fails due to enrollment checks. */
  readonly actionEnrollmentNotice = computed(() => parseEnrollmentError(this.actionError()));

  readonly selectedOffer = perCourseState<MarketplaceOffer | null>(this.courseId, null);
  readonly purchaseIntent = perCourseState<MarketplaceOffer | null>(this.courseId, null);
  readonly isDetailOpen = perCourseState(this.courseId, false);
  readonly filters = CATALOG_FILTERS.filter(
    filter => filter.value === undefined || MARKETPLACE_ITEM_TYPES.includes(filter.value),
  );

  selectFilter(itemType: MarketplaceItemType | undefined): void {
    this.selectedItemType.set(itemType);
  }

  openDetails(offer: MarketplaceOffer): void {
    this.selectedOffer.set(offer);
    this.isDetailOpen.set(true);
  }

  registerPurchaseIntent(offer: MarketplaceOffer): void {
    this.purchaseIntent.set(offer);
  }

  clearPurchaseIntent(): void {
    this.purchaseIntent.set(null);
  }

  clearActionError(): void {
    this.actionError.set(null);
  }
}
