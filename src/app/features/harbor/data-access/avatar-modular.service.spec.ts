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
