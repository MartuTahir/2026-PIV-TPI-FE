import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';

import { AdminAccountsTableComponent } from './admin-accounts-table.component';
import { AdminAccount } from '../../data-access/admin-account.models';

const MOCK_ACCOUNTS: AdminAccount[] = [
  {
    id: 'admin-001',
    username: '405361-Cerasulo',
    fullName: 'Regina Loreta Cerasulo',
    email: '405361@tecnicatura.frc.utn.edu.ar',
    role: 'ADMIN',
    active: true,
    assignedAt: '2026-09-15T09:00:00Z',
  },
  {
    id: 'admin-002',
    username: '111067-Paz',
    fullName: 'Luciano Brandon Paz',
    email: '111067@tecnicatura.frc.utn.edu.ar',
    role: 'ADMIN',
    active: true,
    assignedAt: '2026-09-16T14:30:00Z',
  },
  {
    id: 'admin-003',
    username: '412953-Cerquatti',
    fullName: 'Máximo Cerquatti',
    email: '412953@tecnicatura.frc.utn.edu.ar',
    role: 'ADMIN',
    active: false,
    assignedAt: '2026-09-17T11:15:00Z',
  },
];

describe('AdminAccountsTableComponent', () => {
  let component: AdminAccountsTableComponent;
  let fixture: ComponentFixture<AdminAccountsTableComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAccountsTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAccountsTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('accounts', MOCK_ACCOUNTS);
    fixture.componentRef.setInput('currentUserId', 'admin-001');
    fixture.componentRef.setInput('activeCount', 2);
    fixture.detectChanges();
  });

  it('renders all administrator accounts', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const rows = compiled.querySelectorAll('tbody tr');
    expect(rows.length).toBe(3);
    expect(compiled.textContent).toContain('405361-Cerasulo');
    expect(compiled.textContent).toContain('111067-Paz');
  });

  it('renders the "Tú" badge for the current user', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Tú');
  });

  it('disables revocation for the current logged-in user (Safeguard 1)', () => {
    expect(component.canRevoke(MOCK_ACCOUNTS[0])).toBe(false);
    expect(component.getRevokeTooltip(MOCK_ACCOUNTS[0])).toBe(
      'No puedes revocar tu propio rol de administrador',
    );
  });

  it('disables revocation for all accounts when only 1 active admin exists (Safeguard 2)', () => {
    fixture.componentRef.setInput('activeCount', 1);
    fixture.detectChanges();

    expect(component.canRevoke(MOCK_ACCOUNTS[1])).toBe(false);
    expect(component.getRevokeTooltip(MOCK_ACCOUNTS[1])).toBe(
      'Debe quedar al menos un administrador activo en el sistema',
    );
  });

  it('enables revocation for non-self active accounts when multiple admins exist', () => {
    expect(component.canRevoke(MOCK_ACCOUNTS[1])).toBe(true);
    expect(component.getRevokeTooltip(MOCK_ACCOUNTS[1])).toBe('Revocar rol de administrador');
  });

  it('emits revoke event when revoke button is clicked on an eligible admin', () => {
    let emittedAccount: AdminAccount | undefined;
    component.revoke.subscribe(acc => {
      emittedAccount = acc;
    });

    component.onRevokeClick(MOCK_ACCOUNTS[1]);
    expect(emittedAccount).toEqual(MOCK_ACCOUNTS[1]);
  });

  it('does not emit revoke event if canRevoke is false', () => {
    let emittedAccount: AdminAccount | undefined;
    component.revoke.subscribe(acc => {
      emittedAccount = acc;
    });

    component.onRevokeClick(MOCK_ACCOUNTS[0]);
    expect(emittedAccount).toBeUndefined();
  });
});
