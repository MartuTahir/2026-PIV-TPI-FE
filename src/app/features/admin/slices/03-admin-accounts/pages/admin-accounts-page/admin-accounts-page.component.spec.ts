import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../../../../core/auth/auth.service';
import { User } from '../../../../../auth/data-access/auth.models';
import { AdminAccountsPageComponent } from './admin-accounts-page.component';
import { AdminAccountsService, USERS_API_URL } from '../../data-access/admin-accounts.service';
import { GrantAdminRoleRequest } from '../../data-access/admin-account.models';

describe('AdminAccountsPageComponent', () => {
  let component: AdminAccountsPageComponent;
  let fixture: ComponentFixture<AdminAccountsPageComponent>;
  let service: AdminAccountsService;
  let httpMock: HttpTestingController;

  const mockUserSignal = signal<User | null>({
    id: 'usr-admin-01',
    email: 'admin-principal@skillhub.internal',
    firstName: 'Admin',
    lastName: 'Principal',
    role: 'admin',
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAccountsPageComponent],
      providers: [
        AdminAccountsService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { currentUser: mockUserSignal },
        },
      ],
    }).compileComponents();

    service = TestBed.inject(AdminAccountsService);
    httpMock = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(AdminAccountsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    // Handle initial loadAdmins call triggered in ngOnInit
    const initialReq = httpMock.match(USERS_API_URL);
    if (initialReq.length > 0) {
      initialReq[0].flush([
        {
          id: 'usr-admin-01',
          firstNames: 'Admin',
          lastNames: 'Principal',
          email: 'admin1@skillhub.internal',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
        },
        {
          id: 'usr-admin-02',
          firstNames: 'Admin',
          lastNames: 'Secundario',
          email: 'admin2@skillhub.internal',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
        },
        {
          id: 'usr-admin-03',
          firstNames: 'Admin',
          lastNames: 'Operaciones',
          email: 'admin3@skillhub.internal',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
        },
      ]);
      fixture.detectChanges();
    }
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
      userId: 'usr-admin-04',
    };

    component.onGrantSubmit(request);

    const patchReq = httpMock.expectOne(`${USERS_API_URL}/usr-admin-04/role`);
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({ id: 'usr-admin-04', role: 'ADMIN' });

    const reloadReq = httpMock.expectOne(USERS_API_URL);
    reloadReq.flush([
      { id: 'usr-admin-01', role: 'ADMIN', accountStatus: 'ACTIVE', email: 'a1@test.com' },
      { id: 'usr-admin-02', role: 'ADMIN', accountStatus: 'ACTIVE', email: 'a2@test.com' },
      { id: 'usr-admin-03', role: 'ADMIN', accountStatus: 'ACTIVE', email: 'a3@test.com' },
      { id: 'usr-admin-04', role: 'ADMIN', accountStatus: 'ACTIVE', email: 'a4@test.com' },
    ]);
    fixture.detectChanges();

    expect(component.isGrantModalOpen()).toBe(false);
    expect(component.feedback()?.tone).toBe('green');
    expect(service.activeCount()).toBe(4);
  });

  it('opens confirmation modal on revocation initiation for an eligible user', () => {
    const target = service.accounts().find(a => a.id === 'usr-admin-02')!;

    component.onInitiateRevocation(target);
    fixture.detectChanges();

    expect(component.isConfirmRevokeModalOpen()).toBe(true);
    expect(component.pendingRevocationAccount()).toEqual(target);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('usr-admin-02');
  });

  it('does not open confirmation modal if user attempts to revoke self', () => {
    const selfUser = service.accounts().find(a => a.id === 'usr-admin-01')!;

    component.onInitiateRevocation(selfUser);
    fixture.detectChanges();

    expect(component.isConfirmRevokeModalOpen()).toBe(false);
    expect(component.feedback()?.tone).toBe('red');
    expect(component.feedback()?.message).toContain(
      'No puedes revocar tu propio rol de administrador',
    );
  });

  it('confirms revocation and updates active count', () => {
    const target = service.accounts().find(a => a.id === 'usr-admin-02')!;
    component.onInitiateRevocation(target);

    component.confirmRevocation();

    const patchReq = httpMock.expectOne(`${USERS_API_URL}/usr-admin-02/role`);
    patchReq.flush({ id: 'usr-admin-02', role: 'PROFESSOR' });

    const reloadReq = httpMock.expectOne(USERS_API_URL);
    reloadReq.flush([
      { id: 'usr-admin-01', role: 'ADMIN', accountStatus: 'ACTIVE', email: 'a1@test.com' },
      { id: 'usr-admin-03', role: 'ADMIN', accountStatus: 'ACTIVE', email: 'a3@test.com' },
    ]);
    fixture.detectChanges();

    expect(component.isConfirmRevokeModalOpen()).toBe(false);
    expect(component.feedback()?.tone).toBe('green');
    expect(component.feedback()?.message).toContain('Administradores activos restantes: 2');
    expect(service.activeCount()).toBe(2);
  });

  it('shows warning callout when only 1 active administrator remains', () => {
    service.accounts.set([
      {
        id: 'usr-admin-01',
        fullName: 'Solo Admin',
        email: 'admin1@skillhub.internal',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
        createdAt: '2026-09-01T00:00:00Z',
      },
    ]);
    fixture.detectChanges();

    expect(service.activeCount()).toBe(1);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Solo queda 1 administrador activo en la plataforma');
  });
});
