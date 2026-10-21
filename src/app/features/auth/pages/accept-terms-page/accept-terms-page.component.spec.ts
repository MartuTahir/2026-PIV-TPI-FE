import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { TermsOfServiceDocument } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { TermsService } from '../../data-access/terms.service';
import { AcceptTermsPageComponent } from './accept-terms-page.component';

const CURRENT_TERMS: TermsOfServiceDocument = {
  versionCode: 'v3',
  effectiveFrom: '2026-01-01T00:00:00Z',
  enforcementDate: '2026-02-01T00:00:00Z',
  changeSummary: 'Resumen de cambios.',
  sections: {
    STUDENT: 'Texto vigente para estudiantes.',
    PROFESSOR: 'Texto vigente para profesores.',
    GESTOR: 'Texto vigente para gestores.',
    ADMIN: 'Texto vigente para administradores.',
  },
  upcoming: null,
};

function stubTermsService(): TermsService {
  const resource = {
    value: (): TermsOfServiceDocument | undefined => CURRENT_TERMS,
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
  };
  return {
    currentTermsResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
      resource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
    acceptTerms: vi.fn(() => of(undefined)),
  } as unknown as TermsService;
}

describe('AcceptTermsPageComponent', () => {
  let fixture: ComponentFixture<AcceptTermsPageComponent>;
  let terms: TermsService;
  let authServiceSpy: { logout: ReturnType<typeof vi.fn> };
  let router: Router;

  function create(): void {
    terms = stubTermsService();
    authServiceSpy = { logout: vi.fn(() => of(undefined)) };
    TestBed.configureTestingModule({
      imports: [AcceptTermsPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: TermsService, useValue: terms },
        { provide: AuthService, useValue: authServiceSpy },
        {
          provide: TokenStoreService,
          useValue: { roles: (): string[] => ['STUDENT'], patchClaims: vi.fn() },
        },
      ],
    });
    fixture = TestBed.createComponent(AcceptTermsPageComponent);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  function findButton(text: string): HTMLButtonElement | undefined {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
      button => button.textContent?.trim() === text,
    );
  }

  it('shows the role section with no checkbox, just Accept/No acepto', () => {
    create();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Texto vigente para estudiantes.');
    expect(host.querySelector('generic-checkbox')).toBeFalsy();
  });

  it('accepts the resolved version and goes to the dashboard', () => {
    create();
    findButton('Aceptar')?.click();
    fixture.detectChanges();

    expect(terms.acceptTerms).toHaveBeenCalledWith('v3');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('shows an error and stays put when accepting fails', () => {
    create();
    (terms.acceptTerms as ReturnType<typeof vi.fn>).mockReturnValue(
      throwError(() => new Error('down')),
    );
    findButton('Aceptar')?.click();
    fixture.detectChanges();

    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No pudimos registrar tu aceptación',
    );
  });

  function confirmReject(): void {
    findButton('No acepto')?.click();
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('[role="alertdialog"]');
    Array.from(dialog?.querySelectorAll('button') ?? [])
      .find(button => button.textContent?.trim() === 'Rechazar y cerrar sesión')
      ?.click();
    fixture.detectChanges();
  }

  it('asks before rejecting and keeps the session when cancelled', () => {
    create();
    findButton('No acepto')?.click();
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(authServiceSpy.logout).not.toHaveBeenCalled();

    Array.from(dialog?.querySelectorAll('button') ?? [])
      .find(button => button.textContent?.trim() === 'Cancelar')
      ?.click();
    fixture.detectChanges();

    expect(authServiceSpy.logout).not.toHaveBeenCalled();
  });

  it('rejecting logs out and goes to /login (DEC-T03)', () => {
    create();
    confirmReject();

    expect(authServiceSpy.logout).toHaveBeenCalledTimes(1);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('goes to /login even when logout fails', () => {
    create();
    authServiceSpy.logout.mockReturnValue(throwError(() => new Error('down')));
    confirmReject();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });
});
