import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  formatCents,
  formatInScale,
  toScaleCents,
  toStoredCents,
} from '../../data-access/grade-scale';
import { PendingCorrection } from '../../data-access/manual-correction.models';
import { ManualCorrectionService } from '../../data-access/manual-correction.service';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/** The two decimals the service keeps for every score (CI-69). */
const MAX_DECIMALS = 2;

/** Statuses after which the answer is no longer this professor's to grade. */
const STALE_STATUSES = new Set([403, 404, 409]);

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
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericSpinner,
    GenericSubtitle,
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
                    <h3>{{ item.statement }}</h3>
                    <generic-badge tone="neutral" appearance="outline" size="sm">
                      Vale {{ maxOf(item) }} / {{ item.gradeScale }}
                    </generic-badge>
                  </header>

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

                  <div class="grade-row">
                    <generic-input
                      [label]="'Nota (0 a ' + maxOf(item) + ')'"
                      [value]="typed()[item.correctionId] ?? ''"
                      (valueChange)="type(item.correctionId, $event)"
                      [error]="errors()[item.correctionId] ?? ''"
                    />
                    <generic-button
                      variant="green"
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
        border-left: 3px solid var(--tpi-cyan-400, #22d3ee);
        background: var(--tpi-surface-muted, rgb(255 255 255 / 4%));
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

      .grade-row {
        display: flex;
        align-items: flex-end;
        gap: 0.75rem;
        flex-wrap: wrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManualCorrectionPageComponent {
  protected readonly service = inject(ManualCorrectionService);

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

  /** What the professor typed for each answer, in the content's scale. */
  protected readonly typed = signal<Record<string, string>>({});

  /** The error shown under each answer's grade. */
  protected readonly errors = signal<Record<string, string>>({});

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

  /**
   * The answer's maximum grade in the content's scale.
   * @param item the answer
   * @returns the maximum, e.g. "2,50" for a 25-point question with scale 10
   */
  protected maxOf(item: PendingCorrection): string {
    return formatInScale(item.points, item.gradeScale);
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
   * Validates and sends the grade of one answer, converted to 0-100 (HU71).
   * @param item the answer to grade
   */
  protected settle(item: PendingCorrection): void {
    const typed = this.typed()[item.correctionId] ?? '';
    const invalid = gradeError(typed, item);
    if (invalid) {
      this.setError(item.correctionId, invalid);
      return;
    }
    const points = toStoredCents(typedCents(typed), item.gradeScale) / 100;
    this.submitting.set(item.correctionId);
    this.notice.set(null);
    this.stale.set(null);
    this.service.settle(item.correctionId, points).subscribe({
      next: settled => {
        this.submitting.set(null);
        this.typed.update(({ [item.correctionId]: _sent, ...rest }) => rest);
        this.notice.set(
          settled.challengeGraded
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
        if (STALE_STATUSES.has(response.status)) {
          this.stale.set(message);
          this.service.reload();
          return;
        }
        this.setError(item.correctionId, message);
      },
    });
  }

  private setError(correctionId: string, message: string | null): void {
    this.errors.update(({ [correctionId]: _old, ...rest }) =>
      message ? { ...rest, [correctionId]: message } : rest,
    );
  }
}
