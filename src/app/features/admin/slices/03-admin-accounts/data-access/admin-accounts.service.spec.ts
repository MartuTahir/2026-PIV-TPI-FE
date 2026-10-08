import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { ApiError, ProblemDetails } from '../../../../../core/models/problem-details.model';
import { User } from '../../../../auth/data-access/auth.models';

import { UserListItem } from './admin-account.models';
import {
  AdminAccountsService,
  describeRoleChangeError,
  problemTypeOf,
  revocationBlockReason,
  toAdminAccounts,
} from './admin-accounts.service';

const ERRORS = 'https://tpi.utn.frc/errors/';

function problem(status: number, type: string, detail?: string): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: { type: ERRORS + type, status, detail } });
}

/**
 * ProblemDetails as `authInterceptor` (core) parses it before wrapping it in
 * an `ApiError`. Slice 03 never sees an `HttpErrorResponse` in production —
 * this is the shape its callers actually get.
 */
function apiProblem(type: string, detail?: string): ProblemDetails {
  return {
    type: ERRORS + type,
    title: 'Error',
    status: 400,
    detail: detail ?? '',
    instance: '/api/users/a2/role',
    requestId: 'req-1',
  };
}

const DIRECTORY: UserListItem[] = [
  {
    id: 'a1',
    firstNames: 'Ana',
    lastNames: 'Admin',
    email: 'ana@example.com',
    role: 'ADMIN',
    accountStatus: 'ACTIVE',
    createdAt: '2026-09-15T09:00:00Z',
  },
  {
    id: 'p1',
    firstNames: 'Pablo',
    lastNames: 'Profe',
    email: 'pablo@example.com',
    role: 'PROFESSOR',
    accountStatus: 'ACTIVE',
    createdAt: '2026-09-16T09:00:00Z',
  },
  {
    id: 'a2',
    firstNames: null,
    lastNames: null,
    email: 'solo-mail@example.com',
    role: 'ADMIN',
    accountStatus: 'ACTIVE',
    createdAt: '2026-09-17T09:00:00Z',
  },
];

/** The same directory as users-service sends it: snake_case keys on the wire. */
const DIRECTORY_WIRE = [
  {
    id: 'a1',
    first_names: 'Ana',
    last_names: 'Admin',
    email: 'ana@example.com',
    role: 'ADMIN',
    account_status: 'ACTIVE',
    created_at: '2026-09-15T09:00:00Z',
  },
  {
    id: 'p1',
    first_names: 'Pablo',
    last_names: 'Profe',
    email: 'pablo@example.com',
    role: 'PROFESSOR',
    account_status: 'ACTIVE',
    created_at: '2026-09-16T09:00:00Z',
  },
  {
    id: 'a2',
    first_names: null,
    last_names: null,
    email: 'solo-mail@example.com',
    role: 'ADMIN',
    account_status: 'ACTIVE',
    created_at: '2026-09-17T09:00:00Z',
  },
];

describe('toAdminAccounts', () => {
  it('keeps only ADMIN accounts and falls back to the email when there is no name', () => {
    expect(toAdminAccounts(DIRECTORY)).toEqual([
      {
        id: 'a1',
        fullName: 'Ana Admin',
        email: 'ana@example.com',
        accountStatus: 'ACTIVE',
        createdAt: '2026-09-15T09:00:00Z',
      },
      {
        id: 'a2',
        fullName: 'solo-mail@example.com',
        email: 'solo-mail@example.com',
        accountStatus: 'ACTIVE',
        createdAt: '2026-09-17T09:00:00Z',
      },
    ]);
  });
});

describe('revocationBlockReason', () => {
  it('blocks every revocation while the account in session is unknown', () => {
    expect(revocationBlockReason('a2', null, 3)).toBe(
      'No se pudo identificar tu sesión: recargá la página antes de revocar roles.',
    );
  });

  it('blocks the self revocation, which users-service does not reject', () => {
    expect(revocationBlockReason('a1', 'a1', 3)).toBe(
      'No podés revocar tu propio rol de administrador.',
    );
  });

  it('blocks the revocation of the last active admin', () => {
    expect(revocationBlockReason('a2', 'a1', 1)).toBe(
      'Debe quedar al menos un administrador activo en la plataforma.',
    );
  });

  it('allows revoking another admin while more than one is active', () => {
    expect(revocationBlockReason('a2', 'a1', 2)).toBeNull();
  });
});

describe('describeRoleChangeError', () => {
  it('reads the last segment of the problem+json type URI', () => {
    expect(problemTypeOf(problem(409, 'last-admin'))).toBe('last-admin');
    expect(problemTypeOf(new Error('boom'))).toBeNull();
  });

  it('branches on the type, not on the status code', () => {
    // A last-admin problem is reported as such whatever its status.
    expect(describeRoleChangeError(problem(400, 'last-admin'), 'fallback')).toBe(
      'Debe quedar al menos un administrador activo en la plataforma.',
    );
    expect(describeRoleChangeError(problem(403, 'access-denied'), 'fallback')).toBe(
      'No tenés permisos sobre esa cuenta, o la cuenta no existe.',
    );
    expect(describeRoleChangeError(problem(400, 'validation'), 'fallback')).toBe(
      'El identificador de la cuenta no es válido.',
    );
  });

  it('uses the problem detail for other types and the fallback otherwise', () => {
    expect(
      describeRoleChangeError(problem(409, 'invalid-transition', 'Transición inválida'), 'fb'),
    ).toBe('Transición inválida');
    expect(describeRoleChangeError(new HttpErrorResponse({ status: 0 }), 'fb')).toBe('fb');
  });

  it('reads the slug from an ApiError, falling back to the problem type when the slug is missing', () => {
    expect(problemTypeOf(new ApiError(apiProblem('last-admin'), 'last-admin'))).toBe('last-admin');
    expect(problemTypeOf(new ApiError(apiProblem('last-admin'), null))).toBe('last-admin');
  });

  it('branches on the type for an ApiError just like for an HttpErrorResponse', () => {
    // authInterceptor (core) wraps every problem+json error in an ApiError
    // before it reaches this service's callers — this is the real shape.
    expect(
      describeRoleChangeError(new ApiError(apiProblem('last-admin'), 'last-admin'), 'fallback'),
    ).toBe('Debe quedar al menos un administrador activo en la plataforma.');
    expect(
      describeRoleChangeError(
        new ApiError(apiProblem('access-denied'), 'access-denied'),
        'fallback',
      ),
    ).toBe('No tenés permisos sobre esa cuenta, o la cuenta no existe.');
    expect(
      describeRoleChangeError(new ApiError(apiProblem('validation'), 'validation'), 'fallback'),
    ).toBe('El identificador de la cuenta no es válido.');
  });

  it('uses the ApiError problem detail for other types and the fallback otherwise', () => {
    expect(
      describeRoleChangeError(
        new ApiError(apiProblem('invalid-transition', 'Transición inválida'), 'invalid-transition'),
        'fb',
      ),
    ).toBe('Transición inválida');
    expect(
      describeRoleChangeError(
        new ApiError(apiProblem('service-unavailable', ''), 'service-unavailable'),
        'fb',
      ),
    ).toBe('fb');
  });
});

describe('AdminAccountsService', () => {
  let service: AdminAccountsService;
  let httpMock: HttpTestingController;
  let currentUser: ReturnType<typeof signal<User | null>>;

  beforeEach(() => {
    currentUser = signal<User | null>(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser } },
      ],
    });
    service = TestBed.inject(AdminAccountsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('takes the account in session from AuthService, with no invented fallback', () => {
    expect(service.currentUserId()).toBeNull();

    currentUser.set({
      id: 'a1',
      email: 'ana@example.com',
      firstName: 'Ana',
      lastName: 'Admin',
      role: 'admin',
    });

    expect(service.currentUserId()).toBe('a1');
  });

  it('changes a role with PATCH /api/users/{id}/role and only the new role in the body', () => {
    let done = false;
    service.changeRole('a2', 'GESTOR').subscribe(() => (done = true));

    const request = httpMock.expectOne('/api/users/a2/role');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ role: 'GESTOR' });
    request.flush(null);

    expect(done).toBe(true);
  });

  it('encodes the account id in the path', () => {
    service.changeRole('a b', 'ADMIN').subscribe();

    httpMock.expectOne('/api/users/a%20b/role').flush(null);
  });

  it('reads the snake_case directory from GET /api/users as camelCase', async () => {
    const resource = TestBed.runInInjectionContext(() => service.usersResource());
    TestBed.tick();

    httpMock.expectOne('/api/users').flush(DIRECTORY_WIRE);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()).toEqual(DIRECTORY);
  });
});
