import { TestBed } from '@angular/core/testing';
import { PartialMatchRouteSnapshot, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { permissionGuard } from './permission.guard';
import { PermissionsService } from '../services/permissions.service';
import { TokenStoreService } from '../services/token-store.service';
import { UserCapabilitiesService } from '../services/user-capabilities.service';

/** La ruta de manuales de ayuda solo existe en la consola de plataforma (sin organización). */
const GUARDED_CAPABILITY = 'manageHelpManuals';
const GUARDED_SNAPSHOT = {} as PartialMatchRouteSnapshot;

describe('permissionGuard para manageHelpManuals', () => {
  beforeEach(() => TestBed.resetTestingModule());

  function setup(authenticated: boolean, can: boolean, organizationId: string | null = null): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: TokenStoreService,
          useValue: {
            isAuthenticated: (): boolean => authenticated,
            organizationId: (): typeof organizationId => organizationId,
          },
        },
        {
          provide: UserCapabilitiesService,
          useValue: { state: (): string => 'ready', has: (): boolean => can },
        },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              // Una capacidad de plataforma solo se concede fuera de una organización.
              capability === GUARDED_CAPABILITY ? can && organizationId === null : false,
          },
        },
      ],
    });
  }

  it('habilita la ruta cuando la sesión tiene los permisos de plataforma de ayuda', () => {
    setup(true, true);
    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(GUARDED_CAPABILITY, '/platform/access-denied')({}, [], GUARDED_SNAPSHOT),
    );
    expect(result).toBe(true);
  });

  it('redirige a access-denied cuando la sesión no los tiene', () => {
    setup(true, false);
    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(GUARDED_CAPABILITY, '/platform/access-denied')({}, [], GUARDED_SNAPSHOT),
    );
    expect((result as { toString: () => string }).toString()).toBe('/platform/access-denied');
  });

  it('no rechaza al visitante anónimo: esa decisión le corresponde a authGuard', () => {
    setup(false, true);
    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(GUARDED_CAPABILITY, '/platform/access-denied')({}, [], GUARDED_SNAPSHOT),
    );
    expect(result).toBe(true);
  });

  it('no abre la ruta a una sesión de organización (fail closed de las capacidades de plataforma)', () => {
    setup(true, true, 'org-1');
    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(GUARDED_CAPABILITY, '/platform/access-denied')({}, [], GUARDED_SNAPSHOT),
    );
    expect((result as { toString: () => string }).toString()).toBe('/platform/access-denied');
  });
});
