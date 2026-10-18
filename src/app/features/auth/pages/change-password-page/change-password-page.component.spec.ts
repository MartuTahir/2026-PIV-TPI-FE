import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { ChangePasswordPageComponent } from './change-password-page.component';

describe('ChangePasswordPageComponent', () => {
  it('matches and trims current and new password spaces before change', () => {
    const changePassword = vi.fn(() => of(undefined));
    TestBed.configureTestingModule({
      imports: [ChangePasswordPageComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { changePassword, clearLocalSession: vi.fn() } },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(ChangePasswordPageComponent);
    const component = fixture.componentInstance as unknown as {
      form: {
        controls: {
          currentPassword: { setValue(value: string): void };
          newPassword: { setValue(value: string): void };
          confirmPassword: { setValue(value: string): void };
        };
        hasError(error: string): boolean;
      };
      submit(): void;
    };
    component.form.controls.currentPassword.setValue('  OldSecret!  ');
    component.form.controls.newPassword.setValue('  Secret12345!  ');
    component.form.controls.confirmPassword.setValue('Secret12345!');
    expect(component.form.hasError('mismatch')).toBe(false);
    component.submit();
    expect(changePassword).toHaveBeenCalledWith({
      currentPassword: 'OldSecret!',
      newPassword: 'Secret12345!',
    });
  });
});
