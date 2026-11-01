import * as THREE from 'three';
import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/http';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { ToastService } from '../../../core/services/toast.service';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { MODULAR_CONFIG_KEY, sanitizeModularConfig } from './avatar-config';
import { AvatarModularService } from './avatar-modular.service';

const draftKey = `${MODULAR_CONFIG_KEY}_draft:avatar-student`;

/** The avatar's backend reads and writes never reach the global toast: the service tells once. */
describe('AvatarModularService error channel', () => {
  const contexts: { method: string; context: HttpContext | undefined }[] = [];
  const toast = { error: vi.fn() };
  const http = {
    get: (_url: string, options?: { context?: HttpContext }): Observable<unknown> => {
      contexts.push({ method: 'GET', context: options?.context });
      return of({ data: { avatar: null } });
    },
    put: (
      _url: string,
      _body: unknown,
      options?: { context?: HttpContext },
    ): Observable<unknown> => {
      contexts.push({ method: 'PUT', context: options?.context });
      return throwError(() => new Error('offline'));
    },
  };

  beforeEach(() => {
    contexts.length = 0;
    toast.error.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        {
          provide: TokenStoreService,
          useValue: {
            userId: (): string => 'avatar-student',
            // Only a student owns a global avatar in Roadmap.
            hasAnyRole: (roles: readonly string[]): boolean => roles.includes('STUDENT'),
          },
        },
        { provide: HttpGenericService, useValue: http },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  afterEach(() => {
    localStorage.removeItem(MODULAR_CONFIG_KEY);
    localStorage.removeItem(draftKey);
  });

  it('loads the avatar quietly: a failure falls back to the local cache', async () => {
    await TestBed.inject(AvatarModularService).load();

    expect(contexts.map(({ method }) => method)).toEqual(['GET']);
    expect(contexts[0]?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('uploads quietly, so a failed save is told once and not once per attempt', () => {
    const srv = TestBed.inject(AvatarModularService);
    srv.save(sanitizeModularConfig({ characterClass: 'Rogue' }));
    srv.flush();

    expect(contexts.map(({ method }) => method)).toEqual(['PUT']);
    expect(contexts[0]?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(srv.saveFailed()).toBe(true);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

interface AttachItemsAccess {
  attachItems(
    model: THREE.Group,
    config: { rightHandItem?: string },
    rgb: Set<THREE.MeshStandardMaterial>,
    isStale: () => boolean,
  ): Promise<void>;
  findHandSlot(model: THREE.Group, side: 'r' | 'l'): THREE.Object3D | null;
  loadWeapon(name: string): Promise<THREE.Group>;
}

describe('AvatarModularService attachItems concurrency', () => {
  it('discards a deferred weapon load when superseded by none', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        {
          provide: TokenStoreService,
          useValue: { userId: (): string => 'user-1', hasAnyRole: (): boolean => true },
        },
        {
          provide: HttpGenericService,
          useValue: {
            get: (): Observable<unknown> => of({}),
            put: (): Observable<unknown> => of({}),
          },
        },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    });
    const srv = TestBed.inject(AvatarModularService);
    const srvPrivate = srv as unknown as AttachItemsAccess;
    const model = new THREE.Group();
    const rHand = new THREE.Group();
    rHand.name = 'handr';
    model.add(rHand);

    let resolveWeapon!: (weapon: THREE.Group) => void;
    const weaponPromise = new Promise<THREE.Group>(res => {
      resolveWeapon = res;
    });

    vi.spyOn(srvPrivate, 'findHandSlot').mockImplementation(
      (_model: THREE.Group, side: 'r' | 'l'): THREE.Object3D | null =>
        side === 'r' ? rHand : null,
    );
    vi.spyOn(srvPrivate, 'loadWeapon').mockReturnValue(weaponPromise);

    let gen = 0;
    const isStale1 = (): boolean => gen !== 1;
    const isStale2 = (): boolean => gen !== 2;

    // Call 1: weapon load starts (deferred)
    gen = 1;
    const call1 = srvPrivate.attachItems(
      model,
      { rightHandItem: 'sword_1handed.gltf' },
      new Set(),
      isStale1,
    );

    // Call 2 arrives immediately with 'none'
    gen = 2;
    const call2 = srvPrivate.attachItems(model, { rightHandItem: 'none' }, new Set(), isStale2);
    await call2;
    expect(rHand.children.length).toBe(0);

    // Call 1's deferred weapon finishes last
    const sword = new THREE.Group();
    sword.name = 'sword';
    resolveWeapon(sword);
    await call1;

    // Hand must still be empty because Call 1 was stale
    expect(rHand.children.length).toBe(0);
  });

  it('preserves a deferred weapon load when hands generation has not advanced', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        {
          provide: TokenStoreService,
          useValue: { userId: (): string => 'user-1', hasAnyRole: (): boolean => true },
        },
        {
          provide: HttpGenericService,
          useValue: {
            get: (): Observable<unknown> => of({}),
            put: (): Observable<unknown> => of({}),
          },
        },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    });
    const srv = TestBed.inject(AvatarModularService);
    const srvPrivate = srv as unknown as AttachItemsAccess;
    const model = new THREE.Group();
    const rHand = new THREE.Group();
    rHand.name = 'handr';
    model.add(rHand);

    let resolveWeapon!: (weapon: THREE.Group) => void;
    const weaponPromise = new Promise<THREE.Group>(res => {
      resolveWeapon = res;
    });

    vi.spyOn(srvPrivate, 'findHandSlot').mockImplementation(
      (_model: THREE.Group, side: 'r' | 'l'): THREE.Object3D | null =>
        side === 'r' ? rHand : null,
    );
    vi.spyOn(srvPrivate, 'loadWeapon').mockReturnValue(weaponPromise);

    const handsGen = 1;
    const isHandsStale = (): boolean => handsGen !== 1;

    // Call 1: weapon load starts with handsGen = 1
    const call1 = srvPrivate.attachItems(
      model,
      { rightHandItem: 'sword_1handed.gltf' },
      new Set(),
      isHandsStale,
    );

    // Call 2 only changes pet, so handsGen stays 1 (not advanced)

    // Call 1's weapon finishes loading
    const sword = new THREE.Group();
    sword.name = 'sword';
    resolveWeapon(sword);
    await call1;

    // Hand must have the loaded weapon
    expect(rHand.children.length).toBe(1);
    expect(rHand.children[0].name).toBe('sword');
  });
});
