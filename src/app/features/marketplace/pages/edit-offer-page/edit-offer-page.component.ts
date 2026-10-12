import { I18nPort, TPipe } from '../../../../core/i18n';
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
 * the change back on submit, then returns to the catalog with a toast. Both
 * route params bind to component inputs (`withComponentInputBinding`).
 */
@Component({
  selector: 'app-edit-offer-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    OfferEditorHeadComponent,
    OfferFormComponent,
    ManageForbiddenStateComponent,
    CourseClosedNoticeComponent,
    TPipe,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="editor-page">
        <app-offer-editor-head
          [courseId]="courseId()"
          [cohortName]="courseName()"
          [title]="'marketplace.manage.editTitle' | t"
          [subtitle]="subtitle()"
          [disabled]="isSubmitting()"
        />

        @if (errorDetail(); as message) {
          <generic-callout tone="danger" [title]="'marketplace.manage.editFailedTitle' | t">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="retry()">
              {{ 'marketplace.manage.retry' | t }}
            </generic-button>
          </generic-callout>
        }

        @if (closed()) {
          <app-course-closed-notice audience="professor" />
        } @else if (professorReadOnly()) {
          <generic-callout tone="info" [title]="'marketplace.manage.readOnlyTitle' | t">
            {{ 'marketplace.manage.readOnlyEdit' | t }}
          </generic-callout>
        } @else if (contextFailed()) {
          <generic-callout tone="danger" [title]="'marketplace.manage.cohortFailedTitle' | t">
            <p>{{ 'marketplace.manage.cohortFailedEdit' | t }}</p>
            <generic-button variant="ghost" size="sm" (click)="retryContext()">
              {{ 'marketplace.manage.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else if (catalog.isLoading() || !canMutate()) {
          <div class="loading-box">
            <generic-spinner
              [label]="
                (canMutate()
                  ? 'marketplace.manage.loadingOffer'
                  : 'marketplace.manage.loadingCohort'
                ) | t
              "
            />
          </div>
        } @else if (loadError(); as message) {
          <generic-callout tone="danger" [title]="'marketplace.manage.offerLoadFailedTitle' | t">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="catalog.reload()">
              {{ 'marketplace.manage.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else if (!offer()) {
          <generic-empty-state
            [title]="'marketplace.manage.offerNotFoundTitle' | t"
            [description]="'marketplace.manage.offerNotFoundDescription' | t: { id: offerId() }"
          />
        } @else {
          <app-offer-form
            mode="edit"
            [initialValue]="offer()"
            [serverErrors]="fieldErrors()"
            [saving]="isSubmitting()"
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
export class EditOfferPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);

  /** Route params bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  readonly offerId = input.required<string>();

  private readonly context = inject(CourseMarketContextService);

  /** Courses archived the course: its catalog is read-only, so the form is not offered. */
  private readonly courseClosed = this.context.courseClosed(() => this.courseId());

  /** The professor holds read-only access to this cohort. */
  readonly professorReadOnly = this.context.professorReadOnly(() => this.courseId());

  /** Fails closed: nothing is saved until the cohort context says it may be. */
  readonly canMutate = this.context.canMutate(() => this.courseId());

  readonly courseName = this.context.courseName(() => this.courseId());

  /** The cohort lookup failed: without it nobody knows what may be changed here. */
  readonly contextFailed = this.context.courseFailed(() => this.courseId());

  retryContext(): void {
    this.context.retryCourse(this.courseId());
  }

  readonly subtitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t('marketplace.manage.editSubtitle', {
      name: this.courseName() ?? this.i18n.t('marketplace.manage.cohortFallback'),
    });
  });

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
    this.i18n.lang();
    return marketErrorMessage(
      this.i18n,
      error,
      this.i18n.t('marketplace.manage.loadCatalogFallback'),
    );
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
  readonly errorDetail = signal<string | undefined>(undefined);
  readonly fieldErrors = signal<ApiFieldErrors>({});

  /** Last update payload, kept so the error callout can retry it. */
  private lastPayload: CatalogOfferUpdateRequest | undefined;

  onSubmit(payload: CatalogOfferPublishRequest | CatalogOfferUpdateRequest): void {
    if (this.isSubmitting() || !this.canMutate()) {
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
    this.errorDetail.set(undefined);
    this.fieldErrors.set({});

    this.manageService.update(this.courseId(), Number(this.offerId()), payload).subscribe({
      next: updated => {
        this.isSubmitting.set(false);
        this.toast.success(this.i18n.t('marketplace.manage.saved', { name: updated.customName }));
        this.goBack();
      },
      error: (error: unknown) => {
        if (isCourseClosedError(error)) {
          this.closedByServer.set(true);
        } else if (isMarketForbidden(error)) {
          this.submitForbidden.set(true);
        } else {
          this.errorDetail.set(
            marketErrorMessage(this.i18n, error, this.i18n.t('marketplace.manage.saveFallback')),
          );
          this.fieldErrors.set(mapApiError(error).fieldErrors);
        }
        this.isSubmitting.set(false);
      },
    });
  }
}
