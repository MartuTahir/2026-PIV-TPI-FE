import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, defer, finalize, forkJoin, from, of, switchMap, tap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../core/i18n';
import { formatInScale, gradeScaleOf } from '../../data-access/grade-scale';
import {
  DevAttemptsData,
  isDevAttempt,
  loadDevAttempts,
  loadedDevAttempts,
} from '../../data-access/dev-attempts';
import { FORWARD_ONLY_KEY, hasBackendProblem } from '../../data-access/theory-bank.models';
import {
  AttemptResult,
  DraftSaved,
  StudentAnswer,
  StudentContent,
} from '../../data-access/student-attempt.models';
import { StudentAttemptService } from '../../data-access/student-attempt.service';
import {
  ChallengeWorldService,
  DEFAULT_WORLD,
  RoadmapWorld,
} from '../../data-access/roadmap-world';
import { PET_KINDS, StudentPetService } from '../../data-access/student-pet';
import { petArt } from '../../ui/arcade-walkway/pet-art';
import { ArcadeWalkwayComponent } from '../../ui/arcade-walkway/arcade-walkway.component';
import { ARCADE_SCENES, sceneArt } from '../../ui/arcade-walkway/arcade-scenes';
import { QuestionOutcome } from '../../ui/arcade-walkway/question-outcome';
import { AttemptResultComponent } from '../../ui/attempt-result/attempt-result.component';
import { TheoryQuestionAnswerComponent } from '../../ui/theory-question-answer/theory-question-answer.component';

/** How long the page waits after the last change before autosaving (HU61). */
export const AUTOSAVE_DELAY_MS = 1000;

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

/** The mode the student switched to inside the attempt: CLASSIC, or null for the content's own (HU74). */
type ModeOverride = 'CLASSIC' | null;

/** The session key where the student's mode for one attempt is kept. */
const modeKey = (attemptId: string): string => `tc.attempt-mode.${attemptId}`;

/**
 * Reads the mode the student chose in this attempt. Without storage (private window, blocked
 * site data) it is null: the content's own mode.
 * @param attemptId the attempt
 * @returns `CLASSIC` when the student left the arcade in this attempt, else null
 */
const storedMode = (attemptId: string): ModeOverride => {
  try {
    return sessionStorage.getItem(modeKey(attemptId)) === 'CLASSIC' ? 'CLASSIC' : null;
  } catch {
    // Sin storage el modo queda solo en memoria: al recargar vuelve el del contenido.
    return null;
  }
};

/**
 * Keeps the mode the student chose in this attempt, so a reload stays on it. Without storage
 * the choice only lasts while the page is open.
 * @param attemptId the attempt
 * @param mode      `CLASSIC`, or null to forget it
 */
const storeMode = (attemptId: string, mode: ModeOverride): void => {
  try {
    if (mode) {
      sessionStorage.setItem(modeKey(attemptId), mode);
    } else {
      sessionStorage.removeItem(modeKey(attemptId));
    }
  } catch {
    // Sin storage no se guarda nada: ver storedMode.
  }
};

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
    ArcadeWalkwayComponent,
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
    <section class="attempt-page" [class.wide]="arcade()">
      <header class="attempt-header">
        <div>
          <generic-title [level]="2">Desafio teorico</generic-title>
          <generic-subtitle>Respondé las preguntas.</generic-subtitle>
          @if (forward()) {
            <generic-subtitle>
              Este cuestionario es de solo avanzar: cada respuesta queda fija al pasar a la
              siguiente.
            </generic-subtitle>
          }
        </div>
        @if (arcadeContent() && !submitted()) {
          <!-- HU74: the student can leave the arcade for the list, and come back, while answering. -->
          @if (arcade()) {
            <generic-button variant="ghost" (click)="switchMode('CLASSIC')">
              Jugar en modo clásico
            </generic-button>
          } @else {
            <generic-button variant="ghost" (click)="switchMode('ARCADE')">
              Volver al arcade
            </generic-button>
          }
        }
        @if (dev() && arcade()) {
          <!-- Spike: go through every pet, and the scene's character, to compare them. -->
          <generic-button variant="ghost" (click)="nextPet()">
            Jugador: {{ petLabel() }} (cambiar)
          </generic-button>
          <generic-button variant="ghost" (click)="nextWorld()">
            Escenario: {{ worldLabel() }} (cambiar)
          </generic-button>
        }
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
          @if (!arcade()) {
            <app-attempt-result [result]="attempt" [questions]="view()?.questions ?? []" />
            @if (dev() && attempt.submitted) {
              <generic-button variant="ghost" (click)="restart()">
                Jugar de nuevo (dev)
              </generic-button>
            }
          }
        }

        @if (arcade()) {
          <!-- HU74: the walkway's door asks to confirm itself, so "Sí" submits right away.
               Tracking the run makes "Jugar de nuevo" start a fresh walkway. -->
          @for (run of [run()]; track run) {
            <!-- HU74: levelKind (TOWER) has no layout yet: pass [levelLayout] here when the tower exists. -->
            <app-arcade-walkway
              [questions]="view()?.questions ?? []"
              [world]="worlds.world()"
              [answers]="answers()"
              [pet]="pets.pet()"
              [disabled]="!canAnswer()"
              [submitted]="submitted()"
              [outcomes]="outcomes()"
              [gradeLabel]="gradeLabel()"
              [navigation]="view()?.navigation ?? 'FREE'"
              [lockedQuestions]="lockedQuestions()"
              (answer)="answer($event.itemVersionId, $event.response)"
              (committed)="fixAt($event)"
              (exit)="submit()"
              (detail)="openDetail()"
            />
          }
          <!-- The result comes below the walkway once the student asks for it, or at once when there is no grade. -->
          @if (arcadeDetail(); as attempt) {
            <div #detail class="arcade-detail" tabindex="-1">
              <app-attempt-result [result]="attempt" [questions]="view()?.questions ?? []" />
              @if (dev()) {
                <generic-button variant="ghost" (click)="restart()">
                  Jugar de nuevo (dev)
                </generic-button>
              }
            </div>
          }
        } @else {
          @for (
            question of classicQuestions();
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
              [disabled]="!canAnswer() || isFixed(question.itemVersionId)"
              [response]="answers()[question.itemVersionId]"
              (responseChange)="answer(question.itemVersionId, $event)"
            />
          }
        }

        @if (!submitted()) {
          <footer class="attempt-footer">
            @if (saveError(); as message) {
              <generic-callout tone="red" title="No se pudo guardar">
                <p>{{ message }}</p>
              </generic-callout>
            }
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
            } @else if (!arcade()) {
              <div class="footer-actions">
                @if (canMoveOn()) {
                  <generic-button variant="cyan" (click)="moveOn()">Siguiente</generic-button>
                }
                <generic-button variant="magenta" (click)="confirming.set(true)">
                  Entregar
                </generic-button>
              </div>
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

      /* HU74: the walkway takes the whole width of the screen. */
      .attempt-page.wide {
        max-width: none;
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

  /** The student's pet, which plays them in the arcade modes (roadmap, spike). */
  protected readonly pets = inject(StudentPetService);

  /** The challenge's roadmap world, which gives the arcade scene (roadmap, spike). */
  protected readonly worlds = inject(ChallengeWorldService);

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
  readonly saveError = signal<string | null>(null);

  /**
   * Questions whose answer is fixed, by question version. Only used in `FORWARD_ONLY`: the draft
   * sends these answers and no others, and the back refuses to change them. A saved answer was
   * fixed already, so a reload rebuilds this from the draft.
   */
  readonly committed = signal<ReadonlySet<number>>(new Set());

  /** The mode the student switched to in this attempt; null keeps the content's own (HU74). */
  readonly modeOverride = signal<ModeOverride>(null);

  /** Whether this is a local test attempt, graded in the front. */
  readonly dev = computed(() => isDevAttempt(this.attemptId()));

  /** Bumped by "Jugar de nuevo", to start the walkway over. */
  readonly run = signal(0);

  /** Whether the student asked for the detail of the arcade attempt, from the walkway's sign. */
  readonly showDetail = signal(false);

  /** The detail below the walkway, which the page scrolls to when it opens. */
  private readonly detailBox = viewChild<ElementRef<HTMLElement>>('detail');

  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nPort);

  /** How each question went, once graded: the marks of the walkway's characters. */
  readonly outcomes = computed<Record<number, QuestionOutcome> | null>(() => {
    const result = this.result();
    if (result?.status !== 'GRADED') {
      return null;
    }
    const outcomes: Record<number, QuestionOutcome> = {};
    for (const item of result.items) {
      // GRADED has every item graded; the null only comes while a teacher reviews (HU33).
      const obtained = item.pointsObtained ?? 0;
      outcomes[item.itemVersionId] =
        obtained >= item.pointsPossible ? 'correct' : obtained > 0 ? 'partial' : 'incorrect';
    }
    return outcomes;
  });

  /** Whether the professor chose the arcade mode for this content (HU74). */
  readonly arcadeContent = computed(() => this.view()?.presentationMode === 'ARCADE');

  /** Whether the walkway is shown: the content's arcade mode, unless the student left it (HU74). */
  readonly arcade = computed(() => this.arcadeContent() && this.modeOverride() !== 'CLASSIC');

  /** Whether the answers are fixed once the student moves past them (HU74). */
  readonly forward = computed(() => this.view()?.navigation === 'FORWARD_ONLY');

  /**
   * The index of the question the student is on in the classic `FORWARD_ONLY` list: the first one
   * not fixed yet, or the last one when all are.
   */
  readonly forwardStep = computed(() => {
    const questions = this.view()?.questions ?? [];
    const first = questions.findIndex(question => !this.committed().has(question.itemVersionId));
    return first === -1 ? Math.max(questions.length - 1, 0) : first;
  });

  /**
   * The indexes, on the walkway, of the questions already fixed. The walkway is created again when
   * the student comes back from the list or reloads, so it gets them to keep those characters locked.
   */
  readonly lockedQuestions = computed<ReadonlySet<number>>(() => {
    const questions = this.view()?.questions ?? [];
    return new Set(
      questions.flatMap((question, index) =>
        this.committed().has(question.itemVersionId) ? [index] : [],
      ),
    );
  });

  /** The classic questions on screen: in `FORWARD_ONLY` only up to the current one (HU74). */
  readonly classicQuestions = computed(() => {
    const questions = this.view()?.questions ?? [];
    return this.forward() ? questions.slice(0, this.forwardStep() + 1) : questions;
  });

  /** Whether "Siguiente" fixes the current question and shows the next one. */
  readonly canMoveOn = computed(
    () =>
      this.forward() &&
      this.canAnswer() &&
      this.forwardStep() < (this.view()?.questions.length ?? 0) - 1,
  );

  /** The grade as the walkway's sign shows it, such as `60,00 / 100`; null until it is graded. */
  readonly gradeLabel = computed(() => {
    const result = this.result();
    if (result?.status !== 'GRADED') {
      return null;
    }
    const scale = gradeScaleOf(result.gradeScale);
    return `${formatInScale(result.grade ?? 0, scale)} / ${scale}`;
  });

  /**
   * The result to show under the arcade walkway: once submitted, after the student
   * asks for the detail, or at once when there is no grade to wait for. Null otherwise.
   */
  readonly arcadeDetail = computed(() => {
    const result = this.result();
    if (!result?.submitted) {
      return null;
    }
    return this.showDetail() || result.status !== 'GRADED' ? result : null;
  });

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
    this.destroyRef.onDestroy(() => clearTimeout(this.timer));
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
    if (!this.canAnswer() || this.isFixed(itemVersionId)) {
      return;
    }
    this.answers.update(current => ({ ...current, [itemVersionId]: response }));
    this.scheduleSave();
  }

  /**
   * Whether an answer is fixed for good: only in `FORWARD_ONLY`, once the student moved past it.
   * @param itemVersionId the question
   * @returns true when the answer can no longer change
   */
  isFixed(itemVersionId: number): boolean {
    return this.forward() && this.committed().has(itemVersionId);
  }

  /**
   * The walkway fixed a question's answer (`FORWARD_ONLY`, by its index on the walkway).
   * @param index the question, from 0
   */
  fixAt(index: number): void {
    const question = this.view()?.questions[index];
    if (question) {
      this.fix(question.itemVersionId);
    }
  }

  /** Classic `FORWARD_ONLY`: "Siguiente" fixes the current question and shows the next one. */
  moveOn(): void {
    const question = this.view()?.questions[this.forwardStep()];
    if (question) {
      this.fix(question.itemVersionId);
    }
  }

  /**
   * Fixes a question's answer, so the draft sends it from now on and it cannot change.
   * @param itemVersionId the question
   */
  private fix(itemVersionId: number): void {
    if (!this.canAnswer() || this.committed().has(itemVersionId)) {
      return;
    }
    this.committed.update(current => new Set(current).add(itemVersionId));
    this.scheduleSave();
  }

  /** Marks a change and schedules the autosave after the last one. */
  private scheduleSave(): void {
    this.changes++;
    this.saveState.set('pending');
    clearTimeout(this.timer);
    // The autosave and the mode switch are not cancelled on destroy: aborting a draft that is
    // already on its way could drop the student's last answers.
    this.timer = setTimeout(
      () => this.flush().subscribe({ error: (error: HttpErrorResponse) => this.failSave(error) }),
      AUTOSAVE_DELAY_MS,
    );
  }

  /**
   * The text of a failed call. The 409 of `FORWARD_ONLY` (HU74) is translated by its key; any
   * other error shows what the backend said.
   * @param error the failed call
   * @param fallback what to show when the backend said nothing
   * @returns the message
   */
  private errorText(error: HttpErrorResponse, fallback: string): string {
    return hasBackendProblem(error, 'answers', FORWARD_ONLY_KEY)
      ? this.i18n.t('theoretical.attempt.errors.forwardOnly')
      : messageOf(error, fallback);
  }

  private failSave(error: HttpErrorResponse): void {
    this.saveState.set('error');
    this.saveError.set(this.errorText(error, 'No se pudo guardar el borrador.'));
  }

  /**
   * Moves between the arcade and the list inside the attempt (HU74). The pending answers are
   * saved first; the answers stay the same in both modes.
   * @param mode the presentation to show
   */
  switchMode(mode: 'ARCADE' | 'CLASSIC'): void {
    clearTimeout(this.timer);
    this.flush()
      .pipe(finalize(() => this.setMode(mode === 'CLASSIC' ? 'CLASSIC' : null)))
      .subscribe({ error: (error: HttpErrorResponse) => this.failSave(error) });
  }

  private setMode(override: ModeOverride): void {
    this.modeOverride.set(override);
    storeMode(this.attemptId(), override);
  }

  /** Who plays a test attempt: the pet's name, or the scene's character. */
  protected readonly petLabel = computed(
    () => petArt(this.pets.pet())?.label ?? 'personaje del escenario',
  );

  /** Test attempts only: plays with the next pet, and after the last one with the scene's character. */
  nextPet(): void {
    const current = this.pets.pet();
    const next = current ? PET_KINDS.indexOf(current.kind) + 1 : 0;
    this.pets.use(next < PET_KINDS.length ? { kind: PET_KINDS[next] } : null);
  }

  /** The name of the scene a test attempt is drawn in. */
  protected readonly worldLabel = computed(() => sceneArt(this.worlds.world()).label);

  /**
   * Test attempts only: moves to the next world that has a scene, and after the last one back to
   * the first. The scene's characters, which ask the questions, change with it.
   */
  nextWorld(): void {
    const worlds = Object.keys(ARCADE_SCENES) as RoadmapWorld[];
    const next = (worlds.indexOf(this.worlds.world()) + 1) % worlds.length;
    this.worlds.use(worlds[next]);
  }

  /** Starts a test attempt over, with no answers. */
  restart(): void {
    this.showDetail.set(false);
    this.run.update(run => run + 1);
    this.load(this.attemptId());
  }

  /**
   * Shows the detail under the walkway and scrolls down to it once it is rendered:
   * smoothly, or at once under reduced motion. Then it takes the focus, without a jump.
   */
  openDetail(): void {
    this.showDetail.set(true);
    afterNextRender(
      () => {
        const element = this.detailBox()?.nativeElement;
        element?.scrollIntoView?.({
          behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
        element?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Whether the student asked the system for less motion. */
  private prefersReducedMotion(): boolean {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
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
    // In FORWARD_ONLY every answer counts at once: fix them all before the last save.
    if (this.canAnswer() && this.forward()) {
      this.committed.set(new Set((this.view()?.questions ?? []).map(q => q.itemVersionId)));
      this.saveState.set('pending');
    }
    // The test attempts grade in the front, once the pending answers are in.
    const devData = isDevAttempt(this.attemptId()) ? loadedDevAttempts() : null;
    const submit$ = devData
      ? defer(() => of(devData.gradeDevAttempt(this.attemptId(), this.answers())))
      : this.attempts.submit(this.attemptId());
    const saved$ = this.canAnswer() ? this.flush() : of(null);

    // Not cancelled when the page is destroyed: aborting the request could lose the student's
    // delivery, and the callbacks only write signals of a component that is gone.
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
        this.submitError.set(this.errorText(error, 'No se pudo entregar el intento.'));
      },
    });
  }

  private load(attemptId: string): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.saveError.set(null);
    this.modeOverride.set(storedMode(attemptId));
    if (isDevAttempt(attemptId)) {
      this.loadDevAttempt(attemptId);
      return;
    }
    forkJoin({
      view: this.attempts.view(attemptId),
      result: this.attempts.result(attemptId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ view, result }) => {
          const saved: Record<number, unknown> = {};
          for (const answer of view.draft?.answers ?? []) {
            saved[answer.itemVersionId] = answer.response;
          }
          this.answers.set(saved);
          // Whatever the draft already holds was fixed when it was saved (FORWARD_ONLY).
          this.committed.set(new Set(Object.keys(saved).map(Number)));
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

  /**
   * Opens a local test attempt. The quizzes are loaded on demand, in development mode only,
   * so the answer key never reaches a production bundle.
   * @param attemptId the test attempt from the route
   */
  private loadDevAttempt(attemptId: string): void {
    const ready = loadedDevAttempts();
    if (ready) {
      this.showDevAttempt(ready, attemptId);
      return;
    }
    from(loadDevAttempts())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // A slower load must not paint over the attempt the route moved to meanwhile.
        next: data => {
          if (this.attemptId() === attemptId) {
            this.showDevAttempt(data, attemptId);
          }
        },
        error: () => {
          this.loading.set(false);
          this.loadError.set('Este intento no existe. Volvé a entrar desde el desafio.');
        },
      });
  }

  private showDevAttempt(data: DevAttemptsData, attemptId: string): void {
    this.answers.set({});
    this.committed.set(new Set());
    this.view.set(data.devContent(attemptId));
    this.worlds.use(data.devWorld(attemptId) ?? DEFAULT_WORLD);
    this.result.set(data.devOpenResult(attemptId));
    this.saveState.set('idle');
    this.loading.set(false);
  }

  /** Sends the whole draft when there are unsaved changes. */
  private flush(): Observable<DraftSaved | null> {
    if (this.saveState() !== 'pending' && this.saveState() !== 'error') {
      return of(null);
    }
    // In FORWARD_ONLY only the fixed answers go: a half-made one could not change later.
    const answers: StudentAnswer[] = Object.entries(this.answers())
      .filter(
        ([itemVersionId, response]) =>
          response !== undefined &&
          (!this.forward() || this.committed().has(Number(itemVersionId))),
      )
      .map(([itemVersionId, response]) => ({ itemVersionId: Number(itemVersionId), response }));
    const sent = this.changes;
    this.saveState.set('saving');
    if (isDevAttempt(this.attemptId())) {
      return of({ savedAt: new Date().toISOString() }).pipe(
        tap(saved => {
          this.savedAt.set(saved.savedAt);
          this.saveError.set(null);
          this.saveState.set(sent === this.changes ? 'saved' : 'pending');
        }),
      );
    }
    return this.attempts.saveDraft(this.attemptId(), answers).pipe(
      tap(saved => {
        this.savedAt.set(saved.savedAt);
        this.saveError.set(null);
        // Si hubo cambios mientras viajaba, el proximo autoguardado los manda.
        this.saveState.set(sent === this.changes ? 'saved' : 'pending');
      }),
    );
  }
}
