import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { OfferFormComponent } from '../../ui/offer-form/offer-form.component';
import {
  ApiFieldErrors,
  CatalogManageService,
  mapApiError,
  mapOffer,
} from '../../data-access/catalog-manage.service';
import {
  CatalogOfferPublishRequest,
  CatalogOfferUpdateRequest,
  CourseCatalogManageOffer,
} from '../../data-access/catalog-manage.models';

/**
 * Container for editing an existing catalog offer.
 * The backend has no GET-by-id endpoint, so this loads the course's full
 * catalog via `CatalogManageService` and picks out `:offerId`, then PATCHes
 * the change back on submit. Both route params bind to component inputs
 * (`withComponentInputBinding`).
 */
@Component({
  selector: 'app-edit-offer-page',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericEmptyState, GenericSpinner, OfferFormComponent],
  template: `
    <section class="edit-offer-page">
      <header class="page-header">
        <div>
          <h2>Editar oferta</h2>
          <p>
            La plantilla, el tipo de ítem y la mecánica no se pueden cambiar después de publicar.
          </p>
        </div>
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          ← Volver al catálogo
        </generic-button>
      </header>

      @if (catalog.isLoading()) {
        <generic-spinner label="Cargando oferta..." />
      } @else if (loadError(); as message) {
        <generic-callout tone="red" title="No pudimos cargar la oferta">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" (click)="catalog.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (!offer()) {
        <generic-empty-state
          title="No encontramos la oferta"
          description="No hay ninguna oferta con id {{ offerId() }} en el catálogo del curso."
        />
      } @else {
        @if (isSubmitting()) {
          <generic-spinner label="Guardando cambios..." />
        }

        @if (updatedOffer(); as updated) {
          <generic-callout tone="green" title="Oferta actualizada">
            <p>
              Los cambios de "{{ updated.customName }}" (#{{ updated.id }}) se guardaron
              correctamente.
            </p>
          </generic-callout>
        }

        @if (errorDetail(); as message) {
          <generic-callout tone="red" title="No pudimos guardar los cambios">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="retry()">Reintentar</generic-button>
          </generic-callout>
        }

        <app-offer-form
          mode="edit"
          [initialValue]="offer()"
          [serverErrors]="fieldErrors()"
          (formSubmit)="onSubmit($event)"
        />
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
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditOfferPageComponent {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);

  /** Route params bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();
  readonly offerId = input.required<string>();

  readonly catalog = this.manageService.catalogResource(() => this.courseId());
  readonly offer = computed<CourseCatalogManageOffer | undefined>(() =>
    this.catalog
      .value()
      ?.map(mapOffer)
      .find(o => o.id === Number(this.offerId())),
  );

  readonly loadError = computed(() => {
    const error = this.catalog.error();
    if (!error) return undefined;
    if (error instanceof HttpErrorResponse) {
      return mapApiError(error).detail ?? this.toFallbackMessage(error);
    }
    return error instanceof Error ? error.message : 'No pudimos cargar el catálogo del curso.';
  });

  goBack(): void {
    void this.router.navigate(['/marketplace/manage', this.courseId()]);
  }

  readonly isSubmitting = signal(false);
  readonly updatedOffer = signal<CourseCatalogManageOffer | undefined>(undefined);
  readonly errorDetail = signal<string | undefined>(undefined);
  readonly fieldErrors = signal<ApiFieldErrors>({});

  /** Last update payload, kept so the error callout can retry it. */
  private lastPayload: CatalogOfferUpdateRequest | undefined;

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
    this.errorDetail.set(undefined);
    this.fieldErrors.set({});

    this.manageService.update(this.courseId(), Number(this.offerId()), payload).subscribe({
      next: updated => {
        this.updatedOffer.set(updated);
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
    return `La solicitud falló (estado ${error.status}). ${error.statusText}`.trim();
  }
}
