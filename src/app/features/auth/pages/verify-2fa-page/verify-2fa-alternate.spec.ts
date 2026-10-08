import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';
import { LoginFlowState } from '../../../../core/services/login-flow-state.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ProfileService } from '../../../profile/data-access/profile.service';
import { Verify2faPageComponent } from './verify-2fa-page.component';

function problem(slug: string): ApiError {
  return new ApiError(
    {
      type: `https://tpi.utn.frc/errors/${slug}`,
      title: slug,
      status: 409,
      detail: '',
      instance: '',
      requestId: '',
    },
    slug as never,
  );
}

describe('Verify2faPageComponent alternate mailbox', () => {
  let fixture: ComponentFixture<Verify2faPageComponent>;
  let host: HTMLElement;
  let sendAlternateCode: ReturnType<typeof vi.fn>;
  let toast: { error: ReturnType<typeof vi.fn> };
  let profile: { me: ReturnType<typeof vi.fn> };

  function create(alternateAvailable: boolean): void {
    sendAlternateCode = vi.fn(() =>
      of({ maskedEmail: 'b****@gmail.com', channel: 'SECONDARY', alternateAvailable: true }),
    );
    toast = { error: vi.fn() };
    profile = { me: vi.fn() };
    TestBed.configureTestingModule({
      imports: [Verify2faPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AuthService, useValue: { sendAlternateCode, verify2fa: vi.fn() } },
        { provide: ToastService, useValue: toast },
        { provide: ProfileService, useValue: profile },
      ],
    });
    TestBed.inject(LoginFlowState).set({
      challengeId: 'c-1',
      email: 'ana@frc.utn.edu.ar',
      maskedEmail: 'a****@frc.utn.edu.ar',
      channel: 'INSTITUTIONAL',
      alternateAvailable,
    });
    fixture = TestBed.createComponent(Verify2faPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  const countdown = (): string =>
    host.querySelector('.countdown strong')?.textContent?.trim() ?? '';

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('does not call the profile and shows the mask from the backend', () => {
    create(false);
    expect(profile.me).not.toHaveBeenCalled();
    expect(host.textContent).toContain('a****@frc.utn.edu.ar');
  });

  it('shows both requests when alternate is available and each sends its channel', () => {
    create(true);
    const secondary = button('Enviar al secundario');
    const institutional = button('Enviar al institucional');
    expect(secondary).toBeTruthy();
    expect(institutional).toBeTruthy();
    secondary?.click();
    expect(sendAlternateCode).toHaveBeenCalledWith({ challengeId: 'c-1', channel: 'SECONDARY' });
    sendAlternateCode.mockReturnValue(
      of({
        maskedEmail: 'a****@frc.utn.edu.ar',
        channel: 'INSTITUTIONAL',
        alternateAvailable: true,
      }),
    );
    institutional?.click();
    expect(sendAlternateCode).toHaveBeenLastCalledWith({
      challengeId: 'c-1',
      channel: 'INSTITUTIONAL',
    });
  });

  it('replaces the mask and the channel and restarts the five minutes', () => {
    create(true);
    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();
    expect(countdown()).toBe('4:00');
    button('Enviar al secundario')?.click();
    fixture.detectChanges();
    expect(host.textContent).toContain('b****@gmail.com');
    expect(countdown()).toBe('5:00');
  });

  it('sends SECONDARY again when the backup is requested once more', () => {
    create(true);
    button('Enviar al secundario')?.click();
    button('Enviar al secundario')?.click();
    expect(sendAlternateCode).toHaveBeenLastCalledWith({
      challengeId: 'c-1',
      channel: 'SECONDARY',
    });
  });

  it('hides the requests when alternate is not available', () => {
    create(false);
    expect(button('Enviar al secundario')).toBeUndefined();
    expect(button('Enviar al institucional')).toBeUndefined();
  });

  it('shows a toast and keeps the mask when the backup is not verified', () => {
    create(true);
    sendAlternateCode.mockReturnValue(throwError(() => problem('secondary-not-verified')));
    button('Enviar al secundario')?.click();
    fixture.detectChanges();
    expect(toast.error).toHaveBeenCalledWith('No hay un correo secundario verificado');
    expect(host.textContent).toContain('a****@frc.utn.edu.ar');
    expect(host.textContent).not.toContain('b****@gmail.com');
  });

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll('button')).find(item =>
      item.textContent?.includes(label),
    );
  }
});
