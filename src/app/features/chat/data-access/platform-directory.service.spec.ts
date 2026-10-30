import '@angular/compiler';
import { HttpContext } from '@angular/common/http';
import { Injector, signal } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { DirectoryUser } from './admin-support.models';
import { PlatformDirectoryService } from './platform-directory.service';

const ANA: DirectoryUser = {
  id: 'u-1',
  firstNames: 'Ana',
  lastNames: 'Pérez',
  fullName: 'Ana Pérez',
  email: 'ana@utn.edu.ar',
  role: 'PROFESSOR',
};

class HttpGenericServiceStub {
  readonly calls: { endpoint: string; context?: HttpContext }[] = [];
  response: () => Observable<unknown> = () => of([ANA]);

  get<T>(endpoint: string, options?: { context?: HttpContext }): Observable<T> {
    return defer(() => {
      this.calls.push({ endpoint, context: options?.context });
      return this.response() as Observable<T>;
    });
  }
}

describe('PlatformDirectoryService', () => {
  let service: PlatformDirectoryService;
  let http: HttpGenericServiceStub;
  const currentUser = signal<{ id: string } | null>({ id: 'admin-1' });

  const read = (options?: { refresh?: boolean }): readonly DirectoryUser[] | undefined => {
    let users: readonly DirectoryUser[] | undefined;
    service.users(options).subscribe({ next: value => (users = value), error: () => undefined });
    return users;
  };

  beforeEach(() => {
    http = new HttpGenericServiceStub();
    currentUser.set({ id: 'admin-1' });
    service = Injector.create({
      providers: [
        PlatformDirectoryService,
        { provide: HttpGenericService, useValue: http },
        { provide: AuthService, useValue: { currentUser } },
      ],
    }).get(PlatformDirectoryService);
  });

  it('reads GET /users once without the global toast and replays it to every caller', () => {
    expect(read()).toEqual([ANA]);
    expect(read()).toEqual([ANA]);

    expect(http.calls.map(call => call.endpoint)).toEqual(['/users']);
    expect(http.calls[0].context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('accepts the directory wrapped in a page', () => {
    http.response = (): Observable<unknown> => of({ content: [ANA] });

    expect(read()).toEqual([ANA]);
  });

  it('reads again on an explicit refresh and for another signed-in user', () => {
    read();
    read({ refresh: true });
    currentUser.set({ id: 'admin-2' });
    read();

    expect(http.calls.length).toBe(3);
  });

  it('does not keep a failed read, so the next caller tries again', () => {
    http.response = (): Observable<unknown> => throwError(() => new Error('down'));
    expect(read()).toBeUndefined();

    http.response = (): Observable<unknown> => of([ANA]);
    expect(read()).toEqual([ANA]);
    expect(http.calls.length).toBe(2);
  });
});
