import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { User } from '../../../../auth/data-access/auth.models';
import { AdminAccountsService, USERS_API_URL } from './admin-accounts.service';

describe('AdminAccountsService', () => {
  let service: AdminAccountsService;
  let httpMock: HttpTestingController;

  const mockUserSignal = signal<User | null>({
    id: 'usr-admin-01',
    email: 'admin-principal@skillhub.internal',
    firstName: 'Admin',
    lastName: 'Principal',
    role: 'admin',
  });

  beforeEach(() => {
    mockUserSignal.set({
      id: 'usr-admin-01',
      email: 'admin-principal@skillhub.internal',
      firstName: 'Admin',
      lastName: 'Principal',
      role: 'admin',
    });

    TestBed.configureTestingModule({
      providers: [
        AdminAccountsService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { currentUser: mockUserSignal },
        },
      ],
    });

    service = TestBed.inject(AdminAccountsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('initializes with fallback administrators and resolves session user from AuthService', () => {
    expect(service.accounts().length).toBeGreaterThan(0);
    expect(service.currentUserId()).toBe('usr-admin-01');
    expect(service.activeCount()).toBe(3);
  });

  describe('loadAdmins', () => {
    it('fetches users from Tema 01 and filters only users with ADMIN role', () => {
      const mockRawUsers = [
        {
          id: 'usr-admin-01',
          firstNames: 'Admin',
          lastNames: 'Uno',
          email: 'admin1@skillhub.internal',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
          createdAt: '2026-09-01T00:00:00Z',
        },
        {
          id: 'usr-admin-02',
          firstNames: 'Admin',
          lastNames: 'Dos',
          email: 'admin2@skillhub.internal',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
          createdAt: '2026-09-02T00:00:00Z',
        },
        {
          id: 'usr-student-03',
          firstNames: 'Alumno',
          lastNames: 'Tres',
          email: 'student3@skillhub.internal',
          role: 'STUDENT',
          accountStatus: 'ACTIVE',
        },
      ];

      service.loadAdmins().subscribe(admins => {
        expect(admins.length).toBe(2);
        expect(admins[0].id).toBe('usr-admin-01');
        expect(admins[0].fullName).toBe('Admin Uno');
        expect(admins[1].id).toBe('usr-admin-02');
      });

      const req = httpMock.expectOne(USERS_API_URL);
      expect(req.request.method).toBe('GET');
      req.flush(mockRawUsers);

      expect(service.activeCount()).toBe(2);
    });
  });

  describe('grantAdminRole', () => {
    it('sends PATCH /api/users/{id}/role to promote an existing user to ADMIN', () => {
      service.grantAdminRole({ userId: 'usr-new-04' }).subscribe(created => {
        expect(created.id).toBe('usr-new-04');
        expect(created.role).toBe('ADMIN');
      });

      const patchReq = httpMock.expectOne(`${USERS_API_URL}/usr-new-04/role`);
      expect(patchReq.request.method).toBe('PATCH');
      expect(patchReq.request.body).toEqual({ role: 'ADMIN', roles: ['ADMIN'] });
      patchReq.flush({ id: 'usr-new-04', role: 'ADMIN' });

      // Trigger the reload query
      const reloadReq = httpMock.expectOne(USERS_API_URL);
      reloadReq.flush([
        { id: 'usr-admin-01', email: 'a1@test.com', role: 'ADMIN', accountStatus: 'ACTIVE' },
        { id: 'usr-new-04', email: 'a4@test.com', role: 'ADMIN', accountStatus: 'ACTIVE' },
      ]);
    });

    it('rejects submission when userId is missing', () => {
      service.grantAdminRole({ userId: '' }).subscribe({
        next: () => expect.fail('Should have failed'),
        error: err => {
          expect((err as Error).message).toBe('El ID de usuario es obligatorio.');
        },
      });
    });

    it('rejects granting role if user is already an active administrator', () => {
      service.grantAdminRole({ userId: 'usr-admin-01' }).subscribe({
        next: () => expect.fail('Should have failed'),
        error: err => {
          expect((err as Error).message).toBe(
            'El usuario ya posee el rol de administrador activo.',
          );
        },
      });
    });
  });

  describe('revokeAdminRole safeguards', () => {
    it('prevents self-revocation on the client (Safeguard 1 / HTTP 400)', () => {
      service.revokeAdminRole('usr-admin-01').subscribe({
        next: () => expect.fail('Should not allow self-revocation'),
        error: err => {
          expect((err as Error).message).toContain('No es posible revocar tu propio rol');
        },
      });

      httpMock.expectNone(`${USERS_API_URL}/usr-admin-01/role`);
    });

    it('prevents revoking the last remaining administrator (Safeguard 2 / HTTP 409)', () => {
      // Set accounts to only 1 active admin
      service.accounts.set([
        {
          id: 'usr-solo-admin',
          fullName: 'Solo Admin',
          email: 'solo@skillhub.internal',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
          createdAt: '2026-09-01T00:00:00Z',
        },
      ]);

      service.revokeAdminRole('usr-solo-admin').subscribe({
        next: () => expect.fail('Should not allow revoking last admin'),
        error: err => {
          expect((err as Error).message).toContain(
            'no es posible revocar al único administrador activo',
          );
        },
      });

      httpMock.expectNone(`${USERS_API_URL}/usr-solo-admin/role`);
    });

    it('sends PATCH to demote administrator when revocation is permitted', () => {
      service.revokeAdminRole('usr-admin-02').subscribe(result => {
        expect(result.revokedId).toBe('usr-admin-02');
      });

      const patchReq = httpMock.expectOne(`${USERS_API_URL}/usr-admin-02/role`);
      expect(patchReq.request.method).toBe('PATCH');
      expect(patchReq.request.body).toEqual({ role: 'PROFESSOR', roles: ['PROFESSOR'] });
      patchReq.flush({ id: 'usr-admin-02', role: 'PROFESSOR' });

      const reloadReq = httpMock.expectOne(USERS_API_URL);
      reloadReq.flush([
        { id: 'usr-admin-01', email: 'a1@test.com', role: 'ADMIN', accountStatus: 'ACTIVE' },
        { id: 'usr-admin-03', email: 'a3@test.com', role: 'ADMIN', accountStatus: 'ACTIVE' },
      ]);
    });

    it('translates 409 last-admin error response from Tema 01 into user-friendly message', () => {
      service.revokeAdminRole('usr-admin-02').subscribe({
        next: () => expect.fail('Should have failed with 409'),
        error: err => {
          expect((err as Error).message).toContain(
            'debe quedar al menos un administrador activo en la plataforma',
          );
        },
      });

      const patchReq = httpMock.expectOne(`${USERS_API_URL}/usr-admin-02/role`);
      patchReq.flush(
        { type: 'last-admin', title: 'Conflict', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    });
  });

  describe('canRevoke helper', () => {
    it('returns false with explanation for the currently logged-in administrator', () => {
      const check = service.canRevoke('usr-admin-01');
      expect(check.allowed).toBe(false);
      expect(check.reason).toBe('No puedes revocar tu propio rol de administrador');
    });

    it('returns false when only one administrator is active', () => {
      service.accounts.set([
        {
          id: 'usr-admin-99',
          fullName: 'Unique Admin',
          email: 'admin99@test.com',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
          createdAt: '2026-09-01T00:00:00Z',
        },
      ]);

      const check = service.canRevoke('other-admin');
      expect(check.allowed).toBe(false);
      expect(check.reason).toBe('Debe quedar al menos un administrador activo en el sistema');
    });

    it('returns true when revocation is safe and permitted', () => {
      const check = service.canRevoke('usr-admin-02');
      expect(check.allowed).toBe(true);
      expect(check.reason).toBeUndefined();
    });
  });
});
