import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';

import { AdminAccountsPageComponent } from './admin-accounts-page.component';
import { AdminAccountsService } from '../../data-access/admin-accounts.service';
import { GrantAdminRoleRequest } from '../../data-access/admin-account.models';

describe('AdminAccountsPageComponent', () => {
  let component: AdminAccountsPageComponent;
  let fixture: ComponentFixture<AdminAccountsPageComponent>;
  let service: AdminAccountsService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAccountsPageComponent],
      providers: [AdminAccountsService],
    }).compileComponents();

    service = TestBed.inject(AdminAccountsService);
    service.currentUserId.set('admin-001');

    fixture = TestBed.createComponent(AdminAccountsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the header and active admin counter', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.page-title')?.textContent).toContain(
      'Gestión de Administradores',
    );
    expect(compiled.textContent).toContain('Administradores activos: 3');
  });

  it('opens and closes the grant modal', () => {
    expect(component.isGrantModalOpen()).toBe(false);

    component.openGrantModal();
    expect(component.isGrantModalOpen()).toBe(true);

    component.closeGrantModal();
    expect(component.isGrantModalOpen()).toBe(false);
  });

  it('successfully grants admin role and shows feedback', () => {
    const request: GrantAdminRoleRequest = {
      userId: 'admin-004',
      username: '412084-Casamayor',
      fullName: 'Lucas Casamayor',
      email: '412084@tecnicatura.frc.utn.edu.ar',
    };

    component.onGrantSubmit(request);
    fixture.detectChanges();

    expect(component.isGrantModalOpen()).toBe(false);
    expect(component.feedback()?.tone).toBe('green');
    expect(component.feedback()?.message).toContain('Lucas Casamayor');
    expect(service.activeCount()).toBe(4);
  });

  it('opens confirmation modal on revocation initiation for an eligible user', () => {
    const target = service.accounts().find(a => a.id === 'admin-002')!;

    component.onInitiateRevocation(target);
    fixture.detectChanges();

    expect(component.isConfirmRevokeModalOpen()).toBe(true);
    expect(component.pendingRevocationAccount()).toEqual(target);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Luciano Brandon Paz');
  });

  it('does not open confirmation modal if user attempts to revoke self', () => {
    const selfUser = service.accounts().find(a => a.id === 'admin-001')!;

    component.onInitiateRevocation(selfUser);
    fixture.detectChanges();

    expect(component.isConfirmRevokeModalOpen()).toBe(false);
    expect(component.feedback()?.tone).toBe('red');
    expect(component.feedback()?.message).toContain(
      'No puedes revocar tu propio rol de administrador',
    );
  });

  it('confirms revocation and updates active count', () => {
    const target = service.accounts().find(a => a.id === 'admin-002')!;
    component.onInitiateRevocation(target);

    component.confirmRevocation();
    fixture.detectChanges();

    expect(component.isConfirmRevokeModalOpen()).toBe(false);
    expect(component.feedback()?.tone).toBe('green');
    expect(component.feedback()?.message).toContain('Administradores activos restantes: 2');
    expect(service.activeCount()).toBe(2);
  });

  it('shows warning callout when only 1 active administrator remains', () => {
    service.revokeAdminRole('admin-002');
    service.revokeAdminRole('admin-003');
    fixture.detectChanges();

    expect(service.activeCount()).toBe(1);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Solo queda 1 administrador activo en la plataforma');
  });
});
