import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ChangePasswordFormComponent } from './change-password-form.component';

describe('ChangePasswordFormComponent', () => {
  let fixture: ComponentFixture<ChangePasswordFormComponent>;
  const auth = {
    changePassword: vi.fn(() => of(undefined)),
    clearLocalSession: vi.fn(),
    currentUser: (): { firstName: string; lastName: string; email: string } => ({
      firstName: 'Tomas',
      lastName: 'Garcia',
      email: 'tgarcia@gmail.com',
    }),
  };
  const router = { navigate: vi.fn(() => Promise.resolve(true)) };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  function type(index: number, value: string): void {
    const input = root().querySelectorAll<HTMLInputElement>('input')[index];
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(): void {
    root().querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [ChangePasswordFormComponent],
      providers: [
        provideFakeI18n({
          'auth.changePassword.passwordMismatch': 'Las contraseñas no coinciden.',
        }),
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
      ],
    });
    fixture = TestBed.createComponent(ChangePasswordFormComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('does not send a new password that does not match its confirmation', () => {
    type(0, 'Actual1234567');
    type(1, 'NuevaClave1234');
    type(2, 'OtraClave12345');
    submit();

    expect(auth.changePassword).not.toHaveBeenCalled();
    expect(root().textContent).toContain('Las contraseñas no coinciden.');
  });

  it('keeps the current password exact and trims matching new passwords before sending', () => {
    type(0, '  Actual1234567  ');
    type(1, '  NuevaClave1234  ');
    type(2, '  NuevaClave1234  ');
    submit();

    expect(auth.changePassword).toHaveBeenCalledWith({
      currentPassword: '  Actual1234567  ',
      newPassword: 'NuevaClave1234',
    });
  });

  it('warns about a predictable new password but still sends it', () => {
    type(0, 'Actual1234567');
    type(1, 'Juan123456789');
    type(2, 'Juan123456789');

    expect(root().textContent).toContain('auth.passwordStrength.predictable.sequence');
    submit();

    expect(auth.changePassword).toHaveBeenCalledWith({
      currentPassword: 'Actual1234567',
      newPassword: 'Juan123456789',
    });
  });

  it('warns when the new password is built on the name of the signed-in user', () => {
    type(1, 'Tomas.Garcia2003');
    expect(root().textContent).toContain('auth.passwordStrength.predictable.personal');
  });

  it('rates the trimmed password, the one that is sent', () => {
    type(1, '  Juan123456789  ');
    const padded = root().querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow');
    type(1, 'Juan123456789');
    expect(root().querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe(
      padded,
    );
  });

  it('changes the password, ends the session and goes to the login', () => {
    type(0, 'Actual1234567');
    type(1, 'NuevaClave1234');
    type(2, 'NuevaClave1234');
    submit();

    expect(auth.changePassword).toHaveBeenCalledWith({
      currentPassword: 'Actual1234567',
      newPassword: 'NuevaClave1234',
    });
    expect(auth.clearLocalSession).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { reason: 'password-changed' },
    });
  });
});
