import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { AssessmentSessionStatus, PairingCode } from '../../data-access/assessment-pairing.models';
import {
  AssessmentPairingError,
  AssessmentPairingService,
} from '../../data-access/assessment-pairing.service';
import { DesktopAppLauncher } from '../../data-access/desktop-app-launcher.service';
import { ViewportService } from '../../data-access/viewport.service';

import {
  AttemptLaunchPageComponent,
  SESSION_STATUS_POLL_MS,
  secondsUntil,
} from './attempt-launch-page.component';

const ATTEMPT = '3e51e1e1-c2b8-4a7b-afd0-edfe1882b4a8';

const code = (value = '7KQ2-M9XP'): PairingCode => ({
  code: value,
  expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  launchUri: `tpi-assessment://pair?code=${value}`,
});

const problem = (slug: string, status: number, retryAfter?: string): AssessmentPairingError =>
  new AssessmentPairingError(status, 'backend', {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: undefined,
    detail: 'backend',
    retryAfter,
  });

describe('AttemptLaunchPageComponent (G05-HU-57)', () => {
  let fixture: ComponentFixture<AttemptLaunchPageComponent>;
  let requestCode: ReturnType<typeof vi.fn<(id: string) => Observable<PairingCode>>>;
  let sessionStatus: ReturnType<typeof vi.fn<(id: string) => Observable<AssessmentSessionStatus>>>;
  let launch: ReturnType<typeof vi.fn<(uri: string) => boolean>>;
  const isDesktop = signal(true);

  beforeEach(() => {
    vi.useFakeTimers();
    isDesktop.set(true);
    requestCode = vi.fn((_id: string) => of(code()));
    sessionStatus = vi.fn((_id: string) => of<AssessmentSessionStatus>({ session: 'NONE' }));
    launch = vi.fn((_uri: string) => true);
    TestBed.configureTestingModule({
      imports: [AttemptLaunchPageComponent],
      providers: [
        { provide: AssessmentPairingService, useValue: { requestCode, sessionStatus } },
        { provide: DesktopAppLauncher, useValue: { launch } },
        { provide: ViewportService, useValue: { isDesktop } },
      ],
    });
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  function render(intentoId: string | undefined = ATTEMPT): void {
    fixture = TestBed.createComponent(AttemptLaunchPageComponent);
    fixture.componentRef.setInput('intentoId', intentoId);
    fixture.detectChanges();
  }

  function click(testId: string): void {
    const button = elementOf(fixture).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    expect(button).not.toBeNull();
    button?.click();
    fixture.detectChanges();
  }

  it('SWF-003: requests a code and opens the app with its link', () => {
    render();
    click('open-in-app');

    expect(requestCode).toHaveBeenCalledWith(ATTEMPT);
    expect(launch).toHaveBeenCalledWith('tpi-assessment://pair?code=7KQ2-M9XP');
    expect(textOf(fixture)).toContain('7KQ2-M9XP');
    expect(textOf(fixture)).toContain('¿No se abrió la app?');
  });

  it('SWF-004: a new code replaces the shown one without opening the app again', () => {
    render();
    click('open-in-app');
    requestCode.mockReturnValue(of(code('ABCD-EFGH')));

    click('new-code');

    expect(launch).toHaveBeenCalledTimes(1);
    expect(textOf(fixture)).toContain('ABCD-EFGH');
    expect(textOf(fixture)).not.toContain('7KQ2-M9XP');
  });

  it('SWF-004: an ineligible project explains why and offers no launch', () => {
    requestCode.mockReturnValue(throwError(() => problem('environment-not-eligible', 409)));
    render();
    click('open-in-app');

    expect(textOf(fixture)).toContain('regenerarlo');
    expect(launch).not.toHaveBeenCalled();
    const button = elementOf(fixture).querySelector('[data-testid="open-in-app"] button');
    expect((button as HTMLButtonElement | null)?.disabled).toBe(true);
  });

  it('waits the time a rate limit asked for before allowing another code', () => {
    requestCode.mockReturnValueOnce(throwError(() => problem('rate-limited', 429, '30')));
    render();
    click('open-in-app');
    expect(textOf(fixture)).toContain('30 segundos');

    click('open-in-app');
    expect(requestCode).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();
    click('open-in-app');
    expect(requestCode).toHaveBeenCalledTimes(2);
  });

  it('SWF-005: shows the session status and reads it again while the page is open', () => {
    sessionStatus.mockReturnValue(
      of({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        deadline: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    );
    render();

    expect(textOf(fixture)).toContain('sin conexión');
    expect(textOf(fixture)).toContain('Plazo');
    vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
    expect(sessionStatus).toHaveBeenCalledTimes(2);
  });

  it('SWF-005: a closed attempt disables the launch', () => {
    sessionStatus.mockReturnValue(of({ session: 'ENDED', closedAt: 'x', closeReason: 'SUBMIT' }));
    render();
    click('open-in-app');

    expect(textOf(fixture)).toContain('entregado desde la app');
    expect(requestCode).not.toHaveBeenCalled();
  });

  it('SWF-007 and SWF-008: shows the requirements and what is recorded before launching', () => {
    render();
    expect(textOf(fixture)).toContain('Docker');
    expect(textOf(fixture)).toContain('cinco años');
  });

  it('shows the desktop-only notice on a phone and reads nothing', () => {
    isDesktop.set(false);
    render();
    expect(textOf(fixture)).toContain('Requiere una computadora');
    expect(sessionStatus).not.toHaveBeenCalled();
  });

  it('refuses a malformed attempt id without calling the backend', () => {
    render('../admin');
    expect(textOf(fixture)).toContain('No se pudo abrir el intento');
    expect(sessionStatus).not.toHaveBeenCalled();
  });
});

describe('secondsUntil', () => {
  it('counts whole seconds and never goes negative', () => {
    const now = Date.parse('2026-10-07T12:00:00Z');
    expect(secondsUntil('2026-10-07T12:05:00Z', now)).toBe(300);
    expect(secondsUntil('2026-10-07T11:00:00Z', now)).toBe(0);
    expect(secondsUntil('not a date', now)).toBe(0);
  });
});
