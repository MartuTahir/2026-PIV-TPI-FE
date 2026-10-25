import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericDrawer,
  GenericSpinner,
  GenericSubtitle,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';
import {
  StatementTextPipe,
  StatementViewComponent,
} from '../../ui/statement-view/statement-view.component';

import {
  formatCents,
  formatInScale,
  GradeScale,
  toScaleCents,
  toStoredCents,
} from '../../data-access/grade-scale';
import {
  earliestDueAt,
  formatTimeLeft,
  isCorrectionExpired,
} from '../../data-access/correction-deadline';
import {
  CorrectionHistoryEntry,
  PendingCorrection,
} from '../../data-access/manual-correction.models';
import {
  CORRECTION_HISTORY_AVAILABLE,
  ManualCorrectionService,
} from '../../data-access/manual-correction.service';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';
import { IntegrityFlagsBadgeComponent } from '../../ui/integrity-flags-badge.component';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { errorStatus } from '../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../core/i18n';

/** The two decimals the service keeps for every score (CI-69). */
const MAX_DECIMALS = 2;

/** Minimum characters required for a reason when modifying an already settled grade (HU34). */
export const MIN_REASON_LENGTH = 10;

/** Statuses after which the answer is no longer this professor's to grade. */
const STALE_STATUSES = new Set([403, 404, 409]);

/**
 * Checks whether an answer was already graded previously (HU34).
 * @param item the pending correction
 * @returns true if currentScore is present and non-null
 */
export const isAlreadySettled = (item: PendingCorrection): boolean =>
  item.currentScore !== null && item.currentScore !== undefined;

/**
 * Validates the reason for modifying an already settled grade.
 * @param i18n translation port, read in the active language
 * @param reason typed reason
 * @param isSettled whether the grade was already settled before
 * @returns error message or null if valid
 */
export const reasonError = (
  i18n: I18nPort,
  reason: string | null | undefined,
  isSettled: boolean,
): string | null => {
  if (!isSettled) {
    return null;
  }
  const trimmed = (reason ?? '').trim();
  if (!trimmed) {
    return i18n.t('manualCorrection.validation.reasonRequired');
  }
  if (trimmed.length < MIN_REASON_LENGTH) {
    return i18n.t('manualCorrection.validation.reasonTooShort', { min: MIN_REASON_LENGTH });
  }
  if (!/[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]/.test(trimmed)) {
    return i18n.t('manualCorrection.validation.reasonInvalid');
  }
  return null;
};

/**
 * Reads a grade typed in the content's scale, with "," or "." as decimal separator.
 * @param typed what the professor typed
 * @returns the grade in cents of the scale, e.g. 225 for "2,25"
 */
const typedCents = (typed: string): number =>
  Math.round(Number(typed.trim().replace(',', '.')) * 100);

/**
 * Validates a grade typed in the content's scale. It compares in cents, like
 * the rest of the slice, so the maximum is the same one the card shows.
 * @param i18n translation port, read in the active language
 * @param typed what the professor typed
 * @param item the answer being graded
 * @returns the error message, or null when the grade can be sent
 */
export const gradeError = (
  i18n: I18nPort,
  typed: string,
  item: PendingCorrection,
): string | null => {
  const text = typed.trim().replace(',', '.');
  if (!text) {
    return i18n.t('manualCorrection.validation.gradeRequired');
  }
  const cents = typedCents(text);
  const maxCents = toScaleCents(item.points, item.gradeScale);
  if (!Number.isFinite(cents) || cents < 0 || cents > maxCents) {
    return i18n.t('manualCorrection.validation.gradeRange', {
      max: formatCents(maxCents, i18n.locale()),
    });
  }
  const decimals = text.includes('.') ? text.split('.')[1].length : 0;
  return decimals > MAX_DECIMALS ? i18n.t('manualCorrection.validation.gradeDecimals') : null;
};

/**
 * The professor's manual correction queue (HU36): the open answers of their
 * contents, oldest first, each graded on its own. The queue is anonymous
 * (HU56): the page shows the answer and never who wrote it.
 */
@Component({
  selector: 'app-manual-correction-page',
  imports: [
    StatementTextPipe,
    StatementViewComponent,
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericDrawer,
    GenericSpinner,
    GenericSubtitle,
    GenericTextarea,
    GenericTitle,
    TheoryNavComponent,
    IntegrityFlagsBadgeComponent,
    TPipe,
  ],
  template: `
    <section class="correction-page">
      @if (showTheoryNav()) {
        <app-theory-nav />
      }
      <header class="page-header">
        <div>
          <generic-title [level]="2">{{ 'manualCorrection.title' | t }}</generic-title>
          <generic-subtitle>{{ 'manualCorrection.subtitle' | t }}</generic-subtitle>
          @if (nextDeadline(); as deadline) {
            <p class="deadline">
              {{ 'manualCorrection.deadlineBefore' | t: { timeLeft: deadline.timeLeft } }}
              <time [attr.datetime]="deadline.dueAt">{{ deadline.when }}</time>
              {{ 'manualCorrection.deadlineAfter' | t }}
            </p>
          }
        </div>
        @if (total() > 0) {
          <generic-badge tone="primary" appearance="outline">{{ totalLabel() }}</generic-badge>
        }
      </header>

      @if (notice(); as message) {
        <generic-callout tone="success" [title]="'manualCorrection.settledTitle' | t">
          <p>{{ message }}</p>
        </generic-callout>
      }
      @if (expired()) {
        <div class="expired-notice" tabindex="-1" #expiredNotice>
          <generic-callout tone="danger" [title]="'manualCorrection.expiredTitle' | t">
            <p>{{ 'manualCorrection.expiredBody' | t }}</p>
          </generic-callout>
        </div>
      }
      @if (stale(); as message) {
        <generic-callout tone="warning" [title]="'manualCorrection.staleTitle' | t">
          <p>{{ message }}</p>
        </generic-callout>
      }

      @if (pending.isLoading() && !pending.value()) {
        <generic-spinner [label]="'manualCorrection.searching' | t" />
      } @else if (pending.error()) {
        <generic-empty-state
          role="status"
          [title]="'manualCorrection.loadErrorTitle' | t"
          [description]="'manualCorrection.loadErrorDescription' | t"
        >
          <generic-button action variant="ghost" (click)="service.reload()">
            {{ 'manualCorrection.retry' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (items().length === 0) {
        <generic-empty-state
          [title]="'manualCorrection.emptyTitle' | t"
          [description]="'manualCorrection.emptyDescription' | t"
        />
      } @else {
        <ol class="queue">
          @for (item of items(); track item.correctionId) {
            <li>
              <generic-card padding="md">
                <article class="answer-card" [attr.data-correction]="item.correctionId">
                  <header class="answer-header">
                    <div class="answer-header-main">
                      <h3>{{ item.statement | statementText }}</h3>
                      @if (item.dueSoon) {
                        <generic-badge tone="gold" appearance="soft" size="sm">
                          {{ 'manualCorrection.dueSoon' | t }}
                        </generic-badge>
                      }
                      @if ((item.integrityFlags ?? 0) > 0) {
                        <app-integrity-flags-badge [count]="item.integrityFlags ?? 0" />
                      }
                      @if (isSettled(item)) {
                        <generic-badge tone="gold" appearance="outline" size="sm">
                          {{
                            'manualCorrection.previousScore' | t: { score: previousScoreOf(item) }
                          }}
                        </generic-badge>
                      }
                    </div>
                    <div class="answer-header-actions">
                      <generic-badge tone="neutral" appearance="outline" size="sm">
                        {{
                          'manualCorrection.worth' | t: { max: maxOf(item), scale: item.gradeScale }
                        }}
                      </generic-badge>
                      @if (historyAvailable) {
                        <generic-button variant="ghost" size="sm" (click)="openHistory(item)">
                          {{ 'manualCorrection.history' | t }}
                        </generic-button>
                      }
                    </div>
                  </header>
                  <app-statement-view [statement]="item.statement" [showText]="false" />

                  @if (item.instructions) {
                    <p class="instructions">
                      <strong>{{ 'manualCorrection.instructions' | t }}</strong>
                      {{ item.instructions }}
                    </p>
                  }
                  @if (item.rubric) {
                    <p class="rubric">
                      <strong>{{ 'manualCorrection.rubric' | t }}</strong>
                      {{ item.rubric }}
                    </p>
                  }

                  <div class="answer">
                    <span class="answer-label">{{ 'manualCorrection.answer' | t }}</span>
                    @if (item.answer) {
                      <p class="answer-text">{{ item.answer }}</p>
                    } @else {
                      <p class="answer-empty">{{ 'manualCorrection.noAnswer' | t }}</p>
                    }
                  </div>

                  @if (isSettled(item)) {
                    <div class="reason-row">
                      <generic-textarea
                        [label]="'manualCorrection.reasonLabel' | t"
                        [placeholder]="'manualCorrection.reasonPlaceholder' | t"
                        [value]="reasons()[item.correctionId] ?? ''"
                        (valueChange)="typeReason(item.correctionId, $event)"
                        [error]="reasonErrors()[item.correctionId] ?? ''"
                        [rows]="2"
                      />
                    </div>
                  }

                  <div class="grade-row">
                    <generic-input
                      [label]="'manualCorrection.gradeLabel' | t: { max: maxOf(item) }"
                      [value]="typed()[item.correctionId] ?? ''"
                      (valueChange)="type(item.correctionId, $event)"
                      [error]="errors()[item.correctionId] ?? ''"
                    />
                    <generic-button
                      variant="success"
                      [disabled]="submitting() !== null"
                      (click)="settle(item)"
                    >
                      {{
                        (submitting() === item.correctionId
                          ? 'manualCorrection.saving'
                          : 'manualCorrection.settle'
                        ) | t
                      }}
                    </generic-button>
                  </div>
                </article>
              </generic-card>
            </li>
          }
        </ol>
      }

      @if (selectedHistoryItem(); as selectedItem) {
        <generic-drawer
          [closeLabel]="'common.actions.close' | t"
          [open]="true"
          [title]="'manualCorrection.historyTitle' | t"
          [subtitle]="selectedItem.statement | statementText"
          size="lg"
          (closed)="closeHistory()"
        >
          @if (historyLoading()) {
            <generic-spinner [label]="'manualCorrection.historyLoading' | t" />
          } @else if (historyError()) {
            <generic-callout tone="danger" [title]="'manualCorrection.errorTitle' | t">
              <p>{{ 'manualCorrection.historyLoadError' | t }}</p>
            </generic-callout>
          } @else if (historyEntries().length === 0) {
            <generic-empty-state
              [title]="'manualCorrection.historyEmptyTitle' | t"
              [description]="'manualCorrection.historyEmptyDescription' | t"
            />
          } @else {
            <ol class="history-list">
              @for (entry of historyEntries(); track $index) {
                <li class="history-entry">
                  <header class="history-entry-header">
                    <span class="history-entry-date">
                      {{ formatHistoryDate(entry.createdAt ?? entry.registeredAt) }}
                    </span>
                    @if (entry.previousScore === null) {
                      <generic-badge tone="primary" appearance="outline" size="sm">
                        {{ 'manualCorrection.firstCorrection' | t }}
                      </generic-badge>
                    }
                  </header>

                  <div class="history-entry-scores">
                    <span class="history-score-label">
                      {{ 'manualCorrection.historyScore' | t }}
                    </span>
                    @if (entry.previousScore !== null) {
                      <span class="history-score-prev">
                        {{ formatHistoryScore(entry.previousScore, selectedItem.gradeScale) }}
                      </span>
                      <span class="history-score-arrow" aria-hidden="true">→</span>
                    }
                    <span class="history-score-new">
                      {{ formatHistoryScore(entry.newScore, selectedItem.gradeScale) }}
                    </span>
                    <span class="history-score-scale">/ {{ selectedItem.gradeScale }}</span>
                  </div>

                  @if (entry.reason) {
                    <div class="history-entry-reason">
                      <strong>{{ 'manualCorrection.historyReason' | t }}</strong>
                      {{ entry.reason }}
                    </div>
                  }
                </li>
              }
            </ol>
          }

          <generic-button footer variant="ghost" (click)="closeHistory()">
            {{ 'manualCorrection.close' | t }}
          </generic-button>
        </generic-drawer>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .correction-page {
        display: grid;
        gap: var(--page-gap);
      }

      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
      }

      .queue {
        display: grid;
        gap: 1rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .answer-card {
        display: grid;
        gap: 0.75rem;
      }

      .answer-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
      }

      .answer-header-main {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
      }

      h3 {
        margin: 0;
      }

      .instructions,
      .rubric {
        margin: 0;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .answer {
        padding: 0.75rem;
        border-left: 3px solid var(--tpi-primary);
        background: var(--tpi-surface-alt);
      }

      .answer-label {
        font-size: 0.8rem;
        text-transform: uppercase;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .answer-text {
        margin: 0.25rem 0 0;
        white-space: pre-wrap;
      }

      .answer-empty {
        margin: 0.25rem 0 0;
        font-style: italic;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .deadline {
        margin: 0.5rem 0 0;
        color: var(--tpi-text-secondary);
      }

      .expired-notice:focus {
        outline: none;
      }

      .reason-row {
        display: grid;
        gap: 0.5rem;
      }

      .grade-row {
        display: flex;
        align-items: flex-end;
        gap: 0.75rem;
        flex-wrap: wrap;
      }
      .answer-header-actions {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-shrink: 0;
      }

      .history-list {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .history-entry {
        display: grid;
        gap: 0.5rem;
        padding: 0.75rem;
        border: 1px solid var(--tpi-border, rgb(255 255 255 / 10%));
        border-radius: 6px;
        background: var(--tpi-surface-muted, rgb(255 255 255 / 4%));
      }

      .history-entry-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
      }

      .history-entry-date {
        font-size: 0.85rem;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .history-entry-scores {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        font-size: 0.95rem;
      }

      .history-score-label {
        font-weight: 500;
      }

      .history-score-prev {
        text-decoration: line-through;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .history-score-arrow {
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .history-score-new {
        font-weight: 600;
        color: var(--tpi-primary, #22d3ee);
      }

      .history-score-scale {
        color: var(--tpi-text-secondary, #9ca3af);
        font-size: 0.85rem;
      }

      .history-entry-reason {
        font-size: 0.9rem;
        color: var(--tpi-text, #f3f4f6);
        background: var(--tpi-surface, rgb(0 0 0 / 20%));
        padding: 0.5rem;
        border-radius: 4px;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManualCorrectionPageComponent {
  private readonly i18n = inject(I18nPort);

  /**
   * The theoretical challenges menu (back to the catalog and the other tabs). The course
   * gradebook mounts this page inside the course and turns it off through route data.
   */
  readonly showTheoryNav = input(true);

  protected readonly service = inject(ManualCorrectionService);

  /** Whether the "Historial" action is shown: hidden until the back ships it (HU34). */
  protected readonly historyAvailable = inject(CORRECTION_HISTORY_AVAILABLE);

  /** The pending answers, as the service returns them. */
  protected readonly pending = this.service.pending;

  /** The pending answers to render, oldest first as the service orders them. */
  protected readonly items = computed(() => this.pending.value() ?? []);

  /** How many answers wait in all the professor's contents. */
  protected readonly total = computed(() =>
    (this.service.pendingByContent.value() ?? []).reduce((sum, count) => sum + count.pending, 0),
  );

  /** The badge text, with how many contents the answers are spread across. */
  protected readonly totalLabel = computed(() => {
    this.i18n.lang();
    const contents = (this.service.pendingByContent.value() ?? []).length;
    const answers =
      this.total() === 1
        ? this.i18n.t('manualCorrection.answersOne')
        : this.i18n.t('manualCorrection.answersMany', { count: this.total() });
    return contents > 1
      ? this.i18n.t('manualCorrection.inContents', { answers, contents })
      : answers;
  });

  /**
   * HU82: the closest correction deadline among the professor's contents. Each
   * answer only says whether it is due soon (HU56), so the instant comes from the counts.
   */
  protected readonly nextDeadline = computed(() => {
    this.i18n.lang();
    const dueAt = earliestDueAt(this.service.pendingByContent.value() ?? []);
    if (dueAt === null) {
      return null;
    }
    return {
      dueAt,
      timeLeft: formatTimeLeft(this.i18n, dueAt, new Date()),
      when: new Date(dueAt).toLocaleString(this.i18n.locale(), {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  });

  /** HU82: the last grade arrived after the correction deadline. */
  protected readonly expired = signal(false);

  /** The deadline notice, focused when it shows up so it is not missed (HU82). */
  private readonly expiredNotice = viewChild<ElementRef<HTMLElement>>('expiredNotice');

  private readonly injector = inject(Injector);

  /** What the professor typed for each answer, in the content's scale. */
  protected readonly typed = signal<Record<string, string>>({});

  /** The error shown under each answer's grade. */
  protected readonly errors = signal<Record<string, string>>({});

  /** What the professor typed as reason for modifying each answer (HU34). */
  protected readonly reasons = signal<Record<string, string>>({});

  /** The error shown under each answer's reason (HU34). */
  protected readonly reasonErrors = signal<Record<string, string>>({});

  /** The answer whose grade is being sent, if any. */
  protected readonly submitting = signal<string | null>(null);

  /** The confirmation of the last settled grade. */
  protected readonly notice = signal<string | null>(null);

  /**
   * Why the last answer could not be graded when it left the queue meanwhile
   * (already graded, deleted or not this professor's): its card disappears on
   * reload, so the message is shown on the page.
   */
  protected readonly stale = signal<string | null>(null);

  /** The item currently selected to inspect its history, or null if modal is closed. */
  protected readonly selectedHistoryItem = signal<PendingCorrection | null>(null);

  /** History entries of the selected correction. */
  protected readonly historyEntries = signal<CorrectionHistoryEntry[]>([]);

  /** Loading state while fetching history. */
  protected readonly historyLoading = signal<boolean>(false);

  /** Error message when history fetch fails. */
  protected readonly historyError = signal<string | null>(null);

  /**
   * The answer's maximum grade in the content's scale.
   * @param item the answer
   * @returns the maximum, e.g. "2,50" for a 25-point question with scale 10
   */
  protected maxOf(item: PendingCorrection): string {
    return formatInScale(item.points, item.gradeScale, this.i18n.locale());
  }

  /**
   * Formats the currently settled score in the content's scale (HU34).
   * @param item the answer
   * @returns the formatted score, or empty string if not settled
   */
  protected previousScoreOf(item: PendingCorrection): string {
    return item.currentScore != null
      ? formatInScale(item.currentScore, item.gradeScale, this.i18n.locale())
      : '';
  }

  /** Checks whether an answer already has a settled score (HU34). */
  protected isSettled(item: PendingCorrection): boolean {
    return isAlreadySettled(item);
  }

  /**
   * Keeps what the professor types and clears that answer's error.
   * @param correctionId the answer
   * @param value the typed grade
   */
  protected type(correctionId: string, value: string): void {
    this.typed.update(all => ({ ...all, [correctionId]: value }));
    this.setError(correctionId, null);
  }

  /**
   * Keeps what the professor types for reason and clears that answer's reason error (HU34).
   * @param correctionId the answer
   * @param value the typed reason
   */
  protected typeReason(correctionId: string, value: string): void {
    this.reasons.update(all => ({ ...all, [correctionId]: value }));
    this.setReasonError(correctionId, null);
  }

  /**
   * Validates and sends the grade of one answer, converted to 0-100 (HU71).
   * If the grade was already settled, validates the mandatory reason (HU34).
   * @param item the answer to grade
   */
  protected settle(item: PendingCorrection): void {
    const typed = this.typed()[item.correctionId] ?? '';
    const invalid = gradeError(this.i18n, typed, item);
    if (invalid) {
      this.setError(item.correctionId, invalid);
      return;
    }

    const settled = isAlreadySettled(item);
    const reason = this.reasons()[item.correctionId] ?? '';
    const invalidReason = reasonError(this.i18n, reason, settled);
    if (invalidReason) {
      this.setReasonError(item.correctionId, invalidReason);
      return;
    }

    const points = toStoredCents(typedCents(typed), item.gradeScale) / 100;
    this.submitting.set(item.correctionId);
    this.notice.set(null);
    this.stale.set(null);
    this.expired.set(false);
    const save$ = settled
      ? this.service.settle(item.correctionId, points, reason.trim())
      : this.service.settle(item.correctionId, points);
    save$.subscribe({
      next: res => {
        this.submitting.set(null);
        this.typed.update(({ [item.correctionId]: _sent, ...rest }) => rest);
        this.reasons.update(({ [item.correctionId]: _sent, ...rest }) => rest);
        this.notice.set(
          this.i18n.t(
            res.challengeGraded ? 'manualCorrection.lastOpen' : 'manualCorrection.moreOpen',
          ),
        );
        this.service.reload();
      },
      error: (error: unknown) => {
        this.submitting.set(null);
        const response = error as HttpErrorResponse;
        // UUID-014: the raw backend message only classifies the failure; it is never shown.
        // Each branch renders its own localized copy instead.
        const rawMessage = (
          (response.error as { message?: string } | null)?.message ?? ''
        ).toLowerCase();
        if (isCorrectionExpired(response)) {
          this.expired.set(true);
          this.service.reload();
          afterNextRender(() => this.expiredNotice()?.nativeElement.focus(), {
            injector: this.injector,
          });
          return;
        }
        // `errorStatus`, not `response.status`: a problem answer arrives as an `ApiError`.
        if (STALE_STATUSES.has(errorStatus(error))) {
          this.stale.set(this.i18n.t('manualCorrection.staleBody'));
          this.service.reload();
          return;
        }
        if (
          response.status === 400 &&
          (rawMessage.includes('motivo') || rawMessage.includes('reason'))
        ) {
          this.setReasonError(
            item.correctionId,
            this.i18n.t('manualCorrection.validation.reasonRejected'),
          );
          return;
        }
        this.setError(item.correctionId, this.i18n.t('manualCorrection.settleFailed'));
      },
    });
  }

  /**
   * Opens the audited history modal for an answer and fetches its log (HU34).
   * @param item the correction item
   */
  protected openHistory(item: PendingCorrection): void {
    this.selectedHistoryItem.set(item);
    this.historyEntries.set([]);
    this.historyLoading.set(true);
    this.historyError.set(null);

    this.service.history(item.correctionId).subscribe({
      next: entries => {
        this.historyLoading.set(false);
        this.historyEntries.set(entries);
      },
      error: () => {
        this.historyLoading.set(false);
        this.historyError.set(this.i18n.t('manualCorrection.historyLoadError'));
      },
    });
  }

  /** Closes the history modal (HU34). */
  protected closeHistory(): void {
    this.selectedHistoryItem.set(null);
    this.historyEntries.set([]);
    this.historyError.set(null);
  }

  /**
   * Formats a score in the content's scale (HU34).
   * @param score score on 100
   * @param scale grade scale
   */
  protected formatHistoryScore(score: number | null | undefined, scale: GradeScale): string {
    return score != null ? formatInScale(score, scale, this.i18n.locale()) : '';
  }

  /**
   * Formats a date string for the history view (HU34).
   * @param dateStr ISO date string
   */
  protected formatHistoryDate(dateStr: string | null | undefined): string {
    if (!dateStr) {
      return '';
    }
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      return dateStr;
    }
    return date.toLocaleString(this.i18n.locale(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private setError(correctionId: string, message: string | null): void {
    this.errors.update(({ [correctionId]: _old, ...rest }) =>
      message ? { ...rest, [correctionId]: message } : rest,
    );
  }

  private setReasonError(correctionId: string, message: string | null): void {
    this.reasonErrors.update(({ [correctionId]: _old, ...rest }) =>
      message ? { ...rest, [correctionId]: message } : rest,
    );
  }
}
