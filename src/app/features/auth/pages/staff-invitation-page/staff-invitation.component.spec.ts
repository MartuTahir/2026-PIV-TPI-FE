import { HttpResourceRef } from '@angular/common/http';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { TermsOfServiceDocument } from '../../../../core/models/auth.model';
import { ApiError } from '../../../../core/models/problem-details.model';
import { OrganizationContextService } from '../../../../core/organization/organization-context.service';
import { StaffInvitationService } from '../../data-access/staff-invitation.service';
import { TermsService } from '../../data-access/terms.service';
import { StaffInvitationComponent } from './staff-invitation.component';

const CURRENT_TERMS: TermsOfServiceDocument = {
  versionCode: '2026-1',
  effectiveFrom: '2026-01-01T00:00:00Z',
  enforcementDate: null,
  changeSummary: 'Resumen de cambios.',
  sections: {
    STUDENT: 'Texto vigente para estudiantes.',
    PROFESSOR: 'Texto vigente para profesores.',
    GESTOR: 'Texto vigente para gestores.',
    ADMIN: 'Texto vigente para administradores.',
  },
  upcoming: null,
};

function stubTermsService(
  doc: TermsOfServiceDocument | undefined = CURRENT_TERMS,
  error: unknown = undefined,
): TermsService {
  const resource = {
    value: (): TermsOfServiceDocument | undefined => doc,
    isLoading: (): boolean => false,
    error: (): unknown => error,
  };
  return {
    currentTermsResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
      resource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
  } as unknown as TermsService;
}

describe('StaffInvitationComponent', () => {
  let fixture: ComponentFixture<StaffInvitationComponent>;
  let location: { path: ReturnType<typeof vi.fn>; replaceState: ReturnType<typeof vi.fn> };
  let adoptSession: ReturnType<typeof vi.fn>;
  let api: {
    peek: ReturnType<typeof vi.fn>;
    register: ReturnType<typeof vi.fn>;
    verifyOtp: ReturnType<typeof vi.fn>;
    resendOtp: ReturnType<typeof vi.fn>;
  };

  function create(
    fragment = 'token=private-token',
    terms: TermsOfServiceDocument | undefined = CURRENT_TERMS,
    termsError: unknown = undefined,
    currentUrl = '/staff-invitation',
  ): void {
    location = { path: vi.fn(() => currentUrl), replaceState: vi.fn() };
    const organizationSlug = /^\/o\/([^/]+)/.exec(currentUrl)?.[1] ?? null;
    adoptSession = vi.fn(() => of({ expiresIn: 600 }));
    api = {
      peek: vi.fn(() =>
        of({
          role: 'GESTOR',
          nextStep: 'register',
          expiresAt: '2026-10-16T00:00:00Z',
          email: 'staff@example.edu',
        }),
      ),
      register: vi.fn(() => of({ nextStep: 'verify_email' })),
      verifyOtp: vi.fn(() => of({ nextStep: 'portal', expiresIn: 600 })),
      resendOtp: vi.fn(() => of({ accepted: true })),
    };
    TestBed.configureTestingModule({
      imports: [StaffInvitationComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: OrganizationContextService,
          useValue: { slug: (): string | null => organizationSlug },
        },
        { provide: Location, useValue: location },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { fragment, queryParamMap: convertToParamMap({}) } },
        },
        {
          provide: AuthService,
          useValue: { adoptSession },
        },
        { provide: TermsService, useValue: stubTermsService(terms, termsError) },
        { provide: StaffInvitationService, useValue: api },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(currentUrl);
    fixture = TestBed.createComponent(StaffInvitationComponent);
    fixture.detectChanges();
  }

  afterEach(() => fixture?.destroy());

  function continueFromLink(): void {
    const component = fixture.componentInstance as unknown as { continueFromLink(): void };
    component.continueFromLink();
    fixture.detectChanges();
  }

  function startRegistration(): {
    otpForm: { controls: { code: { setValue(value: string): void } } };
    verifyOtp(): void;
  } {
    continueFromLink();
    const component = fixture.componentInstance as unknown as {
      form: { setValue(value: unknown): void };
      submitRegistration(): void;
      otpForm: { controls: { code: { setValue(value: string): void } } };
      verifyOtp(): void;
    };
    component.form.setValue({
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: 'StrongPassword42',
      passwordConfirmation: 'StrongPassword42',
      acceptedTerms: true,
    });
    component.submitRegistration();
    fixture.detectChanges();
    return component;
  }

  it('wipes the fragment on open and peeks only after a click', () => {
    create();
    expect(location.replaceState).toHaveBeenCalledWith('/staff-invitation');
    expect(api.peek).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'no validamos el enlace al abrirlo',
    );

    continueFromLink();
    expect(api.peek).toHaveBeenCalledWith('private-token');
    expect(location.replaceState.mock.invocationCallOrder[0]).toBeLessThan(
      api.peek.mock.invocationCallOrder[0],
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Gestor');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('staff@example.edu');
  });

  it('keeps the organization route when it removes the fragment and finishes registration', () => {
    create('token=private-token', CURRENT_TERMS, undefined, '/o/tup/staff-invitation');
    expect(location.replaceState).toHaveBeenCalledWith('/o/tup/staff-invitation');

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as { goToPortal(): void };
    component.goToPortal();

    expect(navigate).toHaveBeenCalledWith('/o/tup/dashboard');
  });

  it('shows the current terms text next to the acceptance checkbox', () => {
    create();
    continueFromLink();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Resumen de cambios.');
    expect(text).toContain('Ver términos vigentes (2026-1)');
  });

  it('shows an error instead of the terms when they cannot be loaded', () => {
    create('token=private-token', undefined, new Error('down'));
    continueFromLink();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('No pudimos cargar los términos vigentes');
    expect(text).not.toContain('Resumen de cambios.');
  });

  it('submits the accepted identity fields without requesting an email', () => {
    create();
    continueFromLink();
    const component = fixture.componentInstance as unknown as {
      form: { setValue(value: unknown): void };
      submitRegistration(): void;
    };
    component.form.setValue({
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: 'StrongPassword42',
      passwordConfirmation: 'StrongPassword42',
      acceptedTerms: true,
    });
    component.submitRegistration();
    expect(api.register).toHaveBeenCalledWith({
      token: 'private-token',
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: 'StrongPassword42',
      passwordConfirmation: 'StrongPassword42',
      termsVersion: '2026-1',
    });
  });

  it('submits registration, verifies OTP, and offers a button to the portal', () => {
    create();
    continueFromLink();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as {
      form: { setValue(value: unknown): void };
      submitRegistration(): void;
      otpForm: { controls: { code: { setValue(value: string): void } } };
      verifyOtp(): void;
    };
    component.form.setValue({
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: 'StrongPassword42',
      passwordConfirmation: 'StrongPassword42',
      acceptedTerms: true,
    });
    component.submitRegistration();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Verificá tu correo');
    expect(api.register).toHaveBeenCalledWith({
      token: 'private-token',
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: 'StrongPassword42',
      passwordConfirmation: 'StrongPassword42',
      termsVersion: '2026-1',
    });

    component.otpForm.controls.code.setValue('123456');
    component.verifyOtp();
    fixture.detectChanges();
    expect(api.verifyOtp).toHaveBeenCalledWith('private-token', '123456');
    expect(adoptSession).toHaveBeenCalledWith({ expiresIn: 600 });
    expect(navigate).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ir al portal');

    const button = (fixture.nativeElement as HTMLElement).querySelector('generic-button');
    button?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('offers organization sign-in after OTP succeeds but session adoption fails', () => {
    create('token=private-token', CURRENT_TERMS, undefined, '/o/tup/staff-invitation');
    const component = startRegistration();
    adoptSession.mockReturnValue(throwError(() => new Error('session unavailable')));
    component.otpForm.controls.code.setValue('123456');

    component.verifyOtp();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(api.verifyOtp).toHaveBeenCalledWith('private-token', '123456');
    expect(host.textContent).toContain('Tu cuenta se creó. Iniciá sesión para continuar.');
    expect(host.textContent).not.toContain('El enlace de invitación no es válido o venció.');
    expect(host.querySelector<HTMLAnchorElement>('a[genericButton]')?.getAttribute('href')).toBe(
      '/o/tup/login',
    );
  });

  it('shows an invalid-link message when OTP verification reports an invalid invitation token', () => {
    create();
    const component = startRegistration();
    api.verifyOtp.mockReturnValue(
      throwError(
        () =>
          new ApiError(
            {
              type: 'https://tpi.utn.frc/errors/invalid-invitation',
              title: 'Invalid invitation',
              status: 404,
              detail: 'The invitation token is invalid or expired.',
              instance: '/staff-invitations/verify-otp',
              requestId: 'req-2',
            },
            'invalid-invitation',
          ),
      ),
    );
    component.otpForm.controls.code.setValue('123456');

    component.verifyOtp();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('El enlace de invitación no es válido o venció.');
    expect(text).not.toContain('Tu cuenta se creó. Iniciá sesión para continuar.');
  });

  it('keeps non-token OTP failures in the verification step', () => {
    create();
    const component = startRegistration();
    api.verifyOtp.mockReturnValue(throwError(() => new Error('OTP rejected')));
    component.otpForm.controls.code.setValue('123456');

    component.verifyOtp();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No pudimos continuar con la invitación. Probá de nuevo.');
    expect(text).not.toContain('El enlace de invitación no es válido o venció.');
    expect(text).toContain('Verificá tu correo');
  });

  it('resends only with the invitation token and uses a generic response', () => {
    create();
    continueFromLink();
    const component = fixture.componentInstance as unknown as {
      form: { setValue(value: unknown): void };
      submitRegistration(): void;
      resendOtp(): void;
    };
    component.form.setValue({
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: 'StrongPassword42',
      passwordConfirmation: 'StrongPassword42',
      acceptedTerms: true,
    });
    component.submitRegistration();
    component.resendOtp();
    fixture.detectChanges();
    expect(api.resendOtp).toHaveBeenCalledWith('private-token');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'recibirás un nuevo código',
    );
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('staff@example.edu');
  });

  it('does not submit when the repeated password does not match', () => {
    create();
    const component = fixture.componentInstance as unknown as {
      form: { setValue(value: unknown): void };
      submitRegistration(): void;
    };
    component.form.setValue({
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: 'StrongPassword42',
      passwordConfirmation: 'StrongPassword43',
      acceptedTerms: true,
    });
    component.submitRegistration();
    expect(api.register).not.toHaveBeenCalled();
  });

  it('uses the invalid-link message when peek reports an invalid invitation', () => {
    location = { path: vi.fn(() => '/staff-invitation'), replaceState: vi.fn() };
    api = {
      peek: vi.fn(() =>
        throwError(
          () =>
            new ApiError(
              {
                type: 'https://tpi.utn.frc/errors/invalid-invitation',
                title: 'Invalid invitation',
                status: 404,
                detail: 'The invitation token is invalid or expired.',
                instance: '/staff-invitations/peek',
                requestId: 'req-3',
              },
              'invalid-invitation',
            ),
        ),
      ),
      register: vi.fn(),
      verifyOtp: vi.fn(),
      resendOtp: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [StaffInvitationComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: OrganizationContextService, useValue: { slug: (): null => null } },
        { provide: Location, useValue: location },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { fragment: 'token=bad', queryParamMap: convertToParamMap({}) } },
        },
        { provide: AuthService, useValue: {} },
        { provide: TermsService, useValue: stubTermsService() },
        { provide: StaffInvitationService, useValue: api },
      ],
    });
    fixture = TestBed.createComponent(StaffInvitationComponent);
    fixture.detectChanges();
    expect(api.peek).not.toHaveBeenCalled();
    continueFromLink();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('no es válido o venció');
  });

  it('does not call a peek outage an invalid invitation', () => {
    location = { path: vi.fn(() => '/staff-invitation'), replaceState: vi.fn() };
    api = {
      peek: vi.fn(() => throwError(() => new Error('gateway unavailable'))),
      register: vi.fn(),
      verifyOtp: vi.fn(),
      resendOtp: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [StaffInvitationComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: OrganizationContextService, useValue: { slug: (): null => null } },
        { provide: Location, useValue: location },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { fragment: 'token=private-token', queryParamMap: convertToParamMap({}) },
          },
        },
        { provide: AuthService, useValue: {} },
        { provide: TermsService, useValue: stubTermsService() },
        { provide: StaffInvitationService, useValue: api },
      ],
    });
    fixture = TestBed.createComponent(StaffInvitationComponent);
    fixture.detectChanges();

    continueFromLink();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No pudimos continuar con la invitación. Probá de nuevo.');
    expect(text).not.toContain('El enlace de invitación no es válido o venció.');
  });

  it('does not call an unexpected peek response an invalid invitation', () => {
    create();
    api.peek.mockReturnValue(of({ nextStep: 'unexpected' }));

    continueFromLink();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No pudimos continuar con la invitación. Probá de nuevo.');
    expect(text).not.toContain('El enlace de invitación no es válido o venció.');
  });

  it('handles malformed fragment encoding without sending a request', () => {
    create('token=%E0%A4%A');
    expect(api.peek).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('no es válido o venció');
  });

  it('shows a validation error from its type, not from the detail text', () => {
    create();
    continueFromLink();
    api.register.mockReturnValue(
      throwError(
        () =>
          new ApiError(
            {
              type: 'https://tpi.utn.frc/errors/validation',
              title: 'Invalid request',
              status: 400,
              detail: 'The password confirmation does not match.',
              instance: '/staff-invitations/register',
              requestId: 'req-1',
            },
            'validation',
          ),
      ),
    );
    const component = fixture.componentInstance as unknown as {
      form: { setValue(value: unknown): void };
      submitRegistration(): void;
    };
    component.form.setValue({
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: 'StrongPassword42',
      passwordConfirmation: 'StrongPassword42',
      acceptedTerms: true,
    });
    component.submitRegistration();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Revisá los datos ingresados.');
    expect(text).not.toContain('Las contraseñas no coinciden.');
  });

  it('shows Spanish inline validation messages after an incomplete submit', () => {
    create();
    continueFromLink();
    const component = fixture.componentInstance as unknown as { submitRegistration(): void };
    component.submitRegistration();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Ingresá tu nombre.');
    expect(text).toContain('Ingresá tu apellido.');
    expect(text).toContain('Repetí la contraseña.');
  });
  it('matches and trims outer password spaces before staff registration', () => {
    create();
    continueFromLink();
    const component = fixture.componentInstance as unknown as {
      form: { setValue(value: unknown): void; hasError(error: string): boolean };
      submitRegistration(): void;
    };
    component.form.setValue({
      firstNames: 'Ana',
      lastNames: 'Paz',
      password: '  StrongPassword42  ',
      passwordConfirmation: 'StrongPassword42',
      acceptedTerms: true,
    });
    expect(component.form.hasError('mismatch')).toBe(false);
    component.submitRegistration();
    expect(api.register).toHaveBeenCalledWith(
      expect.objectContaining({
        password: 'StrongPassword42',
        passwordConfirmation: 'StrongPassword42',
      }),
    );
  });
});
