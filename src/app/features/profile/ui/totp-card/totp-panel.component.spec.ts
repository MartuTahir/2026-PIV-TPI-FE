import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { TotpApi } from '../../data-access/totp.api';
import { TotpPanelComponent } from './totp-panel.component';

function problem(slug: string): ApiError {
  const body = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: slug,
    status: 400,
    detail: '',
    instance: '',
    requestId: '',
  } as ProblemDetails;
  return new ApiError(body, slug as never);
}

interface PanelInternals {
  startSetup(password: string): void;
  confirm(code: string): void;
  regenerate(code: string): void;
  disable(password: string, code: string): void;
  forget(): void;
  setup(): unknown;
  recoveryCodes(): string[] | null;
  error(): string | null;
  busy(): boolean;
  status(): unknown;
}

describe('TotpPanelComponent', () => {
  let fixture: ComponentFixture<TotpPanelComponent>;
  let api: {
    status: ReturnType<typeof vi.fn>;
    setup: ReturnType<typeof vi.fn>;
    confirm: ReturnType<typeof vi.fn>;
    disable: ReturnType<typeof vi.fn>;
    regenerateRecoveryCodes: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const panel = (): PanelInternals => fixture.componentInstance as never;
  const panelStatus = (): unknown => panel().status();
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    api = {
      status: vi.fn(() => of({ enabled: false, pending: false, recoveryCodesRemaining: 0 })),
      setup: vi.fn(() => of({ secret: 'KEY', otpauthUri: 'otpauth://totp/x' })),
      confirm: vi.fn(() => of({ recoveryCodes: ['AAAAA-BBBBB'] })),
      disable: vi.fn(() => of(undefined)),
      regenerateRecoveryCodes: vi.fn(() => of({ recoveryCodes: ['CCCCC-DDDDD'] })),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [TotpPanelComponent],
      providers: [
        provideSpanishI18n(),
        { provide: TotpApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(TotpPanelComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture?.destroy());

  it('reads the status when it opens', () => {
    expect(api.status).toHaveBeenCalledOnce();
    expect(text()).toContain('Desactivada');
  });

  it('sends the password and keeps the key it gets back', () => {
    panel().startSetup('secret');

    expect(api.setup).toHaveBeenCalledExactlyOnceWith('secret');
    expect(panel().setup()).toEqual({ secret: 'KEY', otpauthUri: 'otpauth://totp/x' });
    expect(panel().busy()).toBe(false);
  });

  it('turns the key into the recovery codes when the first code is right, and reads the status again', () => {
    panel().startSetup('secret');
    api.status.mockClear();

    panel().confirm('123456');

    expect(api.confirm).toHaveBeenCalledExactlyOnceWith('123456');
    expect(panel().recoveryCodes()).toEqual(['AAAAA-BBBBB']);
    expect(panel().setup()).toBeNull();
    expect(api.status).toHaveBeenCalledOnce();
  });

  it('replaces the recovery codes with the new ones', () => {
    panel().regenerate('654321');

    expect(api.regenerateRecoveryCodes).toHaveBeenCalledExactlyOnceWith('654321');
    expect(panel().recoveryCodes()).toEqual(['CCCCC-DDDDD']);
  });

  it('turns it off, says so and reads the status again', () => {
    api.status.mockClear();

    panel().disable('secret', '123456');

    expect(api.disable).toHaveBeenCalledExactlyOnceWith('secret', '123456');
    expect(toast.success).toHaveBeenCalledWith('Desactivamos la aplicación de autenticación.');
    expect(api.status).toHaveBeenCalledOnce();
  });

  it.each([
    ['invalid-code', 'Ese código no coincide'],
    ['invalid-password', 'La contraseña no es correcta'],
    ['too-many-attempts', 'demasiados intentos'],
    ['totp-setup-conflict', 'al mismo tiempo'],
    ['something-new', 'No pudimos actualizar la verificación en dos pasos'],
  ])('shows %s inside the open panel, not as a toast', (slug, expected) => {
    api.confirm.mockReturnValue(throwError(() => problem(slug)));

    panel().confirm('123456');

    expect(panel().error()).toContain(expected);
    expect(panel().busy()).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('never writes the key or the recovery codes to the browser: no storage and no cookies', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const storageBefore = [localStorage.length, sessionStorage.length];
    const cookiesBefore = document.cookie;

    panel().startSetup('secret');
    panel().confirm('123456');

    expect(setItem).not.toHaveBeenCalled();
    expect([localStorage.length, sessionStorage.length]).toEqual(storageBefore);
    expect(document.cookie).toBe(cookiesBefore);
    const everythingKept = JSON.stringify({ ...localStorage, ...sessionStorage }) + document.cookie;
    expect(everythingKept).not.toContain('KEY');
    expect(everythingKept).not.toContain('AAAAA-BBBBB');
    setItem.mockRestore();
  });

  it('forgets the key, the codes and the error when the panel closes', () => {
    panel().startSetup('secret');
    api.confirm.mockReturnValue(throwError(() => problem('invalid-code')));
    panel().confirm('123456');

    panel().forget();

    expect(panel().setup()).toBeNull();
    expect(panel().recoveryCodes()).toBeNull();
    expect(panel().error()).toBeNull();
  });

  it('clears the last error when a new request starts', () => {
    api.setup.mockReturnValueOnce(throwError(() => problem('invalid-password')));
    panel().startSetup('wrong');
    expect(panel().error()).not.toBeNull();

    panel().startSetup('right');

    expect(panel().error()).toBeNull();
  });

  describe('when a read of the status fails', () => {
    /** Every read after the first `now` ones fails; the panel already did its first read. */
    function failStatusFrom(now: number): void {
      let calls = 0;
      api.status.mockImplementation(() =>
        ++calls > now
          ? throwError(() => problem('server-error'))
          : of({ enabled: false, pending: false, recoveryCodesRemaining: 0 }),
      );
    }

    it('says so and offers to try again, when there is nothing to show yet', () => {
      api.status.mockReturnValue(throwError(() => problem('server-error')));
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [TotpPanelComponent],
        providers: [
          provideSpanishI18n(),
          { provide: TotpApi, useValue: api },
          { provide: ToastService, useValue: toast },
        ],
      });
      fixture = TestBed.createComponent(TotpPanelComponent);
      fixture.detectChanges();

      expect(text()).toContain('No pudimos leer el estado');
      expect(text()).not.toContain('Cargando');
      expect(toast.error).not.toHaveBeenCalled();

      api.status.mockReturnValue(of({ enabled: true, pending: false, recoveryCodesRemaining: 4 }));
      const retry = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find(item => item.textContent?.includes('Reintentar'));
      retry?.click();
      fixture.detectChanges();

      expect(text()).toContain('Activada');
      expect(text()).not.toContain('No pudimos leer el estado');
    });

    it('still knows it is off after turning it off, so the confirmation can close', () => {
      failStatusFrom(0);

      panel().disable('secret', '123456');

      expect(toast.success).toHaveBeenCalled();
      expect(panelStatus()).toEqual({ enabled: false, pending: false, recoveryCodesRemaining: 0 });
    });

    it('still knows it is on, with its codes, after confirming', () => {
      failStatusFrom(0);

      panel().confirm('123456');

      expect(panel().recoveryCodes()).toEqual(['AAAAA-BBBBB']);
      expect(panelStatus()).toEqual({ enabled: true, pending: false, recoveryCodesRemaining: 1 });
    });

    it('counts the new codes after replacing them', () => {
      failStatusFrom(0);
      api.regenerateRecoveryCodes.mockReturnValue(
        of({ recoveryCodes: Array.from({ length: 10 }, (_, i) => `CODE${i}-ABCDE`) }),
      );

      panel().regenerate('654321');

      expect(panelStatus()).toEqual({ enabled: true, pending: false, recoveryCodesRemaining: 10 });
    });
  });
});
