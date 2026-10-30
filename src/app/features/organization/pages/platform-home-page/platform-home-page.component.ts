import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericContentCard,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { platformOrganizationErrorKind } from '../../data-access/platform-organizations.errors';
import { PlatformOrganizationStatus } from '../../data-access/platform-organizations.models';
import { PlatformOrganizationsService } from '../../data-access/platform-organizations.service';

const PAGE_SIZE_OPTIONS = [10, 20];
const VIEW_PREFERENCE_KEY = 'tpi.view.organization.platform-organizations';

function readViewPreference(): ViewMode {
  try {
    const saved = globalThis.localStorage?.getItem(VIEW_PREFERENCE_KEY);
    return saved === 'cards' || saved === 'list' ? saved : 'list';
  } catch {
    return 'list';
  }
}

function writeViewPreference(mode: ViewMode): void {
  try {
    globalThis.localStorage?.setItem(VIEW_PREFERENCE_KEY, mode);
  } catch {
    // The view remains usable when the browser blocks local preferences.
  }
}

/**
 * Platform organization directory. It defaults to the dense list view and remembers the user's
 * cards/list preference without storing authentication or invitation data.
 */
@Component({
  selector: 'app-platform-home-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericContentCard,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './platform-home-page.component.html',
  styleUrl: './platform-home-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformHomePageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly organizations = inject(PlatformOrganizationsService);
  protected readonly permissions = inject(PermissionsService);

  readonly pageIndex = signal(0);
  readonly pageSize = signal(20);
  readonly view = signal<ViewMode>(readViewPreference());
  readonly skeletonCards = [0, 1, 2, 3, 4, 5];
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  readonly pageHeading = viewChild<ElementRef<HTMLElement>>('listHeading');

  protected readonly canRead = computed(() => this.permissions.can('readPlatformOrganizations'));
  protected readonly canCreate = computed(() => this.permissions.can('createPlatformOrganization'));
  protected readonly page = this.organizations.page(() =>
    this.canRead() ? { page: this.pageIndex(), size: this.pageSize() } : undefined,
  );
  protected readonly items = computed(() => this.page.value()?.items ?? []);
  protected readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t('organization.platform.table.name') },
    { key: 'slug', header: this.i18n.t('organization.platform.table.slug') },
    { key: 'status', header: this.i18n.t('organization.platform.table.status') },
    { key: 'details', header: this.i18n.t('organization.platform.table.actions'), align: 'right' },
  ]);
  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.items().map(({ id, name, slug, status }) => ({
      id,
      name,
      slug,
      status: this.statusLabel(status),
      active: status === 'ACTIVE',
    })),
  );
  protected readonly totalItems = computed(() => this.page.value()?.totalElements ?? 0);
  protected readonly totalPages = computed(() => this.page.value()?.totalPages ?? 0);
  protected readonly pageSummary = computed(() => {
    const total = this.totalItems();
    const from = total === 0 ? 0 : this.pageIndex() * this.pageSize() + 1;
    const to = Math.min(this.pageIndex() * this.pageSize() + this.items().length, total);
    return this.i18n.t('common.pagination.summary', {
      from,
      to,
      total,
      noun: this.i18n.t('organization.platform.noun'),
    });
  });

  protected onViewChange(mode: ViewMode): void {
    this.view.set(mode);
    writeViewPreference(mode);
  }

  protected setPage(page: number): void {
    this.pageIndex.set(page);
    this.pageHeading()?.nativeElement.focus();
  }

  protected setPageSize(size: number): void {
    if (!PAGE_SIZE_OPTIONS.includes(size)) return;
    this.pageSize.set(size);
    this.pageIndex.set(0);
  }

  protected statusTone(status: PlatformOrganizationStatus): 'success' | 'neutral' {
    return status === 'ACTIVE' ? 'success' : 'neutral';
  }

  protected statusLabel(status: PlatformOrganizationStatus): string {
    return this.i18n.t(
      status === 'ACTIVE'
        ? 'organization.platform.status.active'
        : 'organization.platform.status.suspended',
    );
  }

  protected errorKind(error: unknown): string {
    return platformOrganizationErrorKind(error);
  }

  protected retry(): void {
    this.page.reload();
  }

  protected goToFirstPage(): void {
    this.setPage(0);
  }
}
