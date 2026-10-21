import { signal, type WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import type { PermissionPack } from '../../data-access/access-admin.models';
import { AccessAdminService } from '../../data-access/access-admin.service';
import { PermissionsAdminPageComponent } from './permissions-admin-page.component';

const catalogue = [
  {
    code: 'platform.account.read',
    label: 'Ver cuentas de plataforma',
    description: '',
    scope: 'platform',
    service: 'users',
  },
];

const platformPack: PermissionPack = {
  id: 'platform-pack',
  key: 'platform-observer',
  name: 'Observador de plataforma',
  description: 'Solo lectura',
  kind: 'CUSTOM',
  holderKind: 'PLATFORM',
  organizationId: null,
  copiedFromPackId: null,
  permissions: ['platform.account.read'],
  defaultForRole: false,
};

function resource<T>(value: T): {
  readonly value: WritableSignal<T>;
  readonly error: WritableSignal<unknown>;
  readonly hasValue: WritableSignal<boolean>;
  readonly reload: () => void;
} {
  return {
    value: signal(value),
    error: signal<unknown>(null),
    hasValue: signal(true),
    reload: vi.fn(),
  };
}

describe('PermissionsAdminPageComponent platform pack management', () => {
  let fixture: ComponentFixture<PermissionsAdminPageComponent>;
  let createPack: ReturnType<typeof vi.fn>;
  let updatePlatformPack: ReturnType<typeof vi.fn>;
  let updatePackPermissions: ReturnType<typeof vi.fn>;
  let deletePack: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    const catalogueResource = resource(catalogue);
    const packsResource = resource<readonly PermissionPack[]>([platformPack]);
    const platformRolePack = resource({
      role: 'PLATFORM_SUPER_ADMIN' as const,
      pack: {
        ...platformPack,
        id: 'platform-baseline',
        key: 'PLATFORM_SUPER_ADMIN',
        name: 'PLATFORM_SUPER_ADMIN',
        kind: 'FACTORY',
      },
    });
    createPack = vi.fn(() => of(platformPack));
    updatePlatformPack = vi.fn(() => of(platformPack));
    updatePackPermissions = vi.fn(() => of(undefined));
    deletePack = vi.fn(() => of(undefined));
    const paramMap = convertToParamMap({});
    TestBed.configureTestingModule({
      imports: [PermissionsAdminPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { scope: 'platform' }, paramMap },
            paramMap: of(paramMap),
            pathFromRoot: [],
          },
        },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'readPlatformAccess' || capability === 'managePlatformPacks',
          },
        },
        {
          provide: AccessAdminService,
          useValue: {
            catalogue: vi.fn(() => catalogueResource),
            packs: vi.fn(() => packsResource),
            rolePack: vi.fn(() => platformRolePack),
            createPack,
            updatePlatformPack,
            updatePackPermissions,
            deletePack,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PermissionsAdminPageComponent);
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

  it('creates, edits, and deletes platform packs with the shared editor and confirmation', () => {
    expect(root().textContent).toContain('Crear pack');
    clickByText(root(), 'generic-button', 'Crear pack');
    expect(root().querySelector('generic-drawer [role="dialog"]')).not.toBeNull();
    fixture.componentInstance.packKey.set('platform-observer-new');
    fixture.componentInstance.packNameInput.set('Nuevo observador');
    fixture.componentInstance.packDescriptionInput.set('Solo consulta');
    fixture.componentInstance.selectedPermissionCodes.set(['platform.account.read']);
    fixture.detectChanges();
    clickByText(root(), 'generic-drawer generic-button', 'Crear pack');

    expect(createPack).toHaveBeenCalledWith('platform', {
      key: 'platform-observer-new',
      name: 'Nuevo observador',
      description: 'Solo consulta',
      permissions: ['platform.account.read'],
    });
    expect(root().querySelector('generic-drawer [role="dialog"]')).toBeNull();

    clickByText(root(), 'generic-button', 'Editar pack');
    expect(root().querySelector('generic-drawer [role="dialog"]')).not.toBeNull();
    fixture.componentInstance.packNameInput.set('Observador actualizado');
    fixture.detectChanges();
    clickByText(root(), 'generic-drawer generic-button', 'Guardar cambios');

    expect(updatePlatformPack).toHaveBeenCalledWith('platform-pack', {
      key: 'platform-observer',
      name: 'Observador actualizado',
      description: 'Solo lectura',
      permissions: ['platform.account.read'],
    });
    expect(updatePackPermissions).toHaveBeenCalledWith('platform', 'platform-pack', [
      'platform.account.read',
    ]);
    expect(root().querySelector('generic-drawer [role="dialog"]')).toBeNull();

    clickByText(root(), 'generic-button', 'Borrar pack');
    const dialog = root().querySelector<HTMLElement>('generic-confirm-modal [role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('Esta acción no se puede deshacer');
    clickByText(root(), 'generic-confirm-modal button', 'Borrar pack');
    expect(deletePack).toHaveBeenCalledWith('platform', 'platform-pack');
    expect(root().querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
  });
});
