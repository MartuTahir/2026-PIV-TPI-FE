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
    code: 'users.courses.read',
    label: 'Ver cursos',
    labelEn: 'View courses',
    description: 'Consultar cursos',
    scope: 'organization',
    service: 'courses',
  },
  {
    code: 'platform.account.read',
    label: 'Ver cuentas de plataforma',
    description: '',
    scope: 'platform',
    service: 'users',
  },
];
const organizationPack = {
  id: 'org-pack',
  key: 'course-observer',
  name: 'Observador de cursos',
  description: 'Solo lectura',
  kind: 'CUSTOM',
  holderKind: 'USER',
  organizationId: 'org-1',
  copiedFromPackId: null,
  permissions: ['users.courses.read'],
  defaultForRole: false,
};
const defaultOrganizationPack = {
  ...organizationPack,
  id: 'org-default-pack',
  key: 'course-observer-default',
  name: 'Observador predeterminado',
  defaultForRole: 'STUDENT' as const,
};
const factoryPack = {
  ...organizationPack,
  id: 'factory-professor',
  key: 'PROFESSOR',
  name: 'PROFESSOR',
  kind: 'SYSTEM',
  holderKind: 'ORGANIZATION',
  organizationId: null,
  description: null,
  permissions: ['users.courses.read'],
  defaultForRole: true,
  customized: false,
};
const platformPack = {
  ...organizationPack,
  id: 'platform-pack',
  key: 'platform-observer',
  name: 'Observador de plataforma',
  holderKind: 'PLATFORM',
  organizationId: null,
  permissions: ['platform.account.read'],
};
const rolePack = {
  role: 'STUDENT' as const,
  pack: {
    ...organizationPack,
    id: 'student-baseline',
    key: 'STUDENT',
    name: 'STUDENT',
    kind: 'FACTORY',
    organizationId: null,
  },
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

describe('PermissionsAdminPageComponent', () => {
  let fixture: ComponentFixture<PermissionsAdminPageComponent>;
  let organizationPacks: ReturnType<typeof resource<readonly PermissionPack[]>>;
  let createPack: ReturnType<typeof vi.fn>;
  let updatePermissions: ReturnType<typeof vi.fn>;
  let deletePack: ReturnType<typeof vi.fn>;
  let resetPack: ReturnType<typeof vi.fn>;
  let setPackDefault: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.removeItem('tpi.view.organization.permissions.packs');
    const catalogueResource = resource(catalogue);
    organizationPacks = resource<readonly PermissionPack[]>([
      organizationPack,
      defaultOrganizationPack,
      platformPack,
    ]);
    const roleResource = resource(rolePack);
    createPack = vi.fn(() => of(organizationPack));
    updatePermissions = vi.fn(() => of(undefined));
    deletePack = vi.fn(() => of(undefined));
    resetPack = vi.fn(() => of(undefined));
    setPackDefault = vi.fn(() => of(undefined));
    const paramMap = convertToParamMap({ slug: 'uba' });
    TestBed.configureTestingModule({
      imports: [PermissionsAdminPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { scope: 'organization' }, paramMap },
            paramMap: of(paramMap),
            pathFromRoot: [],
          },
        },
        { provide: PermissionsService, useValue: { can: (_capability: string): boolean => true } },
        {
          provide: AccessAdminService,
          useValue: {
            catalogue: vi.fn(() => catalogueResource),
            packs: vi.fn(() => organizationPacks),
            rolePack: vi.fn(() => roleResource),
            createPack,
            updatePackPermissions: updatePermissions,
            deletePack,
            resetPackPermissions: resetPack,
            setPackDefault,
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

  it('separates packs, roles, and accounts while filtering foreign-scope data', () => {
    expect(root().textContent).toContain('Observador de cursos');
    expect(root().textContent).toContain('Observador predeterminado');
    expect(root().textContent).not.toContain('Observador de plataforma');
    expect(root().textContent).not.toContain('Ver cuentas de plataforma');

    clickByText(root(), 'generic-tabs button', 'Roles');
    expect(root().querySelector('.role-pack h3')?.textContent?.trim()).toBe('Estudiante');
    expect(root().textContent).toContain('Pack predeterminado para nuevas cuentas');
    expect(root().textContent).toContain('Observador predeterminado');
    expect(root().textContent).toContain('Ver cursos');

    clickByText(root(), 'generic-tabs button', 'Cuentas');
    expect(root().textContent).toContain(
      'Abrí una cuenta del directorio para consultar o cambiar sus permisos efectivos.',
    );
    expect(root().textContent).not.toContain(
      'La asignación de accesos se administra desde el directorio de cuentas.',
    );
    expect(root().querySelector('a[genericbutton]')?.getAttribute('href')).toBe(
      '/o/uba/admin/users',
    );
    expect(root().querySelector('a[genericbutton]')?.textContent).toContain(
      'Abrir directorio de cuentas',
    );
  });

  it('reads the packs and the role baseline quietly, since the page shows their failure', () => {
    const service = TestBed.inject(AccessAdminService);
    expect(service.packs).toHaveBeenCalledWith(expect.any(Function), { quiet: true });
    expect(service.rolePack).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), {
      quiet: true,
    });
  });

  it('creates a scoped pack from the create drawer', () => {
    clickByText(root(), 'generic-button', 'Crear pack');
    expect(root().querySelector('generic-drawer [role="dialog"]')).not.toBeNull();
    expect(root().querySelector('generic-drawer')?.textContent).toContain(
      'Crear pack de la organización',
    );
    fixture.componentInstance.packKey.set('course-observer-new');
    fixture.componentInstance.packNameInput.set('Nuevo observador');
    fixture.componentInstance.packDescriptionInput.set('Solo consulta');
    fixture.componentInstance.selectedPermissionCodes.set([
      'users.courses.read',
      'platform.account.read',
    ]);
    fixture.detectChanges();
    clickByText(root(), 'generic-drawer generic-button', 'Crear pack');

    expect(createPack).toHaveBeenCalledWith('organization', {
      key: 'course-observer-new',
      name: 'Nuevo observador',
      description: 'Solo consulta',
      permissions: ['users.courses.read'],
    });
    expect(root().textContent).toContain('Se creó el pack de permisos.');
    expect(root().querySelector('generic-drawer [role="dialog"]')).toBeNull();
  });

  it('edits only permissions supported by the organization pack endpoint', () => {
    const component = fixture.componentInstance as unknown as {
      startEdit: (pack: typeof organizationPack) => void;
      savePack: () => void;
      selectedPermissionCodes: ReturnType<typeof signal<string[]>>;
    };
    component.startEdit(organizationPack);
    component.selectedPermissionCodes.set(['users.courses.read']);
    fixture.detectChanges();
    component.savePack();

    expect(updatePermissions).toHaveBeenCalledWith('organization', 'org-pack', [
      'users.courses.read',
    ]);
  });

  it('lets an administrator edit a factory pack but not delete it', () => {
    organizationPacks.value.set([factoryPack, organizationPack]);
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      startEdit: (pack: typeof factoryPack) => void;
      savePack: () => void;
      selectedPermissionCodes: ReturnType<typeof signal<string[]>>;
      canEditPack: (pack: typeof factoryPack) => boolean;
      isCustomPack: (pack: typeof factoryPack) => boolean;
    };
    expect(component.canEditPack(factoryPack)).toBe(true);
    expect(component.isCustomPack(factoryPack)).toBe(false);

    component.startEdit(factoryPack);
    component.selectedPermissionCodes.set([]);
    fixture.detectChanges();
    expect(root().querySelector('generic-drawer')?.textContent).not.toContain(
      'Restaurar permisos de fábrica',
    );
    component.selectedPermissionCodes.set(['users.courses.read']);
    component.savePack();

    expect(updatePermissions).toHaveBeenCalledWith('organization', 'factory-professor', [
      'users.courses.read',
    ]);
    expect(deletePack).not.toHaveBeenCalled();
  });

  it('names the edited pack in the drawer description', () => {
    organizationPacks.value.set([factoryPack, organizationPack]);
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      startEdit: (pack: typeof organizationPack) => void;
    };
    component.startEdit(organizationPack);
    fixture.detectChanges();

    const description = root().querySelector('generic-drawer .edit-description')?.textContent;
    expect(description).toContain('Modificá los permisos incluidos en “Observador de cursos”');
  });

  it('restores the factory permissions of a customized factory pack', () => {
    organizationPacks.value.set([{ ...factoryPack, customized: true }]);
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      startEdit: (pack: typeof factoryPack) => void;
    };
    component.startEdit({ ...factoryPack, customized: true });
    fixture.detectChanges();
    clickByText(root(), 'generic-drawer generic-button', 'Restaurar permisos de fábrica');

    expect(resetPack).toHaveBeenCalledWith('factory-professor');
    expect(root().textContent).toContain('El pack volvió a los permisos de fábrica.');
  });

  it('does not offer deletion for a pack from another scope', () => {
    expect(root().textContent).not.toContain('Observador de plataforma');
    expect(deletePack).not.toHaveBeenCalled();
    expect(organizationPacks.value()).toHaveLength(3);
  });

  it('confirms setting a custom pack as the default for the selected role', () => {
    clickByText(root(), 'generic-button', 'Marcar como predeterminado');
    expect(root().textContent).toContain('¿Usar Observador de cursos para Estudiante?');
    clickByText(root(), 'generic-modal generic-button', 'Confirmar');

    expect(setPackDefault).toHaveBeenCalledWith('organization', 'org-pack', 'STUDENT');
  });
});
