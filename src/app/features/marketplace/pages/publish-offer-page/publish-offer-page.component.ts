import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { JsonPipe } from '@angular/common';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { OfferFormComponent } from '../../ui/offer-form/offer-form.component';
import { CatalogManageService, DEFAULT_COURSE_ID } from '../../data-access/catalog-manage.service';
import {
  CatalogOfferPublishRequest,
  CatalogOfferUpdateRequest,
  CourseCatalogManageOffer,
} from '../../data-access/catalog-manage.models';

/**
 * Container for publishing a new catalog offer.
 * Submits the create request to tpi-market via `CatalogManageService`.
 */
@Component({
  selector: 'app-publish-offer-page',
  standalone: true,
  imports: [JsonPipe, GenericCallout, GenericButton, GenericSpinner, OfferFormComponent],
  template: `
    <section class="publish-offer-page">
      <header class="page-header">
        <div>
          <h2>Publish offer</h2>
          <p>Publish a new offer to the course catalog. The request is sent to the backend.</p>
        </div>
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          ← Back to Catalog
        </generic-button>
      </header>

      @if (isSubmitting()) {
        <generic-spinner label="Publishing offer..." />
      }

      @if (createdOffer(); as offer) {
        <generic-callout tone="green" title="Offer published to the backend">
          <p>Offer #{{ offer.id }} was created successfully for course {{ offer.courseId }}.</p>
          <pre class="submitted-payload">{{ offer | json }}</pre>
        </generic-callout>
      }

      @if (errorMessage(); as message) {
        <generic-callout tone="red" title="Publish failed">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" (click)="retry()">Retry</generic-button>
        </generic-callout>
      }

      <app-offer-form mode="create" (formSubmit)="onSubmit($event)" />
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .publish-offer-page {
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
export class PublishOfferPageComponent {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);

  readonly isSubmitting = signal(false);
  readonly createdOffer = signal<CourseCatalogManageOffer | undefined>(undefined);
  readonly errorMessage = signal<string | undefined>(undefined);

  goBack(): void {
    void this.router.navigate(['/marketplace']);
  }

  /** Last request payload, kept so the error callout can retry it. */
  private lastPayload: CatalogOfferPublishRequest | undefined;

  onSubmit(payload: CatalogOfferPublishRequest | CatalogOfferUpdateRequest): void {
    if (this.isSubmitting()) {
      return;
    }
    const request = payload as CatalogOfferPublishRequest;
    this.lastPayload = request;
    this.sendPublish(request);
  }

  retry(): void {
    if (this.lastPayload && !this.isSubmitting()) {
      this.sendPublish(this.lastPayload);
    }
  }

  private sendPublish(payload: CatalogOfferPublishRequest): void {
    this.isSubmitting.set(true);
    this.createdOffer.set(undefined);
    this.errorMessage.set(undefined);

    this.manageService.publish(DEFAULT_COURSE_ID, payload).subscribe({
      next: offer => {
        this.createdOffer.set(offer);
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
