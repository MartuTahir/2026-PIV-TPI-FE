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

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { OfferFormComponent } from '../../ui/offer-form/offer-form.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import {
  ApiFieldErrors,
  CatalogManageService,
  mapApiError,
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
 * Container for publishing a new catalog offer.
 * Submits the create request to tpi-market via `CatalogManageService`.
 */
@Component({
  selector: 'app-publish-offer-page',
  standalone: true,
  imports: [
    GenericCallout,
    GenericButton,
    GenericSpinner,
    OfferFormComponent,
    ManageForbiddenStateComponent,
    CourseClosedNoticeComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="publish-offer-page">
        <header class="page-header">
          <div>
            <h2>Publicar oferta</h2>
            <p>Sumá una oferta nueva al catálogo del curso.</p>
          </div>
          <generic-button variant="ghost" size="sm" (click)="goBack()">
            ← Volver al catálogo
          </generic-button>
        </header>

        @if (isSubmitting()) {
          <generic-spinner label="Publicando oferta..." />
        }

        @if (createdOffer(); as offer) {
          <generic-callout tone="green" title="Oferta publicada">
            <p>La oferta "{{ offer.customName }}" (#{{ offer.id }}) se publicó correctamente.</p>
          </generic-callout>
        }

        @if (errorDetail(); as message) {
          <generic-callout tone="red" title="No pudimos publicar la oferta">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="retry()">Reintentar</generic-button>
          </generic-callout>
        }

        @if (closed()) {
          <app-course-closed-notice audience="professor" />
        } @else if (templates.isLoading()) {
          <generic-spinner label="Cargando plantillas..." />
        } @else if (templatesError(); as message) {
          <generic-callout tone="red" title="No pudimos cargar las plantillas">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="templates.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else {
          <app-offer-form
            mode="create"
            [templates]="templates.value() ?? []"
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
  private readonly permissions = inject(PermissionsService);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  private readonly context = inject(CourseMarketContextService);

  /** Courses archived the course: its catalog is read-only, so the form is not offered. */
  private readonly courseClosed = this.context.courseClosed(() => this.courseId());

  /** Set when tpi-market itself rejects the request as `course-closed` (the cohort said open). */
  private readonly closedByServer = signal(false);

  readonly closed = computed(() => this.courseClosed() || this.closedByServer());

  readonly canEdit = computed(() => this.permissions.can('editCourseCatalog'));

  readonly templates = this.manageService.templatesResource(() => this.canEdit());

  /** Set when the publish submission itself comes back 403, not just the load. */
  private readonly submitForbidden = signal(false);

  /** Whole page renders the forbidden state instead of its content when true. */
  readonly forbidden = computed(
    () => !this.canEdit() || this.submitForbidden() || isMarketForbidden(this.templates.error()),
  );

  /**
   * Why the base templates could not be loaded. The form is only rendered
   * without it: a resource in error state throws on `value()`.
   */
  readonly templatesError = computed(() => {
    const error = this.templates.error();
    if (!error || isMarketForbidden(error)) return undefined;
    return marketErrorMessage(error, 'No pudimos cargar las plantillas base.');
  });

  readonly isSubmitting = signal(false);
  readonly createdOffer = signal<CourseCatalogManageOffer | undefined>(undefined);
  readonly errorDetail = signal<string | undefined>(undefined);
  readonly fieldErrors = signal<ApiFieldErrors>({});

  constructor() {
    // Reset a sticky forbidden state whenever the route navigates to a different course.
    effect(() => {
      this.courseId();
      this.submitForbidden.set(false);
      this.closedByServer.set(false);
    });
  }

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
      error: (error: unknown) => {
        if (isCourseClosedError(error)) {
          this.closedByServer.set(true);
        } else if (isMarketForbidden(error)) {
          this.submitForbidden.set(true);
        } else {
          this.errorDetail.set(marketErrorMessage(error, 'No pudimos publicar la oferta.'));
          this.fieldErrors.set(mapApiError(error).fieldErrors);
        }
        this.isSubmitting.set(false);
      },
    });
  }
}
