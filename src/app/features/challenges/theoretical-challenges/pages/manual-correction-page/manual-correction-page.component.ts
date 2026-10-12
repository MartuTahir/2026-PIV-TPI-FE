import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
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
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';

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
 * @param reason typed reason
 * @param isSettled whether the grade was already settled before
 * @returns error message or null if valid
 */
export const reasonError = (
  reason: string | null | undefined,
  isSettled: boolean,
): string | null => {
  if (!isSettled) {
    return null;
  }
  const trimmed = (reason ?? '').trim();
  if (!trimmed) {
    return 'Escribí el motivo de la modificación.';
  }
  if (trimmed.length < MIN_REASON_LENGTH) {
    return `El motivo tiene que tener al menos ${MIN_REASON_LENGTH} caracteres.`;
  }
  if (!/[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]/.test(trimmed)) {
    return 'Escribí un motivo válido con una explicación clara.';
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
 * @param typed what the professor typed
 * @param item the answer being graded
 * @returns the error message, or null when the grade can be sent
 */
export const gradeError = (typed: string, item: PendingCorrection): string | null => {
  const text = typed.trim().replace(',', '.');
  if (!text) {
    return 'Escribí la nota.';
  }
  const cents = typedCents(text);
  const maxCents = toScaleCents(item.points, item.gradeScale);
  if (!Number.isFinite(cents) || cents < 0 || cents > maxCents) {
    return `La nota tiene que estar entre 0 y ${formatCents(maxCents)}.`;
  }
  const decimals = text.includes('.') ? text.split('.')[1].length : 0;
  return decimals > MAX_DECIMALS ? 'Usá hasta 2 decimales.' : null;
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
  ],
  template: `
    <section class="correction-page">
      <app-theory-nav />
      <header class="page-header">
        <div>
          <generic-title [level]="2">Corrección pendiente</generic-title>
          <generic-subtitle>
            Las respuestas abiertas de tus cuestionarios, de la más vieja a la más nueva. No se
            muestra quién las escribió.
          </generic-subtitle>
          @if (nextDeadline(); as deadline) {
            <p class="deadline">
              La próxima corrección vence {{ deadline.timeLeft }} (
              <time [attr.datetime]="deadline.dueAt">{{ deadline.when }}</time>
              ). Después ya no se puede asentar la nota.
            </p>
          }
        </div>
        @if (total() > 0) {
          <generic-badge tone="cyan" appearance="outline">{{ totalLabel() }}</generic-badge>
        }
      </header>

      @if (notice(); as message) {
        <generic-callout tone="green" title="Nota asentada">
          <p>{{ message }}</p>
        </generic-callout>
      }
      @if (expired()) {
        <div class="expired-notice" tabindex="-1" #expiredNotice>
          <generic-callout tone="danger" title="Venció el plazo de corrección">
            <p>
              El intento ya se cerró sin nota, así que esa respuesta salió de tu cola y la nota no
              se guardó.
            </p>
          </generic-callout>
        </div>
      }
      @if (stale(); as message) {
        <generic-callout tone="gold" title="Esa respuesta ya no está en tu cola">
          <p>{{ message }}</p>
        </generic-callout>
      }

      @if (pending.isLoading() && !pending.value()) {
        <generic-spinner label="Buscando respuestas pendientes..." />
      } @else if (pending.error()) {
        <generic-empty-state
          title="No pudimos traer tu cola de corrección"
          description="Probá de nuevo en unos segundos."
        >
          <generic-button action variant="ghost" (click)="service.reload()">
            Reintentar
          </generic-button>
        </generic-empty-state>
      } @else if (items().length === 0) {
        <generic-empty-state
          title="No tenés respuestas para corregir"
          description="Cuando un alumno entregue un cuestionario con preguntas abiertas, sus respuestas aparecen acá."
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
                          Vence pronto
                        </generic-badge>
                      }
                      @if (isSettled(item)) {
                        <generic-badge tone="gold" appearance="outline" size="sm">
                          Nota previa: {{ previousScoreOf(item) }}
                        </generic-badge>
                      }
                    </div>
                    <div class="answer-header-actions">
                      <generic-badge tone="neutral" appearance="outline" size="sm">
                        Vale {{ maxOf(item) }} / {{ item.gradeScale }}
                      </generic-badge>
                      @if (historyAvailable) {
                        <generic-button variant="ghost" size="sm" (click)="openHistory(item)">
                          Historial
                        </generic-button>
                      }
                    </div>
                  </header>
                  <app-statement-view [statement]="item.statement" [showText]="false" />

                  @if (item.instructions) {
                    <p class="instructions">
                      <strong>Consigna:</strong>
                      {{ item.instructions }}
                    </p>
                  }
                  @if (item.rubric) {
                    <p class="rubric">
                      <strong>Rúbrica:</strong>
                      {{ item.rubric }}
                    </p>
                  }

                  <div class="answer">
                    <span class="answer-label">Respuesta</span>
                    @if (item.answer) {
                      <p class="answer-text">{{ item.answer }}</p>
                    } @else {
                      <p class="answer-empty">Sin respuesta.</p>
                    }
                  </div>

                  @if (isSettled(item)) {
                    <div class="reason-row">
                      <generic-textarea
                        label="Motivo de la modificación"
                        placeholder="Explicá por qué modificás la nota asentada (mínimo 10 caracteres)"
                        [value]="reasons()[item.correctionId] ?? ''"
                        (valueChange)="typeReason(item.correctionId, $event)"
                        [error]="reasonErrors()[item.correctionId] ?? ''"
                        [rows]="2"
                      />
                    </div>
                  }

                  <div class="grade-row">
                    <generic-input
                      [label]="'Nota (0 a ' + maxOf(item) + ')'"
                      [value]="typed()[item.correctionId] ?? ''"
                      (valueChange)="type(item.correctionId, $event)"
                      [error]="errors()[item.correctionId] ?? ''"
                    />
                    <generic-button
                      variant="success"
                      [disabled]="submitting() !== null"
                      (click)="settle(item)"
                    >
                      {{ submitting() === item.correctionId ? 'Guardando...' : 'Asentar nota' }}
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
          [open]="true"
          title="Historial auditado de corrección"
          [subtitle]="selectedItem.statement | statementText"
          size="lg"
          (closed)="closeHistory()"
        >
          @if (historyLoading()) {
            <generic-spinner label="Cargando historial..." />
          } @else if (historyError()) {
            <generic-callout tone="red" title="Error">
              <p>No se pudo cargar el historial de esta corrección.</p>
            </generic-callout>
          } @else if (historyEntries().length === 0) {
            <generic-empty-state
              title="Sin historial registrado"
              description="Esta corrección no registra cambios de nota previos."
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
                      <generic-badge tone="cyan" appearance="outline" size="sm">
                        Primera corrección
                      </generic-badge>
                    }
                  </header>

                  <div class="history-entry-scores">
                    <span class="history-score-label">Nota:</span>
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
                      <strong>Motivo:</strong>
                      {{ entry.reason }}
                    </div>
                  }
                </li>
              }
            </ol>
          }

          <generic-button footer variant="ghost" (click)="closeHistory()">Cerrar</generic-button>
        </generic-drawer>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .correction-page {
        display: grid;
        gap: 1.25rem;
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
    const contents = (this.service.pendingByContent.value() ?? []).length;
    const answers = this.total() === 1 ? '1 respuesta' : `${this.total()} respuestas`;
    return contents > 1 ? `${answers} en ${contents} cuestionarios` : answers;
  });

  /**
   * HU82: the closest correction deadline among the professor's contents. Each
   * answer only says whether it is due soon (HU56), so the instant comes from the counts.
   */
  protected readonly nextDeadline = computed(() => {
    const dueAt = earliestDueAt(this.service.pendingByContent.value() ?? []);
    if (dueAt === null) {
      return null;
    }
    return {
      dueAt,
      timeLeft: formatTimeLeft(dueAt, new Date()),
      when: new Date(dueAt).toLocaleString('es-AR', {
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
    return formatInScale(item.points, item.gradeScale);
  }

  /**
   * Formats the currently settled score in the content's scale (HU34).
   * @param item the answer
   * @returns the formatted score, or empty string if not settled
   */
  protected previousScoreOf(item: PendingCorrection): string {
    return item.currentScore != null ? formatInScale(item.currentScore, item.gradeScale) : '';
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
    const invalid = gradeError(typed, item);
    if (invalid) {
      this.setError(item.correctionId, invalid);
      return;
    }

    const settled = isAlreadySettled(item);
    const reason = this.reasons()[item.correctionId] ?? '';
    const invalidReason = reasonError(reason, settled);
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
          res.challengeGraded
            ? 'Era la última respuesta abierta de esa entrega: la nota del desafío ya quedó calculada.'
            : 'Quedan otras respuestas abiertas de esa entrega; la nota del desafío se calcula con la última.',
        );
        this.service.reload();
      },
      error: (error: unknown) => {
        this.submitting.set(null);
        const response = error as HttpErrorResponse;
        const message =
          (response.error as { message?: string } | null)?.message ?? 'No se pudo asentar la nota.';
        if (isCorrectionExpired(response)) {
          this.expired.set(true);
          this.service.reload();
          afterNextRender(() => this.expiredNotice()?.nativeElement.focus(), {
            injector: this.injector,
          });
          return;
        }
        if (STALE_STATUSES.has(response.status)) {
          this.stale.set(message);
          this.service.reload();
          return;
        }
        if (
          response.status === 400 &&
          (message.toLowerCase().includes('motivo') || message.toLowerCase().includes('reason'))
        ) {
          this.setReasonError(item.correctionId, message);
          return;
        }
        this.setError(item.correctionId, message);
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
        this.historyError.set('No se pudo cargar el historial de esta corrección.');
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
    return score != null ? formatInScale(score, scale) : '';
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
    return date.toLocaleString('es-AR', {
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
