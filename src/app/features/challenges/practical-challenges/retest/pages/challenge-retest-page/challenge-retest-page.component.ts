import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Subscription, switchMap, takeWhile, tap, timer } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericSpinner,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
import { ToastService } from '../../../../../../core/services/toast.service';

import {
  CreateRetestRequest,
  RetestBatch,
  RetestCandidate,
  isInProgress,
  isOutdated,
} from '../../data-access/challenge-retest.models';
import { ChallengeRetestService } from '../../data-access/challenge-retest.service';
import { RetestBatchComponent } from '../../ui/retest-batch/retest-batch.component';
import { RetestCandidatesComponent } from '../../ui/retest-candidates/retest-candidates.component';

/** Time between two reads of a batch that is still running. */
const POLL_INTERVAL_MS = 3000;

/** Longest reason the backend accepts. */
const MAX_REASON_LENGTH = 2000;

/** What the professor sees when a step failed, as the key of its explanation. */
type FailureKey =
  | 'challengeRetest.candidates.loadFailed'
  | 'challengeRetest.request.failed'
  | 'challengeRetest.request.conflict'
  | 'challengeRetest.request.notFound'
  | 'challengeRetest.batch.loadFailed'
  | 'challengeRetest.ai.failed'
  | 'challengeRetest.confirm.failed';

/**
 * Retest of the submitted attempts of a challenge after its professor changed the tests or the rubric (G05).
 *
 * One page, in the order the professor decides: see the attempts, choose them (or take every outdated one), say
 * why, ask for the batch, watch it run, authorize the AI spend if it is needed and confirm once. Nothing changes a
 * grade until the confirmation, and the page says so before anything else. It is a page and not a modal because
 * the flow is long and the batch outlives the session: the professor can leave and come back.
 *
 * Reads are polled while a batch is running and stop by themselves; a repeated request with the same intention
 * reuses its idempotency key, so a double click or a retry is the same batch.
 */
@Component({
  selector: 'tpi-challenge-retest-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageComponent,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericSpinner,
    GenericSwitch,
    GenericTextarea,
    RetestBatchComponent,
    RetestCandidatesComponent,
    TPipe,
  ],
  template: `
    <app-page
      [title]="'challengeRetest.title' | t"
      [subtitle]="'challengeRetest.subtitle' | t"
      [backLink]="['/challenges', 'practical', 'edit', challengeId()]"
      [backLabel]="'challengeRetest.back' | t"
      [focusTitle]="true"
    >
      <generic-callout tone="info" [title]="'challengeRetest.intro.title' | t">
        {{ 'challengeRetest.intro.body' | t }}
      </generic-callout>

      @if (failure(); as key) {
        <generic-callout tone="danger">{{ key | t }}</generic-callout>
      }

      @if (loading()) {
        <generic-spinner size="sm" [label]="'challengeRetest.candidates.heading' | t" />
      } @else if (loadFailed()) {
        <generic-button variant="secondary" (click)="loadCandidates()">
          {{ 'challengeRetest.candidates.retry' | t }}
        </generic-button>
      } @else if (batch() === null) {
        <section [attr.aria-label]="'challengeRetest.candidates.heading' | t">
          <h2>{{ 'challengeRetest.candidates.heading' | t }}</h2>
          <div class="retest-page__bar">
            <generic-button variant="secondary" (click)="selectOutdated()">
              {{ 'challengeRetest.candidates.selectOutdated' | t }}
            </generic-button>
            <generic-button
              variant="quiet"
              [disabled]="selected().size === 0"
              (click)="clearSelection()"
            >
              {{ 'challengeRetest.candidates.clearSelection' | t }}
            </generic-button>
            <span aria-live="polite">
              {{
                selected().size > 0
                  ? ('challengeRetest.candidates.selectedCount' | t: { count: selected().size })
                  : ('challengeRetest.candidates.noneSelected' | t)
              }}
            </span>
          </div>
          <tpi-retest-candidates
            [candidates]="candidates()"
            [selectedIds]="selected()"
            (selectionChange)="selected.set($event)"
          />

          <generic-textarea
            [label]="'challengeRetest.options.reasonLabel' | t"
            [hint]="'challengeRetest.options.reasonHelp' | t"
            [error]="reasonError()"
            [required]="true"
            [maxLength]="maxReasonLength"
            [showCount]="true"
            [rows]="3"
            [(value)]="reason"
          />
          <generic-switch
            [label]="'challengeRetest.options.rubricLabel' | t"
            [hint]="'challengeRetest.options.rubricHelp' | t"
            [(checked)]="rubricCurrent"
          />
          <generic-switch
            [label]="'challengeRetest.options.reinferLabel' | t"
            [hint]="'challengeRetest.options.reinferHelp' | t"
            [(checked)]="reinfer"
          />
          <generic-button variant="primary" [disabled]="requesting()" (click)="request()">
            {{
              (requesting()
                ? 'challengeRetest.request.submitting'
                : 'challengeRetest.request.submit'
              ) | t
            }}
          </generic-button>
        </section>
      } @else {
        <section [attr.aria-label]="'challengeRetest.batch.heading' | t">
          <h2>{{ 'challengeRetest.batch.heading' | t }}</h2>
          @if (batch(); as current) {
            @if (current.confirmedAt) {
              <generic-callout tone="success">
                {{ 'challengeRetest.confirm.done' | t }}
              </generic-callout>
            }
            <tpi-retest-batch
              [batch]="current"
              [students]="students()"
              [excludedIds]="excluded()"
              [authorizing]="authorizing()"
              [confirming]="confirming()"
              (excludedChange)="excluded.set($event)"
              (authorize)="authorizeAi()"
              (confirm)="confirmOpen.set(true)"
            />
          }
        </section>
      }
    </app-page>

    <generic-confirm-modal
      [(open)]="confirmOpen"
      [title]="'challengeRetest.confirm.title' | t"
      [message]="confirmMessage()"
      [confirmLabel]="'challengeRetest.confirm.submit' | t"
      [cancelLabel]="'challengeRetest.confirm.cancel' | t"
      (confirmed)="confirm()"
    />
  `,
  styles: `
    .retest-page__bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tpi-space-3, 0.75rem);
      margin-block: var(--tpi-space-3, 0.75rem);
    }
  `,
})
export class ChallengeRetestPageComponent {
  private readonly service = inject(ChallengeRetestService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** The challenge, from the route. */
  readonly challengeId = input.required<string>();

  protected readonly maxReasonLength = MAX_REASON_LENGTH;

  protected readonly candidates = signal<readonly RetestCandidate[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set<string>());
  protected readonly excluded = signal<ReadonlySet<string>>(new Set<string>());
  protected readonly reason = signal('');
  protected readonly rubricCurrent = signal(false);
  protected readonly reinfer = signal(false);
  protected readonly batch = signal<RetestBatch | null>(null);
  protected readonly requesting = signal(false);
  protected readonly authorizing = signal(false);
  protected readonly confirming = signal(false);
  protected readonly confirmOpen = signal(false);
  protected readonly failure = signal<FailureKey | null>(null);
  protected readonly reasonError = signal('');

  /** Display name of each attempt, by attempt identifier. */
  protected readonly students = computed<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(
      this.candidates().map(candidate => [
        candidate.attemptId,
        candidate.studentId ?? this.i18n.t('challengeRetest.candidates.unknownStudent'),
      ]),
    ),
  );

  /** What the confirmation says it is about to do, with the counts the professor just saw. */
  protected readonly confirmMessage = computed(() => {
    const counts = this.batch()?.summary;
    return this.i18n.t('challengeRetest.confirm.message', {
      ready: counts?.ready ?? 0,
      rising: counts?.rising ?? 0,
      falling: counts?.falling ?? 0,
      unchanged: counts?.unchanged ?? 0,
    });
  });

  private polling: Subscription | undefined;
  private pendingKey: { readonly body: string; readonly key: string } | undefined;

  constructor() {
    effect(() => {
      const id = this.challengeId();
      untracked(() => {
        if (id) {
          this.loadCandidates();
        }
      });
    });
    this.destroyRef.onDestroy(() => this.polling?.unsubscribe());
  }

  /** Reads the attempts of the challenge. */
  protected loadCandidates(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service
      .candidates(this.challengeId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.candidates.set(response.candidates);
          this.loading.set(false);
          if (this.failure() === 'challengeRetest.candidates.loadFailed') {
            this.failure.set(null);
          }
        },
        error: () => {
          this.loading.set(false);
          this.loadFailed.set(true);
          this.failure.set('challengeRetest.candidates.loadFailed');
        },
      });
  }

  /** Chooses every eligible attempt that was graded with older tests, or older rubric when it is being applied. */
  protected selectOutdated(): void {
    const includeRubric = this.rubricCurrent();
    this.selected.set(
      new Set(
        this.candidates()
          .filter(candidate => isOutdated(candidate, includeRubric))
          .map(candidate => candidate.attemptId),
      ),
    );
  }

  /** Clears the choice, which asks for every outdated attempt. */
  protected clearSelection(): void {
    this.selected.set(new Set<string>());
  }

  /** Asks for the batch, once per intention: the same body reuses the same idempotency key. */
  protected request(): void {
    const reason = this.reason().trim();
    if (reason.length === 0) {
      this.reasonError.set(this.i18n.t('challengeRetest.options.reasonRequired'));
      return;
    }
    this.reasonError.set('');
    const body: CreateRetestRequest = {
      attemptIds: this.selected().size > 0 ? [...this.selected()] : undefined,
      reason,
      llmPolicy: this.reinfer() ? 'REINFER_CHANGED' : 'KEEP',
      rubricMode: this.rubricCurrent() ? 'CURRENT' : 'PINNED',
    };
    const key = this.keyFor(body);
    this.requesting.set(true);
    this.failure.set(null);
    this.service
      .request(this.challengeId(), body, key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.requesting.set(false);
          this.batch.set(created);
          this.watch(created.batchId);
        },
        error: (error: unknown) => {
          this.requesting.set(false);
          this.failure.set(requestFailure(error));
        },
      });
  }

  /** Authorizes the spend of the AI evaluator and keeps watching the batch while it scores. */
  protected authorizeAi(): void {
    const current = this.batch();
    if (current === null) {
      return;
    }
    this.authorizing.set(true);
    this.failure.set(null);
    this.service
      .authorizeAi(this.challengeId(), current.batchId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => {
          this.authorizing.set(false);
          this.batch.set(updated);
          this.watch(updated.batchId);
        },
        error: () => {
          this.authorizing.set(false);
          this.failure.set('challengeRetest.ai.failed');
        },
      });
  }

  /** Confirms the batch once, leaving out the attempts the professor excluded. */
  protected confirm(): void {
    const current = this.batch();
    if (current === null) {
      return;
    }
    this.confirming.set(true);
    this.failure.set(null);
    this.service
      .confirm(this.challengeId(), current.batchId, { excludedAttemptIds: [...this.excluded()] })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: confirmed => {
          this.confirming.set(false);
          this.batch.set(confirmed);
          this.toast.success(this.i18n.t('challengeRetest.confirm.done'));
        },
        error: () => {
          this.confirming.set(false);
          this.failure.set('challengeRetest.confirm.failed');
        },
      });
  }

  /**
   * Reads the batch until nothing can change by itself, then stops.
   * @param batchId the batch to watch
   */
  private watch(batchId: string): void {
    this.polling?.unsubscribe();
    this.polling = timer(0, POLL_INTERVAL_MS)
      .pipe(
        switchMap(() => this.service.batch(this.challengeId(), batchId)),
        tap(read => this.batch.set(read)),
        takeWhile(read => isInProgress(read), true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({ error: () => this.failure.set('challengeRetest.batch.loadFailed') });
  }

  /**
   * Gives a key to an intention: the same body keeps its key so a retry is the same batch, another body gets a new one.
   * @param body what is being asked for
   * @returns the idempotency key
   */
  private keyFor(body: CreateRetestRequest): string {
    const serialized = JSON.stringify(body);
    if (this.pendingKey?.body !== serialized) {
      this.pendingKey = { body: serialized, key: crypto.randomUUID() };
    }
    return this.pendingKey.key;
  }
}

/**
 * Explains why asking for a batch failed.
 * @param error what the request threw
 * @returns the key of the explanation
 */
const requestFailure = (error: unknown): FailureKey => {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 404) {
      return 'challengeRetest.request.notFound';
    }
    if (error.status === 409) {
      return 'challengeRetest.request.conflict';
    }
  }
  return 'challengeRetest.request.failed';
};
