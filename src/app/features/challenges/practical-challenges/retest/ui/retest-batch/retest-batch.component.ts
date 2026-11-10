import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericSpinner,
  GenericStat,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../../../core/pagination';
import {
  RetestBatch,
  RetestChange,
  awaitsAiAuthorization,
  canConfirm,
  canRetry,
  isInProgress,
} from '../../data-access/challenge-retest.models';
import { RetestAttempt, RetestStudent, attemptOf } from '../../data-access/challenge-retest.view';

/** Badge tone of each way a grade can move. */
const CHANGE_TONES: Readonly<Record<RetestChange, 'success' | 'danger' | 'neutral' | 'primary'>> = {
  UP: 'success',
  DOWN: 'danger',
  SAME: 'neutral',
  NEW: 'primary',
  UNKNOWN: 'neutral',
};

/**
 * What a retest batch decided so far: the summary the professor decides on, the attempts with their previous and
 * proposed grade, the AI spend that waits for an authorization and the confirmation.
 *
 * Presentational: it shows the batch and reports what the professor does. Nothing is applied from here; the page
 * owns the calls and the confirmation modal.
 */
@Component({
  selector: 'tpi-retest-batch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericSpinner,
    GenericStat,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  template: `
    @if (aiRunning()) {
      <generic-callout tone="info">
        <generic-spinner size="sm" [label]="'challengeRetest.ai.running' | t" />
        {{ 'challengeRetest.ai.running' | t }}
      </generic-callout>
    } @else if (running()) {
      <generic-callout tone="info">
        <generic-spinner size="sm" [label]="'challengeRetest.batch.running' | t" />
        {{ 'challengeRetest.batch.running' | t }}
      </generic-callout>
    }

    @if (summary(); as counts) {
      <div
        class="retest-batch__stats"
        role="group"
        [attr.aria-label]="'challengeRetest.batch.heading' | t"
      >
        <generic-stat [label]="'challengeRetest.batch.summary.total' | t" [value]="counts.total" />
        <generic-stat
          [label]="'challengeRetest.batch.summary.rising' | t"
          [value]="counts.rising"
          tone="success"
        />
        <generic-stat
          [label]="'challengeRetest.batch.summary.falling' | t"
          [value]="counts.falling"
          tone="danger"
        />
        <generic-stat
          [label]="'challengeRetest.batch.summary.unchanged' | t"
          [value]="counts.unchanged"
        />
        @if (counts.noLongerCompiling > 0) {
          <generic-stat
            [label]="'challengeRetest.batch.summary.noLongerCompiling' | t"
            [value]="counts.noLongerCompiling"
            tone="danger"
          />
        }
        @if (counts.firstGraded > 0) {
          <generic-stat
            [label]="'challengeRetest.batch.summary.firstGraded' | t"
            [value]="counts.firstGraded"
            tone="primary"
          />
        }
        <generic-stat
          [label]="'challengeRetest.batch.summary.failed' | t"
          [value]="counts.failed"
        />
        <generic-stat
          [label]="'challengeRetest.batch.summary.skipped' | t"
          [value]="counts.skipped"
        />
      </div>

      @if (needsAiAuthorization()) {
        <generic-callout tone="warning" [title]="'challengeRetest.ai.title' | t" [live]="true">
          {{ 'challengeRetest.ai.body' | t: { attempts: aiAttemptsText(), calls: aiCallsText() } }}
          <generic-button
            action
            variant="gold"
            [disabled]="authorizing()"
            (click)="authorize.emit()"
          >
            {{ authorizing() ? ('challengeRetest.ai.authorizing' | t) : aiAuthorizeText() }}
          </generic-button>
        </generic-callout>
      }
    }

    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      rowKey="id"
      [(pageSize)]="pageSize"
      [pageSizeOptions]="pageSizeOptions"
      allowCustomPageSize
      [caption]="'challengeRetest.batch.heading' | t"
      [emptyMessage]="'challengeRetest.candidates.empty' | t"
    >
      <ng-template genericTableCell="student" let-row>
        <span>{{ row['student'] }}</span>
        @if (row['studentNumber']) {
          <span class="retest-batch__detail">
            {{ 'challengeRetest.candidates.studentNumber' | t: { number: row['studentNumber'] } }}
          </span>
        }
      </ng-template>
      <ng-template genericTableCell="attempt" let-row>
        @if (row['attempt']) {
          <span>{{ row['attempt'] }}</span>
        }
        @if (row['submitted']) {
          <span class="retest-batch__detail">{{ row['submitted'] }}</span>
        }
        @if (row['countsForGrade']) {
          <generic-badge tone="primary">
            {{ 'challengeRetest.attempt.countsForGrade' | t }}
          </generic-badge>
        }
      </ng-template>
      <ng-template genericTableCell="change" let-row>
        <generic-badge [tone]="tone(row['change'] + '')">
          {{ 'challengeRetest.batch.change.' + row['change'] | t }}
        </generic-badge>
      </ng-template>
      <ng-template genericTableCell="status" let-row>
        @if (row['reason']) {
          {{ 'challengeRetest.skipReason.' + row['reason'] | t }}
        } @else {
          {{ 'challengeRetest.batch.status.' + row['status'] | t }}
        }
        @if (row['ai']) {
          <br />
          <generic-badge tone="gold">
            {{ 'challengeRetest.batch.aiState.' + row['ai'] | t }}
          </generic-badge>
        }
        @if (row['detail']) {
          <span class="retest-batch__detail">{{ row['detail'] }}</span>
        }
        @if (row['retryable']) {
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="retryingId() === row['id']"
            [ariaLabel]="row['retryLabel'] + ''"
            (click)="retry.emit(row['id'] + '')"
          >
            {{ 'challengeRetest.batch.retry' | t }}
          </generic-button>
        }
      </ng-template>
      <ng-template genericTableCell="exclude" let-row>
        @if (row['excludable']) {
          <generic-checkbox
            [label]="'challengeRetest.batch.column.exclude' | t"
            [description]="row['excludeContext'] + ''"
            [checked]="excludedIds().has(row['id'] + '')"
            (checkedChange)="toggleExclusion(row['id'] + '', $event)"
          />
        }
      </ng-template>
    </generic-table>

    @if (confirmable()) {
      <generic-button variant="primary" [disabled]="confirming()" (click)="confirm.emit()">
        {{ 'challengeRetest.confirm.button' | t }}
      </generic-button>
    }
  `,
  styles: `
    .retest-batch__stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: var(--tpi-space-3, 0.75rem);
      margin-block: var(--tpi-space-4, 1rem);
    }

    .retest-batch__detail {
      display: block;
      margin-block-start: var(--tpi-space-1, 0.25rem);
      color: var(--text-muted);
      font-size: var(--fs-small);
    }
  `,
})
export class RetestBatchComponent {
  protected readonly pageSize = persistedPageSize(PAGE_SIZE.dense);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;

  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  /** The batch with its summary and attempts. */
  readonly batch = input.required<RetestBatch>();

  /** Name and legajo of each attempt, by attempt identifier. */
  readonly students = input<ReadonlyMap<string, RetestStudent>>(new Map());

  /** Which attempt of its student each row is, by attempt identifier. */
  readonly attempts = input<ReadonlyMap<string, RetestAttempt>>(new Map());

  /** The attempts the professor leaves out of the confirmation. */
  readonly excludedIds = input<ReadonlySet<string>>(new Set<string>());

  /** Whether the spend of the AI evaluator is being authorized. */
  readonly authorizing = input(false);

  /** Whether the batch is being confirmed. */
  readonly confirming = input(false);

  /** The attempt whose retry is in flight, if any. */
  readonly retryingId = input<string | null>(null);

  /** The professor authorizes the spend of the AI evaluator. */
  readonly authorize = output<void>();

  /** The professor sends a failed attempt back to the queue. */
  readonly retry = output<string>();

  /** The professor asks to confirm the batch. */
  readonly confirm = output<void>();

  /** The professor changes the attempts left out. */
  readonly excludedChange = output<ReadonlySet<string>>();

  protected readonly summary = computed(() => this.batch().summary);
  protected readonly running = computed(() => isInProgress(this.batch()));
  protected readonly aiRunning = computed(() =>
    (this.batch().items ?? []).some(item => item.aiState === 'RUNNING'),
  );
  protected readonly needsAiAuthorization = computed(() => awaitsAiAuthorization(this.batch()));
  protected readonly confirmable = computed(() => canConfirm(this.batch()));

  /** Attempts that wait for the AI authorization, in words with their singular ("1 intento"). */
  protected readonly aiAttemptsText = computed(() =>
    this.countedAi('attempts', this.summary()?.awaitingAi ?? 0),
  );

  /** Calls to the AI evaluator, in words with their singular ("1 llamada"). */
  protected readonly aiCallsText = computed(() =>
    this.countedAi('calls', this.summary()?.aiCalls ?? 0),
  );

  /** Label of the authorize button, in words with the singular of its one call. */
  protected readonly aiAuthorizeText = computed(() =>
    this.countedAi('authorize', this.summary()?.aiCalls ?? 0),
  );

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    const columns: GenericTableColumn[] = [
      {
        key: 'student',
        header: this.i18n.t('challengeRetest.batch.column.student'),
        sortable: true,
      },
      { key: 'attempt', header: this.i18n.t('challengeRetest.batch.column.attempt') },
      {
        key: 'previous',
        header: this.i18n.t('challengeRetest.batch.column.previous'),
        align: 'right',
      },
      {
        key: 'proposed',
        header: this.i18n.t('challengeRetest.batch.column.proposed'),
        align: 'right',
      },
      { key: 'change', header: this.i18n.t('challengeRetest.batch.column.change') },
      { key: 'status', header: this.i18n.t('challengeRetest.batch.column.status') },
    ];
    if (this.batch().confirmedAt == null) {
      columns.push({ key: 'exclude', header: this.i18n.t('challengeRetest.batch.column.exclude') });
    }
    return columns;
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    const directory = this.attempts();
    return (this.batch().items ?? []).map(item => {
      const student = this.students().get(item.attemptId);
      const attempt = attemptOf(directory, item);
      const studentName = student?.name ?? this.i18n.t('challengeRetest.candidates.unknownStudent');
      const attemptLabel = this.attemptText(attempt);
      const excludeContext = attemptLabel ? `${studentName} · ${attemptLabel}` : studentName;
      return {
        id: item.attemptId,
        student: studentName,
        studentNumber: student?.studentNumber ?? null,
        attempt: attemptLabel,
        submitted: attempt.submittedAt
          ? this.i18n.t('challengeRetest.attempt.submitted', {
              date: this.format.date(attempt.submittedAt),
            })
          : null,
        countsForGrade: attempt.countsForGrade === true,
        excludeContext,
        retryLabel: attemptLabel
          ? this.i18n.t('challengeRetest.batch.retryOneAttempt', {
              student: studentName,
              attempt: attemptLabel,
            })
          : this.i18n.t('challengeRetest.batch.retryOne', { student: studentName }),
        previous: item.previousQuality == null ? '—' : item.previousQuality.toFixed(2),
        proposed:
          item.proposedQuality == null
            ? this.i18n.t('challengeRetest.batch.noNewGrade')
            : item.proposedQuality.toFixed(2),
        change: item.change,
        status: item.status,
        reason: item.reasonCode,
        ai: item.aiState,
        detail: item.failureDetail,
        retryable: this.batch().confirmedAt == null && canRetry(item),
        excludable: this.batch().confirmedAt == null && item.proposedQuality != null,
      };
    });
  });

  /**
   * Badge tone of the way a grade moves.
   * @param change how the grade would move
   * @returns the tone, which never relies on color alone because the badge also says the word
   */
  protected tone(change: string): 'success' | 'danger' | 'neutral' | 'primary' {
    return CHANGE_TONES[change as RetestChange] ?? 'neutral';
  }

  /**
   * A count of the AI callout in words, with its singular when the count is one.
   * @param key the key under `challengeRetest.ai`, which has a `*One` sibling
   * @param count the amount
   * @returns the translated text
   */
  private countedAi(key: 'attempts' | 'calls' | 'authorize', count: number): string {
    this.i18n.lang();
    return this.i18n.t(`challengeRetest.ai.${key}${count === 1 ? 'One' : ''}`, { count });
  }

  /**
   * Names the attempt inside its student's submissions, or nothing when the backend did not send its ordinal.
   * @param attempt the attempt label
   * @returns "Intento 2 de 2", "Intento 2" or an empty text
   */
  private attemptText(attempt: RetestAttempt): string {
    if (attempt.ordinal === null) {
      return '';
    }
    return attempt.total === null
      ? this.i18n.t('challengeRetest.attempt.ordinal', { ordinal: attempt.ordinal })
      : this.i18n.t('challengeRetest.attempt.ordinalOf', {
          ordinal: attempt.ordinal,
          total: attempt.total,
        });
  }

  /**
   * Adds or removes an attempt from the ones left out.
   * @param attemptId the attempt
   * @param excluded whether it is left out now
   */
  protected toggleExclusion(attemptId: string, excluded: boolean): void {
    const next = new Set(this.excludedIds());
    if (excluded) {
      next.add(attemptId);
    } else {
      next.delete(attemptId);
    }
    this.excludedChange.emit(next);
  }
}
