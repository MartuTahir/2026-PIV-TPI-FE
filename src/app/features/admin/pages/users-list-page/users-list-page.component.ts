import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericMenuItem,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTitle,
  Tone,
} from '@2026-p4-fe/ui';

import { API } from '../../../../core/config/api.config';
import { I18nPort } from '../../../../core/i18n';
import { AccountStatus, Role } from '../../../../core/models/auth.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { RoleLabelPipe } from '../../../../core/utils/role-label.pipe';
import { RowActionsMenuComponent } from '../../../../core/ui/row-actions-menu/row-actions-menu.component';
import { AdminUser } from '../../data-access/admin-users.model';
import { UserCreatePageComponent } from '../user-create-page/user-create-page.component';
import {
  UserDeleteDialogComponent,
  UserDeleteTarget,
} from '../user-delete-dialog/user-delete-dialog.component';
import { UserRolePageComponent } from '../user-role-page/user-role-page.component';

const ROLES: readonly Role[] = ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN'];
/** 8 rows fit the screen next to the toolbar without scrolling the page. */
const PAGE_SIZES: readonly number[] = [8, 20, 50];
const DEFAULT_PAGE_SIZE = 8;
const PAGE_SIZE_OPTIONS: GenericSelectOption[] = PAGE_SIZES.map(size => ({
  value: String(size),
  label: String(size),
}));
const SKELETON_ROWS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

type SortKey = 'name' | 'createdAt';
type SortDir = 'asc' | 'desc';

/** Newest accounts first; a name column reads naturally from A to Z. */
const DEFAULT_SORT: SortKey = 'createdAt';
const DEFAULT_DIR: Record<SortKey, SortDir> = { name: 'asc', createdAt: 'desc' };

interface StatusMeta {
  label: string;
  tone: Tone;
  appearance: 'soft' | 'outline';
}

/** Only the states that need attention carry warm colour; the normal state is green. */
const STATUS_META: Record<string, StatusMeta> = {
  ACTIVE: { label: 'Activo', tone: 'success', appearance: 'soft' },
  PENDING_EMAIL: { label: 'Pendiente de email', tone: 'gold', appearance: 'soft' },
  PENDING_COURSE: { label: 'Pendiente de curso', tone: 'gold', appearance: 'soft' },
  DEACTIVATED: { label: 'Desactivado', tone: 'neutral', appearance: 'outline' },
};

const STATUS_OPTIONS: GenericSelectOption[] = [
  { value: '', label: 'Todos' },
  ...Object.entries(STATUS_META).map(([value, meta]) => ({ value, label: meta.label })),
];

const PROFILE_ITEM: GenericMenuItem = { id: 'profile', label: 'Ver perfil' };

/** Constant arrays: a new one per change detection pass would re-render the dropdown every time. */
const VIEW_MENU: GenericMenuItem[] = [PROFILE_ITEM];
const EDIT_MENU: GenericMenuItem[] = [
  PROFILE_ITEM,
  { id: 'role', label: 'Cambiar rol' },
  { id: 'delete', label: 'Eliminar', danger: true },
];

/** Query params that `updateParams` may write; `null` removes the param from the URL. */
type ParamsPatch = Partial<
  Record<'q' | 'role' | 'status' | 'page' | 'size' | 'sort' | 'dir', string | null>
>;

@Component({
  selector: 'app-users-list-page',
  standalone: true,
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    RoleLabelPipe,
    GenericAvatar,
    GenericBadge,
    GenericButton,
    GenericCallout,
    RowActionsMenuComponent,
    UserDeleteDialogComponent,
    UserRolePageComponent,
    UserCreatePageComponent,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericTitle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users-list-page.component.html',
  styleUrl: './users-list-page.component.css',
})
export class UsersListPageComponent {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  protected readonly perms = inject(PermissionsService);

  // Filter state lives in the URL (bound by `withComponentInputBinding`), so it survives
  // navigating to a profile and back.
  readonly q = input<string>();
  readonly role = input<string>();
  readonly status = input<string>();
  readonly page = input<string>();
  readonly size = input<string>();
  readonly sort = input<string>();
  readonly dir = input<string>();

  protected readonly users = httpResource<AdminUser[]>(() => API.users);
  /** User whose role is being changed in the side panel; `null` hides the panel. */
  protected readonly roleUser = signal<AdminUser | null>(null);
  /** The new-admin form is open in the side panel; it replaces a role panel and vice versa. */
  protected readonly creating = signal(false);
  /** Account being deleted in the confirmation modal; `null` hides it. */
  protected readonly deleteTarget = signal<UserDeleteTarget | null>(null);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  protected readonly skeletonRows = SKELETON_ROWS;
  protected readonly statusOptions = STATUS_OPTIONS;

  protected readonly roleOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: 'Todos' },
      ...ROLES.map(value => ({ value, label: this.i18n.t(`navbar.roles.${value}`) })),
    ];
  });

  protected readonly query = computed(() => this.q() ?? '');
  protected readonly roleFilter = computed(() => this.role() ?? '');
  protected readonly statusFilter = computed(() => this.status() ?? '');
  protected readonly hasFilters = computed(
    () => !!(this.query() || this.roleFilter() || this.statusFilter()),
  );

  protected readonly pageSize = computed(() => {
    const size = Number(this.size());
    return PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
  });

  protected readonly sortKey = computed<SortKey>(() =>
    this.sort() === 'name' ? 'name' : DEFAULT_SORT,
  );

  protected readonly sortDir = computed<SortDir>(() => {
    const dir = this.dir();
    return dir === 'asc' || dir === 'desc' ? dir : DEFAULT_DIR[this.sortKey()];
  });

  protected readonly filtered = computed<AdminUser[]>(() => {
    const list = this.users.value() ?? [];
    const q = this.query().trim().toLowerCase();
    const role = this.roleFilter();
    const status = this.statusFilter();
    return list.filter(
      u =>
        (!role || u.role === role) &&
        (!status || u.accountStatus === status) &&
        (!q || `${u.firstNames} ${u.lastNames} ${u.email}`.toLowerCase().includes(q)),
    );
  });

  /** A sorted copy; accounts without a creation date go last in both directions. */
  protected readonly sorted = computed<AdminUser[]>(() => {
    const factor = this.sortDir() === 'asc' ? 1 : -1;
    if (this.sortKey() === 'name') {
      const fullName = (u: AdminUser): string => `${u.firstNames} ${u.lastNames}`;
      return [...this.filtered()].sort(
        (a, b) => factor * fullName(a).localeCompare(fullName(b), 'es', { sensitivity: 'base' }),
      );
    }
    const time = (u: AdminUser): number => (u.createdAt ? Date.parse(u.createdAt) : NaN);
    return [...this.filtered()].sort((a, b) => {
      const ta = time(a);
      const tb = time(b);
      if (Number.isNaN(ta) || Number.isNaN(tb)) {
        return Number.isNaN(ta) === Number.isNaN(tb) ? 0 : Number.isNaN(ta) ? 1 : -1;
      }
      return factor * (ta - tb);
    });
  });

  /** Zero-based; clamped so a stale `?page=` never lands past the last page. */
  protected readonly pageIndex = computed(() => {
    const requested = Math.max(0, (Number(this.page()) || 1) - 1);
    const last = Math.max(0, Math.ceil(this.filtered().length / this.pageSize()) - 1);
    return Math.min(requested, last);
  });

  /** First and last row number of the current page, for the "Mostrando 1–10 de 33" line. */
  protected readonly rangeFrom = computed(() => this.pageIndex() * this.pageSize() + 1);
  protected readonly rangeTo = computed(() =>
    Math.min((this.pageIndex() + 1) * this.pageSize(), this.filtered().length),
  );

  protected readonly pageRows = computed(() => {
    const start = this.pageIndex() * this.pageSize();
    return this.sorted().slice(start, start + this.pageSize());
  });

  protected statusMeta(status: AccountStatus): StatusMeta {
    return STATUS_META[status] ?? { label: status, tone: 'neutral', appearance: 'outline' };
  }

  /** Everyone can open a profile; changing a role or deleting needs the right over that account. */
  protected menuFor(user: AdminUser): GenericMenuItem[] {
    return this.perms.canEditUser(user) ? EDIT_MENU : VIEW_MENU;
  }

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | null {
    if (this.sortKey() !== key) return null;
    return this.sortDir() === 'asc' ? 'ascending' : 'descending';
  }

  /** Decorative arrow; the state itself is announced through `aria-sort`. */
  protected sortIcon(key: SortKey): string {
    if (this.sortKey() !== key) return '↕';
    return this.sortDir() === 'asc' ? '↑' : '↓';
  }

  protected toggleSort(key: SortKey): void {
    const dir =
      this.sortKey() === key ? (this.sortDir() === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[key];
    this.updateParams({
      sort: key === DEFAULT_SORT ? null : key,
      dir: dir === DEFAULT_DIR[key] ? null : dir,
      page: null,
    });
  }

  protected setQuery(q: string): void {
    this.updateParams({ q: q || null, page: null });
  }

  protected setRole(role: string): void {
    this.updateParams({ role: role || null, page: null });
  }

  protected setStatus(status: string): void {
    this.updateParams({ status: status || null, page: null });
  }

  protected setPage(index: number): void {
    this.updateParams({ page: index > 0 ? String(index + 1) : null });
  }

  protected setPageSize(size: number): void {
    this.updateParams({ size: size === DEFAULT_PAGE_SIZE ? null : String(size), page: null });
  }

  protected onPageSizeSelect(value: string): void {
    this.setPageSize(Number(value));
  }

  protected clearFilters(): void {
    this.updateParams({ q: null, role: null, status: null, page: null });
  }

  protected onAction(user: AdminUser, item: GenericMenuItem): void {
    if (item.id === 'profile') {
      void this.router.navigate(['/profile/public', user.id]);
    } else if (item.id === 'role') {
      this.creating.set(false);
      this.roleUser.set(user);
    } else if (item.id === 'delete') {
      this.deleteTarget.set({
        id: user.id,
        email: user.email,
        name: `${user.firstNames} ${user.lastNames}`,
      });
    }
  }

  protected openCreate(): void {
    this.roleUser.set(null);
    this.creating.set(true);
  }

  protected onUserCreated(): void {
    this.creating.set(false);
    this.users.reload();
  }

  protected onUserDeleted(): void {
    this.deleteTarget.set(null);
    this.users.reload();
  }

  protected onRoleSaved(): void {
    this.roleUser.set(null);
    this.users.reload();
  }

  private updateParams(patch: ParamsPatch): void {
    void this.router.navigate([], {
      queryParams: patch,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
