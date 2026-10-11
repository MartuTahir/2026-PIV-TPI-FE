import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Observable, catchError, concatMap, from, map, of, tap, toArray } from 'rxjs';

import {
  GenericBackLink,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  DraftErrorView,
  canApproveDraft,
  canApproveQuestion,
  describeDraftError,
  withQuestion,
} from '../../data-access/draft-review.rules';
import {
  DraftQuestion,
  DraftQuestionReviewStatus,
  DraftView,
} from '../../data-access/question-generator.models';
import { QuestionGeneratorService } from '../../data-access/question-generator.service';
import {
  ImportResult,
  QuestionImportService,
  importFailureReason,
  importableQuestions,
  summarizeImport,
  toImportedItem,
} from '../../data-access/question-import';
import {
  DraftQuestionAction,
  DraftQuestionCardComponent,
} from '../../ui/draft-question-card/draft-question-card.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/** Filter of the question list. */
export type DraftFilter = 'ALL' | DraftQuestionReviewStatus;

/**
 * Keeps the questions of a filter.
 * @param questions the questions of the draft
 * @param filter the selected filter
 * @returns the questions to show, in position order
 */
export const filterQuestions = (questions: DraftQuestion[], filter: DraftFilter): DraftQuestion[] =>
  questions
    .filter(question => filter === 'ALL' || question.reviewStatus === filter)
    .sort((a, b) => a.position - b.position);

/**
 * Says the new review state in words, for the live region.
 * @param status the state the question moved to
 * @returns the words announced
 */
const reviewWord = (status: DraftQuestionReviewStatus): string => {
  switch (status) {
    case 'APPROVED':
      return 'aprobada';
    case 'DISCARDED':
      return 'descartada';
    case 'PENDING':
      return 'vuelve a pendiente';
  }
};

/**
 * Review of a generated draft (HU86) and import of its approved questions into
 * the bank (HU87). The draft belongs to llm-service: every action goes there,
 * and the bank of Tema 04 only receives the approved questions when the
 * professor imports them.
 */
@Component({
  selector: 'app-draft-review-page',
  imports: [
    DraftQuestionCardComponent,
    GenericBackLink,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSegmented,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    TheoryNavComponent,
  ],
  template: `
    <app-theory-nav />
    <main class="review-page">
      <generic-back-link href="/challenges/theoretical/generator" label="Volver a tus pedidos" />
      <header class="header">
        <generic-title [level]="1">Revisar preguntas generadas</generic-title>
        <generic-subtitle>
          Revisá cada pregunta: podés editarla, regenerarla o descartarla. Solo las que apruebes se
          pueden importar a tu banco.
        </generic-subtitle>
      </header>

      <p class="visually-hidden" aria-live="polite">{{ announcement() }}</p>

      @if (draftResource.isLoading() && !draft()) {
        <div aria-busy="true">
          <generic-skeleton variant="card" />
          <p class="visually-hidden" role="status">Cargando el borrador…</p>
        </div>
      } @else if (loadError(); as failure) {
        <generic-empty-state title="No pudimos abrir el borrador" [description]="failure.message">
          <generic-button action variant="secondary" (click)="draftResource.reload()">
            Reintentar
          </generic-button>
        </generic-empty-state>
      } @else if (draft(); as current) {
        <section class="toolbar" aria-labelledby="version-heading">
          <h2 id="version-heading" class="section-title">
            Versión {{ current.version }} ·
            {{ current.status === 'APPROVED' ? 'Aprobada' : 'En revisión' }}
          </h2>
          <p class="counts">
            {{ current.counts.pending }} pendientes · {{ current.counts.approved }} aprobadas ·
            {{ current.counts.discarded }} descartadas
          </p>
          <div class="toolbar-actions">
            @if (current.status === 'IN_REVIEW') {
              <generic-button
                variant="ghost"
                [disabled]="working() || approvablePending().length === 0"
                (click)="approveAllPending()"
              >
                Aprobar todas las pendientes
              </generic-button>
              <generic-button
                variant="primary"
                [disabled]="working() || !draftApprovable()"
                (click)="approveDraft(false)"
              >
                Aprobar el conjunto
              </generic-button>
            } @else {
              <generic-button variant="secondary" [disabled]="working()" (click)="openVersion()">
                Abrir una versión nueva
              </generic-button>
            }
          </div>
          @if (current.status === 'IN_REVIEW' && !draftApprovable()) {
            <p class="hint">
              Para aprobar el conjunto no puede quedar ninguna pendiente y tiene que haber al menos
              una aprobada.
            </p>
          }
          @if (current.status === 'APPROVED') {
            <p class="hint">
              Esta versión está aprobada y ya no se puede cambiar. Para corregirla, abrí una versión
              nueva.
            </p>
          }
        </section>

        @if (actionError(); as failure) {
          <generic-callout tone="danger" title="No se pudo completar la acción" [live]="true">
            <p>{{ failure.message }}</p>
            @if (failure.conflict === 'retired_sources') {
              <generic-button
                action
                variant="danger"
                [disabled]="working()"
                (click)="approveDraft(true)"
              >
                Aprobar igual
              </generic-button>
            }
          </generic-callout>
        }

        @if (current.status === 'APPROVED') {
          <section class="import" aria-labelledby="import-heading">
            <h2 id="import-heading" class="section-title">Importar al banco</h2>
            <p>
              Se importan las {{ importable().length }} preguntas aprobadas. Si una ya estaba
              importada, no se duplica.
            </p>
            <div class="toolbar-actions">
              <generic-button
                variant="primary"
                [disabled]="importing() || importable().length === 0"
                (click)="importApproved()"
              >
                {{ importing() ? 'Importando…' : 'Importar al banco' }}
              </generic-button>
            </div>
            @if (importing()) {
              <p role="status">Importando {{ importedCount() }} de {{ importable().length }}…</p>
            }
            @if (importSummary(); as summary) {
              <generic-callout
                [tone]="summary.failed.length > 0 ? 'warning' : 'success'"
                title="Importación terminada"
                [live]="true"
              >
                <ul class="summary">
                  <li>{{ summary.created }} creadas en tu banco.</li>
                  <li>
                    {{ summary.existing }} ya estaban importadas. Si querés cambiarlas, editalas en
                    tu banco.
                  </li>
                  @for (failure of summary.failed; track failure.position) {
                    <li>Pregunta {{ failure.position }}: {{ failure.reason }}</li>
                  }
                </ul>
              </generic-callout>
            }
          </section>
        }

        <section class="questions" aria-labelledby="questions-heading">
          <h2 id="questions-heading" class="section-title">Preguntas</h2>
          <generic-segmented
            label="Mostrar preguntas"
            [options]="filterOptions()"
            [value]="filter()"
            (valueChange)="setFilter($event)"
          />
          @if (shown().length === 0) {
            <generic-empty-state
              title="No hay preguntas en este filtro"
              description="Elegí otro filtro."
            />
          } @else {
            <ul class="question-list">
              @for (question of shown(); track question.id) {
                <li>
                  <app-draft-question-card
                    [question]="question"
                    [editable]="current.status === 'IN_REVIEW'"
                    [busy]="busyIds().has(question.id)"
                    [highlighted]="highlightedIds().has(question.id)"
                    (action)="act(question, $event)"
                  />
                </li>
              }
            </ul>
          }
        </section>
      }
    </main>
  `,
  styles: [
    `
      .review-page {
        display: grid;
        gap: 1.5rem;
        max-width: 60rem;
      }

      .header,
      .toolbar,
      .import,
      .questions {
        display: grid;
        gap: 0.75rem;
      }

      .section-title {
        margin: 0;
        font-size: 1.125rem;
        color: var(--tpi-text);
      }

      .counts,
      .hint {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .toolbar-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }

      .question-list,
      .summary {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftReviewPageComponent {
  private readonly generator = inject(QuestionGeneratorService);
  private readonly importer = inject(QuestionImportService);

  /** The cohort of the request, from the route. */
  readonly cohortId = input.required<string>();
  /** The generation request, from the route. */
  readonly requestId = input.required<string>();

  /** The latest version of the draft (E4). */
  protected readonly draftResource = this.generator.draftResource(
    () => this.cohortId(),
    () => this.requestId(),
  );

  /** The draft shown: the last one read, updated with each answer of llm-service. */
  protected readonly draft = linkedSignal<DraftView | undefined>(() =>
    this.draftResource.hasValue() ? this.draftResource.value() : undefined,
  );

  protected readonly loadError = computed<DraftErrorView | null>(() =>
    this.draftResource.error() ? describeDraftError(this.draftResource.error()) : null,
  );

  protected readonly filter = signal<DraftFilter>('ALL');

  protected readonly filterOptions = computed<GenericSegmentedOption[]>(() => {
    const counts = this.draft()?.counts;
    return [
      { value: 'ALL', label: 'Todas', count: this.draft()?.questions.length ?? 0 },
      { value: 'PENDING', label: 'Pendientes', count: counts?.pending ?? 0 },
      { value: 'APPROVED', label: 'Aprobadas', count: counts?.approved ?? 0 },
      { value: 'DISCARDED', label: 'Descartadas', count: counts?.discarded ?? 0 },
    ];
  });

  protected readonly shown = computed(() =>
    filterQuestions(this.draft()?.questions ?? [], this.filter()),
  );

  /** Questions with an action in flight. */
  protected readonly busyIds = signal<ReadonlySet<string>>(new Set());

  /** Questions the professor has to look at after a rejected approval. */
  protected readonly highlightedIds = signal<ReadonlySet<string>>(new Set());

  /** Whether an action on the whole draft is in flight. */
  protected readonly working = signal(false);

  protected readonly actionError = signal<DraftErrorView | null>(null);

  /** Result of the last action, for screen readers. */
  protected readonly announcement = signal('');

  protected readonly draftApprovable = computed(() => {
    const current = this.draft();
    return current !== undefined && canApproveDraft(current);
  });

  protected readonly approvablePending = computed(() =>
    (this.draft()?.questions ?? []).filter(
      question => question.reviewStatus === 'PENDING' && canApproveQuestion(question),
    ),
  );

  protected readonly importable = computed(() => {
    const current = this.draft();
    return current ? importableQuestions(current) : [];
  });

  protected readonly importing = signal(false);
  protected readonly importedCount = signal(0);
  private readonly importResults = signal<ImportResult[] | null>(null);
  protected readonly importSummary = computed(() => {
    const results = this.importResults();
    return results ? summarizeImport(results) : null;
  });

  protected setFilter(value: string): void {
    this.filter.set(value as DraftFilter);
  }

  /** Runs what the professor asked on one question (E5, E6, E7). */
  protected act(question: DraftQuestion, action: DraftQuestionAction): void {
    const cohortId = this.cohortId();
    const requestId = this.requestId();
    let call: Observable<DraftQuestion>;
    let done: string;
    switch (action.kind) {
      case 'review':
        call = this.generator.reviewQuestion(cohortId, requestId, question.id, action.status);
        done = `Pregunta ${question.position}: ${reviewWord(action.status)}.`;
        break;
      case 'edit':
        call = this.generator.editQuestion(cohortId, requestId, question.id, action.edit);
        done = `Pregunta ${question.position} guardada.`;
        break;
      case 'regenerate':
        call = this.generator.regenerateQuestion(cohortId, requestId, question.id);
        done = `Pregunta ${question.position} regenerada.`;
        break;
    }
    this.setBusy(question.id, true);
    this.actionError.set(null);
    call.subscribe({
      next: updated => {
        this.setBusy(question.id, false);
        this.draft.update(current => (current ? withQuestion(current, updated) : current));
        this.unhighlight(question.id);
        this.announcement.set(done);
      },
      error: (error: unknown) => {
        this.setBusy(question.id, false);
        // A regeneration cut by the gateway (504) may still have finished: read the draft again.
        if (error instanceof HttpErrorResponse && error.status === 504) {
          this.draftResource.reload();
        }
        this.actionError.set(describeDraftError(error));
      },
    });
  }

  /** Approves every pending question that can be approved, one by one. */
  protected approveAllPending(): void {
    const pending = this.approvablePending();
    if (pending.length === 0) {
      return;
    }
    this.working.set(true);
    this.actionError.set(null);
    from(pending)
      .pipe(
        concatMap(question =>
          this.generator.reviewQuestion(this.cohortId(), this.requestId(), question.id, 'APPROVED'),
        ),
      )
      .subscribe({
        next: updated =>
          this.draft.update(current => (current ? withQuestion(current, updated) : current)),
        error: (error: unknown) => {
          this.working.set(false);
          this.actionError.set(describeDraftError(error));
        },
        complete: () => {
          this.working.set(false);
          this.announcement.set(`Se aprobaron ${pending.length} preguntas.`);
        },
      });
  }

  /**
   * Approves the whole set (E8).
   * @param acknowledgeRetiredSources whether the professor accepts questions from retired material
   */
  protected approveDraft(acknowledgeRetiredSources: boolean): void {
    this.working.set(true);
    this.actionError.set(null);
    this.generator
      .approveDraft(
        this.cohortId(),
        this.requestId(),
        acknowledgeRetiredSources ? { acknowledgeRetiredSources: true } : {},
      )
      .subscribe({
        next: approved => {
          this.working.set(false);
          this.draft.set(approved);
          this.highlightedIds.set(new Set());
          this.announcement.set('El conjunto quedó aprobado. Ya podés importarlo a tu banco.');
        },
        error: (error: unknown) => {
          this.working.set(false);
          const failure = describeDraftError(error);
          this.actionError.set(failure);
          this.highlightedIds.set(new Set(failure.questionIds));
        },
      });
  }

  /** Opens a new version in review from the approved one (E9). */
  protected openVersion(): void {
    this.working.set(true);
    this.actionError.set(null);
    this.generator.openDraftVersion(this.cohortId(), this.requestId()).subscribe({
      next: opened => {
        this.working.set(false);
        this.draft.set(opened);
        this.importResults.set(null);
        this.announcement.set(`Se abrió la versión ${opened.version}.`);
      },
      error: (error: unknown) => {
        this.working.set(false);
        const failure = describeDraftError(error);
        // version_in_review_exists: there is already one, so load it.
        if (failure.conflict === 'version_in_review_exists') {
          this.draftResource.reload();
          this.announcement.set(failure.message);
          return;
        }
        this.actionError.set(failure);
      },
    });
  }

  /** Imports the approved questions into the bank, one by one (HU87). */
  protected importApproved(): void {
    const questions = this.importable();
    const generationRequestId = this.requestId();
    if (questions.length === 0 || this.importing()) {
      return;
    }
    this.importing.set(true);
    this.importedCount.set(0);
    this.importResults.set(null);
    from(questions)
      .pipe(
        concatMap(question => {
          const request = toImportedItem(question, generationRequestId);
          const result: Observable<ImportResult> = request
            ? this.importer.importItem(request).pipe(
                map(({ created }): ImportResult => ({
                  position: question.position,
                  outcome: created ? 'created' : 'existing',
                })),
                catchError((error: unknown) =>
                  of<ImportResult>({
                    position: question.position,
                    outcome: 'failed',
                    reason: importFailureReason(error),
                  }),
                ),
              )
            : of<ImportResult>({
                position: question.position,
                outcome: 'unsupported',
                reason: 'Tipo de pregunta no soportado por el banco.',
              });
          return result.pipe(tap(() => this.importedCount.update(count => count + 1)));
        }),
        toArray(),
      )
      .subscribe(results => {
        this.importing.set(false);
        this.importResults.set(results);
        const summary = summarizeImport(results);
        this.announcement.set(
          `Importación terminada: ${summary.created} creadas, ${summary.existing} ya estaban, ` +
            `${summary.failed.length} con problemas.`,
        );
      });
  }

  private setBusy(questionId: string, busy: boolean): void {
    this.busyIds.update(current => {
      const next = new Set(current);
      if (busy) {
        next.add(questionId);
      } else {
        next.delete(questionId);
      }
      return next;
    });
  }

  private unhighlight(questionId: string): void {
    this.highlightedIds.update(current => {
      const next = new Set(current);
      next.delete(questionId);
      return next;
    });
  }
}
