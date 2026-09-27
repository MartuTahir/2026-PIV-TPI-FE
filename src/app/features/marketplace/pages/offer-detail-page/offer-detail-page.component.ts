import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { OfferDetailService } from '../../data-access/offer-detail.service';
import { OfferDetailComponent } from '../../ui/offer-detail/offer-detail.component';

/** Why the offer cannot be shown. */
type OfferFailure = 'unavailable' | 'forbidden' | 'failed';

/**
 * HTTP status of a resource error. The resource returns `HttpErrorResponse` as is, but
 * the status is also looked up in `.cause` in case the error comes wrapped.
 */
function httpStatusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  if (error instanceof HttpErrorResponse) {
    return error.status;
  }
  return httpStatusOf((error as { cause?: unknown }).cause);
}

/**
 * Offer detail page for the student (US-98 · Task #972).
 *
 * Container: reads the `offerId` route parameter, asks `OfferDetailService` for the offer
 * and shows the loading, unavailable (404), no access (403) and generic error states.
 * Buying is out of scope here (US-138 / US-139).
 */
@Component({
  selector: 'app-offer-detail-page',
  standalone: true,
  imports: [OfferDetailComponent, GenericSpinner, GenericCallout, GenericButton],
  template: `
    @switch (failure()) {
      @case ('unavailable') {
        <div role="alert">
          <generic-callout tone="cyan" [title]="'Oferta no disponible'">
            <p>Esta oferta ya no está disponible.</p>
          </generic-callout>
        </div>
      }
      @case ('forbidden') {
        <div role="alert">
          <generic-callout tone="red" [title]="'Sin acceso'">
            <p>No tenés acceso a esta oferta.</p>
          </generic-callout>
        </div>
      }
      @case ('failed') {
        <div role="alert">
          <generic-callout tone="red" [title]="'Error'">
            <p>No pudimos cargar la oferta.</p>
            <generic-button variant="ghost" size="sm" (click)="retry()">Reintentar</generic-button>
          </generic-callout>
        </div>
      }
      @default {
        @if (offer(); as current) {
          <app-offer-detail [offer]="current" />
        } @else if (offerResource.isLoading()) {
          <generic-spinner label="Cargando la oferta…" />
        }
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferDetailPageComponent {
  private readonly service = inject(OfferDetailService);

  /** Offer id, bound from the `:offerId` route parameter. */
  readonly offerId = input<string>();

  protected readonly offerResource = this.service.detail(() => this.offerId());

  protected readonly failure = computed<OfferFailure | undefined>(() => {
    const error = this.offerResource.error();
    if (error == null) {
      return undefined;
    }
    switch (httpStatusOf(error)) {
      case 404:
        return 'unavailable';
      case 403:
        return 'forbidden';
      default:
        return 'failed';
    }
  });

  /** Only read while there is no failure: a resource in error state throws on `value()`. */
  protected readonly offer = computed(() =>
    this.failure() === undefined ? this.offerResource.value() : undefined,
  );

  protected retry(): void {
    this.offerResource.reload();
  }
}
