import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { AdminAccount } from '../../data-access/admin-account.models';
import { AdminAccountsTableComponent } from './admin-accounts-table.component';

const MOCK_ACCOUNTS: AdminAccount[] = [
  {
    id: 'usr-admin-01',
    fullName: 'Administrador Principal',
    email: 'admin1@skillhub.internal',
    accountStatus: 'ACTIVE',
    createdAt: '2026-09-15T09:00:00Z',
  },
  {
    id: 'usr-admin-02',
    fullName: 'Administrador Secundario',
    email: 'admin2@skillhub.internal',
    accountStatus: 'ACTIVE',
    createdAt: '2026-09-16T14:30:00Z',
  },
  {
    id: 'usr-admin-03',
    fullName: 'Administrador Inactivo',
    email: 'admin3@skillhub.internal',
    accountStatus: 'DEACTIVATED',
    createdAt: '2026-09-17T11:15:00Z',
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
    fixture.componentRef.setInput('currentUserId', 'usr-admin-01');
    fixture.componentRef.setInput('activeCount', 2);
    fixture.detectChanges();
  });

  it('renders all administrator accounts without PII', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const rows = compiled.querySelectorAll('tbody tr');
    expect(rows.length).toBe(3);
    expect(compiled.textContent).toContain('usr-admin-01');
    expect(compiled.textContent).toContain('Administrador Principal');
    expect(compiled.textContent).toContain('usr-admin-02');
  });

  it('renders the "Sesión actual" badge for the current user', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Sesión actual');
  });

  it('disables revocation for the current logged-in user (Safeguard 1)', () => {
    expect(component.canRevoke(MOCK_ACCOUNTS[0])).toBe(false);
    expect(component.getRevokeTooltip(MOCK_ACCOUNTS[0])).toBe(
      'No podés revocar tu propio rol de administrador.',
    );
  });

  it('disables revocation for all accounts when only 1 active admin exists (Safeguard 2)', () => {
    fixture.componentRef.setInput('activeCount', 1);
    fixture.detectChanges();

    expect(component.canRevoke(MOCK_ACCOUNTS[1])).toBe(false);
    expect(component.getRevokeTooltip(MOCK_ACCOUNTS[1])).toBe(
      'Debe quedar al menos un administrador activo en la plataforma.',
    );
  });

  it('enables revocation for non-self active accounts when multiple admins exist', () => {
    expect(component.canRevoke(MOCK_ACCOUNTS[1])).toBe(true);
    expect(component.getRevokeTooltip(MOCK_ACCOUNTS[1])).toBe('Revocar rol de administrador');
  });

  it('blocks every revocation while the account in session is unknown', () => {
    fixture.componentRef.setInput('currentUserId', null);
    fixture.detectChanges();

    expect(component.canRevoke(MOCK_ACCOUNTS[1])).toBe(false);
    expect(component.getRevokeTooltip(MOCK_ACCOUNTS[1])).toBe(
      'No se pudo identificar tu sesión: recargá la página antes de revocar roles.',
    );
  });

  it('does not offer revocation for an account that is not active', () => {
    expect(component.canRevoke(MOCK_ACCOUNTS[2])).toBe(false);
    expect(component.getRevokeTooltip(MOCK_ACCOUNTS[2])).toBe('La cuenta no está activa');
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
