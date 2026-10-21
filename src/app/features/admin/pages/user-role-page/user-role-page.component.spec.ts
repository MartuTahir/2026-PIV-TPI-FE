import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AdminUser, ChangeRoleRequest } from '../../data-access/admin-users.model';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { UserRolePageComponent } from './user-role-page.component';

/** Labels the role chips render (Spanish `navbar.roles.*`). */
const ROLE_LABELS: Record<Role, string> = {
  STUDENT: 'Alumno',
  PROFESSOR: 'Profesor',
  GESTOR: 'Gestor',
  ADMIN: 'Administrador',
};

const USER: AdminUser = {
  id: 'u-1',
  firstNames: 'Ana',
  lastNames: 'Paz',
  email: 'ana@example.com',
  role: 'PROFESSOR',
  accountStatus: 'ACTIVE',
};

const LAST_ADMIN_PROBLEM: ProblemDetails = {
  type: 'https://tpi.utn.frc/errors/last-admin',
  title: 'Conflict',
  status: 409,
  detail: 'The platform cannot be left without an active ADMIN.',
  instance: '/api/users/u-1/role',
  requestId: 'test-request',
};

describe('UserRolePageComponent', () => {
  let fixture: ComponentFixture<UserRolePageComponent>;
  let compiled: HTMLElement;
  let changeRoleCalls: { id: string; body: ChangeRoleRequest }[];
  let changeRoleResult: Observable<AdminUser>;
  let successes: string[];
  let navigateByUrl: ReturnType<typeof vi.fn>;
  /** The roles the stubbed PermissionsService lets the signed-in person assign. */
  let assignableRoles: Role[];

  beforeEach(async () => {
    assignableRoles = ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN'];
    changeRoleCalls = [];
    changeRoleResult = of(USER);
    successes = [];
    await TestBed.configureTestingModule({
      imports: [UserRolePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: AdminUsersService,
          useValue: {
            changeRole: (id: string, body: ChangeRoleRequest): Observable<AdminUser> => {
              changeRoleCalls.push({ id, body });
              return changeRoleResult;
            },
          },
        },
        {
          provide: PermissionsService,
          useValue: {
            assignableRoles: (): Role[] => assignableRoles,
          },
        },
        {
          provide: ToastService,
          useValue: {
            success: (message: string): void => {
              successes.push(message);
            },
          },
        },
      ],
    }).compileComponents();

    navigateByUrl = vi.fn().mockResolvedValue(true);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockImplementation(
      navigateByUrl as unknown as Router['navigateByUrl'],
    );

    fixture = TestBed.createComponent(UserRolePageComponent);
    fixture.componentRef.setInput('id', 'u-1');
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  function buttonByLabel(label: string): HTMLButtonElement {
    const button = Array.from(compiled.querySelectorAll<HTMLButtonElement>('button')).find(
      item => item.textContent?.trim() === label,
    );
    expect(button).toBeDefined();
    return button!;
  }

  function roleRadio(role: Role): HTMLInputElement {
    const radio = Array.from(
      compiled.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    ).find(item => item.closest('label')?.textContent?.trim() === ROLE_LABELS[role]);
    expect(radio).toBeDefined();
    return radio!;
  }

  function select(role: Role): void {
    roleRadio(role).click();
    fixture.detectChanges();
  }

  function submit(): void {
    buttonByLabel('Guardar rol').click();
    fixture.detectChanges();
  }

  it('offers the ADMIN role to an ADMIN', () => {
    expect(roleRadio('ADMIN')).toBeDefined();
  });

  it('does not offer the ADMIN role to a GESTOR', () => {
    assignableRoles = ['STUDENT', 'PROFESSOR', 'GESTOR'];
    const gestorView = TestBed.createComponent(UserRolePageComponent);
    gestorView.componentRef.setInput('id', 'u-1');
    gestorView.detectChanges();
    const labels = Array.from(
      (gestorView.nativeElement as HTMLElement).querySelectorAll('input[type="radio"]'),
    ).map(radio => radio.closest('label')?.textContent?.trim());

    expect(labels).toEqual([ROLE_LABELS.STUDENT, ROLE_LABELS.PROFESSOR, ROLE_LABELS.GESTOR]);
  });

  it('disables submit until exactly one role is chosen', () => {
    expect(buttonByLabel('Guardar rol').disabled).toBe(true);

    buttonByLabel('Guardar rol').click();
    fixture.detectChanges();
    expect(changeRoleCalls).toEqual([]);

    select('PROFESSOR');
    expect(buttonByLabel('Guardar rol').disabled).toBe(false);
  });

  it('submits exactly the selected role and returns to the users list', () => {
    select('PROFESSOR');

    submit();

    expect(changeRoleCalls).toEqual([{ id: 'u-1', body: { role: 'PROFESSOR' } }]);
    expect(successes).toEqual(['Rol actualizado']);
    expect(navigateByUrl).toHaveBeenCalledWith('/admin/users');
  });

  it('keeps a single selection when the admin picks another role', () => {
    select('GESTOR');
    select('PROFESSOR');

    expect(roleRadio('PROFESSOR').checked).toBe(true);
    expect(roleRadio('GESTOR').checked).toBe(false);

    submit();

    expect(changeRoleCalls).toEqual([{ id: 'u-1', body: { role: 'PROFESSOR' } }]);
  });

  it('exposes the exclusive role selection as a named group of native radios', () => {
    const group = compiled.querySelector('generic-radio-group fieldset');
    const radios = Array.from(compiled.querySelectorAll<HTMLInputElement>('input[type="radio"]'));

    expect(group?.querySelector('legend')?.textContent).toContain(
      'Elegí el nuevo rol para este usuario.',
    );
    expect(radios).toHaveLength(4);
    // One shared name: the browser moves the selection with the arrow keys.
    expect(new Set(radios.map(radio => radio.name))).toEqual(new Set(['user-role-u-1']));
    expect(radios.map(radio => radio.checked)).toEqual([false, false, false, false]);

    select('GESTOR');
    select('PROFESSOR');

    expect(roleRadio('PROFESSOR').checked).toBe(true);
    expect(roleRadio('GESTOR').checked).toBe(false);
  });

  it('shows the last-admin message and does not leave the page', () => {
    changeRoleResult = throwError(() => new ApiError(LAST_ADMIN_PROBLEM, 'last-admin'));
    select('STUDENT');

    submit();

    expect(compiled.textContent).toContain(
      'No se puede quitar el rol ADMIN al último administrador.',
    );
    expect(successes).toEqual([]);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
