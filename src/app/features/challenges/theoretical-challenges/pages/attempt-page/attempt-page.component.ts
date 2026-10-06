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
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { gradeScaleOf } from '../../data-access/grade-scale';
import {
  AttemptResult,
  DraftSaved,
  StudentAnswer,
  StudentContent,
} from '../../data-access/student-attempt.models';
import { StudentAttemptService } from '../../data-access/student-attempt.service';
import { AttemptResultComponent } from '../../ui/attempt-result/attempt-result.component';
import { TheoryQuestionAnswerComponent } from '../../ui/theory-question-answer/theory-question-answer.component';

/** How long the page waits after the last change before autosaving (HU61). */
export const AUTOSAVE_DELAY_MS = 1000;

/** Test attempt ID used to preview and interact with solving without engine (HU70 #3473). */
export const DEV_ATTEMPT_ID = 'dev';

/** Where the draft stands, for the status badge. */
type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/**
 * Reads the backend error message, if any.
 * @param error the failed request
 * @param fallback what to show otherwise
 * @returns the message
 */
const messageOf = (error: HttpErrorResponse, fallback: string): string =>
  (error.error as { message?: string } | null)?.message ?? fallback;

/**
 * The student solves a theoretical challenge (HU61) and sees the result (HU62).
 *
 * The engine opens the attempt and redirects here with its `attemptId`; the
 * attempt itself authorizes every call. Answers autosave shortly after each
 * change, and submitting first flushes the pending save. The student only
 * answers while the attempt is `OPEN`; once the deadline passed it can still be
 * submitted, with what was saved before the deadline.
 */
@Component({
  selector: 'app-attempt-page',
  imports: [
    AttemptResultComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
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
        @if (canAnswer() && view()) {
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
          <app-attempt-result [result]="attempt" [questions]="view()?.questions ?? []" />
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
            [gradeScale]="gradeScale()"
            [disabled]="!canAnswer()"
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
              <p>{{ confirmMessage() }}</p>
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

  /** The scale the student reads the points in (HU71); 100 until the view arrives. */
  readonly gradeScale = computed(() => gradeScaleOf(this.view()?.gradeScale));

  /** True once the attempt is frozen. */
  readonly submitted = computed(() => this.result()?.submitted ?? false);

  /**
   * Whether the student can still answer: only while the attempt is open. Once
   * the deadline passed the backend rejects new saves, although it still takes
   * the submission.
   */
  readonly canAnswer = computed(() => (this.result()?.status ?? 'OPEN') === 'OPEN');

  /** What the confirmation says before submitting. */
  readonly confirmMessage = computed(() =>
    this.canAnswer()
      ? '¿Entregás el intento? Después no vas a poder cambiar las respuestas.'
      : '¿Entregás el intento? Se toman las respuestas que guardaste antes del plazo.',
  );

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
    if (!this.canAnswer()) {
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

  /**
   * Saves what is pending, if anything, and then submits (HU65 CA3). Past the
   * deadline nothing is saved: the backend freezes what was saved before it.
   */
  submit(): void {
    this.submitting.set(true);
    this.submitError.set(null);
    clearTimeout(this.timer);
    const submit$ =
      this.attemptId() === DEV_ATTEMPT_ID
        ? of<AttemptResult>({
            attemptId: DEV_ATTEMPT_ID,
            status: 'GRADED',
            submitted: true,
            grade: 100,
            correction: 'INMEDIATA',
            submittedAt: new Date().toISOString(),
            items: [
              { itemVersionId: 101, pointsObtained: 50, pointsPossible: 50 },
              { itemVersionId: 102, pointsObtained: 50, pointsPossible: 50 },
            ],
          })
        : this.attempts.submit(this.attemptId());
    const saved$ = this.canAnswer() ? this.flush() : of(null);

    saved$.pipe(switchMap(() => submit$)).subscribe({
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
    if (attemptId === DEV_ATTEMPT_ID) {
      const mockContent: StudentContent = {
        contenidoId: 'dev-content',
        questions: [
          {
            itemVersionId: 101,
            statement:
              '¿Cuáles de los siguientes son lenguajes con tipado estático? (Múltiples respuestas)',
            type: 'MULTIPLE_CHOICE',
            payload: {
              options: ['Java', 'TypeScript', 'Python', 'Go'],
              multipleAnswers: true,
            },
            points: 50,
          },
          {
            itemVersionId: 102,
            statement:
              '¿Cuál es el protocolo de capa de transporte orientado a conexión? (Opción única)',
            type: 'MULTIPLE_CHOICE',
            payload: {
              options: ['UDP', 'TCP', 'ICMP'],
              multipleAnswers: false,
            },
            points: 50,
          },
        ],
        draft: null,
      };
      this.view.set(mockContent);
      this.result.set({
        attemptId: DEV_ATTEMPT_ID,
        status: 'OPEN',
        submitted: false,
        grade: null,
        correction: 'INMEDIATA',
        submittedAt: null,
        items: [],
      });
      this.saveState.set('idle');
      this.loading.set(false);
      return;
    }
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
    if (this.attemptId() === DEV_ATTEMPT_ID) {
      return of({ savedAt: new Date().toISOString() }).pipe(
        tap(saved => {
          this.savedAt.set(saved.savedAt);
          this.saveState.set(sent === this.changes ? 'saved' : 'pending');
        }),
      );
    }
    return this.attempts.saveDraft(this.attemptId(), answers).pipe(
      tap(saved => {
        this.savedAt.set(saved.savedAt);
        // Si hubo cambios mientras viajaba, el proximo autoguardado los manda.
        this.saveState.set(sent === this.changes ? 'saved' : 'pending');
      }),
    );
  }
}
