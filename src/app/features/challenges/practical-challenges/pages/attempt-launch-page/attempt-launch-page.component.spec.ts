import { HttpResourceRef } from '@angular/common/http';
import { Component, input, model, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AppearanceService,
  GenericCountdownTimer,
  PaletteService,
  ThemeService,
} from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AccentService } from '../../../../../core/accent/accent.service';

import { provideFakeLanguageCatalog } from '../../data-access/language-catalog-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import {
  AssessmentSessionStatus,
  MacChip,
  PairingCode,
} from '../../data-access/assessment-pairing.models';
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
import { LaunchFlowComponent } from '../../ui/launch-flow/launch-flow.component';
import {
  AttemptLaunchPageComponent,
  SESSION_STATUS_POLL_MS,
} from './attempt-launch-page.component';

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

/** A kit countdown that never emits `expired`, like one the student paused. */
@Component({ selector: 'generic-countdown-timer', template: '' })
class SilentCountdownTimer {
  readonly durationSeconds = input.required<number>();
  readonly paused = model(false);
  readonly expired = output<void>();
}

/**
 * Stand-in for an `httpResource`: `answer` is what the backend answered (undefined while it
 * failed or has not answered), and `id` the identifier the page asked for.
 */
class FakeResource<T> {
  readonly answer = signal<T | undefined>(undefined);
  readonly loading = signal(false);
  readonly failure = signal<unknown>(undefined);
  id: () => string | undefined = () => undefined;
  readonly reload = vi.fn(() => true);
  readonly hasValue = (): boolean =>
    this.id() !== undefined && this.answer() !== undefined && this.failure() === undefined;
  readonly value = (): T | undefined => (this.id() === undefined ? undefined : this.answer());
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
  let installResource: FakeResource<string>;
  let intelInstallResource: FakeResource<string>;
  const isDesktop = signal(true);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-13T12:00:00Z'));
    isDesktop.set(true);
    requestCode = vi.fn((_id: string) => of(code()));
    statusResource = new FakeResource<AssessmentSessionStatus>();
    statusResource.answer.set({ session: 'NONE' });
    attemptResource = new FakeResource<AttemptDetail>();
    attemptResource.answer.set(attemptDetail());
    challengeResource = new FakeResource<PracticalChallengeDetail>();
    challengeResource.answer.set(challengeDetail);
    installResource = new FakeResource<string>();
    intelInstallResource = new FakeResource<string>();
    TestBed.configureTestingModule({
      imports: [AttemptLaunchPageComponent],
      providers: [
        provideFakeLanguageCatalog(),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: AssessmentPairingService,
          useValue: {
            requestCode,
            vmInstallCommandResource: (chip: MacChip): HttpResourceRef<string | undefined> => {
              const resource = chip === 'apple' ? installResource : intelInstallResource;
              resource.id = (): string => `install-command-${chip}`;
              return resource.asRef();
            },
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
  });

  function render(attemptId: string | undefined = ATTEMPT): void {
    fixture = TestBed.createComponent(AttemptLaunchPageComponent);
    fixture.componentRef.setInput('attemptId', attemptId);
    fixture.detectChanges();
  }

  function query<T extends Element = HTMLElement>(selector: string): T | null {
    return elementOf(fixture).querySelector<T>(selector);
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
      'generic-segmented button',
    );
    options[index]?.click();
    fixture.detectChanges();
  }

  function stepProgress(): Record<string, string | null> {
    const steps = Array.from(elementOf(fixture).querySelectorAll('.step'));
    return Object.fromEntries(
      steps.map(step => [step.getAttribute('data-step') ?? '', step.getAttribute('data-progress')]),
    );
  }

  describe('launch flow', () => {
    it('includes the current web appearance and recomputes it when settings change', () => {
      render();
      click('request-command');
      TestBed.inject(ThemeService).theme.set('light');
      TestBed.inject(AppearanceService).appearance.set('arcade');
      TestBed.inject(PaletteService).palette.set('neon');
      TestBed.inject(AccentService).accent.set('#10b981');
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
      TestBed.inject(AccentService).accent.set('#invalid');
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
      expect(text).toContain(`docker pull '${IMAGE}'`);
      expect(text).toContain('docker run --rm --name tpi-desktop');
      expect(text).toContain('-e TPI_PAIRING_CODE=7KQ2-M9XP');
    });

    it('switching the terminal changes both commands', () => {
      render();
      click('request-command');
      expect(textOf(fixture)).toContain(`docker pull '${IMAGE}'`);

      selectShell(1);

      expect(textOf(fixture)).toContain(`docker pull ${IMAGE}`);
      expect(textOf(fixture)).not.toContain(`'${IMAGE}'`);
      expect(query('[data-testid="run-command"]')?.textContent).toContain(` ${IMAGE}`);
      expect(query('[data-testid="run-command"]')?.textContent).not.toContain(`'${IMAGE}'`);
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
      expect(Object.keys(stepProgress())).toEqual(['run', 'consent']);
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

  describe('microVM runtime', () => {
    function pickRuntime(runtime: 'vm' | 'container'): void {
      query<HTMLButtonElement>(`[data-runtime="${runtime}"]`)?.click();
      fixture.detectChanges();
    }

    it('starts on the container flow, which is the original one, and offers the choice', () => {
      render();

      expect(query('app-launch-runtime-picker')).not.toBeNull();
      expect(query('app-launch-flow')).not.toBeNull();
      expect(query('app-launch-vm-flow')).toBeNull();
    });

    it('shows the microVM flow with no Docker help after the student picks it', () => {
      render();
      pickRuntime('vm');

      expect(query('app-launch-vm-flow')).not.toBeNull();
      expect(query('app-launch-flow')).toBeNull();
      expect(query('app-launch-vm-help')).not.toBeNull();
      expect(query('app-launch-help')).toBeNull();
      expect(textOf(fixture)).not.toContain('docker');
    });

    it('asks the backend for the microVM answer only when that runtime is chosen', () => {
      render();
      pickRuntime('vm');
      click('request-command');

      expect(requestCode).toHaveBeenCalledWith(ATTEMPT, 'vm');
    });

    it('offers a button that opens the app and always shows the code to type', () => {
      requestCode.mockReturnValue(
        of({ ...code(), launchUri: 'tpi-assessment-vm://pair?code=7KQ2-M9XP' }),
      );
      render();
      pickRuntime('vm');
      click('request-command');

      const open = query<HTMLButtonElement>('[data-testid="open-app"] button');
      expect(open).not.toBeNull();
      expect(open?.disabled).toBe(false);
      const pairCode = query('[data-testid="pair-code"]');
      expect(pairCode?.textContent).toContain('7KQ2-M9XP');
      expect(
        pairCode?.querySelector('generic-callout[data-testid="no-paste-notice"]'),
      ).not.toBeNull();
      expect(pairCode?.querySelector('generic-callout')?.textContent).toContain(
        'Escribí el código a mano',
      );
      expect(pairCode?.querySelector('generic-code-block button')).toBeNull();
    });

    it('folds the install step once a code is asked for, with the command one click away', () => {
      requestCode.mockReturnValue(
        of({
          ...code(),
          unixLaunchCommand: "curl -fsSL 'https://example.test/install-vm.sh' | sh",
        }),
      );
      render();
      pickRuntime('vm');
      click('request-command');

      expect(query('[data-testid="install-command"]')).toBeNull();
      query<HTMLButtonElement>('[data-testid="show-install"] button')?.click();
      fixture.detectChanges();
      expect(query('[data-testid="install-command"]')?.textContent).toContain('install-vm.sh');
    });

    it('warns about the Keychain before the button that opens the app, not inside the app', () => {
      requestCode.mockReturnValue(
        of({ ...code(), launchUri: 'tpi-assessment-vm://pair?code=7KQ2-M9XP' }),
      );
      render();
      pickRuntime('vm');
      click('request-command');

      const notice = query('[data-testid="keychain-notice"]');
      const open = query('[data-testid="open-app"]');
      expect(notice?.textContent).toContain('Permitir siempre');
      expect(
        open !== null &&
          notice !== null &&
          notice.compareDocumentPosition(open) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('shows the install command of each kind of Mac before the student asks for a code', () => {
      installResource.answer.set("curl -fsSL 'https://example.test/install-vm-apple.sh' | sh\n");
      intelInstallResource.answer.set(
        "curl -fsSL 'https://example.test/install-vm-intel.sh' | sh\n",
      );
      render();
      pickRuntime('vm');

      expect(query('[data-testid="install-apple"]')?.textContent).toContain('Mac con chip Apple');
      expect(query('[data-testid="install-command-apple"]')?.textContent).toContain(
        'install-vm-apple.sh',
      );
      expect(query('[data-testid="install-intel"]')?.textContent).toContain(
        'Mac con procesador Intel',
      );
      expect(query('[data-testid="install-command-intel"]')?.textContent).toContain(
        'install-vm-intel.sh',
      );
      expect(query('[data-testid="which-mac"]')?.textContent).toContain('Acerca de esta Mac');
      expect(requestCode).not.toHaveBeenCalled();
    });

    it('says when the app is not published yet for one kind of Mac', () => {
      installResource.answer.set("curl -fsSL 'https://example.test/install-vm-apple.sh' | sh\n");
      intelInstallResource.answer.set('');
      render();
      pickRuntime('vm');

      expect(query('[data-testid="install-command-apple"]')).not.toBeNull();
      expect(query('[data-testid="install-command-intel"]')).toBeNull();
      expect(query('[data-testid="install-intel"]')?.textContent).toContain(
        'todavía no está publicada para este tipo de Mac',
      );
    });

    it('asks for the code inside the step that opens the app, after the install step', () => {
      render();
      pickRuntime('vm');

      const host = fixture.nativeElement as HTMLElement;
      const steps = Array.from(host.querySelectorAll('[data-step]')).map(step =>
        step.getAttribute('data-step'),
      );
      expect(steps).toEqual(['install', 'open', 'consent']);
      const open = query('[data-step="open"]');
      expect(open?.querySelector('[data-testid="request-command"]')).not.toBeNull();
      expect(query('[data-step="install"] [data-testid="request-command"]')).toBeNull();
    });

    it('shows no install command when the backend has not published the app', () => {
      render();
      pickRuntime('vm');
      click('request-command');

      expect(query('[data-testid="install-command"]')).toBeNull();
    });

    /** Records where the page sends the browser instead of navigating. */
    function spyOnNavigation(): ReturnType<typeof vi.fn> {
      const assign = vi.fn();
      const page = fixture.componentInstance as unknown as {
        document: { defaultView: { location: { assign: (uri: string) => void } } };
      };
      Object.defineProperty(page, 'document', {
        value: { defaultView: { location: { assign } } },
      });
      return assign;
    }

    it('opens the app with a link that carries no code, so the code is typed in the app', () => {
      render();
      pickRuntime('vm');
      click('request-command');
      const assign = spyOnNavigation();

      click('open-app');

      expect(assign).toHaveBeenCalledWith('tpi-assessment-vm://open');
      expect(query('[data-testid="pair-code"]')?.textContent).toContain('7KQ2-M9XP');
    });

    it('reopens an app linked to the attempt after it was closed, with no new code', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'OFFLINE' });
      render();
      pickRuntime('vm');
      const assign = spyOnNavigation();

      expect(query('[data-testid="paired-notice"]')?.textContent).toContain(
        'La app está vinculada a este intento',
      );
      expect(query('.steps')).toBeNull();
      click('open-app');

      expect(assign).toHaveBeenCalledWith('tpi-assessment-vm://open');
      expect(requestCode).not.toHaveBeenCalled();
    });

    it('offers to reopen the app while it is connected too', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      render();
      pickRuntime('vm');

      expect(textOf(fixture)).toContain('Tu app está conectada');
      expect(textOf(fixture)).toContain('no hace falta otro código');
      expect(query('[data-testid="open-app"]')).not.toBeNull();
    });

    it('a code for another computer stays on screen until an app connects again', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'OFFLINE' });
      render();
      pickRuntime('vm');

      click('request-command');
      expect(query('[data-testid="paired-notice"]')).toBeNull();
      expect(query('[data-testid="pair-code"]')?.textContent).toContain('7KQ2-M9XP');

      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      fixture.detectChanges();

      expect(textOf(fixture)).toContain('Tu app está conectada');
    });

    it('does not show a code of one runtime under the other', () => {
      render();
      pickRuntime('vm');
      click('request-command');
      expect(query('[data-testid="pair-code"]')).not.toBeNull();

      pickRuntime('container');

      expect(query('[data-testid="pair-code"]')).toBeNull();
      expect(query('[data-testid="request-command"]')).not.toBeNull();
    });
  });

  describe('states of the flow', () => {
    it('empty: invites to open the app and offers the one primary action', () => {
      render();

      expect(textOf(fixture)).toContain('Abrí la app para empezar');
      expect(query('[data-testid="request-command"]')).not.toBeNull();
      expect(query('.steps')).toBeNull();
      expect(query('[data-testid="run-command"]')).toBeNull();
    });

    it('live: shows the three steps with real progress, the countdown and the pair code', () => {
      render();
      click('request-command');

      expect(stepProgress()).toEqual({ pull: 'done', run: 'active', consent: 'todo' });
      expect(query('.step[data-step="run"]')?.getAttribute('aria-current')).toBe('step');
      expect(query('.step[data-step="run"] generic-countdown-timer')).not.toBeNull();
      expect(query('[data-testid="waiting"]')?.textContent).toContain(
        'Esperando que la app se conecte',
      );
      expect(query('[data-testid="pair-code"]')?.textContent).toContain('7KQ2-M9XP');
      expect(textOf(fixture)).toContain('El código vale una sola vez y vence en');
    });

    it('expired: the countdown reaching zero swaps the commands for one action', () => {
      render();
      click('request-command');

      vi.advanceTimersByTime(CODE_LIFETIME_MS + 1_000);
      fixture.detectChanges();

      expect(stepProgress()['run']).toBe('blocked');
      expect(textOf(fixture)).toContain('El código venció');
      expect(query('[data-testid="run-command"]')).toBeNull();
      expect(query('[data-testid="pair-code"]')).toBeNull();
      expect(query('[data-testid="waiting"]')).toBeNull();

      click('request-command');
      expect(requestCode).toHaveBeenCalledTimes(2);
      expect(stepProgress()['run']).toBe('active');
      expect(query('[data-testid="run-command"]')).not.toBeNull();
    });

    it('connected: confirms the app is open, hides the commands and shows the last signal', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'ONLINE',
        lastSignalAt: new Date(Date.now() - 12_000).toISOString(),
      });
      render();

      expect(textOf(fixture)).toContain('Tu app está conectada');
      expect(textOf(fixture)).toContain('botón “Entregar” de la app');
      expect(query('[data-testid="last-signal"]')?.textContent).toContain('Última señal recibida');
      expect(elementOf(fixture).querySelectorAll('[data-testid="last-signal"]')).toHaveLength(1);
      expect(query('.steps')).toBeNull();
      expect(query('[data-testid="run-command"]')).toBeNull();
    });

    it('connected: lists the whole path as done above the confirmation', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      render();

      const items = Array.from(
        elementOf(fixture).querySelectorAll('[data-testid="done-steps"] li'),
        item => item.textContent?.trim(),
      );
      expect(items).toEqual([
        'Descargaste la app',
        'Abriste la app',
        'Aceptaste el consentimiento',
      ]);
    });

    it('connected: asking for another code brings the commands back until the app drops', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      render();

      click('request-command');
      expect(stepProgress()).toEqual({ pull: 'done', run: 'active', consent: 'todo' });
      expect(textOf(fixture)).not.toContain('Tu app está conectada');

      statusResource.answer.set({ session: 'ACTIVE', connection: 'OFFLINE' });
      fixture.detectChanges();
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      fixture.detectChanges();

      expect(textOf(fixture)).toContain('Tu app está conectada');
    });

    it('connected without a reported connection is not shown as connected', () => {
      statusResource.answer.set({ session: 'ACTIVE' });
      render();

      expect(textOf(fixture)).not.toContain('Tu app está conectada');
      expect(textOf(fixture)).toContain('Abrí la app para empezar');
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

      expect(textOf(fixture)).toContain('entregado desde la app');
      expect(textOf(fixture)).toContain('Este intento está cerrado');
      expect(query('[data-testid="request-command"]')).toBeNull();
      expect(requestCode).not.toHaveBeenCalled();
    });
  });

  describe('expiry of the code', () => {
    it('the kit pause cannot hold the countdown: it is forced off and its button is hidden', () => {
      render();
      click('request-command');
      const timer = query('.step[data-step="run"] generic-countdown-timer');
      const pause = timer?.querySelector<HTMLButtonElement>('button');
      expect(pause).toBeTruthy();

      pause?.click();
      fixture.detectChanges();
      fixture.detectChanges();

      expect(timer?.querySelector('[data-paused]')).toBeNull();
      expect(getComputedStyle(pause!).display).toBe('none');
      vi.advanceTimersByTime(CODE_LIFETIME_MS + 1_000);
      fixture.detectChanges();
      expect(textOf(fixture)).toContain('El código venció');
      expect(query('[data-testid="run-command"]')).toBeNull();
    });

    it('does not hide the "Pedir otro código" button next to the countdown', () => {
      render();
      click('request-command');

      const another = query('.step-validity [data-testid="request-command"] button');
      expect(another).not.toBeNull();
      expect(getComputedStyle(another!).display).not.toBe('none');
    });

    it('expires the code by its date even if the kit countdown never emits', () => {
      TestBed.overrideComponent(LaunchFlowComponent, {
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
      expect(stepProgress()['run']).toBe('blocked');
    });

    it('stops ticking once the code expired and starts again with the next code', () => {
      TestBed.overrideComponent(LaunchFlowComponent, {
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
      expect(textOf(fixture)).toContain('Abrí la app para empezar');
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
      expect(textOf(fixture)).toContain('Abrí la app para empezar');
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

      expect(active()).toBe(query('#launch-flow-title'));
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
      expect(active()).toBe(query('#launch-flow-title'));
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
    it('uses the challenge title as the only h1, followed by launch guidance', () => {
      render();

      const headings = elementOf(fixture).querySelectorAll('h1');
      expect(headings).toHaveLength(1);
      expect(headings[0]?.textContent?.trim()).toBe('Suma de números pares');
      expect(query('.launch-intro')).toBeNull();
    });

    it('shows a title skeleton while the attempt loads', () => {
      attemptResource.answer.set(undefined);
      attemptResource.loading.set(true);
      render();

      expect(query('h1 generic-skeleton')).not.toBeNull();
      expect(query('h1')?.textContent).toContain('Resolver el desafío práctico');
      expect(query('[data-testid="statement-loading"]')).not.toBeNull();
    });

    it('falls back to the generic title when the attempt cannot be read, and still launches', () => {
      attemptResource.answer.set(undefined);
      attemptResource.failure.set(new Error('boom'));
      render();

      expect(query('h1')?.textContent?.trim()).toBe('Resolver el desafío práctico');
      expect(query('h1 generic-skeleton')).toBeNull();
      expect(textOf(fixture)).toContain('No pudimos cargar la consigna');
      expect(query('[data-testid="statement"]')).toBeNull();

      click('request-command');
      expect(textOf(fixture)).toContain('docker run');
    });

    it('falls back to the generic title when the attempt has no title', () => {
      attemptResource.answer.set(attemptDetail({ challengeTitle: '  ' }));
      render();

      expect(query('h1')?.textContent?.trim()).toBe('Resolver el desafío práctico');
    });

    it('shows the whole statement as written, never truncated', () => {
      render();

      expect(query('[data-testid="statement"]')?.textContent).toBe(STATEMENT);
    });

    it('shows language, difficulty and modality as chips', () => {
      render();

      const chips = Array.from(
        elementOf(fixture).querySelectorAll('.brief__chips generic-badge'),
        chip => chip.textContent?.trim(),
      );
      expect(chips).toEqual(['Java', 'Dificultad: Básica', 'Algoritmo con pruebas automáticas']);
    });

    it('shows badge skeletons while the challenge facts load', () => {
      challengeResource.answer.set(undefined);
      challengeResource.loading.set(true);
      render();

      expect(query('[data-testid="chips-loading"]')).not.toBeNull();
      expect(elementOf(fixture).querySelectorAll('[data-testid="chips-loading"] li')).toHaveLength(
        3,
      );
      expect(query('.brief__chips generic-badge')).toBeNull();
    });

    it('shows badge skeletons while the attempt that names the challenge loads', () => {
      attemptResource.answer.set(undefined);
      attemptResource.loading.set(true);
      render();

      expect(query('[data-testid="chips-loading"]')).not.toBeNull();
    });

    it('omits the chips when the challenge cannot be read, keeping title and statement', () => {
      challengeResource.answer.set(undefined);
      challengeResource.failure.set(new Error('boom'));
      render();

      expect(query('[data-testid="chips-loading"]')).toBeNull();
      expect(query('.brief__chips')).toBeNull();
      expect(query('h1')?.textContent?.trim()).toBe('Suma de números pares');
      expect(query('[data-testid="statement"]')?.textContent).toBe(STATEMENT);
      expect(textOf(fixture)).not.toContain('No pudimos cargar la consigna');
      click('request-command');
      expect(textOf(fixture)).toContain('docker run');
    });

    it('shows no chips while the challenge is unknown but keeps the statement', () => {
      challengeResource.answer.set(undefined);
      render();

      expect(query('.brief__chips')).toBeNull();
      expect(query('[data-testid="statement"]')).not.toBeNull();
    });

    it('reads the attempt and the challenge only for a valid attempt on a computer', () => {
      render();

      expect(attemptResource.id()).toBe(ATTEMPT);
      expect(challengeResource.id()).toBe('challenge-1');
    });

    it('does not ask for the challenge until the attempt names it', () => {
      attemptResource.answer.set(undefined);
      attemptResource.loading.set(true);
      render();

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
      render();

      expect(query('[data-testid="deadline"]')?.textContent).toMatch(/· faltan 1 día 2 h$/);
      expect(query('[data-testid="deadline"]')?.textContent).not.toContain('1 días');
    });

    it('writes the deadline as a sentence with days and hours, not as a countdown', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        deadline: new Date(Date.now() + (17 * 24 + 4) * 3_600_000 + 5 * 60_000).toISOString(),
      });
      render();

      const deadline = query('[data-testid="deadline"]');
      expect(deadline?.textContent).toMatch(
        /^Plazo: \d{2}\/\d{2}, \d{2}:\d{2} · faltan 17 días 4 h$/,
      );
      expect(deadline?.querySelector('generic-countdown-timer')).toBeNull();
    });

    it('moves the deadline sentence on with every status read', () => {
      statusResource.answer.set({
        session: 'ACTIVE',
        connection: 'OFFLINE',
        deadline: new Date(Date.now() + 61 * 60_000).toISOString(),
      });
      render();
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
      render();

      expect(elementOf(fixture).querySelectorAll('[data-testid="deadline"]')).toHaveLength(1);
      expect(textOf(fixture).match(/Plazo:/g)).toHaveLength(1);
    });

    it('shows no deadline for a closed attempt', () => {
      statusResource.answer.set({
        session: 'ENDED',
        closedAt: 'x',
        closeReason: 'SUBMIT',
        deadline: new Date(Date.now() + 3_600_000).toISOString(),
      });
      render();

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
      expect(textOf(fixture)).toContain('Plazo');
      vi.advanceTimersByTime(SESSION_STATUS_POLL_MS);
      expect(statusResource.reload).toHaveBeenCalledTimes(1);
    });

    it('SWF-005: a failed read keeps the last status shown', () => {
      statusResource.answer.set({ session: 'ACTIVE', connection: 'ONLINE' });
      render();
      statusResource.answer.set(undefined);
      fixture.detectChanges();

      expect(query('[data-testid="session-status"]')?.textContent).toContain(
        'vinculada y conectada',
      );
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
      expect(polite[0]?.textContent?.trim()).toBe('La app está vinculada y conectada.');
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

    it('shows the last signal in the status card whenever the app sent one', () => {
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

    it('keeps the computer choice, the state and the statement beside the instructions', () => {
      render();

      const side = query('.launch-side');
      expect(side?.querySelector('app-launch-runtime-picker')).not.toBeNull();
      expect(side?.querySelector('app-attempt-launch-brief')).not.toBeNull();
      expect(side?.querySelector('[data-testid="session-status"]')?.textContent).toContain(
        'Todavía no vinculaste la app',
      );
      expect(query('.launch-main app-launch-flow')).not.toBeNull();
      expect(textOf(fixture)).not.toContain('Cómo se resuelve');
    });

    it('takes a student who scrolled past the instructions to the start of the new ones', () => {
      render();
      const main = query<HTMLElement>('.launch-main');
      expect(main).not.toBeNull();
      const scrolled = vi.fn();
      if (main !== null) {
        main.scrollIntoView = scrolled;
        main.getBoundingClientRect = (): DOMRect => ({ top: -300 }) as DOMRect;
      }

      query<HTMLButtonElement>('[data-runtime="vm"]')?.click();
      fixture.detectChanges();
      TestBed.tick();

      expect(scrolled).toHaveBeenCalledWith({ block: 'start' });
    });

    it('does not move the page when the instructions already start in sight', () => {
      render();
      const main = query<HTMLElement>('.launch-main');
      const scrolled = vi.fn();
      if (main !== null) {
        main.scrollIntoView = scrolled;
        main.getBoundingClientRect = (): DOMRect => ({ top: 120 }) as DOMRect;
      }

      query<HTMLButtonElement>('[data-runtime="vm"]')?.click();
      fixture.detectChanges();
      TestBed.tick();

      expect(scrolled).not.toHaveBeenCalled();
    });

    it('folds the three help sections by default, each with a summary', () => {
      render();

      const sections = elementOf(fixture).querySelectorAll('app-launch-help details');
      expect(sections).toHaveLength(3);
      for (const section of Array.from(sections)) {
        expect(section.hasAttribute('open')).toBe(false);
      }
      expect(textOf(fixture)).toContain('Windows 10/11 · Docker Desktop con WSL 2');
      expect(textOf(fixture)).toContain('se guarda 5 años');
    });

    it('lists what to do when the console prints an error, with the count', () => {
      render();

      expect(textOf(fixture)).toContain('Si la terminal muestra un error');
      expect(textOf(fixture)).toContain('docker stop tpi-desktop');
      expect(textOf(fixture)).toContain('wsl --shutdown');
      expect(query('app-launch-help .tpi-count')?.textContent?.trim()).toBe('8');
    });

    it('SWF-007 and SWF-008: shows the Windows requirements and what is recorded', () => {
      render();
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
      const without = elementOf(fixture).innerHTML;

      expect(chip()).toBeNull();
      fixture.destroy();
      statusResource.answer.set({ session: 'NONE', workspaceStatus: null });
      render();

      expect(chip()).toBeNull();
      expect(elementOf(fixture).innerHTML).toBe(without);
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

      expect(query('app-launch-flow')).not.toBeNull();
      expect(textOf(fixture)).toContain('Abrí la app para empezar');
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

  describe('automatic code request after the preparing screen', () => {
    it('requests the code once, without a click, when the attempt was just created', () => {
      const handoff = TestBed.inject(PracticalLaunchHandoff);
      handoff.begin('challenge-1', { retry: vi.fn(), leave: vi.fn() });
      handoff.finish(ATTEMPT);

      render();

      expect(requestCode).toHaveBeenCalledTimes(1);
      expect(requestCode).toHaveBeenCalledWith(ATTEMPT);
      expect(query('[data-testid="run-command"]')).not.toBeNull();
      fixture.detectChanges();
      expect(requestCode).toHaveBeenCalledTimes(1);
    });

    it('waits for the late navigation to be confirmed before requesting a code', () => {
      const handoff = TestBed.inject(PracticalLaunchHandoff);
      handoff.announceLate({ attemptId: ATTEMPT, queryParams: {} });
      handoff.prepareLateOpen();

      render();

      // The page is created while the router is still deciding: no pairing-code POST yet.
      expect(requestCode).not.toHaveBeenCalled();

      handoff.confirmLateOpen(ATTEMPT);
      fixture.detectChanges();

      expect(requestCode).toHaveBeenCalledTimes(1);
      expect(requestCode).toHaveBeenCalledWith(ATTEMPT);
    });

    it('never requests a code when the late navigation is refused', () => {
      const handoff = TestBed.inject(PracticalLaunchHandoff);
      handoff.announceLate({ attemptId: ATTEMPT, queryParams: {} });
      handoff.prepareLateOpen();

      render();
      handoff.cancelLateOpen(ATTEMPT);
      fixture.detectChanges();

      expect(requestCode).not.toHaveBeenCalled();
    });

    it('never requests a code on a direct visit, so a reload keeps the live code', () => {
      render();
      fixture.detectChanges();

      expect(requestCode).not.toHaveBeenCalled();
    });

    it('keeps the button to ask for another code', () => {
      TestBed.inject(PracticalLaunchHandoff).finish(ATTEMPT);
      render();

      click('request-command');

      expect(requestCode).toHaveBeenCalledTimes(2);
    });

    it('shows the usual failure when the automatic request fails', () => {
      requestCode.mockReturnValue(throwError(() => problem('rate-limited', 429, '30')));
      TestBed.inject(PracticalLaunchHandoff).finish(ATTEMPT);

      render();

      expect(textOf(fixture)).toContain('No se pudo pedir el código');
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
      expect(query('h1 generic-skeleton')).toBeNull();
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
