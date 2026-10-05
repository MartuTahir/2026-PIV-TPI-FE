import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { OfferFormComponent } from '../../ui/offer-form/offer-form.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import {
  ApiFieldErrors,
  CatalogManageService,
  mapApiError,
  mapOffer,
} from '../../data-access/catalog-manage.service';
import {
  isCourseClosedError,
  isMarketForbidden,
  marketErrorMessage,
} from '../../data-access/market-api-error';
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
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    OfferFormComponent,
    ManageForbiddenStateComponent,
    CourseClosedNoticeComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="edit-offer-page">
        <header class="page-header">
          <div class="header-titles">
            <span class="header-eyebrow">Gestión de Vitrina</span>
            <h2>Editar oferta</h2>
            <p>
              Actualizá la información, disponibilidad y precio. La plantilla y mecánica del ítem
              quedan fijadas para proteger la coherencia de las compras.
            </p>
          </div>
          <generic-button variant="ghost" size="sm" (click)="goBack()">
            ← Volver al catálogo
          </generic-button>
        </header>

        @if (closed()) {
          <app-course-closed-notice audience="professor" />
        } @else if (catalog.isLoading()) {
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
              <generic-button variant="ghost" size="sm" (click)="retry()">
                Reintentar
              </generic-button>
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
    }
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
        font-family: var(--font-arcade), sans-serif;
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
        padding-bottom: 1.25rem;
        border-bottom: 1px solid var(--border-subtle);
      }

      .header-titles {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
      }

      .header-eyebrow {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.12em;
        color: var(--accent-secondary);
      }

      .page-header h2 {
        margin: 0;
        font-family: var(--font-retro), sans-serif;
        font-size: 1.5rem;
        color: var(--text-primary);
      }

      .page-header p {
        margin: 0;
        font-size: 0.875rem;
        color: var(--text-muted);
        max-width: 48rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditOfferPageComponent {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);

  /** Route params bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  readonly offerId = input.required<string>();

  private readonly context = inject(CourseMarketContextService);

  /** Courses archived the course: its catalog is read-only, so the form is not offered. */
  private readonly courseClosed = this.context.courseClosed(() => this.courseId());

  /** Set when tpi-market itself rejects the request as `course-closed` (the cohort said open). */
  private readonly closedByServer = signal(false);

  readonly closed = computed(() => this.courseClosed() || this.closedByServer());

  readonly canEdit = computed(() => this.permissions.can('editCourseCatalog'));

  readonly catalog = this.manageService.catalogResource(() =>
    this.canEdit() ? this.courseId() : undefined,
  );
  // `.value()` throws while the resource is in error state (no previous data yet).
  readonly offer = computed<CourseCatalogManageOffer | undefined>(() => {
    if (this.catalog.error()) return undefined;
    return this.catalog
      .value()
      ?.map(mapOffer)
      .find(o => o.id === Number(this.offerId()));
  });

  /** Set when the update submission itself comes back 403, not just the load. */
  private readonly submitForbidden = signal(false);

  /** Whole page renders the forbidden state instead of its content when true. */
  readonly forbidden = computed(
    () => !this.canEdit() || this.submitForbidden() || isMarketForbidden(this.catalog.error()),
  );

  readonly loadError = computed(() => {
    const error = this.catalog.error();
    if (!error || isMarketForbidden(error)) return undefined;
    return marketErrorMessage(error, 'No pudimos cargar el catálogo del curso.');
  });

  constructor() {
    // Reset a sticky forbidden state whenever the route navigates to a different course/offer.
    effect(() => {
      this.courseId();
      this.offerId();
      this.submitForbidden.set(false);
      this.closedByServer.set(false);
    });
  }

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
      error: (error: unknown) => {
        if (isCourseClosedError(error)) {
          this.closedByServer.set(true);
        } else if (isMarketForbidden(error)) {
          this.submitForbidden.set(true);
        } else {
          this.errorDetail.set(marketErrorMessage(error, 'No pudimos guardar los cambios.'));
          this.fieldErrors.set(mapApiError(error).fieldErrors);
        }
        this.isSubmitting.set(false);
      },
    });
  }
}
