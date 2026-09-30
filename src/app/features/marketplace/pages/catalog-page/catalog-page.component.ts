import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Signal,
  WritableSignal,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { LoggerService } from '../../../../core/logger/logger.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';

import { parseEnrollmentError } from '../../data-access/enrollment-notice.models';
import {
  MARKETPLACE_ITEM_TYPES,
  MarketplaceItemType,
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
} from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import {
  purchaseErrorMessage,
  purchaseFailureDetails,
  shouldReuseIdempotencyKey,
} from '../../data-access/orders.errors';
import { CreateOrderResponse } from '../../data-access/orders.models';
import { OrdersService } from '../../data-access/orders.service';
import { CourseEnrollmentNoticeComponent } from '../../ui/course-enrollment-notice';
import { OfferCardComponent } from '../../ui/offer-card/offer-card.component';
import { OfferDetailModalComponent } from '../../ui/offer-detail-modal/offer-detail-modal.component';
import { OfferPurchaseComponent } from '../../ui/offer-purchase/offer-purchase.component';

/**
 * Purchase flow of the storefront. Only one purchase runs at a time: from the
 * request (`processing`) until its order reaches a final status (`accepted` is
 * still running, see `purchase()`).
 */
export type PurchaseState =
  | { readonly status: 'idle' }
  | { readonly status: 'processing'; readonly offerId: number }
  | { readonly status: 'failed'; readonly offerId: number; readonly message: string }
  | {
      readonly status: 'accepted';
      readonly offerId: number;
      readonly order: CreateOrderResponse;
    };

/** What the purchase confirmation of one offer shows. */
export interface PurchaseView {
  readonly processing: boolean;
  readonly disabled: boolean;
  readonly errorMessage: string | null;
}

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

/** Normalizes catalog text for case- and accent-insensitive matching. */
export function normalizeCatalogSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('es-AR');
}

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericSpinner,
    CourseEnrollmentNoticeComponent,
    OfferCardComponent,
    OfferDetailModalComponent,
    OfferPurchaseComponent,
  ],
  template: `
    <section class="market-shell">
      <header class="market-hero">
        <div>
          <p class="kicker">VITRINA DEL CURSO</p>
          <h1>EQUIPATE PARA TU PRÓXIMA MISIÓN</h1>
          <p class="intro">
            Explorá recompensas, compará sus efectos y elegí cómo potenciar tu recorrido.
          </p>
          <div class="catalog-search" role="search">
            <generic-icon class="search-icon" name="search" [size]="18" />
            <generic-input
              label=""
              placeholder="Buscar ítems…"
              [value]="searchQuery()"
              (valueChange)="searchQuery.set($event)"
            />
            @if (hasSearchQuery()) {
              <generic-button
                class="search-clear"
                variant="ghost"
                size="sm"
                (click)="clearSearch()"
              >
                <generic-icon name="close" [size]="16" label="Limpiar búsqueda" />
              </generic-button>
            }
          </div>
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
        @if (canManageCatalog()) {
          <generic-empty-state
            title="Elegí una cohorte para abrir su vitrina"
            description="Cada cohorte tiene su propia vitrina. Entrá a Gestionar vitrinas y elegí una cohorte."
          >
            <generic-button action variant="gold" size="sm" routerLink="/marketplace/manage">
              Gestionar vitrinas
            </generic-button>
          </generic-empty-state>
        } @else {
          <generic-empty-state
            title="Elegí un curso para abrir su vitrina"
            description="Cada curso tiene su propia vitrina. Entrá a Mis cursos y elegí “Abrir vitrina”."
          >
            <generic-button action variant="gold" size="sm" routerLink="/roadmap/student">
              Ver mis cursos
            </generic-button>
          </generic-empty-state>
        }
      } @else {
        <nav class="filters" aria-label="Filtrar ofertas por categoría">
          @for (filter of filters; track filter.label) {
            <generic-button
              size="sm"
              [variant]="selectedItemType() === filter.value ? 'cyan' : 'ghost'"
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
        } @else if (filteredOffers().length === 0) {
          <generic-empty-state
            [title]="
              hasSearchQuery()
                ? 'No encontramos ítems con esa búsqueda'
                : 'No hay recompensas en esta categoría'
            "
            [description]="
              hasSearchQuery()
                ? 'Probá con otro nombre o limpiá la búsqueda.'
                : 'Probá con otra categoría o volvé más tarde.'
            "
          />
        } @else {
          <div class="catalog-heading">
            <p>{{ filteredOffers().length }} recompensas disponibles</p>
            <span>Los precios están expresados en monedas del curso.</span>
          </div>

          <div class="offer-grid" aria-live="polite">
            @for (offer of filteredOffers(); track offer.id) {
              <app-offer-card
                [offer]="offer"
                (details)="openDetails($event)"
                (purchase)="openDetails($event)"
              />
            }
          </div>
        }
      }
    </section>

    <app-offer-detail-modal [offer]="selectedOffer()" [(open)]="isDetailOpen">
      @if (selectedPurchase(); as selected) {
        <app-offer-purchase
          footer
          [processing]="selected.view.processing"
          [disabled]="selected.view.disabled"
          [errorMessage]="selected.view.errorMessage"
          (purchase)="purchase(selected.offer)"
        />
      }
    </app-offer-detail-modal>
  `,
  styles: `
    :host {
      --catalog-meta: #aeb4c5;
      --catalog-count: #f7e5ac;

      display: block;
      min-height: 100%;
      background: radial-gradient(circle at 50% 0%, rgb(27 50 59 / 28%), transparent 42%);
      font-family: var(--font-arcade), sans-serif;
    }

    :host-context(html[data-theme='light']) {
      --catalog-meta: #45464d;
      --catalog-count: #292a30;

      background: #f1f0ed;
    }

    .market-shell {
      display: grid;
      gap: 1.25rem;
      max-width: 96rem;
      padding: 1.5rem;
      margin: 0 auto;
    }

    .market-hero {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.25rem;
      min-height: 8.5rem;
      padding: 1.25rem 3.5rem;
      overflow: hidden;
      border: 1px solid color-mix(in srgb, var(--accent-primary) 45%, var(--border-subtle));
      background:
        linear-gradient(135deg, rgb(255 255 255 / 2%) 25%, transparent 25%) 0 0 / 18px 18px,
        linear-gradient(110deg, #171321, #111a2a 62%, #2b1b2c);
      box-shadow: 0 12px 34px rgb(0 0 0 / 22%);
    }

    .market-hero::after {
      position: absolute;
      inset: 0;
      content: '';
      border-top: 1px solid rgb(255 215 94 / 24%);
      pointer-events: none;
    }

    .kicker {
      margin: 0 0 0.7rem;
      color: #f7dd72;
      font-family: var(--font-retro);
      font-size: 0.68rem;
      letter-spacing: 0.24em;
    }

    h1 {
      margin: 0;
      color: #fff7dc;
      font-family: var(--font-retro);
      font-size: clamp(1.45rem, 2.15vw, 2.35rem);
      line-height: 1.15;
      text-shadow: 0 3px 0 rgb(0 0 0 / 50%);
    }

    .intro {
      margin: 0.7rem 0 0;
      color: #d8d4e4;
      font-size: 0.92rem;
    }

    .catalog-search {
      position: relative;
      display: grid;
      grid-template-columns: 1.75rem minmax(0, 28rem) 2.25rem;
      align-items: center;
      max-width: 32rem;
      margin-top: 1rem;
    }

    .search-icon {
      z-index: 1;
      grid-row: 1;
      grid-column: 1;
      justify-self: end;
      color: #b78cff;
      pointer-events: none;
    }

    .market-hero > div:first-child {
      flex: 1;
      min-width: 0;
    }

    .catalog-search generic-input {
      grid-row: 1;
      grid-column: 1 / 4;
      min-width: 0;
    }

    .search-clear {
      z-index: 1;
      display: flex;
      grid-row: 1;
      grid-column: 3;
      justify-self: end;
    }

    :host ::ng-deep .catalog-search generic-input .control {
      padding-right: 2.75rem;
      padding-left: 2.75rem;
      color: var(--text-primary);
      border-color: rgb(183 140 255 / 36%);
      background: rgb(5 9 17 / 72%);
    }

    :host ::ng-deep .catalog-search generic-input .control::placeholder {
      color: #c7c1d2;
      opacity: 1;
    }

    :host ::ng-deep .catalog-search generic-input .control:focus {
      border-color: #b78cff;
      box-shadow:
        0 0 0 1px rgb(183 140 255 / 35%),
        0 0 1.1rem rgb(132 82 210 / 22%);
    }

    :host ::ng-deep .search-clear > .btn {
      width: 2rem;
      min-height: 2rem;
      padding: 0;
      border-color: transparent;
      box-shadow: none;
    }

    .hero-mark {
      z-index: 1;
      flex: 0 0 auto;
      color: #ffd75e;
      font-size: 3.7rem;
      filter: drop-shadow(0 0 1rem rgb(255 201 67 / 58%));
    }

    .filters,
    .catalog-heading {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .filters {
      flex-wrap: wrap;
      padding-bottom: 0.75rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .catalog-heading {
      justify-content: space-between;
      color: var(--catalog-meta);
    }

    .catalog-heading p {
      margin: 0;
      color: var(--catalog-count);
      font-weight: 700;
    }

    :host-context(html[data-theme='light']) .market-hero {
      box-shadow: 0 5px 16px rgb(35 31 44 / 13%);
    }

    .offer-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 1rem;
    }

    .state {
      display: grid;
      min-height: 14rem;
      place-items: center;
    }

    @media (max-width: 900px) {
      .offer-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 680px) {
      .market-shell {
        padding: 1rem;
      }

      .market-hero {
        min-height: auto;
        padding: 1.25rem;
      }

      .catalog-search {
        width: 100%;
        max-width: none;
      }

      .hero-mark {
        display: none;
      }

      .catalog-heading {
        align-items: flex-start;
        flex-direction: column;
      }

      .offer-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPageComponent {
  private readonly marketplace = inject(MarketplaceService);
  private readonly orders = inject(OrdersService);
  private readonly logger = inject(LoggerService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissions = inject(PermissionsService);

  /**
   * Keys kept for a safe retry, one per course and offer: buying another offer, or
   * the same offer in another course, never overwrites nor reuses them.
   */
  private readonly retryKeys = new Map<string, string>();

  /** Whether the current user reaches catalog management from the empty state (professors). */
  readonly canManageCatalog = computed(() => this.permissions.can('manageCourseCatalog'));

  readonly courseId = input<string>();
  readonly selectedItemType = signal<MarketplaceItemType | undefined>(undefined);
  readonly searchQuery = signal('');
  readonly catalog = this.marketplace.catalog(this.courseId, this.selectedItemType);
  readonly offers = computed(() => this.catalog.value() ?? []);
  readonly normalizedSearchQuery = computed(() => normalizeCatalogSearch(this.searchQuery()));
  readonly hasSearchQuery = computed(() => this.normalizedSearchQuery().length > 0);
  readonly filteredOffers = computed(() => {
    const query = this.normalizedSearchQuery();
    if (!query) {
      return this.offers();
    }
    return this.offers().filter(offer => normalizeCatalogSearch(offer.name).includes(query));
  });
  readonly errorMessage = computed(() => catalogErrorMessage(this.catalog.error()));

  /** Parsed enrollment notice when the catalog query fails due to enrollment checks. */
  readonly catalogEnrollmentNotice = computed(() => parseEnrollmentError(this.catalog.error()));

  /** Captured action error during interactions or purchase flows. */
  readonly actionError = perCourseState<unknown>(this.courseId, null);

  /** Parsed enrollment notice when an explicit user action fails due to enrollment checks. */
  readonly actionEnrollmentNotice = computed(() => parseEnrollmentError(this.actionError()));

  readonly selectedOffer = perCourseState<MarketplaceOffer | null>(this.courseId, null);
  readonly isDetailOpen = perCourseState(this.courseId, false);
  /**
   * Purchase flow, reset when the course changes. Its failures are shown inside the
   * offer modal, where the student confirmed, and are not routed to `actionError`:
   * the page-level notice would sit behind the modal and repeat the same alert.
   */
  readonly purchaseState = perCourseState<PurchaseState>(this.courseId, { status: 'idle' });
  /** True while a purchase is running: every other purchase stays blocked. */
  private readonly isPurchaseRunning = computed(() => isRunning(this.purchaseState()));
  /**
   * Offer open in the modal with its purchase view, or `null`. Derived here so the
   * modal's `@if` keeps `<app-offer-purchase footer>` as its only root node, which
   * content projection into the `[footer]` slot requires (NG8011).
   */
  readonly selectedPurchase = computed(() => {
    const offer = this.selectedOffer();
    return offer ? { offer, view: this.purchaseViewFor(offer) } : null;
  });
  readonly filters = CATALOG_FILTERS.filter(
    filter => filter.value === undefined || MARKETPLACE_ITEM_TYPES.includes(filter.value),
  );

  selectFilter(itemType: MarketplaceItemType | undefined): void {
    this.selectedItemType.set(itemType);
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  openDetails(offer: MarketplaceOffer): void {
    this.dismissFailureOfOtherOffer(offer);
    this.selectedOffer.set(offer);
    this.isDetailOpen.set(true);
  }

  /** Derives the purchase confirmation of `offer` from the single purchase state. */
  purchaseViewFor(offer: MarketplaceOffer): PurchaseView {
    const state = this.purchaseState();
    const isThisOffer = state.status !== 'idle' && state.offerId === offer.id;
    const running = isRunning(state);
    return {
      processing: running && isThisOffer,
      disabled: !isMarketplaceOfferAvailable(offer) || (running && !isThisOffer),
      errorMessage: state.status === 'failed' && isThisOffer ? state.message : null,
    };
  }

  /** Requests the order for `offer`, reusing the idempotency key only for a safe retry. */
  purchase(offer: MarketplaceOffer): void {
    if (this.isPurchaseRunning()) {
      return;
    }
    const retryKey = `${offer.courseId}:${offer.id}`;
    const idempotencyKey = this.retryKeys.get(retryKey) ?? crypto.randomUUID();
    this.retryKeys.set(retryKey, idempotencyKey);
    this.purchaseState.set({ status: 'processing', offerId: offer.id });

    this.orders
      .createOrder({ offerId: offer.id, courseId: offer.courseId, idempotencyKey })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: order => {
          this.forgetRetryKey(retryKey, idempotencyKey);
          // `accepted` keeps the purchase running (button processing, others blocked)
          // until the order reaches a final status; following it is task #992.
          this.settlePurchase(offer.id, { status: 'accepted', offerId: offer.id, order });
        },
        error: (error: unknown) => {
          this.logger.error('Marketplace purchase request failed', {
            offerId: offer.id,
            courseId: offer.courseId,
            idempotencyKey,
            ...purchaseFailureDetails(error),
            error,
          });
          if (!shouldReuseIdempotencyKey(error)) {
            this.forgetRetryKey(retryKey, idempotencyKey);
          }
          this.settlePurchase(offer.id, {
            status: 'failed',
            offerId: offer.id,
            message: purchaseErrorMessage(error),
          });
        },
      });
  }

  clearActionError(): void {
    this.actionError.set(null);
  }

  /**
   * Side effect of opening an offer: a failed purchase of a DIFFERENT offer is
   * dismissed, so its message never follows the student around. Reopening the
   * same offer keeps the failure visible next to its retry.
   */
  private dismissFailureOfOtherOffer(offer: MarketplaceOffer): void {
    const state = this.purchaseState();
    if (state.status === 'failed' && state.offerId !== offer.id) {
      this.purchaseState.set({ status: 'idle' });
    }
  }

  /**
   * Applies the answer of a request only while it is still the running purchase:
   * after a course change the state went back to `idle`, and a late answer from the
   * previous course must neither block nor report on the new one.
   */
  private settlePurchase(offerId: number, next: PurchaseState): void {
    this.purchaseState.update(current =>
      current.status === 'processing' && current.offerId === offerId ? next : current,
    );
  }

  /** Drops the retry key of an offer, unless a newer attempt already replaced it. */
  private forgetRetryKey(retryKey: string, idempotencyKey: string): void {
    if (this.retryKeys.get(retryKey) === idempotencyKey) {
      this.retryKeys.delete(retryKey);
    }
  }
}

function isRunning(state: PurchaseState): boolean {
  return state.status === 'processing' || state.status === 'accepted';
}
