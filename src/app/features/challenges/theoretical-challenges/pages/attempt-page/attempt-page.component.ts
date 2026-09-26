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
import { Observable, forkJoin, of, switchMap, tap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  AttemptResult,
  DraftSaved,
  StudentAnswer,
  StudentContent,
} from '../../data-access/student-attempt.models';
import { StudentAttemptService } from '../../data-access/student-attempt.service';
import { TheoryQuestionAnswerComponent } from '../../ui/theory-question-answer/theory-question-answer.component';

/** How long the page waits after the last change before autosaving (HU61). */
export const AUTOSAVE_DELAY_MS = 1000;

/** Where the draft stands, for the status badge. */
type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/**
 * Formats a grade the Argentine way, e.g. 85.5 -> "85,50".
 * @param grade the grade, 0 to 100
 * @returns the formatted grade
 */
const formatGrade = (grade: number): string => grade.toFixed(2).replace('.', ',');

/**
 * Reads the backend error message, if any.
 * @param error the failed request
 * @param fallback what to show otherwise
 * @returns the message
 */
const messageOf = (error: HttpErrorResponse, fallback: string): string =>
  (error.error as { message?: string } | null)?.message ?? fallback;

/**
 * The student solves a theoretical challenge (HU61) and sees the grade (HU62).
 *
 * The engine opens the attempt and redirects here with its `attemptId`; the
 * attempt itself authorizes every call. Answers autosave shortly after each
 * change, and submitting first flushes the pending save.
 */
@Component({
  selector: 'app-attempt-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    TheoryQuestionAnswerComponent,
  ],
  template: `
    <section class="attempt-page">
      <header class="attempt-header">
        <div>
          <generic-title [level]="2">Desafio teorico</generic-title>
          <generic-subtitle>
            Respondé las preguntas; se guarda solo mientras avanzás.
          </generic-subtitle>
        </div>
        @if (!submitted() && view()) {
          <generic-badge [tone]="saveTone()" appearance="outline">{{ saveLabel() }}</generic-badge>
        }
      </header>

      @if (loading()) {
        <generic-spinner label="Cargando tu intento..." />
      } @else if (loadError(); as message) {
        <generic-callout tone="red" title="No pudimos abrir tu intento">
          <p>{{ message }}</p>
        </generic-callout>
      } @else {
        @if (result(); as attempt) {
          @if (attempt.submitted) {
            <generic-card padding="md">
              <h3>Intento entregado</h3>
              @if (attempt.grade !== null) {
                <p class="grade">
                  Tu nota:
                  <strong>{{ gradeLabel() }}</strong>
                  / 100
                </p>
              } @else if (attempt.correction === 'DIFERIDA') {
                <p>Este desafio lo corrige un profesor. Vas a ver tu nota cuando lo haga.</p>
              } @else {
                <p>Tu entrega quedó registrada.</p>
              }
            </generic-card>
          }
        }

        @for (
          question of view()?.questions ?? [];
          track question.itemVersionId;
          let position = $index
        ) {
          <app-theory-question-answer
            [index]="position + 1"
            [statement]="question.statement"
            [type]="question.type"
            [payload]="question.payload"
            [points]="question.points"
            [disabled]="submitted()"
            [response]="answers()[question.itemVersionId]"
            (responseChange)="answer(question.itemVersionId, $event)"
          />
        }

        @if (!submitted()) {
          <footer class="attempt-footer">
            @if (submitError(); as message) {
              <generic-callout tone="red" title="No se pudo entregar">
                <p>{{ message }}</p>
              </generic-callout>
            }
            @if (confirming()) {
              <p>¿Entregás el intento? Después no vas a poder cambiar las respuestas.</p>
              <div class="footer-actions">
                <generic-button
                  variant="ghost"
                  [disabled]="submitting()"
                  (click)="confirming.set(false)"
                >
                  Seguir respondiendo
                </generic-button>
                <generic-button variant="green" [disabled]="submitting()" (click)="submit()">
                  {{ submitting() ? 'Entregando...' : 'Confirmar entrega' }}
                </generic-button>
              </div>
            } @else {
              <generic-button variant="magenta" (click)="confirming.set(true)">
                Entregar
              </generic-button>
            }
          </footer>
        }
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .attempt-page {
        display: grid;
        gap: 1.25rem;
        max-width: 56rem;
      }

      .attempt-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
      }

      .grade {
        font-size: 1.25rem;
      }

      .attempt-footer {
        display: grid;
        gap: 0.75rem;
        justify-items: start;
      }

      .footer-actions {
        display: flex;
        gap: 0.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptPageComponent {
  private readonly attempts = inject(StudentAttemptService);

  /** The attempt the engine opened, bound from `/attempts/:attemptId`. */
  readonly attemptId = input.required<string>();

  /** The questions and the saved draft. */
  readonly view = signal<StudentContent | null>(null);

  /** Whether and how the attempt was submitted. */
  readonly result = signal<AttemptResult | null>(null);

  /** Current answers, by question version. */
  readonly answers = signal<Record<number, unknown>>({});

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saveState = signal<SaveState>('idle');
  readonly savedAt = signal<string | null>(null);
  readonly confirming = signal(false);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);

  /** True once the attempt is frozen. */
  readonly submitted = computed(() => this.result()?.submitted ?? false);

  /** The grade, formatted. */
  readonly gradeLabel = computed(() => {
    const grade = this.result()?.grade;
    return grade === null || grade === undefined ? '' : formatGrade(grade);
  });

  /** Status badge text. */
  readonly saveLabel = computed(() => {
    switch (this.saveState()) {
      case 'pending':
      case 'saving':
        return 'Guardando...';
      case 'saved':
        return `Guardado ${new Date(this.savedAt() ?? '').toLocaleTimeString()}`;
      case 'error':
        return 'No se pudo guardar';
      default:
        return 'Sin cambios';
    }
  });

  /** Status badge tone. */
  readonly saveTone = computed(() => {
    const state = this.saveState();
    if (state === 'error') {
      return 'red';
    }
    return state === 'saved' ? 'green' : 'gold';
  });

  private timer: ReturnType<typeof setTimeout> | undefined;

  /** Bumped on every change, so a save that finishes late never hides a newer one. */
  private changes = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    effect(() => {
      const attemptId = this.attemptId();
      untracked(() => this.load(attemptId));
    });
  }

  /**
   * Records an answer and schedules the autosave.
   * @param itemVersionId the question
   * @param response      the answer, or undefined to clear it
   */
  answer(itemVersionId: number, response: unknown): void {
    if (this.submitted()) {
      return;
    }
    this.answers.update(current => ({ ...current, [itemVersionId]: response }));
    this.changes++;
    this.saveState.set('pending');
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => this.flush().subscribe({ error: () => this.saveState.set('error') }),
      AUTOSAVE_DELAY_MS,
    );
  }

  /** Saves what is pending, if anything, and then submits (HU65 CA3). */
  submit(): void {
    this.submitting.set(true);
    this.submitError.set(null);
    clearTimeout(this.timer);
    this.flush()
      .pipe(switchMap(() => this.attempts.submit(this.attemptId())))
      .subscribe({
        next: result => {
          this.submitting.set(false);
          this.confirming.set(false);
          this.result.set(result);
        },
        error: (error: HttpErrorResponse) => {
          this.submitting.set(false);
          if (this.saveState() === 'saving') {
            this.saveState.set('error');
          }
          this.submitError.set(messageOf(error, 'No se pudo entregar el intento.'));
        },
      });
  }

  private load(attemptId: string): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({
      view: this.attempts.view(attemptId),
      result: this.attempts.result(attemptId),
    }).subscribe({
      next: ({ view, result }) => {
        const saved: Record<number, unknown> = {};
        for (const answer of view.draft?.answers ?? []) {
          saved[answer.itemVersionId] = answer.response;
        }
        this.answers.set(saved);
        this.savedAt.set(view.draft?.savedAt ?? null);
        this.saveState.set(view.draft ? 'saved' : 'idle');
        this.view.set(view);
        this.result.set(result);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.loadError.set(
          error.status === 404
            ? 'Este intento no existe. Volvé a entrar desde el desafio.'
            : error.status === 403
              ? 'Este intento no es tuyo.'
              : messageOf(error, 'El servicio de desafios teoricos no respondio.'),
        );
      },
    });
  }

  /** Sends the whole draft when there are unsaved changes. */
  private flush(): Observable<DraftSaved | null> {
    if (this.saveState() !== 'pending' && this.saveState() !== 'error') {
      return of(null);
    }
    const answers: StudentAnswer[] = Object.entries(this.answers())
      .filter(([, response]) => response !== undefined)
      .map(([itemVersionId, response]) => ({ itemVersionId: Number(itemVersionId), response }));
    const sent = this.changes;
    this.saveState.set('saving');
    return this.attempts.saveDraft(this.attemptId(), answers).pipe(
      tap(saved => {
        this.savedAt.set(saved.savedAt);
        // Si hubo cambios mientras viajaba, el proximo autoguardado los manda.
        this.saveState.set(sent === this.changes ? 'saved' : 'pending');
      }),
    );
  }
}
