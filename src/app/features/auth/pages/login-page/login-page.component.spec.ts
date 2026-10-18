import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { LoginFlowState } from '../../../../core/services/login-flow-state.service';
import { LoginPageComponent } from './login-page.component';

describe('LoginPageComponent', () => {
  let fixture: ComponentFixture<LoginPageComponent>;
  let host: HTMLElement;
  let navigate: MockInstance<Router['navigateByUrl']>;
  let login: ReturnType<typeof vi.fn>;

  function create(query: Record<string, string> = {}): void {
    const queryParamMap = convertToParamMap(query);
    login = vi.fn(
      (): Observable<{
        challengeId: string;
        message: string;
        maskedEmail: string;
        channel: 'INSTITUTIONAL';
        alternateAvailable: boolean;
      }> =>
        of({
          challengeId: 'c-1',
          message: 'sent',
          maskedEmail: 'a****@frc.utn.edu.ar',
          channel: 'INSTITUTIONAL',
          alternateAvailable: false,
        }),
    );
    TestBed.configureTestingModule({
      imports: [LoginPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AuthService, useValue: { login } },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(queryParamMap), snapshot: { queryParamMap } },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(LoginPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function submit(): void {
    (fixture.componentInstance as unknown as { submit(): void }).submit();
    fixture.detectChanges();
  }

  function fill(email: string, password: string): void {
    const inputs = host.querySelectorAll<HTMLInputElement>('input');
    inputs[0].value = email;
    inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = password;
    inputs[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('has no sign-up link', () => {
    create();

    expect(host.querySelector('a[href="/register"]')).toBeNull();
  });

  it('reveals and hides the password with the eye button', () => {
    create();
    const input = host.querySelectorAll<HTMLInputElement>('input')[1];
    const eye = host.querySelector<HTMLButtonElement>('button.reveal')!;

    expect(input.type).toBe('password');
    expect(eye.type).toBe('button');
    expect(eye.getAttribute('aria-label')).toBe('Mostrar contraseña');
    expect(eye.getAttribute('aria-pressed')).toBe('false');

    eye.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(eye.getAttribute('aria-label')).toBe('Ocultar contraseña');
    expect(eye.getAttribute('aria-pressed')).toBe('true');

    eye.click();
    fixture.detectChanges();
    expect(input.type).toBe('password');
    expect(eye.getAttribute('aria-label')).toBe('Mostrar contraseña');
  });

  it('shows no banner without a reason', () => {
    create();

    expect(host.textContent).not.toContain('Iniciaste sesión desde otro dispositivo');
  });

  it('explains why the session ended when the route carries a known reason', () => {
    create({ reason: 'session-superseded' });

    expect(host.textContent).toContain('Iniciaste sesión desde otro dispositivo');
  });

  it('ignores an unknown reason', () => {
    create({ reason: 'made-up' });

    expect(host.textContent).not.toContain('made-up');
    expect(host.querySelector('generic-callout')).toBeNull();
  });

  it('tells the browser which field is the username and which the current password', () => {
    create();

    const email = host.querySelector<HTMLInputElement>('input[type="email"]');
    const password = host.querySelector<HTMLInputElement>('input[type="password"]');

    expect(email?.getAttribute('autocomplete')).toBe('username');
    expect(password?.getAttribute('autocomplete')).toBe('current-password');
  });

  it('does not submit an invalid form', () => {
    create();

    submit();

    expect(login).not.toHaveBeenCalled();
  });

  it('starts the second step with the credentials challenge and the safe return url', () => {
    create({ returnUrl: '/courses' });
    fill('ana@frc.utn.edu.ar', 'secret');

    submit();

    expect(login).toHaveBeenCalledWith({ email: 'ana@frc.utn.edu.ar', password: 'secret' });
    expect(TestBed.inject(LoginFlowState).pending()).toEqual({
      challengeId: 'c-1',
      email: 'ana@frc.utn.edu.ar',
      returnUrl: '/courses',
      maskedEmail: 'a****@frc.utn.edu.ar',
      channel: 'INSTITUTIONAL',
      alternateAvailable: false,
      secondFactor: 'EMAIL',
    });
    expect(navigate).toHaveBeenCalledWith('/verify-code');
  });

  it('keeps that the code comes from an authenticator app and that no address is shown', () => {
    create();
    login.mockReturnValue(
      of({
        challengeId: 'c-2',
        message: 'app',
        maskedEmail: null,
        channel: null,
        alternateAvailable: false,
        secondFactor: 'TOTP',
      }),
    );
    fill('ana@frc.utn.edu.ar', 'secret');

    submit();

    expect(TestBed.inject(LoginFlowState).pending()).toMatchObject({
      challengeId: 'c-2',
      maskedEmail: null,
      channel: null,
      secondFactor: 'TOTP',
    });
    expect(navigate).toHaveBeenCalledWith('/verify-code');
  });

  it('does not request a second challenge while the code screen is still opening', async () => {
    let finishNavigation: (value: boolean) => void = () => undefined;
    navigate.mockReturnValue(new Promise<boolean>(resolve => (finishNavigation = resolve)));
    create();
    fill('ana@frc.utn.edu.ar', 'secret');

    submit();
    submit();
    expect(login).toHaveBeenCalledTimes(1);

    finishNavigation(true);
    await Promise.resolve();
    submit();
    expect(login).toHaveBeenCalledTimes(2);
  });

  it('drops a return url that points outside the app', () => {
    create({ returnUrl: 'https://evil.example/phish' });
    fill('ana@frc.utn.edu.ar', 'secret');

    submit();

    expect(TestBed.inject(LoginFlowState).pending()?.returnUrl ?? null).toBeNull();
  });
  it('keeps spaces inside the password', () => {
    create();
    fill('ana@frc.utn.edu.ar', '  Secret 123!  ');
    submit();
    expect(login).toHaveBeenCalledWith({ email: 'ana@frc.utn.edu.ar', password: 'Secret 123!' });
  });

  it('trims outer password spaces before starting login', () => {
    create();
    fill('ana@frc.utn.edu.ar', '  Secret123!  ');
    submit();
    expect(login).toHaveBeenCalledWith({ email: 'ana@frc.utn.edu.ar', password: 'Secret123!' });
  });
});
