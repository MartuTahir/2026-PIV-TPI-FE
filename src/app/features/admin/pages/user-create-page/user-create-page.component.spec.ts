import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { API } from '../../../../core/config/api.config';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ErrorTypeSlug } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { UserCreatePageComponent } from './user-create-page.component';

interface CreatePageInternals {
  roleOptions(): { value: string; label: string }[];
  role(): string;
  form: {
    invalid: boolean;
    controls: Record<string, { value: string; disabled: boolean; setValue(value: string): void }>;
  };
  loading(): boolean;
  errorMessage(): string | null;
  setRole(value: string): void;
  submit(): void;
}

function apiError(slug: ErrorTypeSlug | null, extra: Record<string, unknown> = {}): ApiError {
  return new ApiError(
    {
      type: 'about:blank',
      title: 'Error',
      status: 400,
      detail: '',
      instance: '',
      requestId: '',
      ...extra,
    },
    slug,
  );
}

describe('UserCreatePageComponent', () => {
  let fixture: ComponentFixture<UserCreatePageComponent>;
  let http: HttpTestingController;
  let canCreateUsers: boolean;

  function internals(): CreatePageInternals {
    return fixture.componentInstance as unknown as CreatePageInternals;
  }

  function setup(embedded = true): void {
    TestBed.configureTestingModule({
      imports: [UserCreatePageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean => canCreateUsers || capability !== 'createUsers',
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UserCreatePageComponent);
    fixture.componentRef.setInput('embedded', embedded);
    fixture.detectChanges();
  }

  beforeEach(() => {
    canCreateUsers = true;
  });

  it('offers every role to an ADMIN', () => {
    setup();
    expect(
      internals()
        .roleOptions()
        .map(option => option.value),
    ).toEqual(['ADMIN', 'GESTOR', 'PROFESSOR']);
    expect(internals().role()).toBe('ADMIN');
  });

  it('offers only GESTOR and PROFESSOR to a GESTOR', () => {
    canCreateUsers = false;
    setup();
    expect(
      internals()
        .roleOptions()
        .map(option => option.value),
    ).toEqual(['GESTOR', 'PROFESSOR']);
    expect(internals().role()).toBe('GESTOR');
  });

  it('ignores a role the user may not assign', () => {
    canCreateUsers = false;
    setup();
    internals().setRole('ADMIN');
    expect(internals().role()).toBe('GESTOR');
  });

  it('invites a PROFESSOR with only the email', () => {
    canCreateUsers = false;
    setup();
    internals().setRole('PROFESSOR');
    internals().form.controls['email'].setValue('ana@frc.utn.edu.ar');
    internals().submit();
    const request = http.expectOne(API.whitelist);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'ana@frc.utn.edu.ar', role: 'PROFESSOR' });
    request.flush({ id: 'entry-1' });
    http.verify();
  });

  it('keeps creating an ADMIN account directly', () => {
    setup();
    const form = internals().form as unknown as {
      controls: Record<string, { setValue(value: string): void }>;
    };
    form.controls['firstNames'].setValue('Ana');
    form.controls['lastNames'].setValue('Paz');
    form.controls['email'].setValue('ana@frc.utn.edu.ar');
    form.controls['password'].setValue('Temporal-1');
    internals().submit();
    http.expectNone(API.whitelist);
    const request = http.expectOne(API.users);
    expect(request.request.method).toBe('POST');
    request.flush({});
    http.verify();
  });

  it('invites a GESTOR with only the email, without changing the default role', () => {
    canCreateUsers = false;
    setup();
    internals().form.controls['email'].setValue('gus@frc.utn.edu.ar');
    internals().submit();
    const request = http.expectOne(API.whitelist);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'gus@frc.utn.edu.ar', role: 'GESTOR' });
    request.flush({ id: 'entry-2' });
    http.verify();
  });

  it('clears the form after a successful invitation in embedded mode', () => {
    canCreateUsers = false;
    setup();
    internals().form.controls['email'].setValue('gus@frc.utn.edu.ar');
    internals().submit();
    http.expectOne(API.whitelist).flush({ id: 'entry-3' });
    expect(internals().form.controls['email'].value).toBe('');
  });

  function fillAdminForm(): void {
    const { controls } = internals().form;
    controls['firstNames'].setValue('Ana');
    controls['lastNames'].setValue('Paz');
    controls['email'].setValue('ana@frc.utn.edu.ar');
    controls['password'].setValue('Temporal-1');
  }

  function failNextCall(method: 'createUser' | 'addEmailToWhitelist', error: unknown): void {
    vi.spyOn(TestBed.inject(AdminUsersService), method).mockReturnValue(throwError(() => error));
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  describe('form state', () => {
    it('starts a GESTOR with the name and password controls disabled', () => {
      canCreateUsers = false;
      setup();
      const { controls } = internals().form;
      expect(controls['firstNames'].disabled).toBe(true);
      expect(controls['lastNames'].disabled).toBe(true);
      expect(controls['password'].disabled).toBe(true);
      controls['email'].setValue('gus@frc.utn.edu.ar');
      expect(internals().form.invalid).toBe(false);
    });

    it('enables the controls again when switching back to ADMIN', () => {
      setup();
      internals().setRole('GESTOR');
      expect(internals().form.controls['password'].disabled).toBe(true);
      internals().setRole('ADMIN');
      expect(internals().form.controls['password'].disabled).toBe(false);
    });

    it('does not send anything when an ADMIN leaves the form empty', () => {
      setup();
      internals().submit();
      http.expectNone(API.users);
      http.expectNone(API.whitelist);
    });

    it('does not send an invitation with an invalid email', () => {
      canCreateUsers = false;
      setup();
      internals().form.controls['email'].setValue('not-an-email');
      internals().submit();
      http.expectNone(API.whitelist);
    });
  });

  describe('template', () => {
    it('shows only the email field to a GESTOR', () => {
      canCreateUsers = false;
      setup();
      expect(text()).not.toContain('Nombres');
      expect(text()).not.toContain('Contraseña inicial');
      expect(text()).toContain('Enviar invitación');
    });

    it('shows name and password fields to an ADMIN', () => {
      setup();
      expect(text()).toContain('Nombres');
      expect(text()).toContain('Contraseña inicial');
      expect(text()).toContain('Crear administrador');
    });

    it('shows the back link outside the embedded mode', () => {
      setup(false);
      expect(text()).toContain('Volver a usuarios');
    });
  });

  describe('creating an ADMIN', () => {
    it('sends the form data and emits created when embedded', () => {
      setup();
      const created = vi.fn();
      fixture.componentInstance.created.subscribe(created);
      const success = vi.spyOn(TestBed.inject(ToastService), 'success');
      fillAdminForm();
      internals().submit();
      const request = http.expectOne(API.users);
      expect(request.request.body).toEqual({
        firstNames: 'Ana',
        lastNames: 'Paz',
        email: 'ana@frc.utn.edu.ar',
        password: 'Temporal-1',
      });
      request.flush({});
      expect(created).toHaveBeenCalledTimes(1);
      expect(success).toHaveBeenCalledWith('Administrador creado', 'Ana Paz fue dado de alta.');
      expect(internals().form.controls['email'].value).toBe('');
      expect(internals().loading()).toBe(false);
    });

    it('navigates to the users list when not embedded', () => {
      setup(false);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fillAdminForm();
      internals().submit();
      http.expectOne(API.users).flush({});
      expect(navigate).toHaveBeenCalledWith('/admin/users');
    });

    it('ignores a second submit while the first is in flight', () => {
      setup();
      fillAdminForm();
      internals().submit();
      internals().submit();
      http.expectOne(API.users);
      expect(internals().loading()).toBe(true);
    });

    it.each([
      ['duplicate-email', 'Ya existe una cuenta con ese email.'],
      ['validation', 'Revisá los datos ingresados.'],
    ] as const)('shows a message for the %s error', (slug, message) => {
      setup();
      failNextCall('createUser', apiError(slug));
      fillAdminForm();
      internals().submit();
      expect(internals().errorMessage()).toBe(message);
      expect(internals().loading()).toBe(false);
    });

    it('shows the message of any other API error', () => {
      setup();
      failNextCall('createUser', apiError('access-denied'));
      fillAdminForm();
      internals().submit();
      expect(internals().errorMessage()).toBe('No tenés permisos para realizar esta acción.');
    });

    it('shows a generic message for an unknown error', () => {
      setup();
      failNextCall('createUser', new Error('boom'));
      fillAdminForm();
      internals().submit();
      expect(internals().errorMessage()).toBe('No pudimos crear el usuario. Probá de nuevo.');
    });
  });

  describe('inviting', () => {
    function inviteWithError(error: unknown): void {
      canCreateUsers = false;
      setup();
      failNextCall('addEmailToWhitelist', error);
      internals().form.controls['email'].setValue('gus@frc.utn.edu.ar');
      internals().submit();
    }

    it('emits created and shows the invitation toast', () => {
      canCreateUsers = false;
      setup();
      const created = vi.fn();
      fixture.componentInstance.created.subscribe(created);
      const success = vi.spyOn(TestBed.inject(ToastService), 'success');
      internals().form.controls['email'].setValue('gus@frc.utn.edu.ar');
      internals().submit();
      http.expectOne(API.whitelist).flush({ id: 'entry-4' });
      expect(created).toHaveBeenCalledTimes(1);
      expect(success).toHaveBeenCalledWith(
        'Invitación enviada',
        'La invitación se creó. La persona recibirá un enlace para continuar.',
      );
    });

    it('rejects an email padded with spaces', () => {
      canCreateUsers = false;
      setup();
      internals().form.controls['email'].setValue(' gus@frc.utn.edu.ar ');
      internals().submit();
      http.expectNone(API.whitelist);
    });

    it('navigates to the users list when not embedded', () => {
      canCreateUsers = false;
      setup(false);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      internals().form.controls['email'].setValue('gus@frc.utn.edu.ar');
      internals().submit();
      http.expectOne(API.whitelist).flush({ id: 'entry-5' });
      expect(navigate).toHaveBeenCalledWith('/admin/users');
    });

    it.each([
      ['duplicate-email', 'Ese correo ya está habilitado o ya tiene una cuenta.'],
      ['already-registered', 'Ese correo ya está registrado.'],
      ['email-not-whitelisted', 'El correo tiene que ser institucional.'],
      ['validation', 'Revisá el correo ingresado.'],
      ['access-denied', 'No tenés permisos para habilitar ese rol.'],
    ] as const)('maps the %s error to its message', (slug, message) => {
      inviteWithError(apiError(slug));
      expect(internals().errorMessage()).toBe(message);
      expect(internals().loading()).toBe(false);
    });

    it('names the current role when the email is registered with another one', () => {
      inviteWithError(apiError('already-registered-other-role', { currentRole: 'PROFESSOR' }));
      expect(internals().errorMessage()).toContain('Ese correo ya está registrado como');
    });

    it('shows the generic invitation message for an unknown error', () => {
      inviteWithError(new Error('boom'));
      expect(internals().errorMessage()).toBe('No pudimos crear la invitación para ese email.');
    });

    it('clears the error when the role changes', () => {
      inviteWithError(apiError('validation'));
      internals().setRole('PROFESSOR');
      expect(internals().errorMessage()).toBeNull();
    });
  });
});
