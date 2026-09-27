import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { OfferFormComponent } from '../../ui/offer-form/offer-form.component';
import {
  ApiFieldErrors,
  CatalogManageService,
  mapApiError,
} from '../../data-access/catalog-manage.service';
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
  imports: [GenericCallout, GenericButton, GenericSpinner, OfferFormComponent],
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
          <p>Offer "{{ offer.customName }}" (#{{ offer.id }}) was created successfully.</p>
        </generic-callout>
      }

      @if (errorDetail(); as message) {
        <generic-callout tone="red" title="Publish failed">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" (click)="retry()">Retry</generic-button>
        </generic-callout>
      }

      <app-offer-form
        mode="create"
        [templates]="templates.value() ?? []"
        [serverErrors]="fieldErrors()"
        (formSubmit)="onSubmit($event)"
      />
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
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublishOfferPageComponent {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  readonly templates = this.manageService.templatesResource();

  readonly isSubmitting = signal(false);
  readonly createdOffer = signal<CourseCatalogManageOffer | undefined>(undefined);
  readonly errorDetail = signal<string | undefined>(undefined);
  readonly fieldErrors = signal<ApiFieldErrors>({});

  goBack(): void {
    void this.router.navigate(['/marketplace/manage', this.courseId()]);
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
    this.errorDetail.set(undefined);
    this.fieldErrors.set({});

    this.manageService.publish(this.courseId(), payload).subscribe({
      next: offer => {
        this.createdOffer.set(offer);
        this.isSubmitting.set(false);
      },
      error: (error: HttpErrorResponse) => {
        const parsed = mapApiError(error);
        this.errorDetail.set(parsed.detail ?? this.toFallbackMessage(error));
        this.fieldErrors.set(parsed.fieldErrors);
        this.isSubmitting.set(false);
      },
    });
  }

  private toFallbackMessage(error: HttpErrorResponse): string {
    return `Request failed with status ${error.status}. ${error.statusText}`.trim();
  }
}
