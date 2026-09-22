import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { JsonPipe } from '@angular/common';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { OfferFormComponent } from '../../ui/offer-form/offer-form.component';
import { CatalogManageService, DEFAULT_COURSE_ID } from '../../data-access/catalog-manage.service';
import {
  CatalogOfferPublishRequest,
  CatalogOfferUpdateRequest,
  CourseCatalogManageOffer,
} from '../../data-access/catalog-manage.models';

/**
 * Container for editing an existing catalog offer.
 * Loads the offer for `:offerId` from tpi-market via `CatalogManageService`
 * and PATCHes it back on submit. Route param binds to the `offerId` input
 * (`withComponentInputBinding`).
 */
@Component({
  selector: 'app-edit-offer-page',
  standalone: true,
  imports: [
    JsonPipe,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    OfferFormComponent,
  ],
  template: `
    <section class="edit-offer-page">
      <header class="page-header">
        <div>
          <h2>Edit offer</h2>
          <p>
            Changes are saved to the backend. Template, item type, and configuration are locked.
          </p>
        </div>
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          ← Back to Catalog
        </generic-button>
      </header>

      @if (isLoading()) {
        <generic-spinner label="Loading offer..." />
      } @else if (loadError(); as message) {
        <generic-callout tone="red" title="Could not load the offer">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" (click)="loadOffer()">Retry</generic-button>
        </generic-callout>
      } @else if (!offer()) {
        <generic-empty-state
          title="Offer not found"
          description="No offer with id {{ offerId() }} exists in the course catalog."
        />
      } @else {
        @if (isSubmitting()) {
          <generic-spinner label="Saving changes..." />
        }

        @if (updatedOffer(); as updated) {
          <generic-callout tone="green" title="Offer updated on the backend">
            <p>Offer #{{ updated.id }} was saved successfully.</p>
            <pre class="submitted-payload">{{ updated | json }}</pre>
          </generic-callout>
        }

        @if (errorMessage(); as message) {
          <generic-callout tone="red" title="Update failed">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="retry()">Retry</generic-button>
          </generic-callout>
        }

        <app-offer-form mode="edit" [initialValue]="offer()" (formSubmit)="onSubmit($event)" />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .edit-offer-page {
        display: grid;
        gap: 1.5rem;
      }

      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        flex-wrap: wrap;
        gap: 1rem;
      }

      .submitted-payload {
        margin: 0.5rem 0 0;
        overflow-x: auto;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditOfferPageComponent {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);

  /** Route param `:offerId` bound via `withComponentInputBinding`. */
  readonly offerId = input.required<string>();

  readonly offer = signal<CourseCatalogManageOffer | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);

  goBack(): void {
    void this.router.navigate(['/marketplace']);
  }
  readonly isSubmitting = signal(false);
  readonly updatedOffer = signal<CourseCatalogManageOffer | undefined>(undefined);
  readonly errorMessage = signal<string | undefined>(undefined);

  /** Last update payload, kept so the error callout can retry it. */
  private lastPayload: CatalogOfferUpdateRequest | undefined;

  constructor() {
    effect(() => {
      // Reading the param inside the effect reloads when navigation changes it.
      void this.offerId();
      this.loadOffer();
    });
  }

  loadOffer(): void {
    const offerId = Number(this.offerId());
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.offer.set(undefined);

    this.manageService.getCatalog(DEFAULT_COURSE_ID).subscribe({
      next: offers => {
        const found = offers.find(offer => offer.id === offerId);
        this.offer.set(found);
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError.set(this.toErrorMessage(error));
        this.isLoading.set(false);
      },
    });
  }

  onSubmit(payload: CatalogOfferPublishRequest | CatalogOfferUpdateRequest): void {
    if (this.isSubmitting()) {
      return;
    }
    const request = payload as CatalogOfferUpdateRequest;
    this.lastPayload = request;
    this.sendUpdate(request);
  }

  retry(): void {
    if (this.lastPayload && !this.isSubmitting()) {
      this.sendUpdate(this.lastPayload);
    }
  }

  private sendUpdate(payload: CatalogOfferUpdateRequest): void {
    this.isSubmitting.set(true);
    this.updatedOffer.set(undefined);
    this.errorMessage.set(undefined);

    this.manageService.update(DEFAULT_COURSE_ID, Number(this.offerId()), payload).subscribe({
      next: updated => {
        this.updatedOffer.set(updated);
        this.isSubmitting.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(this.toErrorMessage(error));
        this.isSubmitting.set(false);
      },
    });
  }

  private toErrorMessage(error: HttpErrorResponse): string {
    if (error instanceof HttpErrorResponse) {
      return `Request failed with status ${error.status}. ${error.statusText}`.trim();
    }
    return 'The request failed. Please try again.';
  }
}
