import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  ApiError,
  ErrorTypeSlug,
  ProblemDetails,
} from '../../../../core/models/problem-details.model';
import { InvitationFlowState } from '../../data-access/invitation-flow-state.service';
import { InvitationKind } from '../../data-access/invitation.models';
import { InvitationService } from '../../data-access/invitation.service';
import { InvitationRedeemPageComponent } from './invitation-redeem-page.component';

class InvitationServiceStub {
  redeemCalls: { token: string; invitationCode: string }[] = [];
  redeemResult: Observable<{ expiresIn: number }> = of({ expiresIn: 3600 });

  redeem(token: string, invitationCode: string): Observable<{ expiresIn: number }> {
    this.redeemCalls.push({ token, invitationCode });
    return this.redeemResult;
  }
}

class AuthServiceStub {
  restoreSessionCalls = 0;
  restoreSessionResult: Observable<void> = of(undefined);

  restoreSession(): Observable<void> {
    this.restoreSessionCalls += 1;
    return this.restoreSessionResult;
  }
}

function apiError(slug: ErrorTypeSlug, status: number): ApiError {
  const problem: ProblemDetails = {
    type: `https://tpi.utn.edu.ar/errors/${slug}`,
    title: slug,
    status,
    detail: slug,
    instance: '',
    requestId: 'req-1',
  };
  return new ApiError(problem, slug);
}

describe('InvitationRedeemPageComponent', () => {
  let service: InvitationServiceStub;
  let authService: AuthServiceStub;
  let authenticated: boolean;

  function setup(
    kind: InvitationKind = 'NEW',
    options: { withToken?: boolean } = {},
  ): {
    fixture: ComponentFixture<InvitationRedeemPageComponent>;
    host: HTMLElement;
    router: Router;
  } {
    service = new InvitationServiceStub();
    authService = new AuthServiceStub();
    authenticated = true;
    TestBed.configureTestingModule({
      imports: [InvitationRedeemPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AuthService, useValue: authService },
        { provide: InvitationService, useValue: service },
        { provide: TokenStoreService, useValue: { isAuthenticated: (): boolean => authenticated } },
      ],
    });

    if (options.withToken !== false) {
      const flow = TestBed.inject(InvitationFlowState);
      flow.setToken('abc123');
      flow.setPeek({
        kind,
        nextStep: 'REDEEM',
        email: 'ana@frc.utn.edu.ar',
        courseName: 'Programación IV',
      });
    }

    const fixture = TestBed.createComponent(InvitationRedeemPageComponent);
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/invitation/redeem');
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();

    return { fixture, host: fixture.nativeElement as HTMLElement, router };
  }

  function typeCode(fixture: ComponentFixture<InvitationRedeemPageComponent>, code: string): void {
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector<HTMLInputElement>('input');
    if (!input) throw new Error('the cohort code input is missing');
    input.value = code;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function buttonByText(host: HTMLElement, text: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll('button')).find(button =>
      button.textContent?.includes(text),
    );
  }

  function submit(fixture: ComponentFixture<InvitationRedeemPageComponent>, code: string): void {
    typeCode(fixture, code);
    const host = fixture.nativeElement as HTMLElement;
    buttonByText(host, 'Ingresar a la cohorte')?.click();
    fixture.detectChanges();
  }

  it('starts with the submit button disabled until a code is typed', () => {
    const { host } = setup();

    expect(buttonByText(host, 'Ingresar a la cohorte')?.disabled).toBe(true);
  });

  it('redeems the trimmed code, restores the session and lands on onboarding', () => {
    const { fixture, host, router } = setup('NEW');

    submit(fixture, '  PIV-2026 ');

    expect(service.redeemCalls).toEqual([{ token: 'abc123', invitationCode: 'PIV-2026' }]);
    expect(authService.restoreSessionCalls).toBe(1);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/onboarding');
    expect(host.textContent).not.toContain('Ingresando');
  });

  it('keeps the flow and offers a retry when the session cannot be restored', () => {
    const { fixture, host, router } = setup('NEW');
    // restoreSession() completes without a session when /me and the refresh fail
    authenticated = false;

    submit(fixture, 'PIV-2026');

    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(host.textContent).toContain('no pudimos iniciar tu sesión');

    authenticated = true;
    buttonByText(host, 'Reintentar el ingreso')?.click();
    fixture.detectChanges();

    expect(authService.restoreSessionCalls).toBe(2);
    expect(service.redeemCalls).toHaveLength(1);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/onboarding');
  });

  it('sends an existing account straight to the dashboard', () => {
    const { fixture, router } = setup('EXISTING');

    submit(fixture, 'PIV-2026');

    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('keeps the form usable when the course service is unavailable', () => {
    const { fixture, host } = setup('NEW');
    service.redeemResult = throwError(() => apiError('course-unavailable', 503));

    submit(fixture, 'PIV-2026');

    expect(host.textContent).toContain('El servicio de cursos no está disponible');
    expect(buttonByText(host, 'Ingresar a la cohorte')?.disabled).toBe(false);
    expect(authService.restoreSessionCalls).toBe(0);
  });

  it('explains a wrong code and allows trying again', () => {
    const { fixture, host } = setup('NEW');
    service.redeemResult = throwError(() => apiError('invalid-code', 400));

    submit(fixture, 'MAL');

    expect(host.textContent).toContain('El código es incorrecto o venció');
    expect(buttonByText(host, 'Ingresar a la cohorte')).toBeDefined();
  });

  it('closes the form when the invitation was locked', () => {
    const { fixture, host } = setup('NEW');
    service.redeemResult = throwError(() => apiError('invitation-locked', 409));

    submit(fixture, 'PIV-2026');

    expect(host.textContent).toContain('Se agotaron los intentos');
    expect(buttonByText(host, 'Ingresar a la cohorte')).toBeUndefined();
    expect(buttonByText(host, 'Ir al inicio de sesión')).toBeDefined();
  });

  it('closes the form when the invitation is no longer valid', () => {
    const { fixture, host } = setup('NEW');
    service.redeemResult = throwError(() => apiError('invalid-invitation', 404));

    submit(fixture, 'PIV-2026');

    expect(host.textContent).toContain('La invitación no es válida o ya venció');
    expect(buttonByText(host, 'Ingresar a la cohorte')).toBeUndefined();
  });

  it('sends a visitor without the token back to the link', () => {
    const { router } = setup('NEW', { withToken: false });

    expect(router.navigateByUrl).toHaveBeenCalledWith('/invitation');
  });
});
