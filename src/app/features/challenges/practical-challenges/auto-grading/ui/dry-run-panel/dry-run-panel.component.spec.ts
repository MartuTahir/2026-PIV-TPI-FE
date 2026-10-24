import { ComponentFixture, TestBed } from '@angular/core/testing';

import { By } from '@angular/platform-browser';

import { beforeEach, describe, expect, it } from 'vitest';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import {
  provideEnglishI18n,
  provideFakeI18n,
  spanishSubset,
} from '../../../../../../core/i18n/i18n-testing';
import { DryRunError } from '../../data-access/dry-run/dry-run-error';
import { DryRunResult, DryRunStatus } from '../../data-access/dry-run/dry-run.models';
import { DryRunDisabledReason, DryRunPhase } from '../../data-access/dry-run/dry-run.store-slice';
import { PublishState } from '../../data-access/publish-state';
import { DryRunSuiteView } from '../../data-access/dry-run/join-suites';
import { DryRunPanelComponent } from './dry-run-panel.component';

function result(status: DryRunStatus, extra: Partial<DryRunResult> = {}): DryRunResult {
  return {
    dryRunId: 'run-1',
    status,
    configSha256: 'hash',
    createdAt: '2026-10-20T10:00:00Z',
    ...extra,
  };
}

const SUITES: readonly DryRunSuiteView[] = [
  {
    id: 'basicas',
    name: 'Casos básicos',
    status: 'COMPLETED',
    earned: 30,
    max: 40,
    passedTests: 3,
    totalTests: 4,
    tests: [
      { name: 'com.acme.FooTest#a', status: 'PASSED' },
      { name: 'com.acme.FooTest#b', status: 'FAILED' },
    ],
  },
];

describe('DryRunPanelComponent', () => {
  let fixture: ComponentFixture<DryRunPanelComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DryRunPanelComponent],
      providers: [provideFakeI18n(spanishSubset('autoGrading'))],
    });
    fixture = TestBed.createComponent(DryRunPanelComponent);
    host = fixture.nativeElement as HTMLElement;
    // Focus only moves to an element that is in the document.
    document.body.appendChild(host);
  });

  function render(inputs: {
    phase?: DryRunPhase;
    disabledReason?: DryRunDisabledReason | null;
    remainingSeconds?: number;
    result?: DryRunResult | null;
    suites?: readonly DryRunSuiteView[];
    error?: DryRunError | null;
    stale?: boolean;
    canResume?: boolean;
    canPublish?: boolean;
    publishState?: PublishState;
  }): void {
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  const text = (): string => host.textContent?.replace(/\s+/g, ' ') ?? '';
  const startButton = (): HTMLButtonElement =>
    host.querySelector<HTMLButtonElement>('button[data-testid="dry-run-start"]')!;
  const publishButton = (): HTMLButtonElement =>
    host.querySelector<HTMLButtonElement>('button[data-testid="dry-run-publish"]')!;
  const liveRegions = (): Element[] => Array.from(host.querySelectorAll('[aria-live]'));

  it('rendersTheSectionTitleAsALevelTwoHeading', () => {
    render({});

    const heading = host.querySelector('generic-title [role="heading"]');
    expect(heading?.textContent?.trim()).toBe('3. Probar y publicar');
    expect(heading?.getAttribute('aria-level')).toBe('2');
  });

  it('enablesTheButtonWhenThereIsNoDisabledReason', () => {
    render({ disabledReason: null });

    expect(startButton().disabled).toBe(false);
    expect(startButton().textContent?.trim()).toBe('Probar con la solución modelo');
    expect(host.querySelector('[data-testid="dry-run-reason"]')).toBeNull();
  });

  it('isASecondaryActionBecausePublishIsTheOnlyPrimary', () => {
    render({ disabledReason: null });

    const button = fixture.debugElement
      .query(By.css('[data-testid="dry-run-start"]'))
      .injector.get(GenericButtonStyle);
    expect(button.variant()).toBe('secondary');
  });

  it('linksTheDisabledReasonToTheButton', () => {
    render({ disabledReason: 'noCards' });

    const reason = host.querySelector('[data-testid="dry-run-reason"]');
    expect(reason?.id).toBeTruthy();
    expect(startButton().getAttribute('aria-describedby')).toBe(reason?.id);

    render({ disabledReason: null });
    expect(startButton().hasAttribute('aria-describedby')).toBe(false);
  });

  it('movesTheFocusToTheStatusBecauseTheClickedButtonBecomesDisabled', () => {
    render({ disabledReason: null });
    startButton().focus();

    startButton().click();
    render({ phase: 'submitting', disabledReason: 'inFlight' });

    const status = host.querySelector<HTMLElement>('[aria-live]');
    expect(status?.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(status);
  });

  it.each<[DryRunDisabledReason, string]>([
    ['noProfile', 'Elegí un perfil de ejecución'],
    ['yamlInvalid', 'Corregí el archivo grading.yml'],
    ['noCards', 'Agregá al menos una prueba'],
    ['cardErrors', 'Corregí los errores de las pruebas'],
    ['sandboxInvalid', 'Corregí los errores que marcó la validación'],
    ['noTarget', 'Falta la solución modelo del desafío.'],
    ['rateLimited', 'Límite de pruebas alcanzado'],
    ['inProgress', 'Hay una prueba en curso'],
  ])('disablesTheButtonAndShowsTheReasonAsText (%s)', (reason, expected) => {
    render({ disabledReason: reason });

    expect(startButton().disabled).toBe(true);
    expect(host.querySelector('[data-testid="dry-run-reason"]')?.textContent).toContain(expected);
  });

  describe('HU-9.4-T3 rate limit cooldown UI', () => {
    it('showsRateLimitedReasonWithCountdownSecondsAndLinksWithAriaDescribedby', () => {
      render({ disabledReason: 'rateLimited', remainingSeconds: 42 });

      expect(startButton().disabled).toBe(true);
      const reason = host.querySelector('[data-testid="dry-run-reason"]');
      expect(reason).not.toBeNull();
      expect(reason?.textContent).toContain(
        'Límite de pruebas alcanzado. Podés volver a probar en 42 s.',
      );
      expect(reason?.getAttribute('aria-live')).toBe('polite');
      expect(startButton().getAttribute('aria-describedby')).toBe(reason?.id);
    });

    it('showsInProgressReasonWithCountdownSecondsAndLinksWithAriaDescribedby', () => {
      render({ disabledReason: 'inProgress', remainingSeconds: 15 });

      expect(startButton().disabled).toBe(true);
      const reason = host.querySelector('[data-testid="dry-run-reason"]');
      expect(reason).not.toBeNull();
      expect(reason?.textContent).toContain(
        'Hay una prueba en curso. Podés volver a probar en 15 s.',
      );
      expect(reason?.getAttribute('aria-live')).toBe('polite');
      expect(startButton().getAttribute('aria-describedby')).toBe(reason?.id);
    });

    it('updatesReasonCountdownDynamicallyWhenRemainingSecondsChanges', () => {
      render({ disabledReason: 'rateLimited', remainingSeconds: 3 });
      expect(host.querySelector('[data-testid="dry-run-reason"]')?.textContent).toContain('3 s');

      render({ disabledReason: 'rateLimited', remainingSeconds: 2 });
      expect(host.querySelector('[data-testid="dry-run-reason"]')?.textContent).toContain('2 s');

      render({ disabledReason: null, remainingSeconds: 0 });
      expect(startButton().disabled).toBe(false);
      expect(host.querySelector('[data-testid="dry-run-reason"]')).toBeNull();
      expect(startButton().hasAttribute('aria-describedby')).toBe(false);
    });

    it('handlesBoundarySecondsOneInSingularOrPluralFormatWithoutGrammaticalDrift', () => {
      render({ disabledReason: 'rateLimited', remainingSeconds: 1 });

      expect(startButton().disabled).toBe(true);
      const reasonRateLimited = host.querySelector('[data-testid="dry-run-reason"]');
      expect(reasonRateLimited?.textContent).toContain(
        'Límite de pruebas alcanzado. Podés volver a probar en 1 s.',
      );
      expect(startButton().getAttribute('aria-describedby')).toBe(reasonRateLimited?.id);

      render({ disabledReason: 'inProgress', remainingSeconds: 1 });
      expect(startButton().disabled).toBe(true);
      const reasonInProgress = host.querySelector('[data-testid="dry-run-reason"]');
      expect(reasonInProgress?.textContent).toContain(
        'Hay una prueba en curso. Podés volver a probar en 1 s.',
      );
      expect(startButton().getAttribute('aria-describedby')).toBe(reasonInProgress?.id);
    });

    it('clearsTheDisabledStateAndAriaAttributesWhenCountdownReachesZero', () => {
      // Starts locked in rate limit cooldown
      render({ disabledReason: 'rateLimited', remainingSeconds: 1 });
      expect(startButton().disabled).toBe(true);
      expect(startButton().hasAttribute('aria-describedby')).toBe(true);
      expect(host.querySelector('[data-testid="dry-run-reason"]')).not.toBeNull();

      // Timer reaches zero and cooldown expires in the store
      render({ disabledReason: null, remainingSeconds: 0 });
      expect(startButton().disabled).toBe(false);
      expect(startButton().hasAttribute('aria-describedby')).toBe(false);
      expect(host.querySelector('[data-testid="dry-run-reason"]')).toBeNull();
    });

    it('announcesReasonUpdatesViaAriaLivePoliteWithoutColorReliance', () => {
      render({ disabledReason: 'rateLimited', remainingSeconds: 30 });

      const reason = host.querySelector('[data-testid="dry-run-reason"]');
      expect(reason?.getAttribute('aria-live')).toBe('polite');
      // Content conveys full context textually without relying on color (WCAG 1.4.1)
      expect(reason?.textContent?.trim()).toBe(
        'Límite de pruebas alcanzado. Podés volver a probar en 30 s.',
      );
    });
  });

  it('emitsStartOnlyWhenTheButtonIsEnabled', () => {
    let starts = 0;
    fixture.componentInstance.run.subscribe(() => starts++);
    render({ disabledReason: 'noCards' });
    startButton().click();
    expect(starts).toBe(0);

    render({ disabledReason: null });
    startButton().click();
    expect(starts).toBe(1);
  });

  it('showsTheSubmittingTextWhileTheRequestIsInFlight', () => {
    render({ phase: 'submitting', disabledReason: 'inFlight' });

    expect(startButton().disabled).toBe(true);
    expect(text()).toContain('Enviando la prueba');
    expect(host.querySelector('[data-testid="dry-run-reason"]')).toBeNull();
  });

  it('showsQueuedUntilTheFirstAnswerAndThenRunning', () => {
    render({ phase: 'polling', disabledReason: 'inFlight', result: null });
    expect(text()).toContain('En cola');

    render({ result: result('RUNNING') });
    expect(text()).toContain('Corriendo');
    expect(text()).not.toContain('En cola');
  });

  it('showsTheScoreWhenCompleted', () => {
    render({
      phase: 'done',
      result: result('COMPLETED', {
        score: { earned: 70, max: 100 },
        compilation: { status: 'OK' },
      }),
    });

    expect(text()).toContain('70 de 100');
  });

  it('showsThatTheModelSolutionDoesNotCompile', () => {
    render({
      phase: 'done',
      result: result('COMPLETED', { compilation: { status: 'FAILED' }, suites: [], tests: [] }),
    });

    expect(text()).toContain('La solución modelo no compila');
  });

  it.each<[DryRunStatus, string]>([
    ['TIMEOUT', 'La solución modelo superó el tiempo máximo'],
    ['MEMORY_LIMIT', 'La solución modelo superó la memoria máxima'],
    // A platform failure must not read as a failure of the teacher's configuration.
    ['INTERNAL_ERROR', 'por un problema de la plataforma, no de tu configuración'],
  ])('showsTextForTheTerminalStatus %s', (status, expected) => {
    render({ phase: 'done', result: result(status) });

    expect(text()).toContain(expected);
  });

  it('listsEachSuiteWithItsPointsAndTestsInADisclosure', () => {
    render({
      phase: 'done',
      result: result('COMPLETED', { score: { earned: 30, max: 40 } }),
      suites: SUITES,
    });

    const disclosure = host.querySelector('generic-disclosure');
    expect(disclosure).not.toBeNull();
    expect(disclosure?.textContent).toContain('Casos básicos');
    expect(disclosure?.textContent).toContain('30 de 40 pts');
    expect(disclosure?.textContent).toContain('3 de 4 tests');
    expect(disclosure?.textContent).toContain('com.acme.FooTest#a');
    expect(disclosure?.textContent).toContain('Pasó');
    expect(disclosure?.textContent).toContain('Falló');
  });

  it('hintsThatTheResultIsFromAnOlderConfiguration', () => {
    render({ phase: 'done', result: result('COMPLETED'), stale: false });
    expect(text()).not.toContain('configuración anterior');

    render({ stale: true });
    expect(text()).toContain('configuración anterior');
  });

  it('offersToRetryAFailedPollWithTheSameRun', () => {
    let resumes = 0;
    fixture.componentInstance.keepWaiting.subscribe(() => resumes++);
    render({ phase: 'failed', error: { kind: 'poll' }, canResume: true });

    expect(text()).toContain('No pudimos consultar el estado');
    const retry = host.querySelector<HTMLButtonElement>('[data-testid="dry-run-resume"] button');
    expect(retry?.textContent?.trim()).toBe('Reintentar');
    retry?.click();
    expect(resumes).toBe(1);
  });

  it('offersToKeepWaitingAfterTheTimeout', () => {
    let resumes = 0;
    fixture.componentInstance.keepWaiting.subscribe(() => resumes++);
    render({ phase: 'timedOut', canResume: true });

    expect(text()).toContain('La prueba sigue en curso');
    const wait = host.querySelector<HTMLButtonElement>('[data-testid="dry-run-resume"] button');
    expect(wait?.textContent?.trim()).toBe('Seguir esperando');
    wait?.click();
    expect(resumes).toBe(1);
  });

  it.each<[DryRunError, string]>([
    [{ kind: 'permission' }, 'No tenés permiso para probar la corrección'],
    [{ kind: 'rateLimited' }, 'demasiadas pruebas'],
    [{ kind: 'rateLimited', retryAfterSeconds: 42 }, '42 s'],
    [{ kind: 'unavailable' }, 'Probá de nuevo'],
  ])('showsThePostError %j', (error, expected) => {
    render({ phase: 'failed', error, canResume: false });

    expect(text()).toContain(expected);
    expect(host.querySelector('[data-testid="dry-run-resume"]')).toBeNull();
  });

  // The field and the detail come from the Sandbox in English and with wire names.
  it.each<[DryRunError, string]>([
    [
      { kind: 'validation', field: 'grading_config', detail: 'Invalid request' },
      'Revisá el archivo grading.yml',
    ],
    [
      { kind: 'validation', field: 'source.sha', detail: 'must match' },
      'Revisá la solución modelo del desafío',
    ],
    [{ kind: 'validation', detail: 'Invalid request' }, 'Revisá la configuración'],
  ])('explainsAValidationErrorInItsOwnWords %j', (error, expected) => {
    render({ phase: 'failed', error, canResume: false });

    expect(text()).toContain('El Sandbox no aceptó la configuración');
    expect(text()).toContain(expected);
    expect(text()).not.toContain(error.detail!);
    if (error.field) {
      expect(text()).not.toContain(error.field);
    }
  });

  it('hasASingleLiveRegionThatAnnouncesTheStatusText', () => {
    render({ phase: 'polling', disabledReason: 'inFlight', result: result('RUNNING') });

    const regions = liveRegions();
    expect(regions).toHaveLength(1);
    expect(regions[0].getAttribute('aria-live')).toBe('polite');
    expect(regions[0].textContent).toContain('Corriendo');
  });

  it('keepsTheLiveRegionTextWhenAPollRepeatsTheSameStatus', () => {
    render({ phase: 'polling', disabledReason: 'inFlight', result: result('RUNNING') });
    const before = liveRegions()[0].textContent;

    render({ result: result('RUNNING', { createdAt: '2026-10-20T10:00:03Z' }) });

    expect(liveRegions()[0].textContent).toBe(before);
  });

  it('neverConveysAStatusByColorAlone', () => {
    render({ phase: 'done', result: result('INTERNAL_ERROR') });

    const status = host.querySelector('[data-testid="dry-run-status"]');
    expect(status?.querySelector('generic-status-icon')).not.toBeNull();
    expect(status?.textContent?.trim()).not.toBe('');
  });

  it('explainsTheDryRunWithAnInfoHintBesideTheSectionTitle', () => {
    render({});

    const hint = host.querySelector('.dry-run-panel-heading app-help-hint');
    expect(hint).not.toBeNull();
  });

  describe('publish', () => {
    it('isThePrimaryActionAndStaysDisabledWithoutAFullScoreRun', () => {
      render({ canPublish: false });

      const button = fixture.debugElement
        .query(By.css('[data-testid="dry-run-publish"]'))
        .injector.get(GenericButtonStyle);
      expect(button.variant()).toBe('primary');
      expect(publishButton().disabled).toBe(true);
    });

    it('explainsWhyPublishingIsBlockedAndLinksItToTheButton', () => {
      render({ canPublish: false });

      const reason = host.querySelector('[data-testid="dry-run-publish-reason"]');
      expect(reason?.textContent).toContain('100/100');
      expect(publishButton().getAttribute('aria-describedby')).toBe(reason?.id);
    });

    it('emitsPublishWhenAFullScoreRunUnlockedIt', () => {
      let emitted = 0;
      fixture.componentInstance.publish.subscribe(() => emitted++);
      render({ canPublish: true });

      publishButton().click();

      expect(publishButton().disabled).toBe(false);
      expect(host.querySelector('[data-testid="dry-run-publish-reason"]')).toBeNull();
      expect(emitted).toBe(1);
    });

    it('disablesTheButtonWhilePublishing', () => {
      render({ canPublish: true, publishState: 'publishing' });

      expect(publishButton().disabled).toBe(true);
      expect(publishButton().textContent?.trim()).toBe('Publicando…');
    });

    it('confirmsAPublishedCorrection', () => {
      render({ canPublish: true, publishState: 'published' });

      expect(text()).toContain('La corrección quedó publicada');
    });

    it('reportsAFailedPublish', () => {
      render({ canPublish: true, publishState: 'failed' });

      expect(text()).toContain('No se pudo publicar la corrección');
      expect(text()).toContain('Los cambios siguen como borrador');
    });
  });

  describe('suite title (UUID-009)', () => {
    const removed: DryRunSuiteView = { ...SUITES[0], id: 'suite-7f3a9c', name: null };

    it('labelsASuiteWhoseCardWasRemovedInsteadOfShowingItsId', () => {
      render({ phase: 'done', result: result('COMPLETED'), suites: [removed] });

      const disclosure = host.querySelector('generic-disclosure');
      expect(disclosure?.textContent).toContain('Suite sin nombre');
      expect(text()).not.toContain('suite-7f3a9c');
    });

    it('keepsTheCardNameWhenTheCardExists', () => {
      render({ phase: 'done', result: result('COMPLETED'), suites: SUITES });

      expect(fixture.componentInstance.suiteName(SUITES[0])).toBe('Casos básicos');
      expect(text()).not.toContain('Suite sin nombre');
    });

    it('labelsOnlyTheSuitesWithoutName', () => {
      render({ phase: 'done', result: result('COMPLETED'), suites: [SUITES[0], removed] });

      const titles = Array.from(host.querySelectorAll('generic-disclosure')).map(
        node => node.textContent ?? '',
      );
      expect(titles[0]).toContain('Casos básicos');
      expect(titles[1]).toContain('Suite sin nombre');
    });

    it('keepsTheSummaryOfAnUnnamedSuite', () => {
      render({ phase: 'done', result: result('COMPLETED'), suites: [removed] });

      expect(host.querySelector('generic-disclosure')?.textContent).toContain('30 de 40 pts');
    });
  });
});

describe('DryRunPanelComponent with English i18n', () => {
  let fixture: ComponentFixture<DryRunPanelComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DryRunPanelComponent],
      providers: [provideEnglishI18n()],
    });
    fixture = TestBed.createComponent(DryRunPanelComponent);
    host = fixture.nativeElement as HTMLElement;
    document.body.appendChild(host);
  });

  it('smokeTest_rendersEnglishTranslationsForRateLimitedAndInProgressCorrectly', () => {
    fixture.componentRef.setInput('disabledReason', 'rateLimited');
    fixture.componentRef.setInput('remainingSeconds', 45);
    fixture.detectChanges();

    const startButton = host.querySelector<HTMLButtonElement>(
      'button[data-testid="dry-run-start"]',
    )!;
    expect(startButton.disabled).toBe(true);
    expect(host.querySelector('[data-testid="dry-run-reason"]')?.textContent).toContain(
      'Test limit reached. You can try again in 45 s.',
    );

    fixture.componentRef.setInput('disabledReason', 'inProgress');
    fixture.componentRef.setInput('remainingSeconds', 10);
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="dry-run-reason"]')?.textContent).toContain(
      'A run is already in progress. You can try again in 10 s.',
    );
  });
});
