import { HttpResourceRef } from '@angular/common/http';
import { Component, input, model, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AccentService,
  AppearanceService,
  GenericCountdownTimer,
  PaletteService,
  ThemeService,
} from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { provideFakeLanguageCatalog } from '../../data-access/language-catalog-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { AssessmentSessionStatus, PairingCode } from '../../data-access/assessment-pairing.models';
import {
  AssessmentPairingError,
  AssessmentPairingService,
} from '../../data-access/assessment-pairing.service';
import {
  AttemptDetail,
  AttemptStatus,
  ChallengeType,
  Difficulty,
  PracticalChallengeDetail,
  ProgrammingLanguage,
  ResolutionMode,
} from '../../data-access/practical-challenges.models';
import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import { ViewportService } from '../../data-access/viewport.service';
import { PracticalLaunchHandoff } from '../../data-access/practical-launch-handoff';
import { provideChallengeRetestStub } from '../../retest/data-access/challenge-retest.testing';
import { LaunchWizardComponent } from '../../ui/launch-wizard/launch-wizard.component';
import {
  AttemptLaunchPageComponent,
  SESSION_STATUS_POLL_MS,
} from './attempt-launch-page.component';
import { isDisclosureOpen } from '../../../../../testing/disclosure.testing';

const ATTEMPT = '3e51e1e1-c2b8-4a7b-afd0-edfe1882b4a8';
const IMAGE = `ghcr.io/2026-p4-be/tpi-desktop@sha256:${'0123456789abcdef'.repeat(4)}`;
const CODE_LIFETIME_MS = 5 * 60_000;

const code = (value = '7KQ2-M9XP', desktopImageRef: string | null = IMAGE): PairingCode => ({
  code: value,
  expiresAt: new Date(Date.now() + CODE_LIFETIME_MS).toISOString(),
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

const STATEMENT = [
  'Escribí un método sumaPares que reciba un arreglo de enteros y devuelva la suma de los pares.',
  '',
  'Ejemplo',
  '  entrada: [2, 3, 4, 5, 6]',
  '  salida: 12',
  ...Array.from({ length: 40 }, (_, line) => `Línea de relleno ${line}`),
].join('\n');

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(() =>
      Promise.resolve({
        svg: '<svg><title id="t">Capas</title><text>Controller</text></svg>',
      }),
    ),
  },
}));

const ARCHITECTURE_STATEMENT = [
  '# Arquitectura en capas',
  '',
  '```mermaid',
  'flowchart LR',
  '  Controller --> Service --> Repository',
  '```',
].join('\n');

const attemptDetail = (overrides: Partial<AttemptDetail> = {}): AttemptDetail => ({
  id: ATTEMPT,
  practicalChallengeId: 'challenge-1',
  challengeTitle: 'Suma de números pares',
  statement: STATEMENT,
  challengeRepositoryUrl: null,
  challengeVersionCommitSha: null,
  status: AttemptStatus.Started,
  resolutionMode: ResolutionMode.Workspace,
  creationDatetime: '2026-10-01T10:00:00Z',
  ...overrides,
});

const challengeDetail: PracticalChallengeDetail = {
  id: 'challenge-1',
  title: 'Suma de números pares',
  statement: STATEMENT,
  difficulty: Difficulty.Basic,
  type: ChallengeType.AlgorithmsWithAutomaticTests,
  language: ProgrammingLanguage.Java,
  repositoryUrl: 'https://example.test/repo',
  versionCommitSha: 'abc',
};

/** The page heading. */
const H1 = 'h1';

/** A kit countdown that never emits `expired`, like one stuck on a stale clock. */
@Component({ selector: 'generic-countdown-timer', template: '' })
class SilentCountdownTimer {
  readonly durationSeconds = input(0);
  readonly endsAt = input<string | Date | null>(null);
  readonly format = input<'clock' | 'compact'>('clock');
  readonly showPauseControl = input(true);
  readonly label = input('');
  readonly minuteUnit = input('');
  readonly expiredLabel = input('');
  readonly pauseLabel = input('');
  readonly resumeLabel = input('');
  readonly paused = model(false);
  readonly expired = output<void>();
}

/**
 * Stand-in for an `httpResource`: `answer` is what the backend answered (undefined while it
 * failed or has not answered), and `id` the identifier the page asked for. Like the real one,
 * `value()` throws while `failure` is set.
 */
class FakeResource<T> {
  readonly answer = signal<T | undefined>(undefined);
  readonly loading = signal(false);
  readonly failure = signal<unknown>(undefined);
  id: () => string | undefined = () => undefined;
  readonly reload = vi.fn(() => true);
  readonly hasValue = (): boolean =>
    this.id() !== undefined && this.answer() !== undefined && this.failure() === undefined;
  readonly value = (): T | undefined => {
    if (this.failure() !== undefined) throw new Error('Resource is in an error state');
    return this.id() === undefined ? undefined : this.answer();
  };
  readonly isLoading = (): boolean => this.loading();
  readonly error = (): unknown => this.failure();
  asRef(): HttpResourceRef<T | undefined> {
    return this as unknown as HttpResourceRef<T | undefined>;
  }
}

describe('AttemptLaunchPageComponent (G05-HU-57, container mode)', () => {
  let fixture: ComponentFixture<AttemptLaunchPageComponent>;
  let requestCode: ReturnType<typeof vi.fn<(id: string) => Observable<PairingCode>>>;
  let statusResource: FakeResource<AssessmentSessionStatus>;
  let attemptResource: FakeResource<AttemptDetail>;
  let challengeResource: FakeResource<PracticalChallengeDetail>;
  const isDesktop = signal(true);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-13T12:00:00Z'));
    // The wizard guesses the system from the browser: these tests are about the Windows flow.
    vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('Win32');
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Win32');
    isDesktop.set(true);
    requestCode = vi.fn((_id: string) => of(code()));
    statusResource = new FakeResource<AssessmentSessionStatus>();
    statusResource.answer.set({ session: 'NONE' });
    attemptResource = new FakeResource<AttemptDetail>();
    attemptResource.answer.set(attemptDetail());
    challengeResource = new FakeResource<PracticalChallengeDetail>();
    challengeResource.answer.set(challengeDetail);
    TestBed.configureTestingModule({
      imports: [AttemptLaunchPageComponent],
      providers: [
        provideFakeLanguageCatalog(),
        provideSpanishI18n(),
        provideRouter([]),
        provideChallengeRetestStub(),
        {
          provide: AssessmentPairingService,
          useValue: {
            requestCode,
            sessionStatusResource: (
              attemptId: () => string | undefined,
            ): HttpResourceRef<AssessmentSessionStatus | undefined> => {
              statusResource.id = attemptId;
              return statusResource.asRef();
            },
          },
        },
        {
          provide: PracticalChallengesService,
          useValue: {
            attemptContextResource: (
              attemptId: () => string | undefined,
            ): HttpResourceRef<AttemptDetail | undefined> => {
              attemptResource.id = attemptId;
              return attemptResource.asRef();
            },
            challengeContextResource: (
              challengeId: () => string | undefined,
            ): HttpResourceRef<PracticalChallengeDetail | undefined> => {
              challengeResource.id = challengeId;
              return challengeResource.asRef();
            },
          },
        },
        { provide: ViewportService, useValue: { isDesktop } },
      ],
    });
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /**
   * Renders the page. The wizard starts at the challenge for a new attempt, but most of these
   * tests are about the link stage, so by default it moves there as the student does with "Ya
   * tengo la app"; `firstStage` keeps it where it starts.
   */
  function render(attemptId: string | undefined = ATTEMPT, firstStage = false): void {
    fixture = TestBed.createComponent(AttemptLaunchPageComponent);
    fixture.componentRef.setInput('attemptId', attemptId);
    fixture.detectChanges();
    const skip = query('[data-testid="wizard-skip"]');
    if (!firstStage && skip) {
      skip.click();
      fixture.detectChanges();
      // The wizard moved focus to the stage heading, as it does for a student; these tests start
      // from a page nobody has touched.
      (document.activeElement as HTMLElement | null)?.blur();
    }
  }

  function query<T extends Element = HTMLElement>(selector: string): T | null {
    return elementOf(fixture).querySelector<T>(selector);
  }

  /** Opens a level of the wizard through its hexagon, as the student does (1 to 3). */
  function openStage(index: number): void {
    elementOf(fixture).querySelectorAll<HTMLButtonElement>('.ws')[index - 1]?.click();
    fixture.detectChanges();
  }

  /** Opens the help drawer. */
  function openHelp(): void {
    click('wizard-help');
  }

  function click(testId: string): void {
    const button = query(`[data-testid="${testId}"]`);
    expect(button).not.toBeNull();
    button?.click();
    fixture.detectChanges();
  }

  /** Picks a terminal in the segmented control (0 = PowerShell, 1 = cmd). */
  function selectShell(index: number): void {
    const options = elementOf(fixture).querySelectorAll<HTMLButtonElement>(
      '[data-testid="shell-picker"] button',
    );
    options[index]?.click();
    fixture.detectChanges();
  }

  /** The pairing code shown in the link stage, or null when there is none. */
  function shownCode(): HTMLElement | null {
    return query('[data-testid="pairing-code"]');
  }

  describe('launch flow', () => {
    it('includes the current web appearance and recomputes it when settings change', () => {
      render();
      click('request-command');
      TestBed.inject(ThemeService).theme.set('light');
      TestBed.inject(AppearanceService).appearance.set('arcade');
      TestBed.inject(PaletteService).palette.set('neon');
      TestBed.inject(AccentService).set('#10b981');
      fixture.detectChanges();
      const initial = fixture.componentInstance.runCommand();
      if (!initial?.ok) throw new Error('Expected a valid launch command');
      expect(initial.value).toContain('TPI_APPEARANCE=light:arcade:neon:10b981');
      TestBed.inject(ThemeService).theme.set('dark');
      fixture.detectChanges();
      const updated = fixture.componentInstance.runCommand();
      if (!updated?.ok) throw new Error('Expected an updated launch command');
      expect(updated.value).toContain('TPI_APPEARANCE=dark:arcade:neon:10b981');
    });

    it('keeps the launch command available when cosmetic settings are invalid', () => {
      render();
      click('request-command');
      // The kit's AccentService ignores a colour that is not hex, so the palette carries the bad value.
      TestBed.inject(PaletteService).palette.set('invalid' as never);
      fixture.detectChanges();
      const command = fixture.componentInstance.runCommand();
      if (!command?.ok) throw new Error('Expected the launch command without appearance');
      expect(command.value).not.toContain('TPI_APPEARANCE');
      expect(command.value).toContain('TPI_PAIRING_CODE=');
      expect(requestCode).toHaveBeenCalledTimes(1);
    });

    it('SWF-003: requests a code and shows the docker pull and the docker run with that code', () => {
      render();
      click('request-command');

      expect(requestCode).toHaveBeenCalledWith(ATTEMPT);
      const text = textOf(fixture);
      expect(text).toContain('docker run --rm --name tpi-desktop');
      expect(text).toContain('-e TPI_PAIRING_CODE=7KQ2-M9XP');
      expect(text).not.toContain('docker pull');

      openStage(2);
      expect(textOf(fixture)).toContain(`docker pull '${IMAGE}'`);
    });

    it('switching the terminal changes both commands', () => {
      render();
      click('request-command');
      expect(query('[data-testid="run-command"]')?.textContent).toContain(`'${IMAGE}'`);

      selectShell(1);

      expect(query('[data-testid="run-command"]')?.textContent).toContain(` ${IMAGE}`);
      expect(query('[data-testid="run-command"]')?.textContent).not.toContain(`'${IMAGE}'`);

      openStage(2);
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
      openHelp();
      expect(textOf(fixture)).toContain('7KQ2-M9XP');
      expect(textOf(fixture)).not.toContain('docker run');
      expect(shownCode()?.textContent).toContain('7KQ2-M9XP');
    });

    it('SWF-004: an ineligible project explains why and shows no command', () => {
      requestCode.mockReturnValue(throwError(() => problem('environment-not-eligible', 409)));
      render();
      click('request-command');

      expect(textOf(fixture)).toContain('regenerarlo');
      expect(textOf(fixture)).not.toContain('docker run');
      const button = query('[data-testid="request-command"] button');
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

    it('explains why the command could not be built from an unpinned image', () => {
      requestCode.mockReturnValue(of(code('7KQ2-M9XP', 'ghcr.io/2026-p4-be/tpi-desktop:latest')));
      render();
      click('request-command');

      expect(textOf(fixture)).toContain('No se pudo armar el comando');
      expect(textOf(fixture)).toContain('fijada por digest');
      expect(textOf(fixture)).not.toContain('La app todavía no está publicada');
      expect(textOf(fixture)).not.toContain('docker run');
    });
  });

  describe('states of the flow', () => {
    it('empty: invites to open the app and offers the one primary action', () => {
      render();

      expect(textOf(fixture)).toContain('El código y el comando aparecen acá');
      expect(query('[data-testid="request-command"]')).not.toBeNull();
      expect(query('.steps')).toBeNull();
      expect(query('[data-testid="run-command"]')).toBeNull();
    });

    it('live: shows the three steps with real progress, the countdown and the pair code', () => {
      render();
      click('request-command');

      expect(shownCode()?.textContent).toContain('7KQ2-M9XP');
      expect(query('[data-testid="pairing-code"] generic-countdown-timer')).not.toBeNull();
      expect(query('[data-testid="waiting"]')?.textContent).toContain(
        'Esperando que la app se conecte',
      );
      openHelp();
      expect(query('[data-testid="pair-code"]')?.textContent).toContain('7KQ2-M9XP');
    });

    it('expired: the countdown reaching zero swaps the commands for one action', () => {
      render();
      click('request-command');

      vi.advanceTimersByTime(CODE_LIFETIME_MS + 1_000);
      fixture.detectChanges();

      expect(shownCode()).toBeNull();
      expect(textOf(fixture)).toContain('El código venció');
      expect(query('[data-testid="run-command"]')).toBeNull();
      openHelp();
      expect(query('[data-testid="pair-code"]')?.textContent ?? '').not.toContain('7KQ2-M9XP');
      expect(query('[data-testid="waiting"]')).toBeNull();

      click('request-command');
      expect(requestCode).toHaveBeenCalledTimes(2);
      expect(shownCode()).not.toBeNull();
      expect(query('[data-testid="run-command"]')).not.toBeNull();
    });

    it('connected: confirms the app is open, hides the commands and shows the last signal', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'ONLINE',
        lastSignalAt: new Date(Date.now() - 12_000).toISOString(),
      });
      render();

      expect(textOf(fixture)).toContain('Seguí en la ventana de la app');
      expect(textOf(fixture)).toContain('La entrega se hace desde la app');
      expect(query('[data-testid="last-signal"]')?.textContent).toContain('Última señal recibida');
      expect(elementOf(fixture).querySelectorAll('[data-testid="last-signal"]')).toHaveLength(1);
      expect(query('.steps')).toBeNull();
      expect(query('[data-testid="run-command"]')).toBeNull();
    });

    it('connected: lists what comes next in the app', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      render();

      const items = Array.from(
        elementOf(fixture).querySelectorAll('[data-testid="app-linked"] li b'),
        item => item.textContent?.trim(),
      );
      expect(items).toEqual([
        'Aceptá el consentimiento',
        'Esperá la preparación',
        'Resolvé y entregá en la app',
      ]);
    });

    it('connected: asking for another code brings the commands back until the app drops', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      render();

      click('request-command');
      expect(shownCode()).not.toBeNull();
      expect(textOf(fixture)).not.toContain('Seguí en la ventana de la app');

      statusResource.answer.set({ session: 'ACTIVE', connection: 'OFFLINE' });
      fixture.detectChanges();
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      fixture.detectChanges();

      expect(textOf(fixture)).toContain('Seguí en la ventana de la app');
    });

    it('connected without a reported connection is not shown as connected', () => {
      statusResource.answer.set({ session: 'ACTIVE' });
      render();

      expect(textOf(fixture)).not.toContain('Seguí en la ventana de la app');
      expect(textOf(fixture)).toContain('El código y el comando aparecen acá');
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

    it('SWF-005: a closed attempt offers no command', () => {
      statusResource.answer.set({ session: 'ENDED', closedAt: 'x', closeReason: 'SUBMIT' });
      render();

      expect(textOf(fixture)).toContain('Intento entregado');
      expect(textOf(fixture)).toContain('Este intento está cerrado');
      expect(query('[data-testid="request-command"]')).toBeNull();
      expect(requestCode).not.toHaveBeenCalled();
    });
  });

  describe('expiry of the code', () => {
    it('the countdown of the code offers no pause, so nothing can hold it', () => {
      render();
      click('request-command');
      const timer = query('[data-testid="pairing-code"] generic-countdown-timer');

      expect(timer).not.toBeNull();
      expect(timer?.querySelector('button')).toBeNull();
      expect(timer?.querySelector('[data-paused]')).toBeNull();
      vi.advanceTimersByTime(CODE_LIFETIME_MS + 1_000);
      fixture.detectChanges();
      expect(textOf(fixture)).toContain('El código venció');
      expect(query('[data-testid="run-command"]')).toBeNull();
    });

    it('does not hide the "Pedir otro código" button next to the countdown', () => {
      render();
      click('request-command');

      const another = query('[data-testid="request-command"] button');
      expect(another).not.toBeNull();
      expect(getComputedStyle(another!).display).not.toBe('none');
    });

    it('expires the code by its date even if the kit countdown never emits', () => {
      TestBed.overrideComponent(LaunchWizardComponent, {
        remove: { imports: [GenericCountdownTimer] },
        add: { imports: [SilentCountdownTimer] },
      });
      render();
      click('request-command');
      expect(textOf(fixture)).toContain('docker run');

      vi.advanceTimersByTime(CODE_LIFETIME_MS - 1_000);
      fixture.detectChanges();
      expect(textOf(fixture)).toContain('docker run');

      vi.advanceTimersByTime(2_000);
      fixture.detectChanges();
      expect(textOf(fixture)).toContain('El código venció');
      expect(textOf(fixture)).not.toContain('docker run');
      expect(textOf(fixture)).not.toContain('7KQ2-M9XP');
      expect(shownCode()).toBeNull();
    });

    it('stops ticking once the code expired and starts again with the next code', () => {
      TestBed.overrideComponent(LaunchWizardComponent, {
        remove: { imports: [GenericCountdownTimer] },
        add: { imports: [SilentCountdownTimer] },
      });
      render();
      click('request-command');
      vi.advanceTimersByTime(CODE_LIFETIME_MS + 1_000);
      fixture.detectChanges();
      const timersWhenExpired = vi.getTimerCount();

      requestCode.mockReturnValue(of(code('ABCD-EFGH')));
      click('request-command');

      expect(vi.getTimerCount()).toBeGreaterThan(timersWhenExpired);
      expect(textOf(fixture)).toContain('TPI_PAIRING_CODE=ABCD-EFGH');
    });

    it('a code that arrives already expired shows the expired state at once', () => {
      requestCode.mockReturnValue(
        of({ ...code(), expiresAt: new Date(Date.now() - 1_000).toISOString() }),
      );
      render();
      click('request-command');

      expect(textOf(fixture)).toContain('El código venció');
      expect(query('[data-testid="run-command"]')).toBeNull();
    });
  });

  describe('attempt change', () => {
    const OTHER = '9b0c1d2e-aaaa-bbbb-cccc-0123456789ab';

    it('forgets the code, the failure and the connection dismissal of the previous attempt', () => {
      render();
      click('request-command');
      expect(textOf(fixture)).toContain('TPI_PAIRING_CODE=7KQ2-M9XP');

      fixture.componentRef.setInput('attemptId', OTHER);
      fixture.detectChanges();

      expect(textOf(fixture)).not.toContain('7KQ2-M9XP');
      expect(textOf(fixture)).not.toContain('docker run');
      expect(textOf(fixture)).toContain('El código y el comando aparecen acá');
      expect(statusResource.id()).toBe(OTHER);

      fixture.componentRef.setInput('attemptId', ATTEMPT);
      fixture.detectChanges();
      expect(textOf(fixture)).not.toContain('7KQ2-M9XP');
    });

    it('drops the failure and the wait of the previous attempt and clears its timer', () => {
      requestCode.mockReturnValueOnce(throwError(() => problem('rate-limited', 429, '30')));
      render();
      click('request-command');
      expect(textOf(fixture)).toContain('30 segundos');

      fixture.componentRef.setInput('attemptId', OTHER);
      fixture.detectChanges();

      expect(textOf(fixture)).not.toContain('30 segundos');
      click('request-command');
      expect(requestCode).toHaveBeenLastCalledWith(OTHER);
      expect(textOf(fixture)).toContain('docker run');
    });

    it('ignores the answer of a request made for the previous attempt', () => {
      const pending = new Subject<PairingCode>();
      requestCode.mockReturnValueOnce(pending);
      render();
      click('request-command');

      fixture.componentRef.setInput('attemptId', OTHER);
      fixture.detectChanges();
      pending.next(code('LATE-CODE'));
      fixture.detectChanges();

      expect(textOf(fixture)).not.toContain('LATE-CODE');
      expect(textOf(fixture)).toContain('El código y el comando aparecen acá');
    });

    it('clears the pending rate-limit timer when the page is destroyed', () => {
      requestCode.mockReturnValueOnce(throwError(() => problem('rate-limited', 429, '30')));
      render();
      click('request-command');
      const before = vi.getTimerCount();

      fixture.destroy();

      expect(vi.getTimerCount()).toBeLessThan(before);
      expect(() => vi.advanceTimersByTime(60_000)).not.toThrow();
    });
  });

  describe('focus', () => {
    const active = (): Element | null => document.activeElement;

    it('does not move focus on the first render', () => {
      render();

      expect(active()).toBe(document.body);
    });

    it('moves focus to "Empezar un intento nuevo" when the repository fails while watching', () => {
      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'PROVISIONING' });
      render();
      expect(active()).toBe(document.body);

      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'FAILED' });
      fixture.detectChanges();

      expect(query('[data-testid="workspace-start-again"]')).not.toBeNull();
      expect(active()).toBe(query('[data-testid="workspace-start-again"] button'));
      // The callout is its own live region, so the change is announced without a wrapper.
      expect(
        query('[data-testid="workspace-start-again"]')?.closest('[role="alert"]'),
      ).not.toBeNull();
    });

    it('does not move focus when the page opens already failed, nor when the repository is ready', () => {
      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'FAILED' });
      render();
      expect(active()).toBe(document.body);

      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'READY' });
      fixture.detectChanges();

      expect(active()).toBe(document.body);
    });

    it('moves focus to the heading of the card when the commands appear', () => {
      render();
      click('request-command');

      expect(active()).toBe(query('#wizard-title'));
    });

    it('moves focus to "Pedir otro código" when the code expires', () => {
      render();
      click('request-command');
      query('[data-testid="run-command"] button')!.focus();

      vi.advanceTimersByTime(CODE_LIFETIME_MS + 1_000);
      fixture.detectChanges();

      expect(textOf(fixture)).toContain('El código venció');
      expect(active()).toBe(query('[data-focus-target="expired"] button'));
    });

    it('moves focus back to the heading when a new code arrives', () => {
      render();
      click('request-command');
      vi.advanceTimersByTime(CODE_LIFETIME_MS + 1_000);
      fixture.detectChanges();
      requestCode.mockReturnValue(of(code('ABCD-EFGH')));

      click('request-command');

      expect(textOf(fixture)).toContain('TPI_PAIRING_CODE=ABCD-EFGH');
      expect(active()).toBe(query('#wizard-title'));
    });

    it('does not steal focus from something outside the flow', () => {
      render();
      click('request-command');
      const outside = document.createElement('input');
      document.body.appendChild(outside);
      outside.focus();

      vi.advanceTimersByTime(CODE_LIFETIME_MS + 1_000);
      fixture.detectChanges();

      expect(textOf(fixture)).toContain('El código venció');
      expect(active()).toBe(outside);
      outside.remove();
    });
  });

  describe('what to solve', () => {
    it('uses the challenge title as the only h1', () => {
      render(ATTEMPT, true);

      const headings = elementOf(fixture).querySelectorAll(H1);
      expect(headings).toHaveLength(1);
      expect(headings[0]?.textContent?.trim()).toBe('Suma de números pares');
    });

    it('shows a title skeleton while the attempt loads', () => {
      attemptResource.answer.set(undefined);
      attemptResource.loading.set(true);
      render(ATTEMPT, true);

      expect(query(`${H1} generic-skeleton`)).not.toBeNull();
      expect(query(H1)?.textContent).toContain('Resolver el desafío práctico');
      expect(query('[data-testid="statement-loading"]')).not.toBeNull();
    });

    it('falls back to the generic title when the attempt cannot be read, and still launches', () => {
      attemptResource.answer.set(undefined);
      attemptResource.failure.set(new Error('boom'));
      render(ATTEMPT, true);

      expect(query(H1)?.textContent?.trim()).toBe('Resolver el desafío práctico');
      expect(query(`${H1} generic-skeleton`)).toBeNull();
      expect(textOf(fixture)).toContain('No pudimos cargar la consigna');
      expect(query('[data-testid="statement"]')).toBeNull();

      openStage(3);
      click('request-command');
      expect(textOf(fixture)).toContain('docker run');
    });

    it('falls back to the generic title when the attempt has no title', () => {
      attemptResource.answer.set(attemptDetail({ challengeTitle: '  ' }));
      render(ATTEMPT, true);

      expect(query(H1)?.textContent?.trim()).toBe('Resolver el desafío práctico');
    });

    it('shows the whole statement as written, never truncated', () => {
      challengeResource.answer.set({ ...challengeDetail, type: ChallengeType.Refactoring });
      render(ATTEMPT, true);

      expect(query('[data-testid="statement"]')?.textContent).toBe(STATEMENT);
    });

    it('renders the README statement of an algorithms challenge as Markdown', () => {
      attemptResource.answer.set(
        attemptDetail({ statement: '# JavaScript template\n\nRun `npm ci` first.' }),
      );
      render(ATTEMPT, true);

      const statement = query('[data-testid="statement"]');
      expect(statement?.querySelector('h1')?.textContent).toBe('JavaScript template');
      expect(statement?.querySelector('code')?.textContent).toBe('npm ci');
    });

    it('renders the statement of an architecture challenge as Markdown with its diagram', async () => {
      attemptResource.answer.set(attemptDetail({ statement: ARCHITECTURE_STATEMENT }));
      challengeResource.answer.set({
        ...challengeDetail,
        type: ChallengeType.ArchitectureAndMicroservicesModeling,
      });
      render(ATTEMPT, true);

      const statement = query('[data-testid="statement"]');
      expect(statement?.querySelector('h1')?.textContent).toBe('Arquitectura en capas');
      await vi.waitFor(() =>
        expect(statement?.querySelector('figure.md-diagram svg')).not.toBeNull(),
      );
      expect(statement?.textContent).not.toContain('flowchart LR');
    });

    it('keeps the statement of the other challenge types as written', () => {
      attemptResource.answer.set(attemptDetail({ statement: ARCHITECTURE_STATEMENT }));
      challengeResource.answer.set({ ...challengeDetail, type: ChallengeType.Refactoring });
      render(ATTEMPT, true);

      expect(query('[data-testid="statement"]')?.textContent).toBe(ARCHITECTURE_STATEMENT);
      expect(query('[data-testid="statement"] figure')).toBeNull();
    });

    it('tells the student what a bug-fixing or refactoring attempt must meet before starting', () => {
      for (const type of [ChallengeType.BugFixing, ChallengeType.Refactoring]) {
        challengeResource.answer.set({ ...challengeDetail, type });
        render(ATTEMPT, true);

        expect(query('app-attempt-requirement-notice')).not.toBeNull();
      }
    });

    it('shows no requirement for any other challenge type', () => {
      challengeResource.answer.set({
        ...challengeDetail,
        type: ChallengeType.AlgorithmsWithAutomaticTests,
      });
      render(ATTEMPT, true);

      expect(query('app-attempt-requirement-notice')).toBeNull();
    });

    it('shows language, difficulty and modality as chips', () => {
      render(ATTEMPT, true);

      const chips = Array.from(
        elementOf(fixture).querySelectorAll('.wz-head .chips generic-badge'),
        chip => chip.textContent?.trim(),
      );
      expect(chips).toEqual(['Java', 'Dificultad: Básica', 'Código base + tests']);
    });

    it('omits the chips when the challenge cannot be read, keeping title and statement', () => {
      challengeResource.answer.set(undefined);
      challengeResource.failure.set(new Error('boom'));
      render(ATTEMPT, true);

      expect(query('.wz-head .chips')).toBeNull();
      expect(query(H1)?.textContent?.trim()).toBe('Suma de números pares');
      expect(query('[data-testid="statement"]')?.textContent).toBe(STATEMENT);
      expect(textOf(fixture)).not.toContain('No pudimos cargar la consigna');
      openStage(3);
      click('request-command');
      expect(textOf(fixture)).toContain('docker run');
    });

    it('shows no chips while the challenge is unknown but keeps the statement', () => {
      challengeResource.answer.set(undefined);
      render(ATTEMPT, true);

      expect(query('.wz-head .chips')).toBeNull();
      expect(query('[data-testid="statement"]')).not.toBeNull();
    });

    it('reads the attempt and the challenge only for a valid attempt on a computer', () => {
      render(ATTEMPT, true);

      expect(attemptResource.id()).toBe(ATTEMPT);
      expect(challengeResource.id()).toBe('challenge-1');
    });

    it('does not ask for the challenge until the attempt names it', () => {
      attemptResource.answer.set(undefined);
      attemptResource.loading.set(true);
      render(ATTEMPT, true);

      expect(attemptResource.id()).toBe(ATTEMPT);
      expect(challengeResource.id()).toBeUndefined();

      attemptResource.loading.set(false);
      attemptResource.answer.set(attemptDetail({ practicalChallengeId: 'challenge-2' }));
      fixture.detectChanges();
      expect(challengeResource.id()).toBe('challenge-2');
    });

    it('writes "1 día" in the singular in the deadline sentence', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        deadline: new Date(Date.now() + (24 + 2) * 3_600_000 + 5 * 60_000).toISOString(),
      });
      render(ATTEMPT, true);

      expect(query('[data-testid="deadline"]')?.textContent).toMatch(/^faltan 1 día 2 h$/);
      expect(query('[data-testid="deadline"]')?.textContent).not.toContain('1 días');
    });

    it('writes the deadline as a sentence with days and hours, not as a countdown', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        deadline: new Date(Date.now() + (17 * 24 + 4) * 3_600_000 + 5 * 60_000).toISOString(),
      });
      render(ATTEMPT, true);

      const deadline = query('[data-testid="deadline"]');
      expect(deadline?.textContent?.trim()).toBe('faltan 17 días 4 h');
      expect(query('[data-testid="deadline-close"]')?.textContent?.trim()).toMatch(
        /^cierra \d{2}\/\d{2}, \d{2}:\d{2}$/,
      );
      expect(deadline?.querySelector('generic-countdown-timer')).toBeNull();
    });

    it('moves the deadline sentence on with every status read', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        deadline: new Date(Date.now() + 61 * 60_000).toISOString(),
      });
      render(ATTEMPT, true);
      expect(query('[data-testid="deadline"]')?.textContent).toContain('faltan 1 h 1 min');

      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS * 6);
      fixture.detectChanges();

      expect(query('[data-testid="deadline"]')?.textContent).toContain('faltan 1 h');
      expect(query('[data-testid="deadline"]')?.textContent).not.toContain('1 h 1 min');
    });

    it('shows the deadline only once on the page', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        deadline: new Date(Date.now() + 3_600_000).toISOString(),
      });
      render(ATTEMPT, true);

      expect(elementOf(fixture).querySelectorAll('[data-testid="deadline"]')).toHaveLength(1);
      expect(textOf(fixture).match(/cierra /g)).toHaveLength(1);
    });

    it('shows no deadline for a closed attempt', () => {
      statusResource.answer.set({
        session: 'ENDED',
        closedAt: 'x',
        closeReason: 'SUBMIT',
        deadline: new Date(Date.now() + 3_600_000).toISOString(),
      });
      render(ATTEMPT, true);

      expect(query('[data-testid="deadline"]')).toBeNull();
    });
  });

  describe('status and help', () => {
    it('SWF-005: shows the session status and reads it again while the page is open', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        deadline: new Date(Date.now() + 3_600_000).toISOString(),
      });
      render();

      expect(statusResource.id()).toBe(ATTEMPT);
      expect(query('[data-testid="session-status"]')?.textContent).toContain('sin conexión');
      expect(query('[data-testid="deadline"]')?.textContent).toContain('faltan');
      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);
    });

    it('SWF-005: a failed read keeps the last status shown', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      render();
      statusResource.answer.set(undefined);
      fixture.detectChanges();

      expect(query('[data-testid="session-status"]')?.textContent).toContain('App conectada');
    });

    it('says once, on the page, that the status could not be refreshed', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      render();
      expect(query('[data-testid="status-stale"]')).toBeNull();

      statusResource.failure.set(new Error('boom'));
      fixture.detectChanges();
      expect(query('[data-testid="session-status"]')?.textContent).toContain('App conectada');
      expect(query('[data-testid="status-stale"]')?.textContent).toContain(
        'No pudimos actualizar el estado',
      );

      // The next poll is in flight: the status is still the old one.
      statusResource.failure.set(undefined);
      statusResource.loading.set(true);
      statusResource.answer.set(undefined);
      fixture.detectChanges();
      expect(query('[data-testid="status-stale"]')).not.toBeNull();

      statusResource.loading.set(false);
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      fixture.detectChanges();
      expect(query('[data-testid="status-stale"]')).toBeNull();
    });

    it('keeps the status sentence alone in the live region, away from times and countdowns', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'ONLINE',
        lastSignalAt: new Date(Date.now() - 5_000).toISOString(),
        deadline: new Date(Date.now() + 3_600_000).toISOString(),
      });
      render();
      click('request-command');

      // aria-live="off" (the kit countdown's role="timer") announces nothing, so it is not a live region.
      const polite = elementOf(fixture).querySelectorAll('[aria-live]:not([aria-live="off"])');
      expect(polite).toHaveLength(1);
      expect(polite[0]?.textContent?.trim()).toBe('App conectada');
      expect(polite[0]?.contains(query('[data-testid="session-status"]'))).toBe(true);
      const live = elementOf(fixture).querySelectorAll(
        '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]',
      );
      for (const region of Array.from(live)) {
        expect(region.querySelector('generic-countdown-timer')).toBeNull();
        expect(region.textContent).not.toContain('Última señal');
        expect(region.textContent).not.toContain('Plazo');
      }
    });

    it('shows the last signal under the status whenever the app sent one', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        lastSignalAt: new Date(Date.now() - 90_000).toISOString(),
      });
      render();

      const lastSignal = query('.launch-status [data-testid="last-signal"]');
      expect(lastSignal?.textContent?.trim()).toMatch(/^Última señal recibida: \d{2}:\d{2}:\d{2}$/);
      expect(lastSignal?.closest('[aria-live]')).toBeNull();
    });

    it('shows no last signal when the app never sent one', () => {
      render();

      expect(query('[data-testid="last-signal"]')).toBeNull();
    });

    it('shows the session status in the header of the launch panel', () => {
      render();

      const status = query('app-launch-wizard .wz-side [data-testid="session-status"]');
      expect(status?.textContent).toContain('App sin vincular');
      expect(query('.launch-status')?.textContent).toContain('Estado de la app');
    });

    it('folds the four help sections by default, each with a summary', () => {
      render();
      openHelp();

      const sections = elementOf(fixture).querySelectorAll('app-launch-help generic-disclosure');
      expect(sections).toHaveLength(4);
      for (const section of Array.from(sections)) {
        expect(isDisclosureOpen(section)).toBe(false);
      }
      expect(textOf(fixture)).toContain('Lo que necesitás para ejecutar la app.');
      expect(textOf(fixture)).toContain('Archivos, terminal, Git y conversaciones con el tutor.');
    });

    it('lists what to do when the console prints an error, with the count', () => {
      render();
      openHelp();

      expect(textOf(fixture)).toContain('Si la terminal muestra un error');
      expect(textOf(fixture)).toContain('docker stop tpi-desktop');
      expect(textOf(fixture)).toContain('wsl --shutdown');
      expect(elementOf(fixture).querySelectorAll('app-launch-help .help-list dt')).toHaveLength(8);
    });

    it('SWF-007 and SWF-008: shows the Windows requirements and what is recorded', () => {
      render();
      openHelp();
      expect(textOf(fixture)).toContain('Docker Desktop');
      expect(textOf(fixture)).toContain('WSLg');
      expect(textOf(fixture)).toContain('cinco años');
    });
  });

  describe('repository chip (workspace_status)', () => {
    const chip = (): HTMLElement | null => query('[data-testid="workspace-chip"]');

    it('shows no chip and keeps the markup when the backend does not report the field', () => {
      statusResource.answer.set({ session: 'NONE' });
      render();
      // The kit numbers each disclosure it draws, so two renders differ in those ids only.
      const markup = (): string => {
        const copy = elementOf(fixture).cloneNode(true) as HTMLElement;
        // Attributes are set at a different moment of each render: compare them in a fixed order.
        for (const node of [copy, ...Array.from(copy.querySelectorAll('*'))]) {
          const attributes = Array.from(node.attributes).sort((a, b) =>
            a.name.localeCompare(b.name),
          );
          attributes.forEach(attribute => node.removeAttribute(attribute.name));
          attributes.forEach(attribute => node.setAttribute(attribute.name, attribute.value));
        }
        return copy.innerHTML.replace(/generic-([a-z-]+)-[0-9]+/g, 'generic-$1-N');
      };
      // The level that was just reached plays a short animation that must be over to compare.
      vi.advanceTimersByTime(1_000);
      fixture.detectChanges();
      const without = markup();

      expect(chip()).toBeNull();
      fixture.destroy();
      statusResource.answer.set({ session: 'NONE', workspaceStatus: null });
      render();
      vi.advanceTimersByTime(1_000);
      fixture.detectChanges();

      expect(chip()).toBeNull();
      expect(markup()).toBe(without);
    });

    it.each([
      ['PROVISIONING', 'Repositorio: preparando'],
      ['READY', 'Repositorio: listo'],
      ['FAILED', 'Repositorio: con error'],
    ] as const)('says %s in words, inside a polite live region', (workspaceStatus, label) => {
      statusResource.answer.set({ session: 'NONE', workspaceStatus });
      render();

      expect(chip()?.textContent?.trim()).toBe(label);
      expect(chip()?.getAttribute('aria-live')).toBe('polite');
      expect(chip()?.getAttribute('data-status')).toBe(workspaceStatus);
    });

    it('offers a way to start again only when the repository failed', () => {
      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'READY' });
      render();
      expect(query('[data-testid="workspace-start-again"]')).toBeNull();

      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'FAILED' });
      fixture.detectChanges();

      expect(textOf(fixture)).toContain('No pudimos preparar tu repositorio');
      expect(textOf(fixture)).toContain('Tu intento no se consumió');
      expect(query('[data-testid="workspace-start-again"]')).not.toBeNull();
    });

    it('reads the status every 2 s while provisioning and every 10 s otherwise', () => {
      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'PROVISIONING' });
      render();

      vi.advanceTimersByTime(2_000);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(4_000);
      expect(statusResource.reload).toHaveBeenCalledTimes(3);

      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'READY' });
      fixture.detectChanges();
      statusResource.reload.mockClear();

      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS - 1);
      expect(statusResource.reload).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);
    });

    it('keeps the regular cadence when the field is absent', () => {
      statusResource.answer.set({ session: 'NONE' });
      render();

      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS - 1);
      expect(statusResource.reload).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);
    });
  });

  describe('failed repository (workspace_status FAILED)', () => {
    const failed = (): void => {
      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'FAILED' });
      render();
    };

    it('explains what happened and offers both ways out, with no launch flow', () => {
      failed();

      expect(textOf(fixture)).toContain('No pudimos preparar tu repositorio');
      expect(textOf(fixture)).toContain('Tu intento no se consumió');
      expect(query('[data-testid="workspace-start-again"]')?.textContent?.trim()).toBe(
        'Empezar un intento nuevo',
      );
      expect(query('[data-testid="workspace-recheck"] button')?.textContent?.trim()).toBe(
        'Volver a comprobar',
      );
      expect(query('app-launch-flow')).toBeNull();
      expect(query('[data-testid="request-command"]')).toBeNull();
      expect(textOf(fixture)).not.toContain('docker run');
      expect(query('[data-testid="workspace-chip"]')?.textContent?.trim()).toBe(
        'Repositorio: con error',
      );
    });

    it('sends the student to the challenge entry point to start a new attempt', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      failed();

      click('workspace-start-again');

      expect(navigate).toHaveBeenCalledWith(['/courses']);
    });

    it('prefers the unit the attempt was opened from', () => {
      TestBed.overrideProvider(ActivatedRoute, {
        useValue: {
          snapshot: { queryParamMap: convertToParamMap({ courseId: 'c-1', sectionId: 's-1' }) },
        },
      });
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      failed();

      click('workspace-start-again');

      expect(navigate).toHaveBeenCalledWith(['/roadmap/play', 'c-1', 's-1']);
    });

    it('reads the status again on demand and follows a recovery', () => {
      failed();
      expect(query('app-launch-flow')).toBeNull();

      click('workspace-recheck');

      expect(statusResource.reload).toHaveBeenCalledTimes(1);

      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'READY' });
      fixture.detectChanges();

      expect(query('app-launch-wizard')).not.toBeNull();
      openStage(3);
      expect(textOf(fixture)).toContain('El código y el comando aparecen acá');
      expect(query('[data-testid="workspace-chip"]')?.textContent?.trim()).toBe(
        'Repositorio: listo',
      );
      expect(query('[data-testid="workspace-start-again"]')).toBeNull();
    });

    it('shows the re-check as working while the read is in flight', () => {
      failed();

      statusResource.loading.set(true);
      fixture.detectChanges();

      const button = query<HTMLButtonElement>('[data-testid="workspace-recheck"] button');
      expect(button?.disabled).toBe(true);
      expect(button?.textContent?.trim()).toBe('Comprobando…');
    });

    it('takes a live code and its commands away once the repository failed', () => {
      render();
      click('request-command');
      expect(textOf(fixture)).toContain('docker run');

      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'FAILED' });
      fixture.detectChanges();

      expect(query('app-launch-flow')).toBeNull();
      expect(textOf(fixture)).not.toContain('docker run');
      expect(textOf(fixture)).not.toContain('7KQ2-M9XP');
    });
  });

  describe('status polling stops when nothing else can change', () => {
    it('stops when the attempt is closed', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'OFFLINE' });
      render();
      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);

      statusResource.answer.set({ session: 'ENDED', closedAt: 'x', closeReason: 'SUBMIT' });
      fixture.detectChanges();
      statusResource.reload.mockClear();

      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS * 5);
      expect(statusResource.reload).not.toHaveBeenCalled();
    });

    it('stops when the repository failed', () => {
      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'PROVISIONING' });
      render();
      vi.advanceTimersByTime(2_000);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);

      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'FAILED' });
      fixture.detectChanges();
      statusResource.reload.mockClear();

      vi.advanceTimersByTime(60_000);
      expect(statusResource.reload).not.toHaveBeenCalled();
    });

    it('keeps reading when only the session ended, since the app may open again', () => {
      statusResource.answer.set({ session: 'ENDED' });
      render();

      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);
    });

    it('stops when the page is destroyed', () => {
      render();
      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);

      fixture.destroy();
      statusResource.reload.mockClear();
      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS * 5);

      expect(statusResource.reload).not.toHaveBeenCalled();
    });

    it('reads again on the regular cadence once a failed repository turns ready', () => {
      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'FAILED' });
      render();
      statusResource.reload.mockClear();

      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'READY' });
      fixture.detectChanges();

      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS - 1);
      expect(statusResource.reload).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);
    });
  });

  describe('code request after the preparing screen', () => {
    it('does not request the code on arrival: it lives five minutes and the student goes on first', () => {
      const handoff = TestBed.inject(PracticalLaunchHandoff);
      handoff.begin('challenge-1', { retry: vi.fn(), leave: vi.fn() });
      handoff.finish(ATTEMPT);

      render(ATTEMPT, true);

      expect(requestCode).not.toHaveBeenCalled();
      // The statement was read on the introduction: the wizard goes on from the computer level,
      // where the preparing screen left it.
      expect(query('[data-testid="stage-computer"]')).not.toBeNull();
      expect(query('[data-testid="statement"]')).toBeNull();
      // The armed request is discarded, so it never fires later.
      expect(handoff.codeRequestAttemptId()).toBeNull();
    });

    it('requests the code only when the student asks for it in the link stage', () => {
      TestBed.inject(PracticalLaunchHandoff).finish(ATTEMPT);
      render();

      expect(requestCode).not.toHaveBeenCalled();
      click('request-command');

      expect(requestCode).toHaveBeenCalledTimes(1);
      expect(requestCode).toHaveBeenCalledWith(ATTEMPT);
    });

    it('never requests a code on a direct visit, so a reload keeps the live code', () => {
      render();
      fixture.detectChanges();

      expect(requestCode).not.toHaveBeenCalled();
    });

    it('never asks for a code when the repository already failed', () => {
      TestBed.inject(PracticalLaunchHandoff).finish(ATTEMPT);
      statusResource.answer.set({ session: 'NONE', workspaceStatus: 'FAILED' });

      render();

      expect(requestCode).not.toHaveBeenCalled();
      expect(query('[data-testid="request-command"]')).toBeNull();
    });
  });

  describe('guards', () => {
    it('shows the desktop-only notice on a phone and reads nothing', () => {
      isDesktop.set(false);
      render();
      expect(textOf(fixture)).toContain('Requiere una computadora');
      expect(statusResource.id()).toBeUndefined();
      expect(attemptResource.id()).toBeUndefined();
      expect(query(`${H1} generic-skeleton`)).toBeNull();
      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
      expect(statusResource.reload).not.toHaveBeenCalled();
    });

    it('refuses a malformed attempt id without calling the backend', () => {
      render('../admin');
      expect(textOf(fixture)).toContain('No se pudo abrir el intento');
      expect(statusResource.id()).toBeUndefined();
      expect(attemptResource.id()).toBeUndefined();
      expect(challengeResource.id()).toBeUndefined();
    });
  });
  it('announces the first language environment download only for a non-Java challenge', () => {
    render();
    challengeResource.answer.set({ ...challengeDetail, language: ProgrammingLanguage.JavaScript });
    fixture.detectChanges();
    expect(fixture.componentInstance.firstLanguageDownload()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="status"]')?.textContent,
    ).toContain('primera ejecución');
    challengeResource.answer.set(challengeDetail);
    fixture.detectChanges();
    expect(fixture.componentInstance.firstLanguageDownload()).toBe(false);
  });
});
