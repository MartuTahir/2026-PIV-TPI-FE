import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { AssessmentSessionStatus, PairingCode } from '../../data-access/assessment-pairing.models';
import {
  AssessmentPairingError,
  AssessmentPairingService,
} from '../../data-access/assessment-pairing.service';
import { ViewportService } from '../../data-access/viewport.service';

import {
  AttemptLaunchPageComponent,
  SESSION_STATUS_POLL_MS,
  secondsUntil,
} from './attempt-launch-page.component';

const ATTEMPT = '3e51e1e1-c2b8-4a7b-afd0-edfe1882b4a8';
const IMAGE = `ghcr.io/2026-p4-be/tpi-desktop@sha256:${'0123456789abcdef'.repeat(4)}`;

const code = (value = '7KQ2-M9XP', desktopImageRef: string | null = IMAGE): PairingCode => ({
  code: value,
  expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  launchUri: `tpi-assessment://pair?code=${value}`,
  ...(desktopImageRef === null ? {} : { desktopImageRef }),
});

const problem = (slug: string, status: number, retryAfter?: string): AssessmentPairingError =>
  new AssessmentPairingError(status, 'backend', {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: undefined,
    detail: 'backend',
    retryAfter,
  });

/**
 * Stand-in for the status `httpResource`: `answer` is what the backend answered (undefined while
 * it failed), `attemptId` the attempt the page asked for, and `reload` counts the polls.
 */
class FakeStatusResource {
  readonly answer = signal<AssessmentSessionStatus | undefined>({ session: 'NONE' });
  attemptId: () => string | undefined = () => undefined;
  readonly reload = vi.fn(() => true);
  readonly hasValue = (): boolean => this.attemptId() !== undefined && this.answer() !== undefined;
  readonly value = (): AssessmentSessionStatus | undefined =>
    this.attemptId() === undefined ? undefined : this.answer();
}

describe('AttemptLaunchPageComponent (G05-HU-57, container mode)', () => {
  let fixture: ComponentFixture<AttemptLaunchPageComponent>;
  let requestCode: ReturnType<typeof vi.fn<(id: string) => Observable<PairingCode>>>;
  let statusResource: FakeStatusResource;
  const isDesktop = signal(true);

  beforeEach(() => {
    vi.useFakeTimers();
    isDesktop.set(true);
    requestCode = vi.fn((_id: string) => of(code()));
    statusResource = new FakeStatusResource();
    const sessionStatusResource = (
      attemptId: () => string | undefined,
    ): HttpResourceRef<AssessmentSessionStatus | undefined> => {
      statusResource.attemptId = attemptId;
      return statusResource as unknown as HttpResourceRef<AssessmentSessionStatus | undefined>;
    };
    TestBed.configureTestingModule({
      imports: [AttemptLaunchPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: AssessmentPairingService, useValue: { requestCode, sessionStatusResource } },
        { provide: ViewportService, useValue: { isDesktop } },
      ],
    });
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  function render(attemptId: string | undefined = ATTEMPT): void {
    fixture = TestBed.createComponent(AttemptLaunchPageComponent);
    fixture.componentRef.setInput('attemptId', attemptId);
    fixture.detectChanges();
  }

  function click(testId: string): void {
    const button = elementOf(fixture).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    expect(button).not.toBeNull();
    button?.click();
    fixture.detectChanges();
  }

  function selectShell(index: number): void {
    const radios = elementOf(fixture).querySelectorAll<HTMLInputElement>('input[name="shell"]');
    radios[index]?.click();
    fixture.detectChanges();
  }

  it('SWF-003: requests a code and shows the docker pull and the docker run with that code', () => {
    render();
    click('request-command');

    expect(requestCode).toHaveBeenCalledWith(ATTEMPT);
    const text = textOf(fixture);
    expect(text).toContain(`docker pull '${IMAGE}'`);
    expect(text).toContain('docker run --rm --name tpi-desktop');
    expect(text).toContain('-e TPI_PAIRING_CODE=7KQ2-M9XP');
  });

  it('switches the command to cmd quoting', () => {
    render();
    click('request-command');
    selectShell(1);

    expect(textOf(fixture)).toContain(`docker pull ${IMAGE}`);
    expect(textOf(fixture)).not.toContain(`'${IMAGE}'`);
  });

  it('SWF-004: another code replaces the one in the command', () => {
    render();
    click('request-command');
    requestCode.mockReturnValue(of(code('ABCD-EFGH')));

    click('request-command');

    expect(textOf(fixture)).toContain('TPI_PAIRING_CODE=ABCD-EFGH');
    expect(textOf(fixture)).not.toContain('7KQ2-M9XP');
  });

  it('without a published image shows the code alone and says why', () => {
    requestCode.mockReturnValue(of(code('7KQ2-M9XP', null)));
    render();
    click('request-command');

    expect(textOf(fixture)).toContain('La app todavía no está publicada');
    expect(textOf(fixture)).toContain('7KQ2-M9XP');
    expect(textOf(fixture)).not.toContain('docker run');
  });

  it('lists what to do when the console prints an error', () => {
    render();
    click('request-command');

    expect(textOf(fixture)).toContain('Si la terminal muestra un error');
    expect(textOf(fixture)).toContain('docker stop tpi-desktop');
    expect(textOf(fixture)).toContain('wsl --shutdown');
  });

  it('SWF-004: an ineligible project explains why and shows no command', () => {
    requestCode.mockReturnValue(throwError(() => problem('environment-not-eligible', 409)));
    render();
    click('request-command');

    expect(textOf(fixture)).toContain('regenerarlo');
    expect(textOf(fixture)).not.toContain('docker run');
    const button = elementOf(fixture).querySelector('[data-testid="request-command"] button');
    expect((button as HTMLButtonElement | null)?.disabled).toBe(true);
  });

  it('waits the time a rate limit asked for before allowing another code', () => {
    requestCode.mockReturnValueOnce(throwError(() => problem('rate-limited', 429, '30')));
    render();
    click('request-command');
    expect(textOf(fixture)).toContain('30 segundos');

    click('request-command');
    expect(requestCode).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();
    click('request-command');
    expect(requestCode).toHaveBeenCalledTimes(2);
  });

  it('SWF-005: shows the session status and reads it again while the page is open', () => {
    statusResource.answer.set({
      session: 'ACTIVE',
      connection: 'OFFLINE',
      deadline: new Date(Date.now() + 3_600_000).toISOString(),
    });
    render();

    expect(statusResource.attemptId()).toBe(ATTEMPT);
    expect(textOf(fixture)).toContain('sin conexión');
    expect(textOf(fixture)).toContain('Plazo');
    vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
    expect(statusResource.reload).toHaveBeenCalledTimes(1);
  });

  it('SWF-005: a failed read keeps the last status shown', () => {
    statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
    render();
    statusResource.answer.set(undefined);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('vinculada y conectada');
  });

  it('never puts a countdown or the last signal time inside a live region', () => {
    statusResource.answer.set({
      session: 'ACTIVE',
      connection: 'ONLINE',
      lastSignalAt: new Date(Date.now() - 5_000).toISOString(),
      deadline: new Date(Date.now() + 3_600_000).toISOString(),
    });
    render();
    click('request-command');

    expect(textOf(fixture)).toContain('vinculada y conectada');
    expect(
      elementOf(fixture).querySelector('[data-testid="deadline"] generic-countdown-timer'),
    ).not.toBeNull();
    const live = elementOf(fixture).querySelectorAll(
      '[aria-live], [role="status"], [role="alert"]',
    );
    for (const region of Array.from(live)) {
      expect(region.querySelector('generic-countdown-timer')).toBeNull();
      expect(region.textContent).not.toContain('Última señal');
      expect(region.textContent).not.toContain('Plazo');
    }
  });

  it('lets the student request a code when the backend answers the status with null fields', () => {
    statusResource.answer.set({
      session: 'NONE',
      connection: null,
      lastSignalAt: null,
      deadline: new Date(Date.now() + 3_600_000).toISOString(),
      closedAt: null,
      closeReason: null,
      acceptingPendingActivityUntil: null,
    });
    render();
    click('request-command');

    expect(requestCode).toHaveBeenCalledWith(ATTEMPT);
    expect(textOf(fixture)).toContain('docker run');
  });

  it('SWF-005: an attempt closed while a code is shown stops offering the command', () => {
    render();
    click('request-command');
    expect(textOf(fixture)).toContain('docker run');

    statusResource.answer.set({ session: 'ENDED', closedAt: 'x', closeReason: 'EXPIRED' });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('venció el plazo');
    expect(textOf(fixture)).not.toContain('docker run');
    expect(textOf(fixture)).not.toContain('7KQ2-M9XP');
  });

  it('explains why the command could not be built from an unpinned image', () => {
    requestCode.mockReturnValue(of(code('7KQ2-M9XP', 'ghcr.io/2026-p4-be/tpi-desktop:latest')));
    render();
    click('request-command');

    expect(textOf(fixture)).toContain('No se pudo armar el comando');
    expect(textOf(fixture)).toContain('fijada por digest');
    expect(textOf(fixture)).not.toContain('La app todavía no está publicada');
    expect(textOf(fixture)).not.toContain('docker run');
  });

  it('SWF-005: a closed attempt offers no command', () => {
    statusResource.answer.set({ session: 'ENDED', closedAt: 'x', closeReason: 'SUBMIT' });
    render();
    click('request-command');

    expect(textOf(fixture)).toContain('entregado desde la app');
    expect(requestCode).not.toHaveBeenCalled();
  });

  it('SWF-007 and SWF-008: shows the Windows requirements and what is recorded', () => {
    render();
    expect(textOf(fixture)).toContain('Docker Desktop');
    expect(textOf(fixture)).toContain('WSLg');
    expect(textOf(fixture)).toContain('cinco años');
  });

  it('shows the desktop-only notice on a phone and reads nothing', () => {
    isDesktop.set(false);
    render();
    expect(textOf(fixture)).toContain('Requiere una computadora');
    expect(statusResource.attemptId()).toBeUndefined();
    vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
    expect(statusResource.reload).not.toHaveBeenCalled();
  });

  it('refuses a malformed attempt id without calling the backend', () => {
    render('../admin');
    expect(textOf(fixture)).toContain('No se pudo abrir el intento');
    expect(statusResource.attemptId()).toBeUndefined();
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
