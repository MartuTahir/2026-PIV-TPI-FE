import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericIcon,
  GenericItemIcon,
  GenericSkeleton,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { ChestRarity, ChestStatus, formatProbability } from '../../data-access/chest.models';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { chestWarningText } from '../../data-access/chest-warning.text';
import { injectManageMarketLink } from '../../data-access/manage-market-link';
import { chestErrorMessage, isMarketForbidden } from '../../data-access/market-api-error';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { chestRarityClass, chestRarityLabelKey, chestRarityTone } from '../../ui/chest-rarity';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';

const STATUS_TONES: Readonly<Record<ChestStatus, Tone>> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  DEACTIVATED: 'danger',
};

/**
 * Container page for professor chest detail view (US-12002).
 */
@Component({
  selector: 'app-chest-detail-manage-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericIcon,
    GenericItemIcon,
    GenericSkeleton,
    ErrorStateComponent,
    PageComponent,
    CourseClosedNoticeComponent,
    ManageForbiddenStateComponent,
    TPipe,
  ],
  templateUrl: './chest-detail-manage-page.component.html',
  styleUrl: './chest-detail-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestDetailManagePageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly chestService = inject(ChestManageService);
  private readonly contextService = inject(CourseMarketContextService);
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();
  readonly chestId = input.required<string>();

  // Modals state
  readonly publishModalOpen = signal(false);
  readonly deactivateModalOpen = signal(false);
  readonly deleteModalOpen = signal(false);
  readonly actionInFlight = signal(false);

  // Context & permissions
  readonly closed = this.contextService.courseClosed(() => this.courseId());
  readonly courseName = this.contextService.courseName(() => this.courseId());
  readonly professorReadOnly = this.contextService.professorReadOnly(() => this.courseId());
  readonly canManage = computed(
    () =>
      !this.closed() && !this.professorReadOnly() && this.permissions.can('manageCourseCatalog'),
  );

  // Chest resource
  readonly chestResource = this.chestService.chest(
    () => this.courseId(),
    () => this.chestId(),
  );

  readonly chest = computed(() => this.chestResource.value());

  readonly forbidden = computed(() => isMarketForbidden(this.chestResource.error()));

  protected readonly loadErrorMessage = computed(() => {
    const error = this.chestResource.error();
    return error
      ? chestErrorMessage(
          this.i18n,
          error,
          this.i18n.t('marketplace.chests.manage.loadFailedTitle'),
        )
      : null;
  });

  /** Warnings in the professor's own words, naming the prize that causes each one. */
  protected readonly warningTexts = computed(() => {
    const chest = this.chest();
    return chest ? chest.warnings.map(w => chestWarningText(w, chest.prizes, this.i18n)) : [];
  });

  protected readonly pageTitle = computed(
    () => this.chest()?.name ?? this.i18n.t('marketplace.chests.manage.detail.titleFallback'),
  );

  protected readonly statusTone = computed<Tone>(() => {
    const status = this.chest()?.status;
    return status ? (STATUS_TONES[status] ?? 'neutral') : 'neutral';
  });

  protected readonly limitText = computed(() => {
    const limit = this.chest()?.purchaseLimit;
    if (!limit) {
      return this.i18n.t('marketplace.chests.manage.detail.unlimited');
    }
    const period = this.i18n.t(`marketplace.chests.manage.period.${limit.period}`);
    return this.i18n.t('marketplace.chests.manage.detail.limitText', {
      max: limit.maxPerStudent,
      period,
    });
  });

  protected readonly editLink = computed(() =>
    this.link(this.courseId(), 'chests', this.chestId(), 'edit'),
  );

  protected rarityTone(rarity: ChestRarity): Tone {
    return chestRarityTone(rarity);
  }

  protected probabilityText(probability: number): string {
    return formatProbability(probability, this.i18n.locale());
  }

  protected rarityLabel(rarity: ChestRarity): string {
    return this.i18n.t(chestRarityLabelKey(rarity));
  }

  protected rarityCss(rarity: ChestRarity): string {
    return chestRarityClass(rarity);
  }

  onPublish(): void {
    this.actionInFlight.set(true);
    this.chestService.publish(this.courseId(), this.chestId()).subscribe({
      next: () => {
        this.actionInFlight.set(false);
        this.publishModalOpen.set(false);
        this.toast.show(
          'success',
          this.i18n.t('marketplace.chests.manage.detail.publishedSuccess'),
        );
        this.chestResource.reload();
      },
      error: err => {
        this.actionInFlight.set(false);
        this.toast.show('error', chestErrorMessage(this.i18n, err));
      },
    });
  }

  onDeactivate(): void {
    this.actionInFlight.set(true);
    this.chestService.deactivate(this.courseId(), this.chestId()).subscribe({
      next: () => {
        this.actionInFlight.set(false);
        this.deactivateModalOpen.set(false);
        this.toast.show(
          'success',
          this.i18n.t('marketplace.chests.manage.detail.deactivatedSuccess'),
        );
        this.chestResource.reload();
      },
      error: err => {
        this.actionInFlight.set(false);
        this.toast.show('error', chestErrorMessage(this.i18n, err));
      },
    });
  }

  onDelete(): void {
    this.actionInFlight.set(true);
    this.chestService.delete(this.courseId(), this.chestId()).subscribe({
      next: () => {
        this.actionInFlight.set(false);
        this.deleteModalOpen.set(false);
        this.toast.show('success', this.i18n.t('marketplace.chests.manage.detail.deletedSuccess'));
        void this.router.navigate(this.link(this.courseId(), 'chests'));
      },
      error: err => {
        this.actionInFlight.set(false);
        this.toast.show('error', chestErrorMessage(this.i18n, err));
      },
    });
  }
}
