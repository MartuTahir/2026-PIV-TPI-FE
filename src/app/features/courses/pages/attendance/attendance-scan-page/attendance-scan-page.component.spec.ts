import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TokenStoreService } from '../../../../../core/services/token-store.service';
import { AttendanceClaim } from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { AttendanceScanPageComponent } from './attendance-scan-page.component';

function problem(status: number, code: string): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: { status, code, message: code } });
}

describe('AttendanceScanPageComponent', () => {
  let fixture: ComponentFixture<AttendanceScanPageComponent>;
  let router: Router;

  const claimCall = vi.fn<(classId: string, token: string) => Observable<void>>();
  const currentClaim = vi.fn<() => Observable<AttendanceClaim>>();
  const confirmCall = vi.fn<() => Observable<AttendanceClaim>>();
  const logout = vi.fn<() => Observable<void>>(() => of(undefined));

  const pending: AttendanceClaim = {
    classId: 'class-1',
    classDate: '2026-10-15',
    label: 'Mañana',
    registered: false,
  };

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function button(label: string): HTMLElement {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button button'),
    ).find(element => element.textContent?.includes(label))!;
  }

  async function open(
    hash: string,
    isAuthenticated: boolean,
    organizationSlug: string | null = 'utn',
  ): Promise<void> {
    window.history.replaceState(null, '', `/attendance/scan${hash}`);
    await TestBed.configureTestingModule({
      imports: [AttendanceScanPageComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: AttendanceService,
          useValue: { claim: claimCall, currentClaim, confirm: confirmCall },
        },
        {
          provide: TokenStoreService,
          useValue: {
            isAuthenticated: signal(isAuthenticated),
            organizationSlug: signal<string | null>(organizationSlug),
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({
              id: 'u1',
              email: 'ana@utn.edu.ar',
              firstName: 'Ana',
              lastName: 'Lopez',
              role: 'STUDENT',
            }),
            logout,
          },
        },
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(AttendanceScanPageComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    claimCall.mockReset().mockReturnValue(of(undefined));
    currentClaim.mockReset().mockReturnValue(of(pending));
    confirmCall.mockReset().mockReturnValue(of({ ...pending, registered: true }));
    logout.mockClear();
  });

  afterEach(() => window.history.replaceState(null, '', '/'));

  it('claims the scanned code and removes it from the address bar', async () => {
    await open('#c=class-1&t=abc123', true);

    expect(claimCall).toHaveBeenCalledWith('class-1', 'abc123');
    expect(window.location.hash).toBe('');
    expect(window.location.href).not.toContain('abc123');
  });

  it('registers nothing when the link is opened: it waits for the confirmation', async () => {
    await open('#c=class-1&t=abc123', true);

    expect(confirmCall).not.toHaveBeenCalled();
    expect(text()).toContain('Confirmar asistencia');
    expect(text()).toContain('Ana Lopez');
    expect(text()).toContain('2026-10-15 · Mañana');
  });

  it('registers the attendance only when the student confirms', async () => {
    await open('#c=class-1&t=abc123', true);

    button('Confirmar asistencia').click();
    fixture.detectChanges();

    expect(confirmCall).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Asistencia registrada');
  });

  it('uses the session organization for a student without a scoped route', async () => {
    await open('#c=class-1&t=abc123', false);

    expect(text()).toContain('Iniciar sesión');
    button('Iniciar sesión').click();

    // The route has no organization, so the session organization supplies the scan context.
    expect(vi.mocked(router.navigateByUrl).mock.calls[0]?.[0].toString()).toBe(
      '/o/utn/login?returnUrl=%2Fo%2Futn%2Fattendance%2Fscan',
    );
    expect(currentClaim).not.toHaveBeenCalled();
  });

  it('shows the existing error state when neither route nor session supplies an organization', async () => {
    await open('#c=class-1&t=abc123', false, null);

    expect(claimCall).not.toHaveBeenCalled();
    expect(text()).toContain('No pudimos registrar tu asistencia');
    expect(text()).not.toContain('Iniciar sesión');
    expect(window.location.hash).toBe('');
  });

  it('sends a student scanning an organization QR to that organization login', async () => {
    await open('#c=class-1&t=abc123', false);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/o/utn/attendance/scan');

    button('Iniciar sesión').click();

    expect(vi.mocked(router.navigateByUrl).mock.calls[0]?.[0].toString()).toBe(
      '/o/utn/login?returnUrl=%2Fo%2Futn%2Fattendance%2Fscan',
    );
  });

  it('shows the confirmation straight away when coming back from the login', async () => {
    await open('', true);

    expect(claimCall).not.toHaveBeenCalled();
    expect(text()).toContain('Confirmar asistencia');
  });

  it('says the student is already registered', async () => {
    currentClaim.mockReturnValue(of({ ...pending, registered: true }));

    await open('', true);

    expect(text()).toContain('Asistencia registrada');
    expect(text()).not.toContain('Confirmar asistencia');
  });

  it('asks to scan again when the code expired', async () => {
    claimCall.mockReturnValue(throwError(() => problem(400, 'TOKEN_EXPIRED')));

    await open('#c=class-1&t=old', true);

    expect(text()).toContain('El código venció');
    expect(text()).toContain('Volvé a escanear el QR del proyector.');
  });

  it('asks to scan again when the ticket expired while logging in', async () => {
    currentClaim.mockReturnValue(throwError(() => problem(400, 'TICKET_INVALID')));

    await open('', true);

    expect(text()).toContain('El código venció');
  });

  it('explains when the student is not enabled in the course', async () => {
    currentClaim.mockReturnValue(throwError(() => problem(403, 'NOT_IN_ROSTER')));

    await open('', true);

    expect(text()).toContain('Tu cuenta no está habilitada en este curso.');
  });

  it('lets the student switch account', async () => {
    await open('#c=class-1&t=abc123', true);

    button('¿No sos Ana Lopez? Cerrar sesión').click();
    fixture.detectChanges();

    expect(logout).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Iniciar sesión');
  });

  it('keeps the confirmation available and shows feedback when logout fails', async () => {
    logout.mockReturnValue(throwError(() => new Error('logout failed')));
    await open('#c=class-1&t=abc123', true);

    button('¿No sos Ana Lopez? Cerrar sesión').click();
    fixture.detectChanges();

    expect(text()).toContain('No se pudo cerrar la sesión.');
    expect(text()).toContain('Podés volver a intentarlo o continuar con esta cuenta.');
    expect(text()).toContain('Confirmar asistencia');
    expect(button('¿No sos Ana Lopez? Cerrar sesión').hasAttribute('disabled')).toBe(false);
  });

  it('never shows suspicion alerts to the student', async () => {
    await open('#c=class-1&t=abc123', true);

    expect(text().toLowerCase()).not.toContain('alerta');
  });
});
