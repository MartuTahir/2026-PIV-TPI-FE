import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { of } from 'rxjs';
import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  BasePackHistoryEntry,
  PermissionCatalogueItem,
  PermissionPack,
} from '../../data-access/access-admin.models';
import { BasePacksService } from '../../data-access/base-packs.service';
import { PlatformBasePacksPageComponent } from './platform-base-packs-page.component';

function pack(key: string, holderKind: string, permissions: readonly string[]): PermissionPack {
  return {
    id: `pack-${key}`,
    key,
    name: key,
    description: null,
    kind: 'SYSTEM',
    holderKind,
    organizationId: null,
    copiedFromPackId: null,
    permissions,
  };
}

function item(code: string, label: string, scope = 'organization'): PermissionCatalogueItem {
  return { code, label, description: `${label} description`, scope, service: 'any-service' };
}

interface FakeResource<T> {
  readonly value: WritableSignal<T | undefined>;
  readonly error: WritableSignal<unknown>;
  readonly hasValue: WritableSignal<boolean>;
  readonly isLoading: WritableSignal<boolean>;
  readonly reload: Mock;
}

function resourceOf<T>(value: T): FakeResource<T> {
  return {
    value: signal<T | undefined>(value),
    error: signal<unknown>(null),
    hasValue: signal(true),
    isLoading: signal(false),
    reload: vi.fn(),
  };
}

describe('PlatformBasePacksPageComponent', () => {
  const packs = resourceOf<readonly PermissionPack[]>([]);
  const catalogue = resourceOf<readonly PermissionCatalogueItem[]>([]);
  const history = resourceOf<readonly BasePackHistoryEntry[]>([]);
  const canManage = signal(true);
  const service = {
    packs: vi.fn(() => packs),
    catalogue: vi.fn(() => catalogue),
    history: vi.fn(() => history),
    addPermission: vi.fn(() => of(undefined)),
    removePermission: vi.fn(() => of(undefined)),
  };

  beforeEach(() => {
    packs.value.set([
      pack('STUDENT', 'ORGANIZATION', ['course.surveys.respond']),
      pack('ADMIN', 'ORGANIZATION', ['users.pack.write', 'course.stats.read']),
      pack('ORG_ADMIN', 'ORGANIZATION', ['users.pack.write', 'course.stats.read']),
      pack('PLATFORM_SUPER_ADMIN', 'PLATFORM', ['platform.base-packs.write']),
    ]);
    catalogue.value.set([
      item('course.surveys.respond', 'Encuestas: responder'),
      item('course.stats.read', 'Estadísticas de cursos: ver'),
      item('users.pack.write', 'Packs: editar'),
      item('platform.base-packs.write', 'Paquetes base: editar', 'platform'),
    ]);
    history.value.set([
      {
        id: 'entry-1',
        packKey: 'STUDENT',
        code: 'course.surveys.respond',
        action: 'SEEDED',
        actorId: null,
        actorName: null,
        createdAt: '2026-10-25T12:00:00Z',
      },
    ]);
    canManage.set(true);
    packs.reload.mockClear();
    history.reload.mockClear();
    service.addPermission.mockClear();
    service.removePermission.mockClear();

    TestBed.configureTestingModule({
      imports: [PlatformBasePacksPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'readPlatformAccess' ||
              (capability === 'manageBasePacks' && canManage()),
          },
        },
        { provide: BasePacksService, useValue: service },
      ],
    });
  });

  function render(): ComponentFixture<PlatformBasePacksPageComponent> {
    const fixture = TestBed.createComponent(PlatformBasePacksPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('groups the selected pack by service with the registry labels and lists the history', () => {
    const root = render().nativeElement as HTMLElement;

    expect(root.textContent).toContain('Paquetes base');
    expect(root.textContent).toContain('Cursos');
    expect(root.textContent).toContain('Encuestas: responder');
    expect(root.textContent).toContain('Agregado por el registro');
    expect(root.textContent).toContain('Registro de servicios');
  });

  it('hides ORG_ADMIN, which changes together with ADMIN', () => {
    const fixture = render();
    const component = fixture.componentInstance as unknown as {
      packOptions: () => { value: string }[];
    };

    expect(component.packOptions().map(option => option.value)).toEqual([
      'STUDENT',
      'ADMIN',
      'PLATFORM_SUPER_ADMIN',
    ]);
  });

  it('offers only catalogue codes of the pack scope that the pack does not have', () => {
    const fixture = render();
    const component = fixture.componentInstance as unknown as {
      addOptions: () => { value: string }[];
    };

    expect(component.addOptions().map(option => option.value)).toEqual([
      'course.stats.read',
      'users.pack.write',
    ]);
  });

  it('removes a permission only after confirmation and reloads the pack and the history', () => {
    const fixture = render();
    const component = fixture.componentInstance as unknown as {
      groups: () => { items: { code: string; locked: boolean }[] }[];
      askRemove: (item: { code: string; locked: boolean }) => void;
      confirm: () => void;
    };
    const target = component.groups()[0].items[0];

    component.askRemove(target);
    expect(service.removePermission).not.toHaveBeenCalled();
    expect(fixture.componentInstance.confirmationOpen()).toBe(true);

    component.confirm();
    expect(service.removePermission).toHaveBeenCalledWith('STUDENT', 'course.surveys.respond');
    expect(packs.reload).toHaveBeenCalled();
    expect(history.reload).toHaveBeenCalled();
  });

  it('marks the codes the backend keeps as not removable', () => {
    const fixture = render();
    fixture.componentInstance.selectedKey.set('PLATFORM_SUPER_ADMIN');
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      groups: () => { items: { code: string; locked: boolean }[] }[];
      askRemove: (item: { code: string; locked: boolean }) => void;
    };

    const locked = component.groups()[0].items[0];
    expect(locked.locked).toBe(true);
    component.askRemove(locked);
    expect(fixture.componentInstance.confirmationOpen()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No se puede quitar');
  });

  it('adds the chosen permission after confirmation', () => {
    const fixture = render();
    const component = fixture.componentInstance as unknown as {
      chooseCodeToAdd: (code: string) => void;
      askAdd: () => void;
      confirm: () => void;
    };

    component.chooseCodeToAdd('course.stats.read');
    component.askAdd();
    component.confirm();

    expect(service.addPermission).toHaveBeenCalledWith('STUDENT', 'course.stats.read');
  });

  it('shows no edit actions to a reader without the base pack permission', () => {
    canManage.set(false);
    const root = render().nativeElement as HTMLElement;

    expect(root.textContent).not.toContain('Agregar permiso');
    expect(root.textContent).not.toContain('Quitar');
  });
});
