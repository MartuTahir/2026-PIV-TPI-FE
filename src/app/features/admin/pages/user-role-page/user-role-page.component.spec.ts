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

  beforeEach(async () => {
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
            assignableRoles: (): Role[] => ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN'],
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

  function roleChip(role: Role): HTMLButtonElement {
    return buttonByLabel(ROLE_LABELS[role]);
  }

  function select(role: Role): void {
    roleChip(role).click();
    fixture.detectChanges();
  }

  function submit(): void {
    buttonByLabel('Guardar rol').click();
    fixture.detectChanges();
  }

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

    expect(roleChip('PROFESSOR').classList.contains('selected')).toBe(true);
    expect(roleChip('GESTOR').classList.contains('selected')).toBe(false);

    submit();

    expect(changeRoleCalls).toEqual([{ id: 'u-1', body: { role: 'PROFESSOR' } }]);
  });

  it('exposes the exclusive role selection as an accessible radio group', () => {
    const group = compiled.querySelector('[role="radiogroup"]');
    const radios = Array.from(compiled.querySelectorAll<HTMLButtonElement>('[role="radio"]'));

    expect(group?.getAttribute('aria-labelledby')).toBe('role-label-u-1');
    expect(radios).toHaveLength(4);
    expect(radios.map(radio => radio.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'false',
      'false',
    ]);

    select('GESTOR');
    select('PROFESSOR');

    expect(roleChip('PROFESSOR').getAttribute('aria-checked')).toBe('true');
    expect(roleChip('GESTOR').getAttribute('aria-checked')).toBe('false');
  });

  it('moves radio selection and focus with arrow keys', () => {
    const student = roleChip('STUDENT');
    student.focus();
    student.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();

    expect(document.activeElement).toBe(roleChip('PROFESSOR'));
    expect(roleChip('PROFESSOR').getAttribute('aria-checked')).toBe('true');
    expect(roleChip('STUDENT').getAttribute('aria-checked')).toBe('false');
  });

  it('jumps radio selection and focus to the last role with End', () => {
    const professor = roleChip('PROFESSOR');
    professor.focus();
    professor.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    fixture.detectChanges();

    expect(document.activeElement).toBe(roleChip('ADMIN'));
    expect(roleChip('ADMIN').getAttribute('aria-checked')).toBe('true');
    expect(roleChip('PROFESSOR').getAttribute('aria-checked')).toBe('false');
  });

  it('jumps radio selection and focus to the first role with Home', () => {
    const admin = roleChip('ADMIN');
    admin.focus();
    admin.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();

    expect(document.activeElement).toBe(roleChip('STUDENT'));
    expect(roleChip('STUDENT').getAttribute('aria-checked')).toBe('true');
    expect(roleChip('ADMIN').getAttribute('aria-checked')).toBe('false');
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
