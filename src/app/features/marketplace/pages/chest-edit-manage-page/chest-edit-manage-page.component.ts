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

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { ApiFieldErrors, CatalogManageService } from '../../data-access/catalog-manage.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { ChestRequest, ChestWarning } from '../../data-access/chest.models';
import { FormLeave } from '../../data-access/form-leave';
import { injectManageMarketLink } from '../../data-access/manage-market-link';
import {
  chestErrorMessage,
  extractMarketSlug,
  isMarketForbidden,
  marketProblemOf,
} from '../../data-access/market-api-error';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { ChestFormComponent, ChestOfferOption } from '../../ui/chest-form/chest-form.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';

/**
 * Container page for editing an existing course chest (US-12002).
 */
@Component({
  selector: 'app-chest-edit-manage-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericSkeleton,
    GenericTitle,
    BackLinkComponent,
    CourseClosedNoticeComponent,
    ManageForbiddenStateComponent,
    ChestFormComponent,
    TPipe,
  ],
  templateUrl: './chest-edit-manage-page.component.html',
  styleUrl: './chest-edit-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestEditManagePageComponent implements LeaveConfirmable {
  private readonly i18n = inject(I18nPort);
  private readonly chestService = inject(ChestManageService);
  private readonly catalogManage = inject(CatalogManageService);
  private readonly contextService = inject(CourseMarketContextService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();
  readonly chestId = input.required<string>();

  private readonly form = viewChild(ChestFormComponent);
  readonly leave = new FormLeave(() => this.form()?.isDirty() ?? false);

  canLeave(targetUrl: string): boolean {
    return this.leave.canLeave(targetUrl);
  }

  // Course context & permissions
  readonly closed = this.contextService.courseClosed(() => this.courseId());
  readonly professorReadOnly = this.contextService.professorReadOnly(() => this.courseId());

  // Chest resource
  readonly chestResource = this.chestService.chest(
    () => this.courseId(),
    () => this.chestId(),
  );

  // Catalog offers
  readonly offersResource = this.catalogManage.catalogResource(() => this.courseId());

  readonly availableOffers = computed<readonly ChestOfferOption[]>(() => {
    const raw = this.offersResource.value() ?? [];
    return raw
      .filter(o => ['SHIELD', 'BOOST_XP', 'BOOST_COINS', 'LIFE'].includes(o.itemType))
      .map(o => ({
        id: o.id,
        name: o.name,
        coinPrice: o.coinPrice,
        itemType: o.itemType,
      }));
  });

  readonly isSubmitting = signal(false);
  readonly serverErrors = signal<ApiFieldErrors>({});
  readonly serverWarnings = signal<readonly ChestWarning[]>([]);
  readonly errorDetail = signal<string | null>(null);
  readonly isConflict = signal(false);

  readonly forbidden = computed(
    () =>
      isMarketForbidden(this.chestResource.error()) ||
      isMarketForbidden(this.offersResource.error()),
  );

  onSubmit(request: ChestRequest): void {
    const chest = this.chestResource.value();
    if (!chest) return;

    this.isSubmitting.set(true);
    this.serverErrors.set({});
    this.errorDetail.set(null);
    this.isConflict.set(false);

    const payload: ChestRequest = {
      ...request,
      version: chest.version,
    };

    this.chestService.update(this.courseId(), this.chestId(), payload).subscribe({
      next: updated => {
        this.isSubmitting.set(false);
        this.toast.show('success', this.i18n.t('marketplace.chests.manage.form.saveSuccess'));
        this.leave.leaveAfterSave(this.link(this.courseId(), 'chests', updated.chestId));
      },
      error: err => {
        this.isSubmitting.set(false);
        const slug = extractMarketSlug(err);
        if (slug === 'chest-version-conflict') {
          this.isConflict.set(true);
          return;
        }

        const problem = marketProblemOf(err);
        const fieldErrors: ApiFieldErrors = {};
        for (const fe of problem?.errors ?? []) {
          fieldErrors[fe.field] = fe.message;
        }
        this.serverErrors.set(fieldErrors);
        this.errorDetail.set(
          chestErrorMessage(
            this.i18n,
            err,
            this.i18n.t('marketplace.chests.manage.editFailedTitle'),
          ),
        );
      },
    });
  }

  reloadChest(): void {
    this.isConflict.set(false);
    this.chestResource.reload();
  }

  goBack(): void {
    void this.router.navigate(this.link(this.courseId(), 'chests', this.chestId()));
  }
}
