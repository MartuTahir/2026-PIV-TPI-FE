import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericCallout, GenericConfirmModal, GenericSkeleton } from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ApiFieldErrors, CatalogManageService } from '../../data-access/catalog-manage.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { ChestCatalogOffer } from '../../data-access/chest-editor-prizes';
import { ChestEditorSession } from '../../data-access/chest-editor-session';
import { ChestOfferOption, toChestOfferOptions } from '../../data-access/chest-prize-offers';
import {
  CHEST_STEP_EDITOR_ENABLED,
  wizardRequested,
} from '../../data-access/chest-step-editor.flag';
import { ChestRequest, ChestWarning } from '../../data-access/chest.models';
import { FormLeave } from '../../data-access/form-leave';
import { injectManageMarketLink } from '../../data-access/manage-market-link';
import {
  isMarketForbidden,
  marketErrorMessage,
  marketProblemOf,
} from '../../data-access/market-api-error';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { ChestFormComponent } from '../../ui/chest-form/chest-form.component';
import { ChestEditorComponent } from '../../ui/chest-editor/chest-editor.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';

/**
 * Container page for creating a new course chest (US-12002).
 */
@Component({
  selector: 'app-chest-publish-manage-page',
  standalone: true,
  imports: [
    GenericCallout,
    GenericConfirmModal,
    GenericSkeleton,
    PageComponent,
    ErrorStateComponent,
    CourseClosedNoticeComponent,
    ManageForbiddenStateComponent,
    ChestFormComponent,
    ChestEditorComponent,
    TPipe,
  ],
  templateUrl: './chest-publish-manage-page.component.html',
  styleUrl: './chest-publish-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestPublishManagePageComponent implements LeaveConfirmable {
  private readonly i18n = inject(I18nPort);
  private readonly chestService = inject(ChestManageService);
  private readonly catalogManage = inject(CatalogManageService);
  private readonly contextService = inject(CourseMarketContextService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly stepEditorEnabled = inject(CHEST_STEP_EDITOR_ENABLED);
  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();

  /** `?wizard=true` (bound by the router) asks for the step editor while it is built (Taiga #14153–#14156). */
  readonly wizard = input(false, { transform: wizardRequested });
  /** The step editor opens only where the environment allows it, so production keeps the form. */
  readonly useWizard = computed<boolean>(() => this.stepEditorEnabled && this.wizard());

  private readonly form = viewChild(ChestFormComponent);
  private readonly editor = viewChild(ChestEditorComponent);
  readonly leave = new FormLeave(
    () => (this.useWizard() ? this.editor()?.isDirty() : this.form()?.isDirty()) ?? false,
  );

  canLeave(targetUrl: string): boolean {
    return this.leave.canLeave(targetUrl);
  }

  // Course context & permissions
  readonly closed = this.contextService.courseClosed(() => this.courseId());
  readonly professorReadOnly = this.contextService.professorReadOnly(() => this.courseId());

  // Available catalog offers for prizes
  readonly offersResource = this.catalogManage.catalogResource(() => this.courseId());

  /** The course catalog as loaded; the step editor reads its prize rule and cards from it. */
  readonly catalogOffers = computed<readonly ChestCatalogOffer[]>(() =>
    // A resource in error state throws on `value()`.
    this.offersResource.error() ? [] : (this.offersResource.value() ?? []),
  );

  readonly availableOffers = computed<readonly ChestOfferOption[]>(() =>
    toChestOfferOptions(this.catalogOffers()),
  );

  /** Where the prize picker sends the professor when no offer can be a prize. */
  readonly createOfferLink = computed(() => this.link(this.courseId(), 'publish'));

  /**
   * Saving, publishing and the status commands of the step editor (Taiga #14156). A draft saved
   * on the way to a failed publication stays in it, so the next try does not create another.
   */
  readonly session = new ChestEditorSession({
    courseId: (): string => this.courseId(),
    chest: (): null => null,
    done: (): void => this.leave.leaveAfterSave(this.link(this.courseId(), 'chests')),
  });

  readonly isSubmitting = signal(false);
  readonly serverErrors = signal<ApiFieldErrors>({});
  readonly serverWarnings = signal<readonly ChestWarning[]>([]);
  readonly errorDetail = signal<string | null>(null);

  readonly forbidden = computed(() => isMarketForbidden(this.offersResource.error()));

  /**
   * Why the course offers could not be loaded. Without them the prize picker would look like a
   * course with no offers, so the form waits for a retry.
   */
  protected readonly offersErrorMessage = computed(() => {
    const error = this.offersResource.error();
    if (!error || isMarketForbidden(error)) return null;
    return marketErrorMessage(
      this.i18n,
      error,
      this.i18n.t('marketplace.manage.loadCatalogFallback'),
    );
  });

  onSubmit(request: ChestRequest): void {
    this.isSubmitting.set(true);
    this.serverErrors.set({});
    this.errorDetail.set(null);

    this.chestService.create(this.courseId(), request).subscribe({
      next: created => {
        this.isSubmitting.set(false);
        this.toast.show('success', this.i18n.t('marketplace.chests.manage.form.saveSuccess'));
        this.leave.leaveAfterSave(this.link(this.courseId(), 'chests', created.chestId));
      },
      error: err => {
        this.isSubmitting.set(false);
        const problem = marketProblemOf(err);
        const fieldErrors: ApiFieldErrors = {};
        for (const fe of problem?.errors ?? []) {
          fieldErrors[fe.field] = fe.message;
        }
        this.serverErrors.set(fieldErrors);
        this.errorDetail.set(
          marketErrorMessage(
            this.i18n,
            err,
            this.i18n.t('marketplace.chests.manage.createFailedTitle'),
          ),
        );
      },
    });
  }

  goBack(): void {
    void this.router.navigate(this.link(this.courseId(), 'chests'));
  }
}
