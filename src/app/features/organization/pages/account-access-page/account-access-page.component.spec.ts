import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import type { AccountAccess, EffectivePermissions } from '../../data-access/access-admin.models';
import { AccessAdminService } from '../../data-access/access-admin.service';
import { AccountAccessPageComponent } from './account-access-page.component';

const assignedPack = {
  id: 'assigned-pack',
  key: 'platform-reader',
  name: 'Lector de plataforma',
  description: 'Acceso de lectura',
  kind: 'CUSTOM',
  holderKind: 'PLATFORM',
  organizationId: null,
  copiedFromPackId: null,
  permissions: ['platform.account.read'],
};
const availablePack = {
  ...assignedPack,
  id: 'available-pack',
  key: 'platform-operator',
  name: 'Operador de plataforma',
  permissions: ['platform.account.write'],
};

describe('AccountAccessPageComponent', () => {
  let fixture: ComponentFixture<AccountAccessPageComponent>;
  let assignPack: ReturnType<typeof vi.fn>;
  let setPermission: ReturnType<typeof vi.fn>;
  let clearPermission: ReturnType<typeof vi.fn>;
  const permittedCapabilities = signal<Set<string> | null>(null);
  const accessResource = {
    value: signal<AccountAccess>({
      userId: 'account-1',
      account: {
        displayName: 'Ana Pérez',
        email: 'ana@example.edu',
        role: 'PLATFORM_SUPER_ADMIN' as const,
      },
      sources: {
        'platform.account.read': [
          { type: 'ROLE_PACK' as const, packId: 'role-pack', packName: 'PLATFORM_SUPER_ADMIN' },
          { type: 'PACK' as const, packId: 'assigned-pack', packName: 'Lector de plataforma' },
        ],
        'platform.account.write': [{ type: 'DIRECT' as const, effect: 'DENY' as const }],
      },
      packs: [assignedPack],
      extras: [],
      denials: ['platform.account.write'],
    }),
    error: signal<unknown>(null),
    hasValue: signal(true),
    reload: vi.fn(),
  };
  const effectiveResource = {
    value: signal<EffectivePermissions>({
      userId: 'account-1',
      organizationId: null,
      version: 4,
      permissions: ['platform.account.read'],
    }),
    error: signal<unknown>(null),
    hasValue: signal(true),
    reload: vi.fn(),
  };
  const catalogueResource = {
    value: signal([
      {
        code: 'platform.account.read',
        label: 'Leer cuentas',
        labelEn: 'Read accounts',
        description: 'Consultar cuentas',
        descriptionEn: 'View account records',
        scope: 'platform',
        service: 'users',
      },
      {
        code: 'platform.account.write',
        label: 'Gestionar cuentas',
        labelEn: 'Manage accounts',
        description: '',
        descriptionEn: '',
        scope: 'platform',
        service: 'users',
      },
      {
        code: 'users.users.read',
        label: 'Leer usuarios de organización',
        description: '',
        scope: 'organization',
        service: 'users',
      },
    ]),
    error: signal<unknown>(null),
    hasValue: signal(true),
    reload: vi.fn(),
  };
  const baseCatalogue = catalogueResource.value();
  const packsResource = {
    value: signal([
      assignedPack,
      availablePack,
      { ...assignedPack, id: 'org-pack', holderKind: 'USER' },
    ]),
    error: signal<unknown>(null),
    hasValue: signal(true),
    reload: vi.fn(),
  };
  const rolePackResource = {
    value: signal({
      role: 'PLATFORM_SUPER_ADMIN' as const,
      pack: {
        ...assignedPack,
        id: 'role-pack',
        key: 'PLATFORM_SUPER_ADMIN',
        name: 'PLATFORM_SUPER_ADMIN',
        kind: 'FACTORY',
        permissions: ['platform.account.read'],
      },
    }),
    error: signal<unknown>(null),
    hasValue: signal(true),
    reload: vi.fn(),
  };
  const baseAccountAccess = accessResource.value();
  const baseEffectivePermissions = effectiveResource.value();

  function createFixture(
    scope: 'platform' | 'organization' = 'platform',
    routerUrl?: string,
  ): void {
    const paramMap = convertToParamMap({ accountId: 'account-1' });
    TestBed.configureTestingModule({
      imports: [AccountAccessPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { scope }, paramMap },
            paramMap: of(paramMap),
          },
        },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean => permittedCapabilities()?.has(capability) ?? true,
          },
        },
        {
          provide: AccessAdminService,
          useValue: {
            accountAccess: vi.fn(() => accessResource),
            effectivePermissions: vi.fn(() => effectiveResource),
            catalogue: vi.fn(() => catalogueResource),
            packs: vi.fn(() => packsResource),
            rolePack: vi.fn(() => rolePackResource),
            assignPack,
            removePack: vi.fn(() => of(undefined)),
            setPermission,
            clearPermission,
          },
        },
      ],
    });
    if (routerUrl) {
      vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(routerUrl);
    }
    fixture = TestBed.createComponent(AccountAccessPageComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.removeItem('tpi.view.platform.account-access.assigned-packs');
    accessResource.reload.mockClear();
    effectiveResource.reload.mockClear();
    catalogueResource.reload.mockClear();
    packsResource.reload.mockClear();
    rolePackResource.reload.mockClear();
    permittedCapabilities.set(null);
    accessResource.value.set(baseAccountAccess);
    effectiveResource.value.set(baseEffectivePermissions);
    accessResource.error.set(null);
    effectiveResource.error.set(null);
    catalogueResource.error.set(null);
    catalogueResource.hasValue.set(true);
    catalogueResource.value.set(baseCatalogue);
    packsResource.error.set(null);
    packsResource.hasValue.set(true);
    assignPack = vi.fn(() => of(undefined));
    setPermission = vi.fn(() => of(undefined));
    clearPermission = vi.fn(() => of(undefined));
    createFixture();
  });

  afterEach(() => TestBed.resetTestingModule());

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function clickByText(parent: ParentNode, selector: string, text: string): void {
    const control = Array.from(parent.querySelectorAll<HTMLElement>(selector)).find(element =>
      element.textContent?.includes(text),
    );
    control?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();
  }

  it('shows the account identity and one scoped access table with localized labels and sources', () => {
    expect(root().textContent).toContain('Ana Pérez');
    expect(root().textContent).toContain('ana@example.edu');
    expect(root().textContent).toContain('Superadministrador de plataforma');
    expect(root().textContent).toContain('Leer cuentas');
    expect(root().textContent).toContain('Otorgado');
    expect(root().textContent).toContain('Pack del rol: Superadministrador de plataforma');
    expect(root().textContent).not.toContain('Leer usuarios de organización');
    expect(root().querySelector('generic-tabs')).not.toBeNull();
    expect(root().querySelector('generic-table')).not.toBeNull();
    expect(root().querySelector('generic-pagination')).toBeNull();
    expect(root().querySelector('generic-disclosure.account-identifier')).not.toBeNull();

    const permissionGroup = root().querySelector('.permission-group');
    const disclosure = permissionGroup?.querySelector('generic-disclosure');
    const summary = disclosure?.querySelector('button .tpi-disc-sum');
    const statusCounts = disclosure?.querySelector('.permission-status-counts');
    const caption = permissionGroup?.querySelector('generic-table caption');
    expect(summary?.textContent).toContain('Permitidos: 1 · Denegados: 1');
    expect(statusCounts?.querySelectorAll('generic-badge')).toHaveLength(2);
    expect(statusCounts?.closest('generic-disclosure')).toBe(disclosure);
    expect(permissionGroup?.querySelector('.permission-group-heading')).toBeNull();
    expect(caption?.classList.contains('tpi-sr-only')).toBe(true);
  });

  it('reads the packs quietly, since a failure shows the partial access notice', () => {
    const service = TestBed.inject(AccessAdminService);
    expect(service.packs).toHaveBeenCalledWith(expect.any(Function), { quiet: true });
    // The role baseline only completes the sources: its failure is not shown, so it keeps the toast.
    expect(service.rolePack).toHaveBeenCalledWith(expect.any(Function), expect.any(Function));
  });

  it('keeps effective access visible when catalogue and pack reads are denied', () => {
    fixture.destroy();
    TestBed.resetTestingModule();
    accessResource.value.set({
      userId: 'account-1',
      account: { displayName: 'Ana Pérez', email: 'ana@example.edu', role: 'PROFESSOR' },
      sources: {
        'users.access.read': [{ type: 'DIRECT', effect: 'ALLOW' }],
      },
      packs: [],
      extras: ['users.access.read'],
      denials: [],
    });
    effectiveResource.value.set({
      userId: 'account-1',
      organizationId: 'organization-1',
      version: 1,
      permissions: ['users.access.read'],
    });
    createFixture('organization');
    permittedCapabilities.set(new Set(['readOrganizationAccess']));
    catalogueResource.error.set(new Error('forbidden'));
    catalogueResource.hasValue.set(false);
    packsResource.error.set(new Error('forbidden'));
    packsResource.hasValue.set(false);
    fixture.detectChanges();

    expect(root().textContent).toContain('Consulta parcial');
    expect(root().textContent).toContain(
      'No tenés permiso para consultar el catálogo o los packs.',
    );
    expect(root().querySelector('generic-empty-state')).toBeNull();
    expect(root().querySelector('generic-table')).not.toBeNull();
    expect(root().textContent).toContain('users.access.read');
    expect(root().textContent).toContain('Otorgado');
    expect(root().textContent).not.toContain('Packs asignados');
  });

  it('filters effective permissions from the exception card across service groups', () => {
    const invoicePermissions = Array.from({ length: 21 }, (_value, index) => ({
      code: `accounting.invoice.read-${index}`,
      label: `Consultar factura ${index}`,
      labelEn: `Read invoice ${index}`,
      description: 'Ver datos de facturación',
      descriptionEn: 'View invoice details',
      scope: 'platform',
      service: 'accounting',
    }));
    catalogueResource.value.set([
      ...catalogueResource.value(),
      ...invoicePermissions,
      {
        code: 'notifications.alert.send',
        label: 'Enviar avisos',
        labelEn: 'Send alerts',
        description: 'Notificar a las personas usuarias',
        descriptionEn: 'Notify users',
        scope: 'platform',
        service: 'notifications',
      },
    ]);
    fixture.detectChanges();

    const defaultGroups = root().querySelectorAll<HTMLButtonElement>(
      '.permission-group generic-disclosure button[aria-expanded]',
    );
    expect(defaultGroups.length).toBeGreaterThan(1);
    expect(defaultGroups[0].getAttribute('aria-expanded')).toBe('true');
    expect(defaultGroups[1].getAttribute('aria-expanded')).toBe('false');

    const search = root().querySelector<HTMLInputElement>(
      '.permission-controls generic-search-field input',
    );
    expect(search).not.toBeNull();
    if (!search) return;
    search.value = 'read';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const groups = root().querySelectorAll('.permission-group');
    expect(groups).toHaveLength(2);
    expect(groups[0].textContent).toContain('Contabilidad');
    expect(groups[1].textContent).toContain('Plataforma');
    expect(
      Array.from(groups).every(
        group =>
          group.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded') === 'true',
      ),
    ).toBe(true);
    expect(root().textContent).toContain('Consultar factura 0');
    expect(root().textContent).toContain('Leer cuentas');
    expect(root().textContent).not.toContain('Notificaciones');
    expect(root().querySelectorAll('.permission-controls generic-search-field')).toHaveLength(1);
    expect(root().querySelector('generic-table generic-search-field')).toBeNull();
    expect(groups[0].querySelectorAll('tbody tr')).toHaveLength(20);
    expect(groups[0].querySelectorAll('nav[aria-label="Paginación de permisos"]')).toHaveLength(1);
  });

  it('returns from organization access to the slug-scoped user directory', () => {
    TestBed.resetTestingModule();
    createFixture('organization', '/o/tup/admin/users/account-1/access');

    const backLink = root().querySelector<HTMLAnchorElement>('app-back-link a');
    expect(backLink?.getAttribute('href')).toBe('/o/tup/admin/users');
    expect(backLink?.textContent).toContain('Volver a usuarios');
  });

  it('places approved help beside the exceptions heading and describes the effect control', () => {
    const helpButton = root().querySelector(
      'app-help-hint button[aria-label="Ayuda: Excepciones de acceso"]',
    );
    expect(helpButton).not.toBeNull();
    expect(helpButton?.closest('h3')).toBeNull();

    const effectTooltip = root().querySelector('generic-tooltip.effect-tooltip');
    expect(effectTooltip).not.toBeNull();
    effectTooltip?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    expect(
      document.querySelector('.cdk-overlay-container [role="tooltip"]')?.textContent,
    ).toContain(
      'Otorgar habilita este permiso para la cuenta; Denegar lo bloquea aunque venga de un rol o pack; Restablecer elimina la excepción.',
    );
  });

  it('assigns only a pack from the active scope', () => {
    fixture.componentInstance.activeTab.set('packs');
    fixture.componentInstance.selectedPackId.set('available-pack');
    fixture.detectChanges();
    clickByText(root(), 'generic-button', 'Asignar pack');

    expect(assignPack).toHaveBeenCalledWith('platform', 'account-1', 'available-pack');
    expect(accessResource.reload).toHaveBeenCalledOnce();
    expect(effectiveResource.reload).toHaveBeenCalledOnce();
    expect(root().textContent).not.toContain('Pack de organización');
  });

  it('writes explicit ALLOW or DENY when the access checkbox changes', () => {
    const checkbox = root().querySelector<HTMLInputElement>(
      'generic-table generic-checkbox input[type="checkbox"]',
    );
    expect(checkbox).not.toBeNull();
    checkbox?.click();
    fixture.detectChanges();

    expect(setPermission).toHaveBeenCalledWith(
      'platform',
      'account-1',
      'platform.account.read',
      'DENY',
    );
  });

  it('resets a direct override with DELETE and keeps pack details separate from access rows', () => {
    const reset = Array.from(
      root().querySelectorAll<HTMLButtonElement>('generic-table generic-button button'),
    ).find(button => !button.disabled && button.textContent?.includes('Restablecer'));
    reset?.click();
    fixture.detectChanges();
    expect(clearPermission).toHaveBeenCalledWith('platform', 'account-1', 'platform.account.write');

    clickByText(root(), 'generic-tabs button', 'Packs asignados');
    expect(root().textContent).toContain('Lector de plataforma');
    expect(root().textContent).toContain('1 permiso');
    expect(root().querySelector('generic-table')).not.toBeNull();
    expect(root().textContent).not.toContain('Leer cuentas');
    expect(root().textContent).not.toContain('platform.account.read');
  });
});
