import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ResetPasswordPageComponent } from './reset-password-page.component';

describe('ResetPasswordPageComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('matches and trims outer password spaces before reset', () => {
    const confirmPasswordReset = vi.fn(() => of(undefined));
    TestBed.configureTestingModule({
      imports: [ResetPasswordPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: AuthService, useValue: { confirmPasswordReset } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'reset-token' }) } },
        },
      ],
    });
    const fixture = TestBed.createComponent(ResetPasswordPageComponent);
    const component = fixture.componentInstance as unknown as {
      form: {
        controls: {
          newPassword: { setValue(value: string): void };
          confirmPassword: { setValue(value: string): void };
        };
        hasError(error: string): boolean;
      };
      submit(): void;
    };
    component.form.controls.newPassword.setValue('  Secret12345!  ');
    component.form.controls.confirmPassword.setValue('Secret12345!');
    expect(component.form.hasError('mismatch')).toBe(false);
    component.submit();
    expect(confirmPasswordReset).toHaveBeenCalledWith({
      token: 'reset-token',
      newPassword: 'Secret12345!',
    });
  });

  it('returns to the login route for the current organization', () => {
    TestBed.configureTestingModule({
      imports: [ResetPasswordPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: AuthService, useValue: { confirmPasswordReset: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'reset-token' }) } },
        },
      ],
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/o/tup/reset?token=reset-token');
    const fixture = TestBed.createComponent(ResetPasswordPageComponent);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as { goLogin(): void };

    component.goLogin();

    expect(navigate).toHaveBeenCalledWith('/o/tup/login');
    fixture.destroy();
  });

  it('warns about a predictable new password without blocking the reset', async () => {
    const confirmPasswordReset = vi.fn(() => of(undefined));
    TestBed.configureTestingModule({
      imports: [ResetPasswordPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: AuthService, useValue: { confirmPasswordReset } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'reset-token' }) } },
        },
      ],
    });
    const fixture = TestBed.createComponent(ResetPasswordPageComponent);
    const component = fixture.componentInstance as unknown as {
      updateNewPassword(value: string): void;
      form: { controls: { confirmPassword: { setValue(value: string): void } } };
      submit(): void;
    };
    component.updateNewPassword('Juan123456789');
    component.form.controls.confirmPassword.setValue('Juan123456789');
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'auth.passwordStrength.predictable.sequence',
    );
    component.submit();
    expect(confirmPasswordReset).toHaveBeenCalledWith({
      token: 'reset-token',
      newPassword: 'Juan123456789',
    });
  });
});
