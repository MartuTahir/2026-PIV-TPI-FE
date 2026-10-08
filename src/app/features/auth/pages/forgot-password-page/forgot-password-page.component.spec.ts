import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { ProfileService } from '../../../profile/data-access/profile.service';
import { ForgotPasswordPageComponent } from './forgot-password-page.component';

describe('ForgotPasswordPageComponent backup reset', () => {
  let fixture: ComponentFixture<ForgotPasswordPageComponent>;
  let host: HTMLElement;
  let requestSecondaryPasswordReset: ReturnType<typeof vi.fn>;
  let toast: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };
  let profile: { me: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    requestSecondaryPasswordReset = vi.fn(() => of({ sent: true, maskedEmail: 'm****@gmail.com' }));
    toast = { error: vi.fn(), success: vi.fn() };
    profile = { me: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ForgotPasswordPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: AuthService,
          useValue: {
            requestPasswordReset: vi.fn(() => of(undefined)),
            requestSecondaryPasswordReset,
          },
        },
        { provide: ToastService, useValue: toast },
        { provide: ProfileService, useValue: profile },
      ],
    });
    fixture = TestBed.createComponent(ForgotPasswordPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const input = host.querySelector('input');
    input!.value = 'ana@utn.edu.ar';
    input!.dispatchEvent(new Event('input'));
    fixture.componentInstance.form.controls.email.setValue('ana@utn.edu.ar');
  });

  afterEach(() => fixture.destroy());

  it('does not call the profile and the field stays the institutional address', () => {
    expect(profile.me).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Correo institucional');
  });

  it('shows send to the backup even when it is unknown whether one exists', () => {
    expect(host.textContent).toContain('enviar al secundario');
    expect(host.textContent).toContain('Volver a iniciar sesión');
  });

  it('shows the mask on the page when sent is true', () => {
    click('enviar al secundario');
    expect(host.textContent).toContain('m****@gmail.com');
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows the support text without a toast when sent is false', () => {
    requestSecondaryPasswordReset.mockReturnValue(of({ sent: false }));
    click('enviar al secundario');
    expect(host.textContent).toContain('Comunicate con el soporte');
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows a toast when that request fails', () => {
    requestSecondaryPasswordReset.mockReturnValue(throwError(() => new Error('down')));
    click('enviar al secundario');
    expect(toast.error).toHaveBeenCalledWith('No pudimos enviar el enlace');
  });

  function click(label: string): void {
    Array.from(host.querySelectorAll('button'))
      .find(item => item.textContent?.includes(label))
      ?.click();
    fixture.detectChanges();
  }
});
