import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Signal,
  WritableSignal,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericEmptyState, GenericInput, GenericSpinner } from '@2026-p4-fe/ui';

import { LoggerService } from '../../../../core/logger/logger.service';
import { ApiError } from '../../../../core/models/problem-details.model';

import { parseEnrollmentError } from '../../data-access/enrollment-notice.models';
import {
  MARKETPLACE_ITEM_TYPES,
  MarketplaceItemType,
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
  isMarketplaceOfferPublished,
} from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import {
  purchaseErrorMessage,
  purchaseFailureDetails,
  shouldReuseIdempotencyKey,
} from '../../data-access/orders.errors';
import { CreateOrderResponse } from '../../data-access/orders.models';
import { OrderTrackingService } from '../../data-access/order-tracking.service';
import { isFinalOrderStatus, OrderStatus } from '../../data-access/order-status.models';
import { OrderStatusComponent } from '../../ui/order-status/order-status.component';
import { marketProblemOf } from '../../data-access/market-api-error';
import { PurchaseIntentRegistry } from '../../data-access/purchase-intent';
import { OrdersService } from '../../data-access/orders.service';
import { CourseEnrollmentNoticeComponent } from '../../ui/course-enrollment-notice';
import { OfferCardComponent } from '../../ui/offer-card/offer-card.component';
import { OfferDetailModalComponent } from '../../ui/offer-detail-modal/offer-detail-modal.component';
import { OfferPurchaseComponent } from '../../ui/offer-purchase/offer-purchase.component';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { DevGodModePanelComponent } from '../dev-god-mode-panel/dev-god-mode-panel.component';

/**
 * Purchase flow of the storefront. Only one purchase runs at a time: from the
 * request (`processing`) until its order reaches a final status (`accepted` is
 * still running, see `purchase()`).
 */
export type PurchaseState =
  | { readonly status: 'idle' }
  | { readonly status: 'processing'; readonly offerId: number }
  | { readonly status: 'completed'; readonly offerId: number }
  | {
      readonly status: 'failed';
      readonly offerId: number;
      readonly message: string;
      readonly problem?: ReturnType<typeof marketProblemOf>;
    }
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
    .replace(/n\u0303/gi, match => (match.startsWith('N') ? 'Ñ' : 'ñ'))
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
    GenericInput,
    GenericSpinner,
    CourseEnrollmentNoticeComponent,
    OfferCardComponent,
    OfferDetailModalComponent,
    OfferPurchaseComponent,
    OrderStatusComponent,
    CourseMarketHeaderComponent,
    CourseClosedNoticeComponent,
    DevGodModePanelComponent,
  ],
  providers: [OrderTrackingService],
  template: `
    <section class="market-shell">
      @if (courseId(); as id) {
        <app-course-market-header
          [courseId]="id"
          [courseName]="courseName()"
          [showInventory]="showInventory()"
        />
      }
      <header class="market-hero">
        <div>
          <p class="kicker">Vitrina del curso</p>
          <h1>Equipate para tu próxima misión</h1>
          <p class="intro">
            Explorá recompensas, compará sus efectos y elegí cómo potenciar tu recorrido.
          </p>
          <div class="catalog-search" role="search">
            <!-- GenericInput renders the native input nested inside this label. -->
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label class="search-field">
              <span>Buscar ítems</span>
              <generic-input
                placeholder="Buscar por nombre…"
                [value]="searchQuery()"
                (valueChange)="searchQuery.set($event)"
              />
            </label>
            @if (hasSearchQuery()) {
              <generic-button
                class="search-clear"
                variant="ghost"
                size="sm"
                (click)="clearSearch()"
              >
                Limpiar búsqueda
              </generic-button>
            }
          </div>
        </div>
        <div class="hero-mark" aria-hidden="true">◆</div>
      </header>

      <app-order-status [event]="tracking.event()" />
      @if (tracking.interrupted()) {
        <div role="status" aria-live="polite">
          <p>No pudimos confirmar el resultado. Tu compra sigue registrada: no la repitas.</p>
          <generic-button variant="ghost" size="sm" (click)="tracking.retry()">
            Consultar estado
          </generic-button>
        </div>
      }
      @if (courseClosed()) {
        <app-course-closed-notice audience="student" />
      }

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
        <!-- Unreachable through routing (the vitrina is always course/:courseId); kept as a safe fallback. -->
        <generic-empty-state
          title="Elegí un curso para abrir su vitrina"
          description="Cada curso tiene su propio mercado. Elegí uno para ver su vitrina."
        >
          <generic-button action variant="gold" size="sm" routerLink="/marketplace">
            Elegir curso
          </generic-button>
        </generic-empty-state>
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
                [courseClosed]="courseClosed()"
                (purchase)="openPurchaseDialog($event)"
              />
            }
          </div>
        }
      }
    </section>

    <app-offer-detail-modal [offer]="selectedOffer()" [(open)]="isDetailOpen">
      @if (selectedPurchase(); as selected) {
        <div footer>
          <app-offer-purchase
            [processing]="selected.view.processing"
            [disabled]="selected.view.disabled"
            [errorMessage]="selected.view.errorMessage"
            (purchase)="purchase(selected.offer)"
          />
          @if (purchaseProblem(); as problem) {
            <div class="purchase-problem" role="alert">
              @if (problem.detail) {
                <p>{{ problem.detail }}</p>
              }
              @if (problem.errors.length) {
                <ul aria-label="Errores de validación">
                  @for (error of problem.errors; track $index) {
                    <li>{{ error.field }}: {{ error.message }}</li>
                  }
                </ul>
              }
            </div>
          }
        </div>
      }
    </app-offer-detail-modal>

    <app-dev-god-mode-panel [courseId]="courseId()" />
  `,
  styleUrl: './catalog-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPageComponent {
  private readonly marketplace = inject(MarketplaceService);
  private readonly orders = inject(OrdersService);
  readonly tracking = inject(OrderTrackingService);
  private readonly logger = inject(LoggerService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Keys kept for a safe retry, one per course and offer: buying another offer, or
   * the same offer in another course, never overwrites nor reuses them.
   */
  private readonly intents = new PurchaseIntentRegistry();
  private activeRequest: symbol | null = null;

  readonly courseId = input<string>();

  /** Display name of the course in the hub header, or `null` while unknown. */
  private readonly context = inject(CourseMarketContextService);

  /** Display name of the course in the hub header, or `null` while unknown. */
  readonly courseName = this.context.courseName(() => this.courseId());

  /** Courses archived the course: the vitrina stays visible but nothing can be bought. */
  readonly courseClosed = this.context.courseClosed(() => this.courseId());

  readonly showInventory = this.context.canSeeOwnInventory;
  readonly selectedItemType = perCourseState<MarketplaceItemType | undefined>(
    this.courseId,
    undefined,
  );
  readonly searchQuery = perCourseState(this.courseId, '');
  readonly catalog = this.marketplace.catalog(this.courseId, this.selectedItemType);
  readonly offers = computed(() => this.catalog.value() ?? []);
  readonly normalizedSearchQuery = computed(() => normalizeCatalogSearch(this.searchQuery()));
  readonly hasSearchQuery = computed(() => this.normalizedSearchQuery().length > 0);
  readonly filteredOffers = computed(() => {
    const query = this.normalizedSearchQuery();
    if (!query) {
      return this.offers().filter(offer => isMarketplaceOfferPublished(offer));
    }
    return this.offers().filter(
      offer =>
        isMarketplaceOfferPublished(offer) && normalizeCatalogSearch(offer.name).includes(query),
    );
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
   * modal's `@if` keeps the `[footer]` wrapper as its only root node, which
   * content projection into the `[footer]` slot requires (NG8011).
   */
  readonly purchaseProblem = computed(() => {
    const state = this.purchaseState();
    return state.status === 'failed' && state.offerId === this.selectedOffer()?.id
      ? state.problem
      : undefined;
  });
  readonly selectedPurchase = computed(() => {
    const offer = this.selectedOffer();
    return offer ? { offer, view: this.purchaseViewFor(offer) } : null;
  });
  readonly filters = CATALOG_FILTERS.filter(
    filter => filter.value === undefined || MARKETPLACE_ITEM_TYPES.includes(filter.value),
  );

  constructor() {
    effect(() => {
      this.courseId();
      this.activeRequest = null;
      this.tracking.reset();
    });
    effect(() => {
      const event = this.tracking.event();
      const state = this.purchaseState();
      if (
        event &&
        state.status === 'accepted' &&
        event.orderId === String(state.order.orderId) &&
        event.courseId === this.courseId() &&
        isFinalOrderStatus(event.status)
      ) {
        this.purchaseState.set({ status: 'completed', offerId: state.offerId });
        this.isDetailOpen.set(false);
        this.catalog.reload();
      }
    });
  }

  selectFilter(itemType: MarketplaceItemType | undefined): void {
    this.selectedItemType.set(itemType);
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  openPurchaseDialog(offer: MarketplaceOffer): void {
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
      disabled:
        this.courseClosed() || !isMarketplaceOfferAvailable(offer) || (running && !isThisOffer),
      errorMessage: state.status === 'failed' && isThisOffer ? state.message : null,
    };
  }

  /** Requests the order for `offer`, reusing the idempotency key only for a safe retry. */
  purchase(offer: MarketplaceOffer): void {
    if (
      this.isPurchaseRunning() ||
      this.courseClosed() ||
      !isMarketplaceOfferAvailable(offer) ||
      offer.courseId !== this.courseId()
    ) {
      return;
    }
    const intentCourseId = this.courseId();
    const requestToken = Symbol('purchase-request');
    this.activeRequest = requestToken;
    const idempotencyKey = this.intents.acquire(offer.courseId, offer.id);
    this.purchaseState.set({ status: 'processing', offerId: offer.id });

    this.orders
      .createOrder({ offerId: offer.id, courseId: offer.courseId, idempotencyKey })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: order => {
          if (this.courseId() !== intentCourseId || this.activeRequest !== requestToken) return;
          this.intents.release(offer.courseId, offer.id, idempotencyKey);
          this.settlePurchase(offer.id, { status: 'accepted', offerId: offer.id, order });
          this.tracking.start({
            orderId: String(order.orderId),
            courseId: offer.courseId,
            offerId: offer.id,
            status: order.status as OrderStatus,
            createdAt: order.createdAt,
          });
        },
        error: (error: unknown) => {
          if (this.courseId() !== intentCourseId || this.activeRequest !== requestToken) return;
          this.logger.error('Marketplace purchase request failed', {
            offerId: offer.id,
            courseId: offer.courseId,
            idempotencyKey,
            ...purchaseFailureDetails(error),
            error,
          });
          if (!shouldReuseIdempotencyKey(error)) {
            this.intents.release(offer.courseId, offer.id, idempotencyKey);
          }
          this.settlePurchase(offer.id, {
            status: 'failed',
            offerId: offer.id,
            message: purchaseErrorMessage(error),
            problem: marketProblemOf(error),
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
}

function isRunning(state: PurchaseState): boolean {
  return state.status === 'processing' || state.status === 'accepted';
}
