import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { ResetPasswordPageComponent } from './reset-password-page.component';

describe('ResetPasswordPageComponent', () => {
  it('matches and trims outer password spaces before reset', () => {
    const confirmPasswordReset = vi.fn(() => of(undefined));
    TestBed.configureTestingModule({
      imports: [ResetPasswordPageComponent],
      providers: [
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
});
