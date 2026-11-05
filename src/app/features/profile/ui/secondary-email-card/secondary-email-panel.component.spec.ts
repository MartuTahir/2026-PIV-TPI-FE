import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MeResponse } from '../../../../core/models/auth.model';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { AccountLinksState } from '../../data-access/account-links.state';
import { ProfileService } from '../../data-access/profile.service';
import { SecondaryEmailApi } from '../../data-access/secondary-email.api';
import { SecondaryEmailPanelComponent } from './secondary-email-panel.component';

function me(partial: Partial<MeResponse>): MeResponse {
  return partial as MeResponse;
}

function problem(slug: string): ApiError {
  const body = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: slug,
    status: 409,
    detail: '',
    instance: '',
    requestId: '',
  } as ProblemDetails;
  return new ApiError(body, slug as never);
}

describe('SecondaryEmailPanelComponent', () => {
  let fixture: ComponentFixture<SecondaryEmailPanelComponent>;
  let profile: { me: ReturnType<typeof vi.fn> };
  let api: {
    request: ReturnType<typeof vi.fn>;
    confirm: ReturnType<typeof vi.fn>;
    resend: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    profile = { me: vi.fn(() => of(me({ secondaryEmail: null, secondaryEmailVerified: false }))) };
    api = {
      request: vi.fn(() => of({ result: 'code_required' })),
      confirm: vi.fn(() => of(undefined)),
      resend: vi.fn(() => of(undefined)),
      remove: vi.fn(() => of(undefined)),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [SecondaryEmailPanelComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ProfileService, useValue: profile },
        { provide: SecondaryEmailApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    // The profile page seeds the shared state with the `/me` it already read.
    TestBed.inject(AccountLinksState).seed(
      me({ secondaryEmail: null, secondaryEmailVerified: false }),
    );
    fixture = TestBed.createComponent(SecondaryEmailPanelComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('does not read the profile on its own when it opens', () => {
    expect(profile.me).not.toHaveBeenCalled();
    expect(text()).toContain('Agregar correo');
  });

  it('keeps an unchanged address without sending mail or reloading', () => {
    api.request.mockReturnValue(of({ result: 'unchanged' }));
    fixture.componentInstance.request('ada@gmail.com');
    fixture.detectChanges();
    const view = fixture.componentInstance as unknown as { outcome: () => string | null };
    expect(view.outcome()).toBe('unchanged');
    expect(profile.me).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('does not reload the profile or show a success toast on code_required', () => {
    fixture.componentInstance.request('ada@gmail.com');
    fixture.detectChanges();
    expect(profile.me).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(text()).not.toContain('ya está verificado');
  });

  it('leaves the card pending after confirm and the toast does not say it is already verified', () => {
    profile.me.mockReturnValue(
      of(me({ secondaryEmail: 'ada@gmail.com', secondaryEmailVerified: false })),
    );
    fixture.componentInstance.request('ada@gmail.com');
    fixture.componentInstance.confirm('123456');
    fixture.detectChanges();
    expect(profile.me).toHaveBeenCalledOnce();
    expect(text()).toContain('ada@gmail.com');
    expect(text()).toContain('Pendiente');
    // The notice is a toast, so the card keeps its size at every step.
    expect(text()).not.toContain('Enviamos un enlace de verificación');
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith(
      'Revisá tu correo',
      'Enviamos un enlace de verificación a ada@gmail.com.',
    );
  });

  it('tells the card the code was confirmed, so it can close the drawer', () => {
    const view = fixture.componentInstance as unknown as { outcome: () => string | null };
    fixture.componentInstance.request('ada@gmail.com');
    expect(view.outcome()).toBe('code_required');

    fixture.componentInstance.confirm('123456');

    expect(view.outcome()).toBe('confirmed');
  });

  it('closes the drawer once the code is confirmed, instead of asking for the address again', () => {
    const host = fixture.nativeElement as HTMLElement;
    Array.from(host.querySelectorAll('button'))
      .find(item => item.textContent?.includes('Agregar correo'))
      ?.click();
    fixture.componentInstance.request('ada@gmail.com');
    fixture.detectChanges();
    expect(text()).toContain('Código');

    fixture.componentInstance.confirm('123456');
    fixture.detectChanges();

    expect(host.querySelector('generic-input')).toBeNull();
    expect(text()).not.toContain('Código');
  });

  it('does not draw an action error on the card', () => {
    api.request.mockReturnValue(throwError(() => problem('secondary-email-taken')));
    fixture.componentInstance.request('ada@gmail.com');
    fixture.detectChanges();
    expect(toast.error).toHaveBeenCalledWith(
      'Ese email de respaldo ya pertenece a otra cuenta. Usá otro.',
    );
    expect(text()).not.toContain('Ese email de respaldo ya pertenece a otra cuenta');
  });

  it('explains a backup e-mail equal to the main one', () => {
    api.request.mockReturnValue(throwError(() => problem('same-as-main-email')));
    fixture.componentInstance.request('ada@gmail.com');
    expect(toast.error).toHaveBeenCalledWith(
      'El email de respaldo tiene que ser distinto de tu email principal. Ingresá otro.',
    );
  });

  it('keeps the old institutional slug for older backends', () => {
    api.request.mockReturnValue(throwError(() => problem('institutional-email')));
    fixture.componentInstance.request('ada@gmail.com');
    expect(toast.error).toHaveBeenCalledWith(
      'El email de respaldo tiene que ser personal, no institucional. Ingresá otro.',
    );
  });
});
