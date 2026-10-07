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
import { ToastService } from '../../../../core/services/toast.service';
import { OfferEditorHeadComponent } from '../../ui/offer-editor-head/offer-editor-head.component';
import { OfferFormComponent } from '../../ui/offer-form/offer-form.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import {
  ApiFieldErrors,
  CatalogManageService,
  mapApiError,
} from '../../data-access/catalog-manage.service';
import { togglePayload } from '../../data-access/catalog-manage-update';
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
 * Submits the create request to tpi-market via `CatalogManageService`; once it
 * succeeds it goes back to the catalog and says so with a toast. A closed course
 * or a read-only professor gets a notice instead of the form.
 */
@Component({
  selector: 'app-publish-offer-page',
  standalone: true,
  imports: [
    GenericCallout,
    GenericButton,
    GenericSpinner,
    OfferEditorHeadComponent,
    OfferFormComponent,
    ManageForbiddenStateComponent,
    CourseClosedNoticeComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="editor-page">
        <app-offer-editor-head
          [courseId]="courseId()"
          [cohortName]="courseName()"
          title="Publicar oferta"
          [subtitle]="subtitle()"
          [disabled]="isSubmitting()"
        />

        @if (errorDetail(); as message) {
          <generic-callout tone="danger" title="No pudimos publicar la oferta">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="retry()">Reintentar</generic-button>
          </generic-callout>
        }

        @if (closed()) {
          <app-course-closed-notice audience="professor" />
        } @else if (professorReadOnly()) {
          <generic-callout tone="info" title="Solo lectura">
            Sos profesor de solo lectura de esta cohorte: solo el titular puede publicar ofertas.
          </generic-callout>
        } @else if (contextFailed()) {
          <generic-callout tone="danger" title="No pudimos cargar la cohorte">
            <p>Sin eso no sabemos si podés publicar ofertas acá.</p>
            <generic-button variant="ghost" size="sm" (click)="retryContext()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else if (!canMutate() || templates.isLoading()) {
          <div class="loading-box">
            <generic-spinner
              [label]="canMutate() ? 'Cargando plantillas...' : 'Cargando la cohorte...'"
            />
          </div>
        } @else if (templatesError(); as message) {
          <generic-callout tone="danger" title="No pudimos cargar las plantillas">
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
            [saving]="isSubmitting()"
            (activeChosen)="setPublishActive($event)"
            (formSubmit)="onSubmit($event)"
            (cancelled)="goBack()"
          />
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
      box-sizing: border-box;
      min-width: 0;
    }

    /* ponytail: the redesigned shell's main.content already pads the page like the mock;
       drop this and the host padding once that shell lands in core. */
    :host-context(main.content) {
      padding: 0;
    }

    .editor-page {
      display: grid;
      gap: 1.25rem;
    }

    .loading-box {
      display: flex;
      justify-content: center;
      padding: 3rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublishOfferPageComponent {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  private readonly context = inject(CourseMarketContextService);

  /** Courses archived the course: its catalog is read-only, so the form is not offered. */
  private readonly courseClosed = this.context.courseClosed(() => this.courseId());

  /** The professor holds read-only access to this cohort. */
  readonly professorReadOnly = this.context.professorReadOnly(() => this.courseId());

  /** Fails closed: nothing is published until the cohort context says it may be. */
  readonly canMutate = this.context.canMutate(() => this.courseId());

  readonly courseName = this.context.courseName(() => this.courseId());

  /** The cohort lookup failed: without it nobody knows what may be changed here. */
  readonly contextFailed = this.context.courseFailed(() => this.courseId());

  retryContext(): void {
    this.context.retryCourse(this.courseId());
  }

  readonly subtitle = computed(
    () => `Sumá una oferta nueva a la vitrina de ${this.courseName() ?? 'la cohorte'}.`,
  );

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

  /** Whether the offer should go live; the form reports it right before it submits. */
  setPublishActive(active: boolean): void {
    this.publishActive = active;
  }

  goBack(): void {
    void this.router.navigate(['/marketplace/manage', this.courseId()]);
  }

  /** Last request payload, kept so the error callout can retry it. */
  private lastPayload: CatalogOfferPublishRequest | undefined;

  private publishActive = true;

  onSubmit(payload: CatalogOfferPublishRequest | CatalogOfferUpdateRequest): void {
    if (this.isSubmitting() || !this.canMutate()) {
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

  private inCohort(): string {
    const name = this.courseName();
    return name ? ` de ${name}` : '';
  }

  /**
   * Two-step publish for an offer the professor wants saved but not live: the publish API
   * has no `active` field and creates every offer active, so it is paused right after.
   * Simplify to a single request once the backend accepts `active` on publish.
   * The offer exists whatever the pause answers, so the page always goes back to the catalog:
   * staying on the form would invite publishing a duplicate.
   */
  private pause(offer: CourseCatalogManageOffer): void {
    const { customName } = offer;
    this.manageService.update(this.courseId(), offer.id, togglePayload(offer, false)).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.toast.success(
          `"${customName}" quedó guardada en la vitrina${this.inCohort()}, sin publicar.`,
        );
        this.goBack();
      },
      error: () => {
        this.isSubmitting.set(false);
        this.toast.error(
          `Publicamos "${customName}", pero no pudimos pausarla. Pausala desde el catálogo.`,
        );
        this.goBack();
      },
    });
  }

  private sendPublish(payload: CatalogOfferPublishRequest): void {
    this.isSubmitting.set(true);
    this.errorDetail.set(undefined);
    this.fieldErrors.set({});

    this.manageService.publish(this.courseId(), payload).subscribe({
      next: offer => {
        if (this.publishActive) {
          this.isSubmitting.set(false);
          this.toast.success(`"${offer.customName}" ya está en la vitrina${this.inCohort()}.`);
          this.goBack();
        } else {
          this.pause(offer);
        }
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
