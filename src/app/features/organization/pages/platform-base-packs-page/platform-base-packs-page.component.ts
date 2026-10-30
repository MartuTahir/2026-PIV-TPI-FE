import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericEmptyState,
  GenericSelect,
  GenericSkeleton,
} from '@2026-p4-fe/ui';
import type { GenericSelectOption } from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../core/format/local-date.pipes';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  BasePackHistoryAction,
  PermissionCatalogueItem,
  PermissionPack,
} from '../../data-access/access-admin.models';
import { BasePacksService } from '../../data-access/base-packs.service';

/** Base packs in the order the platform shows them; ORG_ADMIN mirrors ADMIN and is not listed. */
const PACK_ORDER = ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN', 'PLATFORM_SUPER_ADMIN'] as const;

/** Codes the backend refuses to remove from a base pack, so nobody is locked out. */
const LOCKED_CODES: Readonly<Record<string, readonly string[]>> = {
  PLATFORM_SUPER_ADMIN: ['platform.base-packs.write'],
  ADMIN: ['users.pack.read', 'users.pack.write', 'users.access.read', 'users.access.write'],
};

export interface BasePackPermissionItem {
  readonly code: string;
  readonly label: string;
  readonly description: string;
  readonly locked: boolean;
}

export interface BasePackServiceGroup {
  readonly key: string;
  readonly label: string;
  readonly items: readonly BasePackPermissionItem[];
}

interface PendingChange {
  readonly action: 'add' | 'remove';
  readonly packKey: string;
  readonly code: string;
}

function mutationErrorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'organization.basePacks.errors.generic';
  switch (error.slug) {
    case 'unknown-permission':
      return 'organization.basePacks.errors.unknownPermission';
    case 'permission-wrong-scope':
      return 'organization.basePacks.errors.wrongScope';
    case 'last-admin':
    case 'last-org-admin':
      return 'organization.basePacks.errors.locked';
    case 'access-denied':
      return 'organization.basePacks.errors.denied';
    default:
      return 'organization.basePacks.errors.generic';
  }
}

/** Lets a platform administrator add and remove the permissions of the base packs every organization starts from. */
@Component({
  selector: 'app-platform-base-packs-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericEmptyState,
    GenericSelect,
    GenericSkeleton,
    LocalDateTimePipe,
    PageComponent,
    TPipe,
  ],
  templateUrl: './platform-base-packs-page.component.html',
  styleUrl: './platform-base-packs-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformBasePacksPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly service = inject(BasePacksService);

  readonly selectedKey = signal<string>(PACK_ORDER[0]);
  readonly codeToAdd = signal('');
  readonly pending = signal<PendingChange | null>(null);
  readonly confirmationOpen = signal(false);
  readonly saving = signal(false);
  readonly mutationError = signal<string | null>(null);
  readonly mutationSuccess = signal<string | null>(null);

  protected readonly canRead = computed(() => this.permissions.can('readPlatformAccess'));
  protected readonly canManage = computed(() => this.permissions.can('manageBasePacks'));
  protected readonly packs = this.service.packs();
  protected readonly catalogue = this.service.catalogue();
  protected readonly history = this.service.history();

  protected readonly visiblePacks = computed<readonly PermissionPack[]>(() => {
    const packs = this.packs.value() ?? [];
    return PACK_ORDER.map(key => packs.find(pack => pack.key === key)).filter(
      (pack): pack is PermissionPack => pack !== undefined,
    );
  });
  protected readonly packOptions = computed<GenericSelectOption[]>(() =>
    this.visiblePacks().map(pack => ({ value: pack.key, label: this.packName(pack.key) })),
  );
  protected readonly selectedPack = computed(() =>
    this.visiblePacks().find(pack => pack.key === this.selectedKey()),
  );
  private readonly catalogueByCode = computed(
    () => new Map((this.catalogue.value() ?? []).map(item => [item.code, item] as const)),
  );
  protected readonly groups = computed<readonly BasePackServiceGroup[]>(() => {
    const pack = this.selectedPack();
    if (!pack) return [];
    const locked = LOCKED_CODES[pack.key] ?? [];
    const groups = new Map<string, BasePackPermissionItem[]>();
    for (const code of [...pack.permissions].sort((left, right) => left.localeCompare(right))) {
      const entry = this.catalogueByCode().get(code);
      const segment = code.split('.')[0] ?? code;
      const items = groups.get(segment) ?? [];
      items.push({
        code,
        label: entry?.label ?? code,
        description: entry?.description ?? '',
        locked: locked.includes(code),
      });
      groups.set(segment, items);
    }
    return [...groups]
      .map(([key, items]) => ({ key, label: this.serviceLabel(key), items }))
      .sort((left, right) => left.label.localeCompare(right.label));
  });
  protected readonly addOptions = computed<GenericSelectOption[]>(() => {
    const pack = this.selectedPack();
    if (!pack) return [];
    const scope = pack.holderKind === 'PLATFORM' ? 'platform' : 'organization';
    return (this.catalogue.value() ?? [])
      .filter(item => item.scope === scope && !pack.permissions.includes(item.code))
      .map(item => ({ value: item.code, label: this.optionLabel(item) }))
      .sort((left, right) => left.label.localeCompare(right.label));
  });
  protected readonly permissionCount = computed(() =>
    this.i18n.t('organization.basePacks.permissionCount', {
      count: this.selectedPack()?.permissions.length ?? 0,
    }),
  );
  protected readonly confirmTitle = computed(() => {
    const change = this.pending();
    if (!change) return '';
    return this.i18n.t(
      change.action === 'add'
        ? 'organization.basePacks.confirmAddTitle'
        : 'organization.basePacks.confirmRemoveTitle',
      { permission: this.permissionLabel(change.code), pack: this.packName(change.packKey) },
    );
  });
  protected readonly confirmMessage = computed(() => {
    const change = this.pending();
    if (!change) return '';
    const key =
      change.packKey === 'ADMIN'
        ? 'organization.basePacks.confirmAdminDescription'
        : 'organization.basePacks.confirmDescription';
    return this.i18n.t(key);
  });

  protected packName(key: string): string {
    const translationKey = `organization.basePacks.packs.${key}`;
    const translated = this.i18n.t(translationKey);
    return translated === translationKey ? key : translated;
  }

  protected serviceLabel(segment: string): string {
    const keyPart = segment.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
    const key = `organization.permissions.services.${keyPart}`;
    const translated = this.i18n.t(key);
    return translated === key
      ? segment.replaceAll('-', ' ').replace(/\b\w/g, letter => letter.toUpperCase())
      : translated;
  }

  protected permissionLabel(code: string): string {
    return this.catalogueByCode().get(code)?.label ?? code;
  }

  protected actionLabel(action: BasePackHistoryAction): string {
    return this.i18n.t(`organization.basePacks.history.actions.${action}`);
  }

  protected actionTone(action: BasePackHistoryAction): 'success' | 'secondary' | 'neutral' {
    if (action === 'ADDED') return 'success';
    return action === 'REMOVED' ? 'secondary' : 'neutral';
  }

  protected chooseCodeToAdd(code: string): void {
    this.codeToAdd.set(code);
  }

  protected choosePack(key: string): void {
    this.selectedKey.set(key);
    this.codeToAdd.set('');
  }

  protected askAdd(): void {
    const code = this.codeToAdd();
    if (!code) return;
    this.ask({ action: 'add', packKey: this.selectedKey(), code });
  }

  protected askRemove(item: BasePackPermissionItem): void {
    if (item.locked) return;
    this.ask({ action: 'remove', packKey: this.selectedKey(), code: item.code });
  }

  protected confirm(): void {
    const change = this.pending();
    if (!change || this.saving()) return;
    this.saving.set(true);
    const operation =
      change.action === 'add'
        ? this.service.addPermission(change.packKey, change.code)
        : this.service.removePermission(change.packKey, change.code);
    operation.subscribe({
      next: () => {
        this.saving.set(false);
        this.confirmationOpen.set(false);
        this.pending.set(null);
        this.codeToAdd.set('');
        this.mutationSuccess.set(
          change.action === 'add'
            ? 'organization.basePacks.added'
            : 'organization.basePacks.removed',
        );
        this.packs.reload();
        this.history.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.confirmationOpen.set(false);
        this.mutationError.set(mutationErrorKey(error));
      },
    });
  }

  protected retry(): void {
    this.packs.reload();
    this.catalogue.reload();
    this.history.reload();
  }

  private ask(change: PendingChange): void {
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.pending.set(change);
    this.confirmationOpen.set(true);
  }

  private optionLabel(item: PermissionCatalogueItem): string {
    return `${this.serviceLabel(item.code.split('.')[0] ?? item.code)} · ${item.label}`;
  }
}
