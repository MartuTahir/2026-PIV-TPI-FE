import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { LoginFlowState } from '../../../../core/services/login-flow-state.service';
import { Verify2faPageComponent } from './verify-2fa-page.component';

describe('Verify2faPageComponent', () => {
  let fixture: ComponentFixture<Verify2faPageComponent>;
  let host: HTMLElement;

  function create(withChallenge: boolean): void {
    TestBed.configureTestingModule({
      imports: [Verify2faPageComponent],
      providers: [provideRouter([]), provideSpanishI18n(), { provide: AuthService, useValue: {} }],
    });
    if (withChallenge) {
      TestBed.inject(LoginFlowState).set({
        challengeId: 'c-1',
        email: 'ana@frc.utn.edu.ar',
        maskedEmail: 'a****@frc.utn.edu.ar',
        channel: 'INSTITUTIONAL',
        alternateAvailable: false,
      });
    }
    fixture = TestBed.createComponent(Verify2faPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  const countdown = (): string =>
    host.querySelector('.countdown strong')?.textContent?.trim() ?? '';

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  it('starts the countdown at five minutes', () => {
    create(true);

    expect(countdown()).toBe('5:00');
  });

  it('marks the code field as a one-time code so the browser can offer it', () => {
    create(true);

    expect(host.querySelector('input')?.getAttribute('autocomplete')).toBe('one-time-code');
  });

  it('removes a letter from the field even when the digits stay the same', () => {
    create(true);
    const input = host.querySelector('input')!;

    input.value = '12345';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    input.value = '12345a';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(input.value).toBe('12345');
  });

  it('ticks every second and keeps the seconds zero-padded', () => {
    create(true);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(countdown()).toBe('4:59');

    vi.advanceTimersByTime(54_000);
    fixture.detectChanges();
    expect(countdown()).toBe('4:05');
  });

  it('stops at zero and reports that the code expired', () => {
    create(true);

    vi.advanceTimersByTime(5 * 60 * 1000 + 3000);
    fixture.detectChanges();

    expect(countdown()).toBe('0:00');
    expect(host.querySelector('generic-callout')).not.toBeNull();
  });

  it('goes back to the password step when there is no pending challenge', () => {
    const navigate = vi.spyOn(Router.prototype, 'navigateByUrl').mockResolvedValue(true);

    create(false);

    expect(navigate).toHaveBeenCalledWith('/login');
  });
});
