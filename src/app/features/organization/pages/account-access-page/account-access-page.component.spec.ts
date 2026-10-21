import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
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
  const accessResource = {
    value: signal({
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
    value: signal({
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

  beforeEach(() => {
    localStorage.removeItem('tpi.view.platform.account-access.assigned-packs');
    accessResource.reload.mockClear();
    effectiveResource.reload.mockClear();
    catalogueResource.reload.mockClear();
    packsResource.reload.mockClear();
    rolePackResource.reload.mockClear();
    accessResource.error.set(null);
    effectiveResource.error.set(null);
    catalogueResource.error.set(null);
    packsResource.error.set(null);
    assignPack = vi.fn(() => of(undefined));
    setPermission = vi.fn(() => of(undefined));
    clearPermission = vi.fn(() => of(undefined));
    const paramMap = convertToParamMap({ accountId: 'account-1' });
    TestBed.configureTestingModule({
      imports: [AccountAccessPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { scope: 'platform' }, paramMap },
            paramMap: of(paramMap),
          },
        },
        { provide: PermissionsService, useValue: { can: (_capability: string): boolean => true } },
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
    fixture = TestBed.createComponent(AccountAccessPageComponent);
    fixture.detectChanges();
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
    expect(root().querySelector('generic-disclosure.account-identifier')).not.toBeNull();
  });

  it('places approved help beside the exceptions heading and describes the effect control', () => {
    const helpButton = root().querySelector(
      'app-help-hint button[aria-label="Ayuda: Excepciones de acceso"]',
    );
    expect(helpButton).not.toBeNull();
    expect(helpButton?.closest('h3')).toBeNull();

    const effectTooltip = root().querySelector('generic-tooltip');
    expect(effectTooltip).not.toBeNull();
    effectTooltip?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    expect(effectTooltip?.querySelector('[role="tooltip"]')?.textContent).toContain(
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
