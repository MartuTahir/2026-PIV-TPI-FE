import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { concatMap, Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericConfirmModal,
  GenericDisclosure,
  GenericDrawer,
  GenericEmptyState,
  GenericInput,
  GenericModal,
  GenericPagination,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableRowDetail,
  GenericTabs,
  GenericTextarea,
  GenericTooltip,
  GenericViewToggle,
} from '@2026-p4-fe/ui';
import type { GenericTableColumn, GenericTableRow, GenericTabItem, ViewMode } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  AccessScope,
  PermissionCatalogueItem,
  PermissionPack,
  PermissionRole,
} from '../../data-access/access-admin.models';
import { AccessAdminService } from '../../data-access/access-admin.service';

function mutationErrorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'organization.permissions.errors.generic';
  switch (error.slug) {
    case 'permission-escalation':
      return 'organization.permissions.errors.escalation';
    case 'permission-conflict':
      return 'organization.permissions.errors.conflict';
    case 'permission-wrong-scope':
      return 'organization.permissions.errors.wrongScope';
    case 'unknown-permission':
      return 'organization.permissions.errors.unknownPermission';
    case 'access-denied':
      return 'organization.permissions.errors.denied';
    default:
      return 'organization.permissions.errors.generic';
  }
}

function readPackViewMode(key: string): ViewMode {
  try {
    return localStorage.getItem(key) === 'cards' ? 'cards' : 'list';
  } catch {
    return 'list';
  }
}

/** Separates permission packs, role baselines, and account access navigation by scope. */
@Component({
  selector: 'app-permissions-admin-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDisclosure,
    GenericDrawer,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    GenericPagination,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTableRowDetail,
    OverlayFocusDirective,
    GenericTabs,
    GenericTextarea,
    GenericTooltip,
    GenericViewToggle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './permissions-admin-page.component.html',
  styleUrl: './permissions-admin-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PermissionsAdminPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly service = inject(AccessAdminService);

  protected readonly scope: AccessScope =
    this.route.snapshot.data['scope'] === 'platform' ? 'platform' : 'organization';
  private readonly packViewKey = `tpi.view.${this.scope}.permissions.packs`;
  readonly activeTab = signal('packs');
  readonly packViewMode = signal<ViewMode>(readPackViewMode(this.packViewKey));
  readonly packPage = signal(0);
  readonly packPageSize = signal(this.packViewMode() === 'cards' ? 6 : 8);
  readonly selectedRole = signal<PermissionRole>(
    this.scope === 'platform' ? 'PLATFORM_SUPER_ADMIN' : 'STUDENT',
  );
  readonly packKey = signal('');
  readonly packNameInput = signal('');
  readonly packDescriptionInput = signal('');
  readonly selectedPermissionCodes = signal<string[]>([]);
  readonly editingPackId = signal<string | null>(null);
  readonly packEditorOpen = signal(false);
  readonly savingPack = signal(false);
  readonly mutationError = signal<string | null>(null);
  readonly mutationSuccess = signal<string | null>(null);
  readonly deleteTarget = signal<PermissionPack | null>(null);
  readonly deleteConfirmationOpen = signal(false);
  readonly deletingPack = signal(false);
  readonly defaultTarget = signal<PermissionPack | null>(null);
  readonly defaultTargetRole = signal<PermissionRole>(
    this.scope === 'platform' ? 'PLATFORM_SUPER_ADMIN' : 'STUDENT',
  );
  readonly defaultConfirmationOpen = signal(false);
  readonly settingDefault = signal(false);

  protected readonly canRead = computed(() =>
    this.permissions.can(
      this.scope === 'platform' ? 'readPlatformAccess' : 'readOrganizationPacks',
    ),
  );
  protected readonly canManage = computed(() =>
    this.permissions.can(
      this.scope === 'platform' ? 'managePlatformPacks' : 'manageOrganizationPacks',
    ),
  );
  protected readonly catalogue = this.service.catalogue(() => this.scope);
  // The page shows a failed read of the packs or of the role baseline with a retry.
  protected readonly packs = this.service.packs(() => this.scope, { quiet: true });
  protected readonly rolePack = this.service.rolePack(
    () => this.scope,
    () => this.selectedRole(),
    { quiet: true },
  );
  protected readonly scopedCatalogue = computed(() =>
    (this.catalogue.value() ?? []).filter(item => item.scope.toLowerCase() === this.scope),
  );
  protected readonly scopedCodes = computed(
    () => new Set(this.scopedCatalogue().map(item => item.code)),
  );
  protected readonly visiblePacks = computed(() =>
    (this.packs.value() ?? []).filter(pack => this.packIsInScope(pack)),
  );
  protected readonly roleOptions = computed<GenericSelectOption[]>(() => {
    const roles: readonly PermissionRole[] =
      this.scope === 'platform'
        ? ['PLATFORM_SUPER_ADMIN']
        : ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN'];
    return roles.map(role => ({ value: role, label: this.roleLabel(role) }));
  });
  protected readonly tabs = computed<GenericTabItem[]>(() => [
    { id: 'packs', label: this.i18n.t('organization.permissions.tabs.packs') },
    { id: 'roles', label: this.i18n.t('organization.permissions.tabs.roles') },
    { id: 'accounts', label: this.i18n.t('organization.permissions.tabs.accounts') },
  ]);
  protected readonly visiblePagePacks = computed(() => {
    const start = this.packPage() * this.packPageSize();
    return this.visiblePacks().slice(start, start + this.packPageSize());
  });
  protected readonly packPageSizeOptions = computed(() =>
    this.packViewMode() === 'cards' ? [6, 12] : [8, 16],
  );
  protected readonly packColumns = computed<GenericTableColumn[]>(() => [
    {
      key: 'name',
      header: this.i18n.t('organization.permissions.table.pack'),
      sortable: true,
    },
    {
      key: 'description',
      header: this.i18n.t('organization.permissions.table.description'),
    },
    {
      key: 'permissionCount',
      header: this.i18n.t('organization.permissions.table.permissions'),
      align: 'center',
    },
    { key: 'scope', header: this.i18n.t('organization.permissions.table.scope') },
    { key: 'defaultForRole', header: this.i18n.t('organization.permissions.table.default') },
    {
      key: 'actions',
      header: this.i18n.t('organization.permissions.table.action'),
    },
  ]);
  protected readonly packRows = computed<GenericTableRow[]>(() =>
    this.visiblePagePacks().map(pack => ({
      packId: pack.id,
      name: this.packName(pack),
      description: this.packDescription(pack),
      permissionCount: this.packPermissionItems(pack).length,
      scope: this.scopeLabel(),
      defaultForRole: this.packDefaultLabel(pack),
      actions: '',
    })),
  );
  protected readonly scopedRolePack = computed(() => {
    const rolePack = this.rolePack.value();
    return rolePack && this.packIsInScope(rolePack.pack) ? rolePack : undefined;
  });
  protected readonly defaultPackForSelectedRole = computed(() =>
    this.visiblePacks().find(pack => this.packDefaultRole(pack) === this.selectedRole()),
  );
  protected readonly defaultRoleNotReported = computed(() =>
    this.visiblePacks().some(pack => pack.defaultForRole === true && !this.packDefaultRole(pack)),
  );
  protected readonly defaultRoleInfoAvailable = computed(() =>
    this.visiblePacks().some(
      pack => pack.defaultForRole !== undefined && pack.defaultForRole !== null,
    ),
  );
  protected readonly rolePermissionItems = computed(() => {
    const codes = this.scopedRolePack()?.pack.permissions ?? [];
    return this.permissionItems(codes);
  });
  protected readonly selectedPermissionItems = computed(() =>
    this.permissionItems(this.selectedPermissionCodes()),
  );
  protected readonly deleteTitle = computed(() => {
    const pack = this.deleteTarget();
    return this.i18n.t('organization.permissions.deletePackTitle', {
      name: pack ? this.packName(pack) : '',
    });
  });
  protected readonly editPermissionsDescription = computed(() => {
    const pack = this.visiblePacks().find(item => item.id === this.editingPackId());
    return this.i18n.t('organization.permissions.editPermissionsDescription', {
      name: pack ? this.packName(pack) : this.packNameInput(),
    });
  });
  protected readonly defaultTitle = computed(() => {
    const pack = this.defaultTarget();
    return this.i18n.t('organization.permissions.setDefaultTitle', {
      name: pack ? this.packName(pack) : '',
      role: this.roleLabel(this.defaultTargetRole()),
    });
  });
  protected readonly defaultDescription = computed(() =>
    this.i18n.t('organization.permissions.setDefaultDescription', {
      role: this.roleLabel(this.defaultTargetRole()),
    }),
  );
  protected readonly accountDirectoryLink = computed(() => {
    if (this.scope === 'platform') return '/platform/accounts';
    const slug =
      this.route.snapshot.paramMap.get('slug') ??
      this.route.pathFromRoot
        .map(route => route.snapshot.paramMap.get('slug'))
        .find(value => value !== null);
    return slug ? `/o/${encodeURIComponent(slug)}/admin/users` : '/admin/users';
  });

  protected roleLabel(role: PermissionRole): string {
    const key: Record<PermissionRole, string> = {
      STUDENT: 'organization.permissions.roles.student',
      PROFESSOR: 'organization.permissions.roles.teacher',
      GESTOR: 'organization.permissions.roles.manager',
      ADMIN: 'organization.permissions.roles.admin',
      PLATFORM_SUPER_ADMIN: 'organization.permissions.roles.platformSuperAdmin',
    };
    return this.i18n.t(key[role]);
  }

  protected permissionItem(code: string): PermissionCatalogueItem | undefined {
    return this.scopedCatalogue().find(item => item.code === code);
  }

  protected permissionLabel(code: string): string {
    const item = this.permissionItem(code);
    if (!item) return this.i18n.t('organization.permissions.unknownPermissionLabel');
    if (this.i18n.lang() === 'en' && item.labelEn?.trim()) return item.labelEn;
    return item.label || this.i18n.t('organization.permissions.unknownPermissionLabel');
  }

  protected permissionDescription(code: string): string {
    const item = this.permissionItem(code);
    if (!item) return '';
    if (this.i18n.lang() === 'en' && item.descriptionEn?.trim()) return item.descriptionEn;
    return item.description || '';
  }

  protected packName(pack: PermissionPack): string {
    const translated = this.i18n.lang() === 'en' ? pack.nameEn?.trim() : pack.nameEs?.trim();
    const spanishName = pack.nameEs?.trim();
    const fallback = translated?.length
      ? translated
      : spanishName?.length
        ? spanishName
        : pack.name;
    const role = this.roleFromPack(pack);
    if (role && (fallback.toUpperCase() === role || !translated)) return this.roleLabel(role);
    return fallback.trim() || this.i18n.t('organization.permissions.packNameUnavailable');
  }

  protected packDescription(pack: PermissionPack): string {
    const translated =
      this.i18n.lang() === 'en' ? pack.descriptionEn?.trim() : pack.descriptionEs?.trim();
    if (translated?.length) return translated;
    const spanishDescription = pack.descriptionEs?.trim();
    return spanishDescription?.length ? spanishDescription : (pack.description ?? '');
  }

  protected scopeLabel(): string {
    return this.i18n.t(
      this.scope === 'platform'
        ? 'organization.permissions.scopePlatform'
        : 'organization.permissions.scopeOrganization',
    );
  }

  protected packDefaultLabel(pack: PermissionPack): string {
    const role = this.packDefaultRole(pack);
    if (role) {
      return this.i18n.t('organization.permissions.defaultForSpecificRole', {
        role: this.roleLabel(role),
      });
    }
    if (pack.defaultForRole === true) {
      return this.i18n.t('organization.permissions.defaultForRole');
    }
    if (pack.defaultForRole === false) {
      return this.i18n.t('organization.permissions.notDefaultForRole');
    }
    return this.i18n.t('organization.permissions.defaultUnavailable');
  }

  protected packDefaultRole(pack: PermissionPack): PermissionRole | undefined {
    if (typeof pack.defaultForRole === 'string') {
      const role = pack.defaultForRole;
      return this.roleOptions().some(option => option.value === role) ? role : undefined;
    }
    if (pack.defaultForRole !== true) return undefined;
    return (
      this.roleFromPack(pack) ?? (this.scope === 'platform' ? 'PLATFORM_SUPER_ADMIN' : undefined)
    );
  }

  protected isDefaultPack(pack: PermissionPack): boolean {
    return pack.defaultForRole === true || typeof pack.defaultForRole === 'string';
  }

  protected canSetPackDefault(pack: PermissionPack): boolean {
    return this.canManage() && this.isCustomPack(pack) && pack.defaultForRole === false;
  }

  protected packPermissionItems(pack: PermissionPack): PermissionCatalogueItem[] {
    return this.permissionItems(pack.permissions);
  }

  protected packPermissionCountLabel(count: number): string {
    return this.i18n.t(
      count === 1
        ? 'organization.permissions.packPermissionCountOne'
        : 'organization.permissions.packPermissionCountMany',
      { count },
    );
  }

  protected isCustomPack(pack: PermissionPack): boolean {
    if (!this.packIsInScope(pack) || this.roleFromPack(pack)) return false;
    return this.scope === 'platform'
      ? (pack.kind ?? '').toUpperCase() === 'CUSTOM'
      : pack.organizationId !== null;
  }

  /** Factory packs are shared rows; the organization edits its own override of them. */
  protected isFactoryPack(pack: PermissionPack): boolean {
    return (
      this.scope !== 'platform' &&
      this.packIsInScope(pack) &&
      (pack.kind ?? '').toUpperCase() === 'SYSTEM' &&
      pack.organizationId === null
    );
  }

  protected canEditPack(pack: PermissionPack): boolean {
    return this.canManage() && (this.isCustomPack(pack) || this.isFactoryPack(pack));
  }

  protected readonly editingFactoryPack = computed(() => {
    const id = this.editingPackId();
    return this.visiblePacks().find(pack => pack.id === id && this.isFactoryPack(pack)) ?? null;
  });

  protected packFromRow(row: GenericTableRow): PermissionPack | null {
    const id = row['packId'];
    return typeof id === 'string'
      ? (this.visiblePacks().find(pack => pack.id === id) ?? null)
      : null;
  }

  protected changePackView(mode: ViewMode): void {
    this.packViewMode.set(mode);
    this.packPage.set(0);
    this.packPageSize.set(mode === 'cards' ? 6 : 8);
    try {
      localStorage.setItem(this.packViewKey, mode);
    } catch {
      // The current view remains usable when browser storage is unavailable.
    }
  }

  protected chooseRole(role: string): void {
    if (this.roleOptions().some(option => option.value === role)) {
      this.selectedRole.set(role as PermissionRole);
    }
  }

  protected togglePermission(code: string, checked: boolean): void {
    if (!this.scopedCodes().has(code)) return;
    this.selectedPermissionCodes.update(current => {
      const next = new Set(current);
      if (checked) next.add(code);
      else next.delete(code);
      return [...next].sort((left, right) => left.localeCompare(right));
    });
  }

  protected startCreate(): void {
    if (!this.canManage()) return;
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.cancelEdit();
    this.packEditorOpen.set(true);
  }

  protected startEdit(pack: PermissionPack): void {
    if (!this.canEditPack(pack)) return;
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.editingPackId.set(pack.id);
    this.packKey.set(pack.key);
    this.packNameInput.set(pack.name);
    this.packDescriptionInput.set(pack.description ?? '');
    this.selectedPermissionCodes.set(
      pack.permissions.filter(code => this.scopedCodes().has(code)).sort(),
    );
    this.packEditorOpen.set(true);
  }

  protected cancelEdit(): void {
    this.packEditorOpen.set(false);
    this.editingPackId.set(null);
    this.packKey.set('');
    this.packNameInput.set('');
    this.packDescriptionInput.set('');
    this.selectedPermissionCodes.set([]);
  }

  protected savePack(): void {
    if (!this.canManage() || this.savingPack()) return;
    const key = this.packKey().trim();
    const name = this.packNameInput().trim();
    const description = this.packDescriptionInput().trim();
    const permissions = this.selectedPermissionCodes().filter(code => this.scopedCodes().has(code));
    const editingId = this.editingPackId();
    if ((!editingId && (!key || !name)) || permissions.length === 0) {
      this.mutationError.set('organization.permissions.errors.required');
      return;
    }

    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.savingPack.set(true);
    const operation: Observable<unknown> = editingId
      ? this.scope === 'platform'
        ? this.service
            .updatePlatformPack(editingId, { key, name, description, permissions })
            .pipe(
              concatMap(() =>
                this.service.updatePackPermissions('platform', editingId, permissions),
              ),
            )
        : this.service.updatePackPermissions(this.scope, editingId, permissions)
      : this.service.createPack(this.scope, { key, name, description, permissions });
    operation.subscribe({
      next: () => {
        this.savingPack.set(false);
        this.mutationSuccess.set(
          editingId
            ? 'organization.permissions.packUpdated'
            : 'organization.permissions.packCreated',
        );
        this.cancelEdit();
        this.packs.reload();
      },
      error: (error: unknown) => {
        this.savingPack.set(false);
        this.mutationError.set(mutationErrorKey(error));
      },
    });
  }

  protected resetFactoryPack(): void {
    const pack = this.editingFactoryPack();
    if (!this.canManage() || this.savingPack() || !pack) return;
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.savingPack.set(true);
    this.service.resetPackPermissions(pack.id).subscribe({
      next: () => {
        this.savingPack.set(false);
        this.mutationSuccess.set('organization.permissions.packReset');
        this.cancelEdit();
        this.packs.reload();
      },
      error: (error: unknown) => {
        this.savingPack.set(false);
        this.mutationError.set(mutationErrorKey(error));
      },
    });
  }

  protected requestDelete(pack: PermissionPack): void {
    if (!this.canManage() || !this.isCustomPack(pack)) return;
    this.deleteTarget.set(pack);
    this.deleteConfirmationOpen.set(true);
  }

  protected requestDefault(pack: PermissionPack): void {
    if (!this.canSetPackDefault(pack)) return;
    this.defaultTarget.set(pack);
    this.defaultTargetRole.set(this.selectedRole());
    this.defaultConfirmationOpen.set(true);
  }

  protected chooseDefaultRole(role: string): void {
    if (this.roleOptions().some(option => option.value === role)) {
      this.defaultTargetRole.set(role as PermissionRole);
    }
  }

  protected cancelDefault(): void {
    this.defaultConfirmationOpen.set(false);
    this.defaultTarget.set(null);
  }

  protected confirmDefault(): void {
    const pack = this.defaultTarget();
    if (!pack || !this.canSetPackDefault(pack) || this.settingDefault()) return;
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.settingDefault.set(true);
    this.service.setPackDefault(this.scope, pack.id, this.defaultTargetRole()).subscribe({
      next: () => {
        this.settingDefault.set(false);
        this.cancelDefault();
        this.mutationSuccess.set('organization.permissions.defaultPackSet');
        this.packs.reload();
        this.rolePack.reload();
      },
      error: (error: unknown) => {
        this.settingDefault.set(false);
        this.cancelDefault();
        this.mutationError.set(mutationErrorKey(error));
      },
    });
  }

  protected confirmDelete(): void {
    const pack = this.deleteTarget();
    if (!pack || !this.canManage() || !this.isCustomPack(pack) || this.deletingPack()) return;
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.deletingPack.set(true);
    this.service.deletePack(this.scope, pack.id).subscribe({
      next: () => {
        this.deletingPack.set(false);
        this.deleteConfirmationOpen.set(false);
        this.deleteTarget.set(null);
        if (this.editingPackId() === pack.id) this.cancelEdit();
        this.mutationSuccess.set('organization.permissions.packDeleted');
        this.packs.reload();
      },
      error: (error: unknown) => {
        this.deletingPack.set(false);
        this.deleteConfirmationOpen.set(false);
        this.deleteTarget.set(null);
        this.mutationError.set(mutationErrorKey(error));
      },
    });
  }

  protected retry(): void {
    this.catalogue.reload();
    this.packs.reload();
    this.rolePack.reload();
  }

  private packIsInScope(pack: PermissionPack): boolean {
    const kind = (pack.holderKind ?? '').toUpperCase();
    return this.scope === 'platform'
      ? kind === 'PLATFORM'
      : kind === 'ORGANIZATION' || kind === 'USER';
  }

  private roleFromPack(pack: PermissionPack): PermissionRole | undefined {
    const name = pack.key.toUpperCase();
    const roles: readonly PermissionRole[] = [
      'STUDENT',
      'PROFESSOR',
      'GESTOR',
      'ADMIN',
      'PLATFORM_SUPER_ADMIN',
    ];
    return roles.find(role => role === name);
  }

  private permissionItems(codes: readonly string[]): PermissionCatalogueItem[] {
    const allowed = new Set(codes);
    return this.scopedCatalogue().filter(item => allowed.has(item.code));
  }
}
