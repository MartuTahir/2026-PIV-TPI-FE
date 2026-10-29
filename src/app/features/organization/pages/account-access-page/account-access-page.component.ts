import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import { Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericCard,
  GenericDisclosure,
  GenericEmptyState,
  GenericPagination,
  GenericSelect,
  GenericSelectOption,
  GenericSearchField,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableRowDetail,
  GenericTabs,
  GenericTooltip,
  GenericViewToggle,
} from '@2026-p4-fe/ui';
import type { GenericTableColumn, GenericTableRow, GenericTabItem, ViewMode } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ApiError } from '../../../../core/models/problem-details.model';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import type {
  AccessScope,
  PermissionAccessSource,
  PermissionEffect,
  PermissionPack,
  PermissionRole,
} from '../../data-access/access-admin.models';
import { AccessAdminService } from '../../data-access/access-admin.service';
import { ORGANIZATION_HELP_TOPICS } from '../../help-topics';

function accessErrorKey(error: unknown): string {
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
    case 'last-org-admin':
      return 'organization.permissions.errors.lastOrgAdmin';
    case 'last-admin':
      return 'organization.permissions.errors.lastAdmin';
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

interface PermissionServiceGroup {
  key: string;
  label: string;
  rows: GenericTableRow[];
  allowedCount: number;
  deniedCount: number;
}

/** Shows localized effective access and its source for one account. */
@Component({
  selector: 'app-account-access-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericDisclosure,
    GenericEmptyState,
    GenericPagination,
    GenericSelect,
    GenericSearchField,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTableRowDetail,
    GenericTabs,
    GenericTooltip,
    GenericViewToggle,
    PageComponent,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './account-access-page.component.html',
  styleUrl: './account-access-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountAccessPageComponent {
  protected readonly help = ORGANIZATION_HELP_TOPICS;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly service = inject(AccessAdminService);
  private readonly routeParams = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });

  protected readonly scope: AccessScope =
    this.route.snapshot.data['scope'] === 'platform' ? 'platform' : 'organization';
  private readonly packViewKey = `tpi.view.${this.scope}.account-access.assigned-packs`;
  protected readonly accountId = computed(
    () => this.routeParams().get('id') ?? this.routeParams().get('accountId') ?? undefined,
  );
  readonly selectedPackId = signal('');
  readonly selectedPermissionCode = signal('');
  readonly selectedEffect = signal<PermissionEffect>('ALLOW');
  readonly activeTab = signal('accesses');
  protected readonly activeTabId = computed(() =>
    this.activeTab() === 'packs' && this.packs.hasValue() ? 'packs' : 'accesses',
  );
  readonly permissionSearch = signal('');
  readonly permissionGroupPages = signal<Record<string, number>>({});
  readonly permissionGroupOpenOverrides = signal<Record<string, boolean>>({});
  readonly permissionGroupPageSize = 20;
  readonly packViewMode = signal<ViewMode>(readPackViewMode(this.packViewKey));
  readonly packPage = signal(0);
  readonly packPageSize = signal(this.packViewMode() === 'cards' ? 6 : 8);
  readonly mutating = signal(false);
  readonly mutationError = signal<string | null>(null);
  readonly mutationSuccess = signal<string | null>(null);

  protected readonly canRead = computed(() =>
    this.permissions.can(
      this.scope === 'platform' ? 'readPlatformAccess' : 'readOrganizationAccess',
    ),
  );
  protected readonly canManage = computed(() =>
    this.permissions.can(
      this.scope === 'platform' ? 'managePlatformAccess' : 'manageOrganizationAccess',
    ),
  );
  protected readonly access = this.service.accountAccess(
    () => this.scope,
    () => this.accountId(),
  );
  protected readonly effective = this.service.effectivePermissions(
    () => this.scope,
    () => this.accountId(),
  );
  protected readonly catalogue = this.service.catalogue(() => this.scope);
  /** A failed read shows the partial access notice: no global toast. */
  protected readonly packs = this.service.packs(() => this.scope, { quiet: true });
  protected readonly rolePack = this.service.rolePack(
    () => this.scope,
    () => {
      const role = this.access.value()?.account?.role;
      return role && this.roleBelongsToScope(role) ? role : undefined;
    },
  );
  protected readonly scopedCatalogue = computed(() =>
    (this.catalogue.value() ?? []).filter(item => item.scope.toLowerCase() === this.scope),
  );
  protected readonly scopedCodes = computed(
    () => new Set(this.scopedCatalogue().map(item => item.code)),
  );
  protected readonly effectiveCodes = computed(
    () => new Set(this.effective.value()?.permissions ?? []),
  );
  protected readonly visiblePacks = computed(() =>
    (this.packs.value() ?? []).filter(pack => this.packIsInScope(pack)),
  );
  protected readonly assignedPacks = computed(() =>
    (this.access.value()?.packs ?? []).filter(pack => this.packIsInScope(pack)),
  );
  protected readonly visibleAssignedPacks = computed(() => {
    const start = this.packPage() * this.packPageSize();
    return this.assignedPacks().slice(start, start + this.packPageSize());
  });
  protected readonly assignedPackPageSizeOptions = computed(() =>
    this.packViewMode() === 'cards' ? [6, 12] : [8, 16],
  );
  protected readonly assignedPackColumns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t('organization.permissions.table.pack'), sortable: true },
    { key: 'description', header: this.i18n.t('organization.permissions.table.description') },
    {
      key: 'permissionCount',
      header: this.i18n.t('organization.permissions.table.permissions'),
      align: 'center',
    },
  ]);
  protected readonly assignedPackActions = computed(() =>
    this.canManage()
      ? [
          {
            id: 'remove',
            label: this.i18n.t('organization.permissions.removePack'),
            danger: true,
          },
        ]
      : [],
  );
  protected readonly assignedPackRows = computed<GenericTableRow[]>(() =>
    this.visibleAssignedPacks().map(pack => ({
      packId: pack.id,
      name: this.packName(pack),
      description: this.packDescription(pack),
      permissionCount: this.packPermissionCount(pack),
    })),
  );
  protected readonly tabs = computed<GenericTabItem[]>(() => {
    const items: GenericTabItem[] = [
      { id: 'accesses', label: this.i18n.t('organization.permissions.tabs.accesses') },
    ];
    if (this.packs.hasValue()) {
      items.push({ id: 'packs', label: this.i18n.t('organization.permissions.tabs.packs') });
    }
    return items;
  });
  protected readonly accountName = computed(() => {
    const displayName = this.access.value()?.account?.displayName?.trim();
    return displayName?.length
      ? displayName
      : this.i18n.t('organization.permissions.accountNameUnavailable');
  });
  protected readonly accountEmail = computed(() => this.access.value()?.account?.email ?? '');
  protected readonly accountRole = computed(() =>
    this.roleLabel(this.access.value()?.account?.role),
  );
  protected accountListLink(): string {
    return this.scope === 'platform'
      ? '/platform/accounts'
      : scopeOrganizationPath(organizationPathPrefix(this.router.url), '/admin/users');
  }
  protected accountListLabel(): string {
    return this.i18n.t(
      this.scope === 'platform'
        ? 'organization.permissions.backToAccounts'
        : 'organization.permissions.backToUsers',
    );
  }
  protected readonly packOptions = computed<GenericSelectOption[]>(() => {
    const assigned = new Set(this.assignedPacks().map(pack => pack.id));
    return this.visiblePacks()
      .filter(pack => !assigned.has(pack.id))
      .map(pack => ({ value: pack.id, label: this.packName(pack) }));
  });
  protected readonly permissionOptions = computed<GenericSelectOption[]>(() =>
    this.scopedCatalogue().map(item => ({
      value: item.code,
      label: this.permissionLabel(item.code),
    })),
  );
  protected readonly effectOptions = computed<GenericSelectOption[]>(() => [
    {
      value: 'ALLOW',
      label: this.i18n.t('organization.permissions.effect.allow'),
    },
    {
      value: 'DENY',
      label: this.i18n.t('organization.permissions.effect.deny'),
    },
  ]);
  protected readonly permissionColumns = computed<GenericTableColumn[]>(() => [
    {
      key: 'permission',
      header: this.i18n.t('organization.permissions.table.permission'),
      sortable: true,
    },
    {
      key: 'status',
      header: this.i18n.t('organization.permissions.table.status'),
    },
    {
      key: 'sources',
      header: this.i18n.t('organization.permissions.table.sources'),
    },
    {
      key: 'access',
      header: this.i18n.t('organization.permissions.table.action'),
    },
  ]);
  protected readonly permissionRows = computed<GenericTableRow[]>(() => {
    const catalogueAvailable = this.catalogue.hasValue();
    const codes = catalogueAvailable
      ? this.scopedCatalogue().map(item => item.code)
      : [
          ...(this.effective.value()?.permissions ?? []),
          ...(this.access.value()?.extras ?? []),
          ...(this.access.value()?.denials ?? []),
          ...Object.keys(this.access.value()?.sources ?? {}),
        ];

    return [...new Set(codes)].map(code => ({
      code,
      permission: catalogueAvailable ? this.permissionLabel(code) : code,
      status: this.i18n.t(
        this.effectiveCodes().has(code)
          ? 'organization.permissions.effectiveAllowed'
          : 'organization.permissions.effectiveDenied',
      ),
      sources: this.sourceSummary(code),
      access: '',
    }));
  });
  protected readonly permissionGroups = computed<PermissionServiceGroup[]>(() => {
    const query = this.permissionSearch().trim().toLowerCase();
    const groups = new Map<string, PermissionServiceGroup>();
    for (const row of this.permissionRows()) {
      const code = this.permissionCode(row);
      const service = code.split('.', 1)[0] ?? code;
      const label = this.permissionServiceLabel(service);
      const searchable = [
        code,
        this.permissionLabel(code),
        this.permissionDescription(code),
        String(row['status'] ?? ''),
        String(row['sources'] ?? ''),
        label,
      ]
        .join(' ')
        .toLowerCase();
      if (query && !searchable.includes(query)) continue;
      let group = groups.get(service);
      if (!group) {
        group = { key: service, label, rows: [], allowedCount: 0, deniedCount: 0 };
        groups.set(service, group);
      }
      group.rows.push(row);
      if (this.effectiveCodes().has(code)) group.allowedCount += 1;
      else group.deniedCount += 1;
    }
    return [...groups.values()].sort((left, right) =>
      left.label.localeCompare(right.label, this.i18n.lang()),
    );
  });
  protected readonly selectedPermissionTechnicalCode = computed(() =>
    this.selectedPermissionCode(),
  );
  protected readonly selectedPackTechnicalCode = computed(
    () => this.visiblePacks().find(pack => pack.id === this.selectedPackId())?.key ?? '',
  );

  protected permissionLabel(code: string): string {
    const item = this.scopedCatalogue().find(permission => permission.code === code);
    if (!item) return this.i18n.t('organization.permissions.unknownPermissionLabel');
    if (this.i18n.lang() === 'en' && item.labelEn?.trim()) return item.labelEn;
    return item.label || this.i18n.t('organization.permissions.unknownPermissionLabel');
  }

  protected permissionDescription(code: string): string {
    const item = this.scopedCatalogue().find(permission => permission.code === code);
    if (!item) return '';
    if (this.i18n.lang() === 'en' && item.descriptionEn?.trim()) return item.descriptionEn;
    return item.description || '';
  }

  protected roleLabel(role: PermissionRole | undefined): string {
    const key: Record<PermissionRole, string> = {
      STUDENT: 'organization.permissions.roles.student',
      PROFESSOR: 'organization.permissions.roles.teacher',
      GESTOR: 'organization.permissions.roles.manager',
      ADMIN: 'organization.permissions.roles.admin',
      PLATFORM_SUPER_ADMIN: 'organization.permissions.roles.platformSuperAdmin',
    };
    return role ? this.i18n.t(key[role]) : this.i18n.t('organization.permissions.roleUnknown');
  }

  protected packName(pack: PermissionPack): string {
    const isFactory = this.isFactoryPack(pack);
    if (isFactory) {
      const localized = this.i18n.lang() === 'en' ? pack.nameEn?.trim() : pack.nameEs?.trim();
      const role = this.roleFromPack(pack);
      if (role) return this.roleLabel(role);
      if (localized?.length) return localized;
      const spanishName = pack.nameEs?.trim();
      if (spanishName?.length) return spanishName;
      return this.i18n.t('organization.permissions.factoryPackNameUnavailable');
    }
    const name = pack.name.trim();
    return name.length ? name : this.i18n.t('organization.permissions.packNameUnavailable');
  }

  protected packDescription(pack: PermissionPack): string {
    if (this.isFactoryPack(pack)) {
      const localized =
        this.i18n.lang() === 'en' ? pack.descriptionEn?.trim() : pack.descriptionEs?.trim();
      if (localized) return localized;
      const spanishDescription = pack.descriptionEs?.trim();
      return spanishDescription?.length ? spanishDescription : (pack.description ?? '');
    }
    return pack.description ?? '';
  }

  protected packPermissionCount(pack: PermissionPack): number {
    return pack.permissions.filter(code => this.scopedCodes().has(code)).length;
  }

  protected packPermissionCountLabel(pack: PermissionPack): string {
    const count = this.packPermissionCount(pack);
    return this.i18n.t(
      count === 1
        ? 'organization.permissions.packPermissionCountOne'
        : 'organization.permissions.packPermissionCountMany',
      { count },
    );
  }

  protected permissionCountLabel(count: number): string {
    return this.i18n.t(
      count === 1
        ? 'organization.permissions.permissionCountOne'
        : 'organization.permissions.permissionCountMany',
      { count },
    );
  }

  protected permissionStatusCountLabel(count: number, allowed: boolean): string {
    return this.i18n.t(
      allowed
        ? count === 1
          ? 'organization.permissions.allowedCountOne'
          : 'organization.permissions.allowedCount'
        : count === 1
          ? 'organization.permissions.deniedCountOne'
          : 'organization.permissions.deniedCount',
      { count },
    );
  }

  protected permissionGroupIsOpen(group: PermissionServiceGroup, index: number): boolean {
    if (this.permissionSearch().trim()) return true;
    return this.permissionGroupOpenOverrides()[group.key] ?? index === 0;
  }

  protected setPermissionGroupOpen(key: string, open: boolean): void {
    this.permissionGroupOpenOverrides.update(state => ({ ...state, [key]: open }));
  }

  protected visibleRowsForGroup(group: PermissionServiceGroup): GenericTableRow[] {
    const start = (this.permissionGroupPages()[group.key] ?? 0) * this.permissionGroupPageSize;
    return group.rows.slice(start, start + this.permissionGroupPageSize);
  }

  protected changePermissionSearch(query: string): void {
    this.permissionSearch.set(query);
    this.permissionGroupPages.set({});
  }

  protected changePermissionGroupPage(key: string, page: number): void {
    this.permissionGroupPages.update(state => ({ ...state, [key]: page }));
  }

  protected permissionServiceLabel(service: string): string {
    const keyPart = service.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
    const key = `organization.permissions.services.${keyPart}`;
    const translated = this.i18n.t(key);
    return translated === key
      ? service.replaceAll('-', ' ').replace(/\b\w/g, letter => letter.toUpperCase())
      : translated;
  }

  protected permissionCode(row: GenericTableRow): string {
    return typeof row['code'] === 'string' ? row['code'] : '';
  }

  protected assignedPackFromRow(row: GenericTableRow): PermissionPack | null {
    const id = row['packId'];
    return typeof id === 'string'
      ? (this.assignedPacks().find(pack => pack.id === id) ?? null)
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

  protected permissionIsEffective(row: GenericTableRow): boolean {
    return this.effectiveCodes().has(this.permissionCode(row));
  }

  protected permissionToggleLabel(row: GenericTableRow): string {
    return this.i18n.t('organization.permissions.accessToggleLabel', {
      permission: this.permissionLabel(this.permissionCode(row)),
    });
  }

  protected sourceSummary(code: string): string {
    const labels = this.accessSources(code).map(source => this.sourceLabel(source));
    return labels.length
      ? labels.join(' · ')
      : this.i18n.t('organization.permissions.sourceUnknown');
  }

  protected hasDirectSource(row: GenericTableRow): boolean {
    return this.accessSources(this.permissionCode(row)).some(source => source.type === 'DIRECT');
  }

  protected assignPack(): void {
    const accountId = this.accountId();
    const packId = this.selectedPackId();
    const pack = this.visiblePacks().find(item => item.id === packId);
    if (!this.canManage() || this.mutating() || !accountId || !pack) return;
    this.mutate(this.service.assignPack(this.scope, accountId, packId));
  }

  protected removePack(pack: PermissionPack): void {
    const accountId = this.accountId();
    if (!this.canManage() || this.mutating() || !accountId || !this.packIsInScope(pack)) return;
    this.mutate(this.service.removePack(this.scope, accountId, pack.id));
  }

  protected onAssignedPackAction(actionId: string, row: GenericTableRow): void {
    if (actionId !== 'remove') return;
    const packId = String(row['packId'] ?? '');
    const pack = this.assignedPacks().find(item => item.id === packId);
    if (pack) this.removePack(pack);
  }

  protected setDirectPermission(): void {
    const accountId = this.accountId();
    const code = this.selectedPermissionCode();
    if (!this.canManage() || this.mutating() || !accountId || !this.scopedCodes().has(code)) return;
    this.mutate(this.service.setPermission(this.scope, accountId, code, this.selectedEffect()));
  }

  protected setExplicitEffect(row: GenericTableRow, allowed: boolean): void {
    const accountId = this.accountId();
    const code = this.permissionCode(row);
    if (!this.canManage() || this.mutating() || !accountId || !this.scopedCodes().has(code)) return;
    this.mutate(
      this.service.setPermission(this.scope, accountId, code, allowed ? 'ALLOW' : 'DENY'),
    );
  }

  protected clearDirectPermission(row: GenericTableRow): void {
    const accountId = this.accountId();
    const code = this.permissionCode(row);
    if (
      !this.canManage() ||
      this.mutating() ||
      !accountId ||
      !this.scopedCodes().has(code) ||
      !this.hasDirectSource(row)
    )
      return;
    this.mutate(this.service.clearPermission(this.scope, accountId, code));
  }

  protected changeEffect(effect: string): void {
    if (effect === 'ALLOW' || effect === 'DENY') this.selectedEffect.set(effect);
  }

  protected retry(): void {
    this.access.reload();
    this.effective.reload();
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

  private isFactoryPack(pack: PermissionPack): boolean {
    return (pack.kind ?? '').toUpperCase() === 'FACTORY' || this.roleFromPack(pack) !== undefined;
  }

  private roleFromPack(pack: PermissionPack): PermissionRole | undefined {
    return this.roleFromCode(pack.key) ?? this.roleFromCode(pack.name);
  }

  private roleFromCode(value: string | undefined): PermissionRole | undefined {
    if (!value) return undefined;
    const candidate = value.toUpperCase();
    const roles: readonly PermissionRole[] = [
      'STUDENT',
      'PROFESSOR',
      'GESTOR',
      'ADMIN',
      'PLATFORM_SUPER_ADMIN',
    ];
    return roles.find(role => role === candidate);
  }

  private roleBelongsToScope(role: PermissionRole): boolean {
    return this.scope === 'platform'
      ? role === 'PLATFORM_SUPER_ADMIN'
      : role !== 'PLATFORM_SUPER_ADMIN';
  }

  private accessSources(code: string): PermissionAccessSource[] {
    const supplied = this.access.value()?.sources?.[code];
    if (supplied?.length) {
      const scopedSources = supplied.filter(source => {
        if (source.type === 'ROLE_PACK') {
          const role = this.access.value()?.account?.role;
          return !role || this.roleBelongsToScope(role);
        }
        if (source.type === 'DIRECT') return true;
        if (source.type !== 'PACK') return false;
        return this.visiblePacks().some(pack => pack.id === source.packId);
      });
      if (scopedSources.length > 0) return scopedSources;
    }

    const sources: PermissionAccessSource[] = [];
    const rolePack = this.rolePack.value()?.pack;
    if (
      rolePack &&
      this.packIsInScope(rolePack) &&
      rolePack.permissions.includes(code) &&
      this.access.value()?.account?.role
    ) {
      sources.push({ type: 'ROLE_PACK', packId: rolePack.id, packName: rolePack.name });
    }
    for (const pack of this.assignedPacks()) {
      if (pack.permissions.includes(code)) {
        sources.push({ type: 'PACK', packId: pack.id, packName: pack.name });
      }
    }
    const access = this.access.value();
    if (access?.extras.includes(code)) sources.push({ type: 'DIRECT', effect: 'ALLOW' });
    if (access?.denials.includes(code)) sources.push({ type: 'DIRECT', effect: 'DENY' });
    return sources;
  }

  private sourceLabel(source: PermissionAccessSource): string {
    switch (source.type) {
      case 'ROLE_PACK': {
        const role = this.roleFromCode(source.packName) ?? this.access.value()?.account?.role;
        return this.i18n.t('organization.permissions.source.rolePack', {
          role:
            role && this.roleBelongsToScope(role)
              ? this.roleLabel(role)
              : this.roleLabel(undefined),
        });
      }
      case 'PACK': {
        const pack = this.visiblePacks().find(item => item.id === source.packId);
        return this.i18n.t('organization.permissions.source.pack', {
          name: pack
            ? this.packName(pack)
            : this.i18n.t('organization.permissions.source.packUnavailable'),
        });
      }
      case 'DIRECT':
        return this.i18n.t(
          source.effect === 'DENY'
            ? 'organization.permissions.source.directDeny'
            : 'organization.permissions.source.directAllow',
        );
    }
  }

  private mutate(operation: Observable<void>): void {
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.mutating.set(true);
    operation.subscribe({
      next: () => {
        this.mutating.set(false);
        this.mutationSuccess.set('organization.permissions.accessUpdated');
        this.access.reload();
        this.effective.reload();
        this.packs.reload();
        this.selectedPackId.set('');
        this.selectedPermissionCode.set('');
      },
      error: (error: unknown) => {
        this.mutating.set(false);
        this.mutationError.set(accessErrorKey(error));
      },
    });
  }
}
