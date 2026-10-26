import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { ChestResponse, ChestStatus } from '../../data-access/chest.models';
import { injectManageMarketLink } from '../../data-access/manage-market-link';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { ManageMarketFilterComponent } from '../../ui/manage-market-filter/manage-market-filter.component';
import { ManageMarketFrameComponent } from '../../ui/manage-market-frame/manage-market-frame.component';
import { ManageMarketNavComponent } from '../manage-market-nav/manage-market-nav.component';
import { ChestManageCardComponent } from '../../ui/chest-manage-card/chest-manage-card.component';
import { ChestManageRowComponent } from '../../ui/chest-manage-row/chest-manage-row.component';

const PAGE_SIZE: Record<ViewMode, number> = { cards: 6, list: 8 };
const VIEW_STORAGE_KEY = 'tpi.view.marketplace.chests';
const STATUS_OPTIONS: (ChestStatus | 'ALL')[] = ['ALL', 'DRAFT', 'PUBLISHED', 'DEACTIVATED'];

/**
 * Course chests management listing page for professors (US-12002).
 */
@Component({
  selector: 'app-chests-manage-page',
  standalone: true,
  imports: [
    RouterLink,
    ErrorStateComponent,
    GenericButton,
    GenericButtonStyle,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
    GenericSearchField,
    GenericSkeleton,
    GenericViewToggle,
    CourseClosedNoticeComponent,
    ManageForbiddenStateComponent,
    ManageMarketFilterComponent,
    ManageMarketFrameComponent,
    ManageMarketNavComponent,
    ChestManageCardComponent,
    ChestManageRowComponent,
    TPipe,
  ],
  templateUrl: './chests-manage-page.component.html',
  styleUrl: './chests-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestsManagePageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly chestService = inject(ChestManageService);
  private readonly contextService = inject(CourseMarketContextService);
  private readonly permissions = inject(PermissionsService);
  private readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();

  // Context & permissions
  protected readonly courseClosed = this.contextService.courseClosed(() => this.courseId());
  protected readonly readOnly = this.contextService.professorReadOnly(() => this.courseId());

  // Filters & pagination state
  readonly searchQuery = signal('');
  readonly selectedStatus = signal<ChestStatus | 'ALL'>('ALL');
  readonly page = signal(0);
  readonly viewMode = signal<ViewMode>(readPersistedViewMode(VIEW_STORAGE_KEY, 'cards'));

  protected readonly pageSize = computed(() => PAGE_SIZE[this.viewMode()]);

  // Chests resource
  readonly chestsResource = this.chestService.chests(() => this.courseId(), {
    page: () => this.page(),
    size: () => this.pageSize(),
    status: () =>
      this.selectedStatus() === 'ALL' ? undefined : (this.selectedStatus() as ChestStatus),
  });

  protected readonly forbidden = computed(() => isMarketForbidden(this.chestsResource.error()));

  protected readonly errorMessage = computed(() => {
    const error = this.chestsResource.error();
    return error
      ? marketErrorMessage(
          this.i18n,
          error,
          this.i18n.t('marketplace.chests.manage.loadFailedTitle'),
        )
      : null;
  });

  protected readonly allChests = computed<readonly ChestResponse[]>(() => {
    return this.chestsResource.value()?.content ?? [];
  });

  protected readonly displayedChests = computed<readonly ChestResponse[]>(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const chests = this.allChests();
    if (!query) return chests;
    return chests.filter(
      c =>
        c.name.toLowerCase().includes(query) ||
        (c.description?.toLowerCase().includes(query) ?? false),
    );
  });

  protected readonly totalElements = computed(() => {
    return this.chestsResource.value()?.page.totalElements ?? 0;
  });

  protected readonly totalPages = computed(() => {
    return this.chestsResource.value()?.page.totalPages ?? 0;
  });

  protected readonly activeFiltersCount = computed(() => {
    return this.selectedStatus() !== 'ALL' ? 1 : 0;
  });

  protected readonly hasFilters = computed(() => {
    return this.activeFiltersCount() > 0 || this.searchQuery().trim().length > 0;
  });

  protected readonly statusOptions = computed(() =>
    STATUS_OPTIONS.map(status => ({
      value: status,
      label:
        status === 'ALL'
          ? this.i18n.t('marketplace.chests.manage.list.statusAll')
          : this.i18n.t(`marketplace.chests.manage.status.${status}`),
    })),
  );

  protected readonly createLink = computed(() => this.link(this.courseId(), 'chests', 'publish'));

  protected readonly countLabel = computed(() => {
    const count = this.displayedChests().length;
    return this.i18n.t('marketplace.chests.manage.list.count', { count });
  });

  constructor() {
    effect(() => {
      persistViewMode(VIEW_STORAGE_KEY, this.viewMode());
    });
  }

  protected onViewModeChange(mode: ViewMode): void {
    this.viewMode.set(mode);
  }

  protected onStatusChange(status: string): void {
    this.selectedStatus.set(status as ChestStatus | 'ALL');
    this.page.set(0);
  }

  protected onPageChange(newPage: number): void {
    this.page.set(newPage);
  }

  protected clearFilters(): void {
    this.searchQuery.set('');
    this.selectedStatus.set('ALL');
    this.page.set(0);
  }

  protected clearPanelFilters(): void {
    this.selectedStatus.set('ALL');
    this.page.set(0);
  }
}
