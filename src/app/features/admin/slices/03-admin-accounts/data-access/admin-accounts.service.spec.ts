import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';

import { AdminAccountsService } from './admin-accounts.service';
import { GrantAdminRoleRequest } from './admin-account.models';

describe('AdminAccountsService', () => {
  let service: AdminAccountsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AdminAccountsService],
    });
    service = TestBed.inject(AdminAccountsService);
    // Explicitly set current user to admin-001 for test repeatability
    service.currentUserId.set('admin-001');
  });

  it('initializes with default active administrators', () => {
    expect(service.accounts().length).toBeGreaterThan(0);
    expect(service.activeCount()).toBe(3);
  });

  describe('grantAdminRole', () => {
    it('grants admin role to a new user successfully', () => {
      const request: GrantAdminRoleRequest = {
        userId: 'admin-004',
        username: '412084-Casamayor',
        fullName: 'Lucas Casamayor',
        email: '412084@tecnicatura.frc.utn.edu.ar',
      };

      const created = service.grantAdminRole(request);

      expect(created.id).toBe('admin-004');
      expect(created.username).toBe('412084-Casamayor');
      expect(created.role).toBe('ADMIN');
      expect(created.active).toBe(true);
      expect(service.activeCount()).toBe(4);
    });

    it('throws error when required fields are missing', () => {
      expect(() =>
        service.grantAdminRole({
          userId: '',
          username: 'user',
          fullName: 'Name',
          email: 'user@test.com',
        }),
      ).toThrow('El ID de usuario es obligatorio.');

      expect(() =>
        service.grantAdminRole({
          userId: 'usr-1',
          username: '',
          fullName: 'Name',
          email: 'user@test.com',
        }),
      ).toThrow('El nombre de usuario es obligatorio.');

      expect(() =>
        service.grantAdminRole({
          userId: 'usr-1',
          username: 'usr',
          fullName: 'Name',
          email: '',
        }),
      ).toThrow('El correo electrónico es obligatorio.');
    });

    it('throws error if user already has an active administrator role', () => {
      expect(() =>
        service.grantAdminRole({
          userId: 'admin-002',
          username: '111067-Paz',
          fullName: 'Luciano Brandon Paz',
          email: '111067@tecnicatura.frc.utn.edu.ar',
        }),
      ).toThrow('El usuario ya posee el rol de administrador activo.');
    });

    it('reactivates an inactive administrator when granted role again', () => {
      // First revoke admin-002
      service.revokeAdminRole('admin-002');
      expect(service.activeCount()).toBe(2);

      // Reactivate
      const reactivated = service.grantAdminRole({
        userId: 'admin-002',
        username: '111067-Paz',
        fullName: 'Luciano Brandon Paz',
        email: 'luciano.paz@tecnicatura.frc.utn.edu.ar',
      });

      expect(reactivated.active).toBe(true);
      expect(reactivated.email).toBe('luciano.paz@tecnicatura.frc.utn.edu.ar');
      expect(service.activeCount()).toBe(3);
    });
  });

  describe('revokeAdminRole safeguards', () => {
    it('throws error on self-revocation attempt (Safeguard 1 / HTTP 400)', () => {
      expect(() => service.revokeAdminRole('admin-001')).toThrow(
        'No es posible revocar tu propio rol de administrador. Solicita la baja a otro administrador.',
      );
    });

    it('throws error when attempting to revoke the last remaining administrator (Safeguard 2 / HTTP 409)', () => {
      // Revoke admin-002 and admin-003, leaving only admin-001
      service.revokeAdminRole('admin-002');
      service.revokeAdminRole('admin-003');
      expect(service.activeCount()).toBe(1);

      // Change session user to someone else to test last-admin safeguard independently of self-revocation
      service.currentUserId.set('other-user');

      expect(() => service.revokeAdminRole('admin-001')).toThrow(
        'Operación rechazada: no es posible revocar al único administrador activo de la plataforma.',
      );
    });

    it('successfully revokes a non-self administrator when multiple admins exist', () => {
      const result = service.revokeAdminRole('admin-003');

      expect(result.revokedId).toBe('admin-003');
      expect(result.remainingAdminsCount).toBe(2);
      expect(service.activeCount()).toBe(2);
    });
  });

  describe('canRevoke helper', () => {
    it('returns false with explanation for the currently logged-in administrator', () => {
      const check = service.canRevoke('admin-001');
      expect(check.allowed).toBe(false);
      expect(check.reason).toBe('No puedes revocar tu propio rol de administrador');
    });

    it('returns false when only one administrator is active', () => {
      service.revokeAdminRole('admin-002');
      service.revokeAdminRole('admin-003');
      expect(service.activeCount()).toBe(1);

      const check = service.canRevoke('some-admin');
      expect(check.allowed).toBe(false);
      expect(check.reason).toBe('No se puede revocar al único administrador activo');
    });

    it('returns true when revocation is safe and permitted', () => {
      const check = service.canRevoke('admin-002');
      expect(check.allowed).toBe(true);
      expect(check.reason).toBeUndefined();
    });
  });
});
