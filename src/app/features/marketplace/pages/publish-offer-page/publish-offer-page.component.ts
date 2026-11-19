import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { OfferEditorHeadComponent } from '../../ui/offer-editor-head/offer-editor-head.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';
import { OfferFormComponent } from '../../ui/offer-form/offer-form.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { FormLeave } from '../../data-access/form-leave';
import { AutoDismiss } from '../../data-access/auto-dismiss';
import {
  AI_CREDITS_MOCK_ENABLED,
  AI_CREDITS_MOCK_TEMPLATE_ID,
  aiCreditsMockListed,
  withAiCreditsMock,
} from '../../data-access/ai-credits-mock.flag';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import {
  ApiFieldErrors,
  CatalogManageService,
  mapApiError,
} from '../../data-access/catalog-manage.service';
import {
  isCourseClosedError,
  isMarketForbidden,
  extractMarketCode,
  marketErrorMessage,
} from '../../data-access/market-api-error';
import {
  CatalogOfferPublishRequest,
  CatalogOfferUpdateRequest,
} from '../../data-access/catalog-manage.models';

import { injectManageMarketLink } from '../../data-access/manage-market-link';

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
    GenericSkeleton,
    GenericConfirmModal,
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
          [title]="'marketplace.manage.publishTitle' | t"
          [subtitle]="subtitle()"
          [helpTopic]="helpTopics.manageOffers"
          [backLink]="link(courseId())"
          [backLabel]="'marketplace.professor.store.backToSection' | t"
        />

        @if (errorDetail(); as message) {
          <generic-callout
            class="publish-error"
            tone="danger"
            [title]="'marketplace.manage.publishFailedTitle' | t"
            (mouseenter)="errorAutoDismiss.pointerEnter()"
            (mouseleave)="errorAutoDismiss.pointerLeave()"
            (focusin)="errorAutoDismiss.focusIn()"
            (focusout)="errorAutoDismiss.focusOut($event)"
          >
            <p>{{ message }}</p>
            <div class="publish-error-actions">
              <generic-button variant="ghost" size="sm" (click)="retry()">
                {{ 'marketplace.manage.retry' | t }}
              </generic-button>
              <generic-button variant="ghost" size="sm" (click)="closeError()">
                {{ 'marketplace.manage.dismissError' | t }}
              </generic-button>
            </div>
          </generic-callout>
        }

        @if (closed()) {
          <app-course-closed-notice audience="professor" />
        } @else if (professorReadOnly()) {
          <generic-callout tone="info" [title]="'marketplace.manage.readOnlyTitle' | t">
            {{ 'marketplace.manage.readOnlyPublish' | t }}
          </generic-callout>
        } @else if (contextFailed()) {
          <generic-callout tone="danger" [title]="'marketplace.manage.cohortFailedTitle' | t">
            <p>{{ 'marketplace.manage.cohortFailedPublish' | t }}</p>
            <generic-button variant="ghost" size="sm" (click)="retryContext()">
              {{ 'marketplace.manage.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else if (!canMutate() || templates.isLoading()) {
          <div class="loading" aria-busy="true">
            <generic-skeleton variant="text" [lines]="6" aria-hidden="true" />
            <p class="tpi-sr-only" role="status">
              {{
                (canMutate()
                  ? 'marketplace.manage.loadingTemplates'
                  : 'marketplace.manage.loadingCohort'
                ) | t
              }}
            </p>
          </div>
        } @else if (templatesError(); as message) {
          <generic-callout tone="danger" [title]="'marketplace.manage.templatesFailedTitle' | t">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="templates.reload()">
              {{ 'marketplace.manage.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else {
          <app-offer-form
            mode="create"
            [templates]="formTemplates()"
            [serverErrors]="fieldErrors()"
            [saving]="isSubmitting()"
            [aiCreditsSimulated]="aiCreditsSimulated()"
            [cohortEndDate]="cohortEndDate()"
            [cohortName]="courseName()"
            (formSubmit)="onSubmit($event)"
            (cancelled)="goBack()"
          />
        }
      </section>
    }
    @if (leave.pendingUrl()) {
      <generic-confirm-modal
        destructive
        [open]="true"
        [title]="'marketplace.unsavedLeave.title' | t"
        [message]="'marketplace.unsavedLeave.message' | t"
        [confirmLabel]="'marketplace.unsavedLeave.confirm' | t"
        [cancelLabel]="'marketplace.unsavedLeave.stay' | t"
        (confirmed)="leave.confirm()"
        (cancelled)="leave.stay()"
      />
    }
  `,
  styleUrl: './publish-offer-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublishOfferPageComponent implements LeaveConfirmable {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  private readonly i18n = inject(I18nPort);
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();

  private readonly context = inject(CourseMarketContextService);

  /** Courses archived the course: its catalog is read-only, so the form is not offered. */
  private readonly courseClosed = this.context.courseClosed(() => this.courseId());

  /** The professor holds read-only access to this cohort. */
  readonly professorReadOnly = this.context.professorReadOnly(() => this.courseId());

  /** Fails closed: nothing is published until the cohort context says it may be. */
  readonly canMutate = this.context.canMutate(() => this.courseId());

  readonly courseName = this.context.courseName(() => this.courseId());
  readonly cohortEndDate = this.context.courseEndDate(() => this.courseId());

  /** The cohort lookup failed: without it nobody knows what may be changed here. */
  readonly contextFailed = this.context.courseFailed(() => this.courseId());

  retryContext(): void {
    this.context.retryCourse(this.courseId());
  }

  readonly subtitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t('marketplace.manage.publishSubtitle', {
      name: this.courseName() ?? this.i18n.t('marketplace.manage.cohortFallback'),
    });
  });

  /** Set when tpi-market itself rejects the request as `course-closed` (the cohort said open). */
  private readonly closedByServer = signal(false);

  readonly closed = computed(() => this.courseClosed() || this.closedByServer());

  readonly canEdit = computed(() => this.permissions.can('editCourseCatalog'));

  readonly templates = this.manageService.templatesResource(() => this.canEdit());

  private readonly aiCreditsMockEnabled = inject(AI_CREDITS_MOCK_ENABLED);

  /** Templates the form offers: the ones of tpi-market plus, in a review build, the AI credits mock. */
  readonly formTemplates = computed(() => {
    this.i18n.lang();
    return withAiCreditsMock(this.templates.value() ?? [], this.aiCreditsMockEnabled, this.i18n);
  });

  /** The AI credits template on offer is the mock, whose save creates nothing. */
  readonly aiCreditsSimulated = computed(() =>
    aiCreditsMockListed(this.templates.value() ?? [], this.aiCreditsMockEnabled),
  );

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
    this.i18n.lang();
    return marketErrorMessage(
      this.i18n,
      error,
      this.i18n.t('marketplace.manage.templatesFallback'),
    );
  });

  readonly isSubmitting = signal(false);
  readonly errorDetail = signal<string | undefined>(undefined);
  readonly fieldErrors = signal<ApiFieldErrors>({});
  /** Closes the failure above the form after a while; the field errors stay. */
  protected readonly errorAutoDismiss = new AutoDismiss(this.errorDetail);

  private readonly form = viewChild(OfferFormComponent);
  private readonly head = viewChild(OfferEditorHeadComponent);
  /** Asks before the form is discarded; also arms the browser's own prompt. */
  readonly leave = new FormLeave(() => this.form()?.isDirty() ?? false);

  /** Route guard hook: false while the unsaved-changes confirmation is shown. */
  canLeave(targetUrl: string): boolean {
    return this.leave.canLeave(targetUrl);
  }

  constructor() {
    // The route keeps this page for another course: drop sticky states and the failure of the
    // previous one, so Retry cannot send its payload to the new course.
    effect(() => {
      this.courseId();
      untracked(() => {
        this.submitForbidden.set(false);
        this.closedByServer.set(false);
        this.errorDetail.set(undefined);
        this.fieldErrors.set({});
        this.lastPayload = undefined;
      });
    });
  }

  goBack(): void {
    void this.router.navigate(this.link(this.courseId()));
  }

  /** Last request payload, kept so the error callout can retry it. */
  private lastPayload: CatalogOfferPublishRequest | undefined;

  onSubmit(payload: CatalogOfferPublishRequest | CatalogOfferUpdateRequest): void {
    if (this.isSubmitting() || !this.canMutate()) {
      return;
    }
    const request = payload as CatalogOfferPublishRequest;
    if (request.templateId === AI_CREDITS_MOCK_TEMPLATE_ID && this.aiCreditsSimulated()) {
      // shortcut: the mock offer is not saved and never shows in the catalog (tpi-market would answer
      // 400); delete the mock when tpi-market turns market.ai-credits.enabled on.
      this.toast.info(
        this.i18n.t('marketplace.manage.aiCreditsMockTitle', { name: request.customName }),
        this.i18n.t('marketplace.manage.aiCreditsMockDetail'),
      );
      this.form()?.markSaved();
      this.leave.leaveAfterSave(this.link(this.courseId()));
      return;
    }
    this.lastPayload = request;
    this.sendPublish(request);
  }

  /** Closes the failure notice and keeps the keyboard focus on the page: the button that held it is gone. */
  closeError(): void {
    this.errorAutoDismiss.dismiss();
    this.head()?.focusTitle();
  }

  /** Sends the last request again; the notice goes away, so the focus moves to the page heading. */
  retry(): void {
    if (this.lastPayload && !this.isSubmitting()) {
      this.sendPublish(this.lastPayload);
      this.head()?.focusTitle();
    }
  }

  private inCohort(): string {
    const name = this.courseName();
    return name ? this.i18n.t('marketplace.manage.inCohort', { name }) : '';
  }

  private sendPublish(payload: CatalogOfferPublishRequest): void {
    this.isSubmitting.set(true);
    this.errorDetail.set(undefined);
    this.fieldErrors.set({});
    // The course may change before the answer: the route keeps this page for another course.
    const sentCourseId = this.courseId();
    const sentCohort = this.inCohort();

    this.manageService.publish(sentCourseId, payload).subscribe({
      next: offer => {
        this.isSubmitting.set(false);
        this.toast.success(
          this.i18n.t(
            payload.active === false
              ? 'marketplace.manage.savedUnpublished'
              : 'marketplace.manage.published',
            {
              name: offer.customName,
              cohort: sentCohort,
            },
          ),
        );
        if (this.courseId() !== sentCourseId) return;
        this.form()?.markSaved();
        this.leave.leaveAfterSave(this.link(sentCourseId));
      },
      error: (error: unknown) => {
        if (isAiCreditsSavedPaused(payload, error)) {
          // tpi-market saved the offer, paused, because LLM has not opened the course's AI credits
          // pool yet: a retry would publish it twice, so the form leaves as after a save.
          this.isSubmitting.set(false);
          this.toast.warning(
            this.i18n.t('marketplace.manage.aiCreditsPausedTitle', {
              name: payload.customName,
              cohort: sentCohort,
            }),
            this.i18n.t('marketplace.manage.aiCreditsPausedDetail'),
          );
          if (this.courseId() !== sentCourseId) return;
          this.form()?.markSaved();
          this.leave.leaveAfterSave(this.link(sentCourseId));
          return;
        }
        if (this.courseId() !== sentCourseId) {
          // The form on screen belongs to another course: tell the failure with a toast instead.
          this.isSubmitting.set(false);
          this.toast.error(
            this.i18n.t('marketplace.manage.publishFailedTitle'),
            marketErrorMessage(this.i18n, error, this.i18n.t('marketplace.manage.publishFallback')),
          );
          return;
        }
        if (isCourseClosedError(error)) {
          this.closedByServer.set(true);
        } else if (isMarketForbidden(error)) {
          this.submitForbidden.set(true);
        } else {
          this.errorDetail.set(
            marketErrorMessage(this.i18n, error, this.i18n.t('marketplace.manage.publishFallback')),
          );
          this.fieldErrors.set(mapApiError(error).fieldErrors);
        }
        this.isSubmitting.set(false);
      },
    });
  }
}

/**
 * Whether an AI credits publication was refused after it was saved: tpi-market stores the offer,
 * asks LLM for the course's pool and, when there is none yet, pauses it and answers
 * `409 MARKET_OFFER_INACTIVE` (`CourseCatalogManageServiceImpl.linkAiCreditPool`).
 * @param payload the publication that was sent
 * @param error what tpi-market answered
 * @returns true when the offer exists, paused
 */
export function isAiCreditsSavedPaused(
  payload: CatalogOfferPublishRequest,
  error: unknown,
): boolean {
  return payload.itemType === 'AI_CREDITS' && extractMarketCode(error) === 'MARKET_OFFER_INACTIVE';
}
