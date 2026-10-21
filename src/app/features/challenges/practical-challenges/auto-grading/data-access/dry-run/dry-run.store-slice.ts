import { DestroyRef, Signal, computed, inject } from '@angular/core';

import {
  patchState,
  signalStoreFeature,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import {
  EMPTY,
  Subscription,
  catchError,
  defer,
  exhaustMap,
  map,
  of,
  pipe,
  switchMap,
  takeWhile,
  timer,
} from 'rxjs';

import { GradingProfile } from '../auto-grading.models';
import { CardErrorsByUid } from '../cards/card-validation';
import { TestCard } from '../cards/test-card.model';
import { compileGradingYaml } from '../compile/compile-grading-yaml';

import { DryRunError, toDryRunError } from './dry-run-error';
import { DryRunResult, isTerminalDryRunStatus } from './dry-run.models';
import { DryRunService } from './dry-run.service';
import { DRY_RUN_TARGET, NO_DRY_RUN_TARGET } from './dry-run-target.token';
import { sha256Hex } from './sha256-hex';

/**
 * Wait before the first status query.
 */
export const DRY_RUN_FIRST_POLL_MS = 2000;

/**
 * Time between status queries.
 */
export const DRY_RUN_POLL_EVERY_MS = 3000;

/**
 * Time after which the screen stops polling by itself and offers to keep waiting.
 */
export const DRY_RUN_MAX_WAIT_MS = 5 * 60 * 1000;

/**
 * Status queries that may fail in a row before the polling gives up.
 */
export const DRY_RUN_MAX_POLL_FAILURES = 3;

/**
 * Where a dry-run is: nothing sent, request in flight, waiting for the result, finished, failed
 * (request or polling) or waiting too long.
 */
export type DryRunPhase = 'idle' | 'submitting' | 'polling' | 'done' | 'failed' | 'timedOut';

/**
 * Why the dry-run button is disabled, as a code the UI translates.
 */
export type DryRunDisabledReason =
  | 'noProfile'
  | 'yamlInvalid'
  | 'noCards'
  | 'cardErrors'
  | 'sandboxInvalid'
  | 'noTarget'
  | 'inFlight';

/**
 * State of the dry-run of the current form.
 */
export interface DryRunState {
  readonly phase: DryRunPhase;
  readonly dryRunId: string | null;
  /** SHA-256 of the `grading.yml` that was sent. */
  readonly sentConfigHash: string | null;
  /** The `grading.yml` that was sent, to tell whether the form changed since. */
  readonly sentYaml: string | null;
  readonly result: DryRunResult | null;
  readonly error: DryRunError | null;
  /** Epoch milliseconds when the current wait began. */
  readonly startedAt: number | null;
}

const initialDryRunState: DryRunState = {
  phase: 'idle',
  dryRunId: null,
  sentConfigHash: null,
  sentYaml: null,
  result: null,
  error: null,
  startedAt: null,
};

/**
 * What the slice reads from the rest of the auto-grading store.
 */
export interface DryRunDependencies {
  readonly selectedProfile: Signal<GradingProfile | null>;
  readonly timeoutSec: Signal<number | null>;
  readonly memoryMb: Signal<number | null>;
  readonly yamlInvalid: Signal<boolean>;
  readonly cards: Signal<TestCard[]>;
  readonly cardErrors: Signal<CardErrorsByUid>;
  /** The last Sandbox validation (HU-8.3-T9) answered `invalid`. */
  readonly sandboxInvalid: Signal<boolean>;
  /** Challenge being edited, used to resolve the model solution (`DRY_RUN_TARGET`). */
  readonly challengeId: Signal<string | null>;
}

/**
 * SignalStore feature with the "Probar con la solución modelo" dry-run: the request, the polling
 * of its status and the result. Compose it with `withFeature(store => withDryRun({...}))`.
 * @param deps signals of the form the dry-run reads
 * @returns the store feature
 */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- NgRx infers the feature type
export function withDryRun(deps: DryRunDependencies) {
  return signalStoreFeature(
    withState<{ dryRun: DryRunState }>({ dryRun: initialDryRunState }),
    withComputed(store => {
      const dryRunYaml = computed(() => {
        const profile = deps.selectedProfile();
        return profile
          ? compileGradingYaml({
              profileId: profile.id,
              timeoutSec: deps.timeoutSec(),
              memoryMb: deps.memoryMb(),
              cards: deps.cards(),
            })
          : null;
      });
      const target = inject(DRY_RUN_TARGET, { optional: true }) ?? NO_DRY_RUN_TARGET;

      const dryRunDisabledReason = computed((): DryRunDisabledReason | null => {
        const phase = store.dryRun().phase;
        if (phase === 'submitting' || phase === 'polling') {
          return 'inFlight';
        }
        if (!deps.selectedProfile()) {
          return 'noProfile';
        }
        if (deps.yamlInvalid()) {
          return 'yamlInvalid';
        }
        if (deps.cards().length === 0) {
          return 'noCards';
        }
        if (Object.values(deps.cardErrors()).some(errors => Object.keys(errors).length > 0)) {
          return 'cardErrors';
        }
        if (deps.sandboxInvalid()) {
          return 'sandboxInvalid';
        }
        const challengeId = deps.challengeId();
        return challengeId !== null && target(challengeId) !== null ? null : 'noTarget';
      });

      return {
        dryRunYaml,
        dryRunDisabledReason,
        canStartDryRun: computed(() => dryRunDisabledReason() === null),
        /**
         * The correction can be published (HU-9.3-T4): the last dry-run finished with full marks
         * on the `grading.yml` that is in the form now, so a perfect run of an older draft never
         * unlocks it.
         */
        canPublishCorrection: computed(() => {
          const { phase, result, sentYaml } = store.dryRun();
          const score = result?.score;
          return (
            phase === 'done' &&
            result?.status === 'COMPLETED' &&
            sentYaml !== null &&
            sentYaml === dryRunYaml() &&
            score !== undefined &&
            score.max > 0 &&
            score.earned === score.max
          );
        }),
        /** The result belongs to a `grading.yml` other than the one in the form now. */
        isDryRunStale: computed(() => {
          const sent = store.dryRun().sentYaml;
          return sent !== null && sent !== dryRunYaml();
        }),
      };
    }),
    withMethods(store => {
      const service = inject(DryRunService);
      const target = inject(DRY_RUN_TARGET, { optional: true }) ?? NO_DRY_RUN_TARGET;
      let submission: Subscription | null = null;

      const patch = (changes: Partial<DryRunState>): void =>
        patchState(store, { dryRun: { ...store.dryRun(), ...changes } });

      const poll = rxMethod<string | null>(
        pipe(
          switchMap(dryRunId => {
            if (dryRunId === null) {
              return EMPTY;
            }
            return defer(() => {
              let failures = 0;
              return timer(DRY_RUN_FIRST_POLL_MS, DRY_RUN_POLL_EVERY_MS).pipe(
                exhaustMap(() => {
                  const startedAt = store.dryRun().startedAt ?? Date.now();
                  if (Date.now() - startedAt >= DRY_RUN_MAX_WAIT_MS) {
                    patch({ phase: 'timedOut' });
                    return of(true);
                  }
                  return service.status(dryRunId).pipe(
                    map(result => {
                      failures = 0;
                      const finished = isTerminalDryRunStatus(result.status);
                      patch({ result, ...(finished && { phase: 'done' as const }) });
                      return finished;
                    }),
                    catchError(() => {
                      failures += 1;
                      if (failures < DRY_RUN_MAX_POLL_FAILURES) {
                        return of(false);
                      }
                      patch({ phase: 'failed', error: { kind: 'poll' } });
                      return of(true);
                    }),
                  );
                }),
                takeWhile(stop => !stop, true),
              );
            });
          }),
        ),
      );

      const cancel = (): void => {
        submission?.unsubscribe();
        submission = null;
        poll(null);
      };
      inject(DestroyRef).onDestroy(cancel);

      return {
        /**
         * Sends the `grading.yml` of the form to the model solution and starts polling its status.
         * It does nothing while the button is disabled (invalid form, no target, run in flight).
         */
        start(): void {
          const challengeId = store.dryRunDisabledReason() === null ? deps.challengeId() : null;
          const dryRunTarget = challengeId === null ? null : target(challengeId);
          const gradingConfig = store.dryRunYaml();
          if (dryRunTarget === null || gradingConfig === null) {
            return;
          }

          cancel();
          patchState(store, {
            dryRun: {
              ...initialDryRunState,
              phase: 'submitting',
              sentYaml: gradingConfig,
              startedAt: Date.now(),
            },
          });

          const current = (submission = new Subscription());
          void sha256Hex(gradingConfig).then(
            sentConfigHash => {
              if (current.closed) {
                return;
              }
              patch({ sentConfigHash });
              current.add(
                service.start({ gradingConfig, ...dryRunTarget }).subscribe({
                  next: accepted => {
                    patch({
                      phase: 'polling',
                      dryRunId: accepted.dryRunId,
                      startedAt: Date.now(),
                    });
                    poll(accepted.dryRunId);
                  },
                  error: (error: unknown) =>
                    patch({ phase: 'failed', error: toDryRunError(error) }),
                }),
              );
            },
            // Without a hash nothing is sent: leave `submitting` so the button is enabled again.
            () => {
              if (!current.closed) {
                patch({ phase: 'failed', error: { kind: 'unavailable' } });
              }
            },
          );
        },

        /**
         * Keeps waiting for the same dry-run after the polling failed or ran out of time.
         */
        resume(): void {
          const { phase, dryRunId } = store.dryRun();
          if (dryRunId === null || (phase !== 'failed' && phase !== 'timedOut')) {
            return;
          }
          patch({ phase: 'polling', error: null, startedAt: Date.now() });
          poll(dryRunId);
        },

        /**
         * Forgets the dry-run and cancels its request and polling.
         */
        resetDryRun(): void {
          cancel();
          patchState(store, { dryRun: initialDryRunState });
        },
      };
    }),
  );
}
