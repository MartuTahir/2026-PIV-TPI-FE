import '@angular/compiler';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injector, signal } from '@angular/core';

import { signalStore } from '@ngrx/signals';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Observable, Subject, of, throwError } from 'rxjs';

import { ApiError, ProblemDetails } from '../../../../../../core/models/problem-details.model';

import { GradingProfile } from '../auto-grading.models';
import { CardErrorsByUid } from '../cards/card-validation';
import { TestCard } from '../cards/test-card.model';
import { compileGradingYaml } from '../compile/compile-grading-yaml';

import { DryRunResult, DryRunStatus, DryRunTarget } from './dry-run.models';
import { DryRunService } from './dry-run.service';
import { DRY_RUN_TARGET } from './dry-run-target.token';
import { withDryRun } from './dry-run.store-slice';
import { sha256Hex } from './sha256-hex';

const PROFILE: GradingProfile = {
  id: 'java21-junit',
  displayName: 'Java 21 + JUnit 5',
  desktopToolchainImage: null,
  cardTypes: [{ id: 'class', label: 'Clase completa', selectors: [] }],
  limits: {
    defaultTimeoutSec: 60,
    maxTimeoutSec: 60,
    timeoutOptionsSec: [60],
    defaultMemoryMb: 512,
    maxMemoryMb: 512,
    memoryOptionsMb: [512],
  },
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

const TARGET: DryRunTarget = {
  source: { repo: 'org/solution', sha: 'a'.repeat(40) },
  tests: { repo: 'org/tests', sha: 'b'.repeat(40), path: 'tests' },
};

const POLL_FIRST_MS = 2000;
const POLL_EVERY_MS = 3000;
const FIVE_MINUTES_MS = 5 * 60 * 1000;

function result(status: DryRunStatus, extra: Partial<DryRunResult> = {}): DryRunResult {
  return {
    dryRunId: 'run-1',
    status,
    configSha256: 'hash',
    createdAt: '2026-10-20T10:00:00Z',
    ...extra,
  };
}

class FakeDryRunService {
  readonly start = vi.fn<(request: unknown) => Observable<unknown>>();
  readonly status = vi.fn<(id: string) => Observable<DryRunResult>>();
}

describe('withDryRun (without TestBed)', () => {
  const deps = {
    selectedProfile: signal<GradingProfile | null>(PROFILE),
    timeoutSec: signal<number | null>(60),
    memoryMb: signal<number | null>(512),
    yamlInvalid: signal(false),
    cards: signal<TestCard[]>([CARD]),
    cardErrors: signal<CardErrorsByUid>({}),
    sandboxInvalid: signal(false),
    challengeId: signal<string | null>('challenge-1'),
  };
  const HostStore = signalStore(withDryRun(deps));

  let service: FakeDryRunService;
  let target: DryRunTarget | null;
  let store: InstanceType<typeof HostStore>;

  const expectedYaml = (): string =>
    compileGradingYaml({
      profileId: PROFILE.id,
      timeoutSec: 60,
      memoryMb: 512,
      cards: [CARD],
    });

  /** Lets the real event loop turn (a native digest) without moving the fake clock. */
  async function until(condition: () => boolean): Promise<void> {
    for (let turn = 0; turn < 200 && !condition(); turn++) {
      await sha256Hex('');
    }
    expect(condition()).toBe(true);
  }

  /** Starts a run and waits for the (real, async) hash and the POST. */
  async function startAndWaitForThePost(): Promise<void> {
    store.start();
    await until(() => service.start.mock.calls.length > 0);
  }

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    deps.selectedProfile.set(PROFILE);
    deps.timeoutSec.set(60);
    deps.memoryMb.set(512);
    deps.yamlInvalid.set(false);
    deps.cards.set([CARD]);
    deps.cardErrors.set({});
    deps.sandboxInvalid.set(false);
    deps.challengeId.set('challenge-1');
    target = TARGET;
    service = new FakeDryRunService();
    service.start.mockReturnValue(
      of({ dryRunId: 'run-1', status: 'QUEUED', configSha256: 'hash' }),
    );
    service.status.mockReturnValue(of(result('QUEUED')));
    const injector = Injector.create({
      providers: [
        HostStore,
        { provide: DryRunService, useValue: service },
        { provide: DRY_RUN_TARGET, useValue: (): DryRunTarget | null => target },
      ],
    });
    store = injector.get(HostStore);
  });

  afterEach(() => {
    store.resetDryRun();
    vi.useRealTimers();
  });

  it('startsIdleAndEnabledWhenEverythingIsReady', () => {
    expect(store.dryRun().phase).toBe('idle');
    expect(store.dryRunDisabledReason()).toBeNull();
    expect(store.canStartDryRun()).toBe(true);
  });

  it('startDoesNotSendWhenTheFormIsInvalid', async () => {
    deps.yamlInvalid.set(true);
    store.start();
    expect(store.dryRunDisabledReason()).toBe('yamlInvalid');

    deps.yamlInvalid.set(false);
    deps.cards.set([]);
    store.start();
    expect(store.dryRunDisabledReason()).toBe('noCards');

    deps.cards.set([CARD]);
    deps.cardErrors.set({ 'uid-1': { points: 'required' } });
    store.start();
    expect(store.dryRunDisabledReason()).toBe('cardErrors');

    deps.cardErrors.set({});
    deps.selectedProfile.set(null);
    store.start();
    expect(store.dryRunDisabledReason()).toBe('noProfile');

    await vi.advanceTimersByTimeAsync(10);
    expect(service.start).not.toHaveBeenCalled();
    expect(store.dryRun().phase).toBe('idle');
  });

  it('startDoesNotSendWhileTheSandboxRejectsTheConfig', async () => {
    deps.sandboxInvalid.set(true);
    store.start();

    expect(store.dryRunDisabledReason()).toBe('sandboxInvalid');
    expect(store.canStartDryRun()).toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    expect(service.start).not.toHaveBeenCalled();

    deps.sandboxInvalid.set(false);
    expect(store.dryRunDisabledReason()).toBeNull();
  });

  it('localCardErrorsComeBeforeTheSandboxRejection', () => {
    deps.sandboxInvalid.set(true);
    deps.cardErrors.set({ 'uid-1': { points: 'required' } });

    expect(store.dryRunDisabledReason()).toBe('cardErrors');
  });

  it('startDoesNotSendWithoutATarget', async () => {
    target = null;
    store.start();

    expect(store.dryRunDisabledReason()).toBe('noTarget');
    await vi.advanceTimersByTimeAsync(10);
    expect(service.start).not.toHaveBeenCalled();
    expect(store.dryRun().phase).toBe('idle');
  });

  it('startKeepsTheDryRunIdAndTheSentHash', async () => {
    await startAndWaitForThePost();

    expect(service.start).toHaveBeenCalledWith({ gradingConfig: expectedYaml(), ...TARGET });
    expect(store.dryRun().phase).toBe('polling');
    expect(store.dryRun().dryRunId).toBe('run-1');
    expect(store.dryRun().sentConfigHash).toBe(await sha256Hex(expectedYaml()));
    expect(store.dryRunDisabledReason()).toBe('inFlight');
    expect(store.isDryRunStale()).toBe(false);

    deps.timeoutSec.set(null);
    expect(store.isDryRunStale()).toBe(true);
  });

  it('startIgnoresASecondCallWhileARunIsInFlight', async () => {
    store.start();
    store.start();
    await until(() => service.start.mock.calls.length > 0);

    store.start();
    expect(service.start).toHaveBeenCalledTimes(1);
  });

  it('pollsEveryThreeSecondsAndStopsOnCompleted', async () => {
    const completed = result('COMPLETED', {
      score: { earned: 100, max: 100 },
      compilation: { status: 'OK' },
      suites: [],
      tests: [],
    });
    service.status
      .mockReturnValueOnce(of(result('QUEUED')))
      .mockReturnValueOnce(of(result('RUNNING')))
      .mockReturnValue(of(completed));
    await startAndWaitForThePost();

    await vi.advanceTimersByTimeAsync(POLL_FIRST_MS - 1);
    expect(service.status).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(service.status).toHaveBeenCalledTimes(1);
    expect(service.status).toHaveBeenLastCalledWith('run-1');
    expect(store.dryRun().result?.status).toBe('QUEUED');
    expect(store.dryRun().phase).toBe('polling');

    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS);
    expect(service.status).toHaveBeenCalledTimes(2);
    expect(store.dryRun().result?.status).toBe('RUNNING');

    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS);
    expect(service.status).toHaveBeenCalledTimes(3);
    expect(store.dryRun().phase).toBe('done');
    expect(store.dryRun().result).toEqual(completed);

    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 5);
    expect(service.status).toHaveBeenCalledTimes(3);
  });

  it.each<DryRunStatus>(['TIMEOUT', 'MEMORY_LIMIT', 'INTERNAL_ERROR'])(
    'stopsOnTimeoutMemoryLimitAndInternalError (%s)',
    async status => {
      service.status.mockReturnValue(of(result(status)));
      await startAndWaitForThePost();

      await vi.advanceTimersByTimeAsync(POLL_FIRST_MS);
      expect(store.dryRun().phase).toBe('done');
      expect(store.dryRun().result?.status).toBe(status);

      await vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 3);
      expect(service.status).toHaveBeenCalledTimes(1);
    },
  );

  it('threeConsecutiveNetworkErrorsMoveToFailed', async () => {
    const offline = (): Observable<DryRunResult> =>
      throwError(() => new HttpErrorResponse({ status: 0 }));
    service.status
      .mockReturnValueOnce(offline())
      .mockReturnValueOnce(offline())
      .mockReturnValueOnce(of(result('RUNNING')))
      .mockReturnValue(offline());
    await startAndWaitForThePost();

    await vi.advanceTimersByTimeAsync(POLL_FIRST_MS + POLL_EVERY_MS * 3);
    expect(service.status).toHaveBeenCalledTimes(4);
    expect(store.dryRun().phase).toBe('polling');

    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 2);
    expect(service.status).toHaveBeenCalledTimes(6);
    expect(store.dryRun().phase).toBe('failed');
    expect(store.dryRun().error?.kind).toBe('poll');
    expect(store.dryRun().dryRunId).toBe('run-1');

    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 3);
    expect(service.status).toHaveBeenCalledTimes(6);
  });

  it('retryAfterAFailedPollResumesWithTheSameDryRunId', async () => {
    service.status.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await startAndWaitForThePost();
    await vi.advanceTimersByTimeAsync(POLL_FIRST_MS + POLL_EVERY_MS * 2);
    expect(store.dryRun().phase).toBe('failed');

    service.status.mockReturnValue(of(result('COMPLETED')));
    store.resume();
    expect(store.dryRun().phase).toBe('polling');
    expect(store.dryRun().error).toBeNull();

    await vi.advanceTimersByTimeAsync(POLL_FIRST_MS);
    expect(store.dryRun().phase).toBe('done');
    expect(service.status).toHaveBeenLastCalledWith('run-1');
  });

  it('afterFiveMinutesMovesToTimedOutAndResumeContinues', async () => {
    service.status.mockReturnValue(of(result('RUNNING')));
    await startAndWaitForThePost();

    await vi.advanceTimersByTimeAsync(FIVE_MINUTES_MS - 1000);
    expect(store.dryRun().phase).toBe('polling');

    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS + 1000);
    expect(store.dryRun().phase).toBe('timedOut');
    const callsWhenTimedOut = service.status.mock.calls.length;

    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 3);
    expect(service.status).toHaveBeenCalledTimes(callsWhenTimedOut);

    service.status.mockReturnValue(of(result('COMPLETED')));
    store.resume();
    expect(store.dryRun().phase).toBe('polling');
    expect(store.dryRun().dryRunId).toBe('run-1');

    await vi.advanceTimersByTimeAsync(POLL_FIRST_MS);
    expect(store.dryRun().phase).toBe('done');
    expect(store.dryRun().result?.status).toBe('COMPLETED');
  });

  it('resetCancelsThePolling', async () => {
    await startAndWaitForThePost();
    await vi.advanceTimersByTimeAsync(POLL_FIRST_MS);
    expect(service.status).toHaveBeenCalledTimes(1);

    store.resetDryRun();
    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 4);

    expect(service.status).toHaveBeenCalledTimes(1);
    expect(store.dryRun().phase).toBe('idle');
    expect(store.dryRun().dryRunId).toBeNull();
  });

  it('resetWhileSubmittingDiscardsTheLateAnswer', async () => {
    const late = new Subject<unknown>();
    service.start.mockReturnValue(late);
    await startAndWaitForThePost();

    store.resetDryRun();
    late.next({ dryRunId: 'run-9', status: 'QUEUED', configSha256: 'x' });
    await vi.advanceTimersByTimeAsync(POLL_FIRST_MS * 2);

    expect(store.dryRun().phase).toBe('idle');
    expect(service.status).not.toHaveBeenCalled();
  });

  it('a400WithAFieldIsProjectedOnThatField', async () => {
    service.start.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              detail: 'Invalid request',
              errors: [{ field: 'gradingConfig', code: 'VALIDATION_REQUIRED' }],
            },
          }),
      ),
    );
    await startAndWaitForThePost();

    expect(store.dryRun().phase).toBe('failed');
    expect(store.dryRun().dryRunId).toBeNull();
    expect(store.dryRun().error).toEqual({
      kind: 'validation',
      field: 'gradingConfig',
      detail: 'Invalid request',
    });
  });

  it('a429KeepsTheRetryAfter', async () => {
    service.start.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 429,
            headers: new HttpHeaders({ 'Retry-After': '42' }),
            error: { detail: 'slow down' },
          }),
      ),
    );
    await startAndWaitForThePost();

    expect(store.dryRun().error).toEqual({ kind: 'rateLimited', retryAfterSeconds: 42 });
  });

  it('a429ThroughTheAuthInterceptorKeepsTheRetryAfterOfTheProblem', async () => {
    // The auth interceptor drops the headers; the Sandbox also sends the wait in
    // `params.retryAfterSeconds` (DryRunChallengeLimitIntegrationTest in tpi-sandbox).
    const problem: ProblemDetails & { params: Record<string, unknown> } = {
      type: 'https://errors.example/sandbox-dry-run-rate-limited',
      title: 'Too many',
      status: 429,
      detail: 'Hourly dry-run limit reached; try again later.',
      instance: '/x',
      requestId: 'r',
      params: { retryAfterSeconds: 90 },
    };
    service.start.mockReturnValue(throwError(() => new ApiError(problem, null)));
    await startAndWaitForThePost();

    expect(store.dryRun().error).toEqual({ kind: 'rateLimited', retryAfterSeconds: 90 });
  });

  it('aFailedHashMovesToFailedInsteadOfStayingInFlight', async () => {
    // `crypto.subtle` rejects outside a secure context (plain http on a non-localhost host).
    vi.spyOn(crypto.subtle, 'digest').mockRejectedValueOnce(new Error('insecure context'));
    store.start();
    await until(() => store.dryRun().phase !== 'submitting');

    expect(store.dryRun().phase).toBe('failed');
    expect(store.dryRun().error).toEqual({ kind: 'unavailable' });
    expect(service.start).not.toHaveBeenCalled();
    expect(store.dryRunDisabledReason()).toBeNull();
  });

  it('a403MeansNoPermissionAndA503MeansTryAgain', async () => {
    service.start.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 403, error: {} })),
    );
    await startAndWaitForThePost();
    expect(store.dryRun().error).toEqual({ kind: 'permission' });

    store.resetDryRun();
    service.start.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
    store.start();
    await until(() => store.dryRun().error !== null);
    expect(store.dryRun().error).toEqual({ kind: 'unavailable' });
  });

  describe('canPublishCorrection', () => {
    async function finishWith(extra: Partial<DryRunResult>): Promise<void> {
      service.status.mockReturnValue(of(result('COMPLETED', extra)));
      await startAndWaitForThePost();
      await vi.advanceTimersByTimeAsync(POLL_FIRST_MS);
      expect(store.dryRun().phase).toBe('done');
    }

    it('isFalseBeforeAnyRun', () => {
      expect(store.canPublishCorrection()).toBe(false);
    });

    it('isTrueWhenTheRunScoredFullMarksOnTheCurrentYaml', async () => {
      await finishWith({ score: { earned: 100, max: 100 } });

      expect(store.canPublishCorrection()).toBe(true);
    });

    it('isFalseWhenTheScoreIsNotFull', async () => {
      await finishWith({ score: { earned: 90, max: 100 } });

      expect(store.canPublishCorrection()).toBe(false);
    });

    it('isFalseWhenTheResultHasNoScore', async () => {
      await finishWith({});

      expect(store.canPublishCorrection()).toBe(false);
    });

    it('isFalseOnceTheFormChangedSinceTheRun', async () => {
      await finishWith({ score: { earned: 100, max: 100 } });

      deps.timeoutSec.set(null);

      expect(store.canPublishCorrection()).toBe(false);
    });

    it('isFalseWhenTheRunDidNotComplete', async () => {
      service.status.mockReturnValue(of(result('TIMEOUT', { score: { earned: 100, max: 100 } })));
      await startAndWaitForThePost();
      await vi.advanceTimersByTimeAsync(POLL_FIRST_MS);

      expect(store.canPublishCorrection()).toBe(false);
    });
  });
});
