import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { TestCard } from '../../data-access/cards/test-card.model';
import { DryRunResult } from '../../data-access/dry-run/dry-run.models';
import { DryRunDisabledReason, DryRunState } from '../../data-access/dry-run/dry-run.store-slice';
import { DryRunSectionComponent } from './dry-run-section.component';

const IDLE: DryRunState = {
  phase: 'idle',
  dryRunId: null,
  sentConfigHash: null,
  sentYaml: null,
  result: null,
  error: null,
  startedAt: null,
  cooldown: null,
};

const CARD: TestCard = {
  uid: 'uid-1',
  typeId: 'class',
  name: 'Casos básicos',
  id: 'basicas',
  idEdited: false,
  points: 100,
  scoring: 'proportional',
  visibility: 'tests',
  className: 'com.acme.FooTest',
  methods: [],
  collapsed: false,
};

const COMPLETED: DryRunResult = {
  dryRunId: 'run-1',
  status: 'COMPLETED',
  configSha256: 'hash',
  createdAt: '2026-10-20T10:00:00Z',
  score: { earned: 70, max: 100 },
  compilation: { status: 'OK' },
  suites: [
    {
      id: 'basicas',
      status: 'COMPLETED',
      score: { earned: 70, max: 100 },
      passedTests: 7,
      totalTests: 10,
    },
  ],
  tests: [
    {
      suite: 'basicas',
      className: 'com.acme.FooTest',
      methodName: 'a',
      tags: [],
      status: 'PASSED',
    },
  ],
};

describe('DryRunSectionComponent', () => {
  const dryRun = signal<DryRunState>(IDLE);
  const disabledReason = signal<DryRunDisabledReason | null>(null);
  const stale = signal(false);
  const canPublish = signal(false);
  const cards = signal<TestCard[]>([CARD]);
  const storeMock = {
    dryRun,
    dryRunDisabledReason: disabledReason,
    isDryRunStale: stale,
    canPublishCorrection: canPublish,
    cards,
    start: vi.fn(),
    resume: vi.fn(),
  };

  let fixture: ComponentFixture<DryRunSectionComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    vi.clearAllMocks();
    dryRun.set(IDLE);
    disabledReason.set(null);
    stale.set(false);
    canPublish.set(false);
    cards.set([CARD]);
    TestBed.configureTestingModule({
      imports: [DryRunSectionComponent],
      providers: [
        { provide: AutoGradingStore, useValue: storeMock },
        provideFakeI18n(spanishSubset('autoGrading')),
      ],
    });
    fixture = TestBed.createComponent(DryRunSectionComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  const startButton = (): HTMLButtonElement =>
    host.querySelector<HTMLButtonElement>('button[data-testid="dry-run-start"]')!;

  it('startsTheDryRunFromTheButton', () => {
    fixture.detectChanges();

    startButton().click();

    expect(storeMock.start).toHaveBeenCalledTimes(1);
  });

  it('showsTheStoreReasonAsText', () => {
    disabledReason.set('noTarget');
    fixture.detectChanges();

    expect(startButton().disabled).toBe(true);
    expect(host.textContent).toContain('Falta la solución modelo del desafío');
  });

  it('showsTheSuitesOfACompletedRunWithTheNamesOfTheForm', () => {
    dryRun.set({ ...IDLE, phase: 'done', dryRunId: 'run-1', result: COMPLETED });
    fixture.detectChanges();

    expect(host.textContent).toContain('70 de 100');
    expect(host.querySelector('generic-disclosure')?.textContent).toContain('Casos básicos');
  });

  // The suite id is never shown (UUID-009): a removed card is labelled instead.
  it('labelsTheSuiteWhenTheCardWasRemoved', () => {
    cards.set([]);
    dryRun.set({ ...IDLE, phase: 'done', dryRunId: 'run-1', result: COMPLETED });
    fixture.detectChanges();

    const disclosure = host.querySelector('generic-disclosure')?.textContent;
    expect(disclosure).toContain('Suite sin nombre');
    expect(disclosure).not.toContain('basicas');
  });

  it('resumesTheSameRunAfterATimeout', () => {
    dryRun.set({ ...IDLE, phase: 'timedOut', dryRunId: 'run-1' });
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('[data-testid="dry-run-resume"] button')?.click();

    expect(storeMock.resume).toHaveBeenCalledTimes(1);
  });

  // The class and methods are validated against the test tree outside the store (HU-8.3-T6/T7),
  // so the section adds those errors to the store reason.
  it('disablesTheButtonWhileACardHasNoClass', () => {
    cards.set([{ ...CARD, className: '' }]);
    fixture.detectChanges();

    expect(startButton().disabled).toBe(true);
    expect(host.textContent).toContain('Corregí los errores de las pruebas');
    startButton().click();
    expect(storeMock.start).not.toHaveBeenCalled();
  });

  it('disablesTheButtonWhenTheClassIsNotInTheTestTree', () => {
    fixture.componentRef.setInput('testFiles', [
      { path: 'tests/src/test/java/com/acme/OtherTest.java', content: 'class OtherTest {}' },
    ]);
    fixture.detectChanges();

    expect(startButton().disabled).toBe(true);
    expect(host.textContent).toContain('Corregí los errores de las pruebas');
  });

  it('disablesTheButtonWhileAMethodsCardHasNoMethods', () => {
    cards.set([{ ...CARD, typeId: 'methods', methods: [] }]);
    fixture.detectChanges();

    expect(startButton().disabled).toBe(true);
  });

  it('showsACardErrorBeforeTheMissingTarget', () => {
    disabledReason.set('noTarget');
    cards.set([{ ...CARD, className: '' }]);
    fixture.detectChanges();

    expect(host.textContent).toContain('Corregí los errores de las pruebas');
    expect(host.textContent).not.toContain('Falta la solución modelo');
  });

  it('showsACardErrorBeforeTheSandboxRejection', () => {
    disabledReason.set('sandboxInvalid');
    cards.set([{ ...CARD, className: '' }]);
    fixture.detectChanges();

    expect(host.textContent).toContain('Corregí los errores de las pruebas');
    expect(host.textContent).not.toContain('validación del Sandbox');
  });

  it('keepsTheStoreReasonWhenItComesFirst', () => {
    disabledReason.set('noProfile');
    cards.set([{ ...CARD, className: '' }]);
    fixture.detectChanges();

    expect(host.textContent).toContain('Elegí un perfil de ejecución');
  });

  it('hintsThatTheResultIsStale', () => {
    dryRun.set({ ...IDLE, phase: 'done', dryRunId: 'run-1', result: COMPLETED });
    stale.set(true);
    fixture.detectChanges();

    expect(host.textContent).toContain('configuración anterior');
  });

  it('keepsPublishingBlockedUntilTheStoreUnlocksIt', () => {
    fixture.detectChanges();
    const publish = (): HTMLButtonElement =>
      host.querySelector<HTMLButtonElement>('button[data-testid="dry-run-publish"]')!;
    expect(publish().disabled).toBe(true);

    canPublish.set(true);
    fixture.detectChanges();

    expect(publish().disabled).toBe(false);
  });

  it('forwardsRateLimitedReasonAndRemainingSecondsToPanel', () => {
    disabledReason.set('rateLimited');
    dryRun.set({
      ...IDLE,
      cooldown: {
        code: 'DRY_RUN_RATE_LIMITED',
        retryAfterSeconds: 45,
        remainingSeconds: 45,
        expiresAt: Date.now() + 45000,
      },
    });
    fixture.detectChanges();

    const start = host.querySelector<HTMLButtonElement>('button[data-testid="dry-run-start"]');
    expect(start?.disabled).toBe(true);
    expect(host.textContent).toContain(
      'Límite de pruebas alcanzado. Podés volver a probar en 45 s.',
    );
  });

  it('forwardsInProgressReasonAndRemainingSecondsToPanel', () => {
    disabledReason.set('inProgress');
    dryRun.set({
      ...IDLE,
      cooldown: {
        code: 'DRY_RUN_IN_PROGRESS',
        retryAfterSeconds: 12,
        remainingSeconds: 12,
        expiresAt: Date.now() + 12000,
      },
    });
    fixture.detectChanges();

    const start = host.querySelector<HTMLButtonElement>('button[data-testid="dry-run-start"]');
    expect(start?.disabled).toBe(true);
    expect(host.textContent).toContain('Hay una prueba en curso. Podés volver a probar en 12 s.');
  });

  it('clearsCooldownAndEnablesStartWhenCountdownReachesZero', () => {
    disabledReason.set('rateLimited');
    dryRun.set({
      ...IDLE,
      cooldown: {
        code: 'DRY_RUN_RATE_LIMITED',
        retryAfterSeconds: 1,
        remainingSeconds: 1,
        expiresAt: Date.now() + 1000,
      },
    });
    fixture.detectChanges();

    expect(startButton().disabled).toBe(true);
    expect(host.textContent).toContain('Límite de pruebas alcanzado');

    // Countdown hits zero, store removes cooldown
    disabledReason.set(null);
    dryRun.set({ ...IDLE, cooldown: null });
    fixture.detectChanges();

    expect(startButton().disabled).toBe(false);
    expect(host.querySelector('[data-testid="dry-run-reason"]')).toBeNull();
  });

  it('handlesBoundaryRemainingSecondsOfOneSecondInSingularForm', () => {
    disabledReason.set('rateLimited');
    dryRun.set({
      ...IDLE,
      cooldown: {
        code: 'DRY_RUN_RATE_LIMITED',
        retryAfterSeconds: 1,
        remainingSeconds: 1,
        expiresAt: Date.now() + 1000,
      },
    });
    fixture.detectChanges();

    expect(startButton().disabled).toBe(true);
    expect(host.textContent).toContain('Podés volver a probar en 1 s.');
  });

  it('forwardsThePublishRequestAndTheStateOfThePublish', () => {
    let emitted = 0;
    fixture.componentInstance.publish.subscribe(() => emitted++);
    canPublish.set(true);
    fixture.componentRef.setInput('publishState', 'published');
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('button[data-testid="dry-run-publish"]')!.click();

    expect(emitted).toBe(1);
    expect(host.textContent).toContain('La corrección quedó publicada');
  });
});
