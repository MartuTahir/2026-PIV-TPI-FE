import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { InvitationFlowState } from '../../data-access/invitation-flow-state.service';
import { InvitationPeek } from '../../data-access/invitation.models';
import { InvitationService } from '../../data-access/invitation.service';
import { InvitationPageComponent } from './invitation-page.component';

class InvitationServiceStub {
  peekCalls = 0;
  lastToken = '';
  peekResult: Observable<InvitationPeek> = of(peekResponse('NEW', 'REGISTER'));

  peek(token: string): Observable<InvitationPeek> {
    this.peekCalls += 1;
    this.lastToken = token;
    return this.peekResult;
  }
}

function peekResponse(
  kind: InvitationPeek['kind'],
  nextStep: InvitationPeek['nextStep'],
): InvitationPeek {
  return {
    kind,
    nextStep,
    email: 'ana@frc.utn.edu.ar',
    courseName: 'Programación IV',
  };
}

function invalidInvitationError(): ApiError {
  const problem: ProblemDetails = {
    type: 'https://tpi.utn.edu.ar/errors/invalid-invitation',
    title: 'invalid-invitation',
    status: 404,
    detail: 'not found',
    instance: '',
    requestId: 'req-1',
  };
  return new ApiError(problem, 'invalid-invitation');
}

describe('InvitationPageComponent', () => {
  let service: InvitationServiceStub;

  function setup(fragment: string): {
    fixture: ComponentFixture<InvitationPageComponent>;
    host: HTMLElement;
  } {
    window.history.replaceState(null, '', `/invitation${fragment}`);
    localStorage.clear();
    sessionStorage.clear();

    service = new InvitationServiceStub();
    TestBed.configureTestingModule({
      imports: [InvitationPageComponent],
      providers: [provideRouter([]), { provide: InvitationService, useValue: service }],
    });

    const fixture = TestBed.createComponent(InvitationPageComponent);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  function buttonByText(host: HTMLElement, text: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll('button')).find(button =>
      button.textContent?.includes(text),
    );
  }

  it('reads the token from the fragment, wipes it and never persists it', () => {
    const { host } = setup('#token=abc123');

    expect(window.location.hash).toBe('');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(buttonByText(host, 'Continuar con mi invitación')).toBeDefined();
  });

  it('does not call peek until the explicit acceptance click', () => {
    const { fixture, host } = setup('#token=abc123');

    expect(service.peekCalls).toBe(0);

    buttonByText(host, 'Continuar con mi invitación')?.click();
    fixture.detectChanges();

    expect(service.peekCalls).toBe(1);
    expect(service.lastToken).toBe('abc123');
    expect(host.textContent).toContain('Programación IV');
  });

  it('shows the NEW copy and sends a new account to the registration step', () => {
    const { fixture, host } = setup('#token=abc123');
    service.peekResult = of(peekResponse('NEW', 'REGISTER'));

    buttonByText(host, 'Continuar con mi invitación')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Todavía no tenés cuenta');
    expect(buttonByText(host, 'Crear mi cuenta')).toBeDefined();
  });

  it('shows the EXISTING copy and the cohort-code step', () => {
    const { fixture, host } = setup('#token=abc123');
    service.peekResult = of(peekResponse('EXISTING', 'REDEEM'));

    buttonByText(host, 'Continuar con mi invitación')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Ya tenés una cuenta');
    expect(buttonByText(host, 'Ingresar a la cohorte')).toBeDefined();
  });

  it('shows the RESUME copy and the OTP step', () => {
    const { fixture, host } = setup('#token=abc123');
    service.peekResult = of(peekResponse('RESUME', 'OTP'));

    buttonByText(host, 'Continuar con mi invitación')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Tu registro quedó a medias');
    expect(buttonByText(host, 'Verificar mi email')).toBeDefined();
  });

  it('shows the RESUME copy and goes straight to redeem for a PENDING_COURSE account', () => {
    const { fixture, host } = setup('#token=abc123');
    service.peekResult = of(peekResponse('RESUME', 'REDEEM'));
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    buttonByText(host, 'Continuar con mi invitación')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Tu registro quedó a medias');
    expect(buttonByText(host, 'Ingresar a la cohorte')).toBeDefined();

    buttonByText(host, 'Ingresar a la cohorte')?.click();

    expect(navigateSpy).toHaveBeenCalledWith('/invitation/redeem');
  });

  it('shows an expired invitation without dead buttons', () => {
    const { fixture, host } = setup('#token=abc123');
    service.peekResult = throwError(() => invalidInvitationError());

    buttonByText(host, 'Continuar con mi invitación')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('La invitación no es válida o ya venció');
    expect(buttonByText(host, 'Continuar con mi invitación')).toBeUndefined();
    expect(buttonByText(host, 'Ir al inicio de sesión')).toBeDefined();
  });

  it('reports a missing token instead of offering a button that cannot work', () => {
    const { host } = setup('');

    expect(host.textContent).toContain('El enlace no tiene un token de invitación válido');
    expect(buttonByText(host, 'Continuar con mi invitación')).toBeUndefined();
    expect(service.peekCalls).toBe(0);
  });

  it('reuses an already classified invitation when coming back to this step', () => {
    window.history.replaceState(null, '', '/invitation');
    service = new InvitationServiceStub();
    TestBed.configureTestingModule({
      imports: [InvitationPageComponent],
      providers: [provideRouter([]), { provide: InvitationService, useValue: service }],
    });
    TestBed.inject(InvitationFlowState).setToken('abc123');
    TestBed.inject(InvitationFlowState).setPeek(peekResponse('NEW', 'REGISTER'));

    const fixture = TestBed.createComponent(InvitationPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Programación IV');
    expect(buttonByText(host, 'Crear mi cuenta')).toBeDefined();
    expect(service.peekCalls).toBe(0);
  });
});
