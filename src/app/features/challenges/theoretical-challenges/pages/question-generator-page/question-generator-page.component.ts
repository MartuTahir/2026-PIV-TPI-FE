import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBackLink,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  GenerationRequest,
  GenerationRequestStatus,
  isFinishedGeneration,
} from '../../data-access/question-generator.models';
import {
  DEFAULT_GENERATION_FORM,
  GenerationFormErrors,
  GenerationFormValue,
  GeneratorErrorView,
  describeGeneratorError,
  failureMessage,
  nextPollDelay,
  toGenerationPayload,
  validateGenerationForm,
} from '../../data-access/question-generator.rules';
import {
  QuestionGeneratorService,
  generatorCohortsOf,
} from '../../data-access/question-generator.service';
import { GenerationRequestFormComponent } from '../../ui/generation-request-form/generation-request-form.component';
import {
  GENERATION_STATUS_LABELS,
  GenerationRequestListComponent,
} from '../../ui/generation-request-list/generation-request-list.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/**
 * Says where a followed request stands, for the live region (HU85 CA1).
 * @param status the current status of the request
 * @param failureCode why it failed, when it did
 * @returns the sentence the page shows and screen readers announce
 */
export const followedStatusMessage = (
  status: GenerationRequestStatus,
  failureCode?: string,
): string => {
  switch (status) {
    case 'PENDING':
      return 'Tu pedido está en cola. Podés salir de esta pantalla: lo vas a encontrar en tus pedidos.';
    case 'GENERATING':
      return 'El generador está escribiendo las preguntas. Esto puede tardar unos minutos.';
    case 'READY':
      return 'Las preguntas están listas para revisar.';
    case 'FAILED':
      return failureMessage(failureCode);
  }
};

/**
 * "Generar con IA" (HU85): the professor asks llm-service (Tema 07) for theory
 * questions about the material of a cohort and follows the request until the
 * draft is ready. Nothing here is saved in Tema 04: the bank only receives the
 * questions the professor approves and imports later (HU87).
 */
@Component({
  selector: 'app-question-generator-page',
  imports: [
    GenerationRequestFormComponent,
    GenerationRequestListComponent,
    GenericBackLink,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSelect,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    TheoryNavComponent,
  ],
  template: `
    <app-theory-nav />
    <main class="generator-page">
      <generic-back-link href="/challenges/theoretical/bank" label="Volver al banco de preguntas" />
      <header class="header">
        <generic-title [level]="1">Generar preguntas con IA</generic-title>
        <generic-subtitle>
          El generador de LLM escribe preguntas teóricas a partir del material del curso. Después
          las revisás una por una y solo las que apruebes pasan a tu banco.
        </generic-subtitle>
      </header>

      @if (cohorts.isLoading()) {
        <div aria-busy="true">
          <generic-skeleton variant="text" [lines]="2" />
          <p class="visually-hidden" role="status">Cargando tus cursos…</p>
        </div>
      } @else if (cohorts.error()) {
        <generic-empty-state
          title="No pudimos cargar tus cursos"
          description="Revisá tu conexión y probá de nuevo."
        >
          <generic-button action variant="secondary" (click)="cohorts.reload()">
            Reintentar
          </generic-button>
        </generic-empty-state>
      } @else if (cohortOptions().length === 0) {
        <generic-empty-state
          title="No tenés cursos para generar preguntas"
          description="El generador está disponible en los cursos donde sos profesor a cargo, no de solo lectura."
        />
      } @else {
        <section class="section" aria-labelledby="cohort-heading">
          <h2 id="cohort-heading" class="section-title">Curso</h2>
          <generic-select
            label="Curso para el que se generan las preguntas"
            [options]="cohortOptions()"
            [disabled]="submitting()"
            [value]="cohortId() ?? ''"
            (valueChange)="selectCohort($event)"
          />
        </section>

        <section class="section" aria-labelledby="request-heading">
          <h2 id="request-heading" class="section-title">Nuevo pedido</h2>
          @if (material.isLoading()) {
            <div aria-busy="true">
              <generic-skeleton variant="card" />
              <p class="visually-hidden" role="status">Cargando el material del curso…</p>
            </div>
          } @else if (material.error()) {
            <generic-empty-state
              title="No pudimos cargar el material del curso"
              [description]="materialErrorMessage()"
            >
              <generic-button action variant="secondary" (click)="material.reload()">
                Reintentar
              </generic-button>
            </generic-empty-state>
          } @else if (documents().length === 0) {
            <generic-empty-state
              title="Este curso no tiene material para generar preguntas"
              description="Cuando el curso tenga documentos cargados, vas a poder elegirlos acá."
            />
          } @else {
            @if (submitError(); as failure) {
              <generic-callout tone="danger" title="No se pudo enviar el pedido" [live]="true">
                <p>{{ failure.message }}</p>
              </generic-callout>
            }
            <app-generation-request-form
              [(value)]="form"
              [material]="documents()"
              [errors]="visibleErrors()"
              [violations]="submitError()?.violations ?? []"
              [submitting]="submitting()"
              (submitted)="submit()"
            />
          }
        </section>

        @if (followed.value(); as request) {
          <section class="section" aria-labelledby="followed-heading">
            <h2 id="followed-heading" class="section-title">Estado del pedido</h2>
            <generic-callout [tone]="followedTone()" [title]="statusLabels[request.status]">
              <p aria-live="polite">{{ followedMessage() }}</p>
              @if (request.status === 'READY') {
                <generic-button action variant="primary" (click)="review(request)">
                  Revisar preguntas
                </generic-button>
              }
            </generic-callout>
          </section>
        }

        <section class="section" aria-labelledby="history-heading">
          <h2 id="history-heading" class="section-title">Tus pedidos</h2>
          @if (requests.isLoading() && !requests.hasValue()) {
            <div aria-busy="true">
              <generic-skeleton variant="text" [lines]="3" />
              <p class="visually-hidden" role="status">Cargando tus pedidos…</p>
            </div>
          } @else if (requests.error()) {
            <generic-empty-state
              title="No pudimos cargar tus pedidos"
              description="Probá de nuevo en unos minutos."
            >
              <generic-button action variant="secondary" (click)="requests.reload()">
                Reintentar
              </generic-button>
            </generic-empty-state>
          } @else if (requestList().length === 0) {
            <generic-empty-state
              title="Todavía no pediste preguntas en este curso"
              description="Completá el formulario para hacer tu primer pedido."
            />
          } @else {
            <app-generation-request-list
              [requests]="requestList()"
              [followedId]="followedId()"
              (followed)="follow($event)"
              (reviewed)="review($event)"
            />
          }
        </section>
      }
    </main>
  `,
  styles: [
    `
      .generator-page {
        display: grid;
        gap: 1.5rem;
        max-width: 60rem;
      }

      .header {
        display: grid;
        gap: 0.5rem;
      }

      .section {
        display: grid;
        gap: 0.75rem;
      }

      .section-title {
        margin: 0;
        font-size: 1.125rem;
        color: var(--tpi-text);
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
export class QuestionGeneratorPageComponent {
  private readonly generator = inject(QuestionGeneratorService);
  private readonly router = inject(Router);

  protected readonly statusLabels = GENERATION_STATUS_LABELS;

  /** Cohorts where the user is a full professor. */
  protected readonly cohorts = this.generator.cohortsResource();

  protected readonly cohortOptions = computed<GenericSelectOption[]>(() =>
    generatorCohortsOf(this.cohorts.hasValue() ? this.cohorts.value() : undefined).map(cohort => ({
      value: cohort.id,
      label: `${cohort.courseBaseName} (desde ${cohort.startDate})`,
    })),
  );

  /** The selected cohort: the first one until the professor picks another. */
  protected readonly cohortId = linkedSignal<GenericSelectOption[], string | undefined>({
    source: this.cohortOptions,
    computation: (options, previous) =>
      options.some(option => option.value === previous?.value)
        ? previous?.value
        : options[0]?.value,
  });

  /** Documents the generator can read for the selected cohort (E10). */
  protected readonly material = this.generator.materialResource(() => this.cohortId());

  protected readonly documents = computed(() =>
    this.material.hasValue() ? (this.material.value()?.items ?? []) : [],
  );

  /** The professor's requests of the selected cohort, newest first (E2). */
  protected readonly requests = this.generator.requestsResource(() => this.cohortId());

  protected readonly requestList = computed(() =>
    this.requests.hasValue() ? (this.requests.value()?.items ?? []) : [],
  );

  /** What the professor filled in. Changing the cohort clears the chosen documents. */
  protected readonly form = linkedSignal<string | undefined, GenerationFormValue>({
    source: this.cohortId,
    computation: (_cohort, previous) => ({
      ...(previous?.value ?? DEFAULT_GENERATION_FORM),
      documents: [],
    }),
  });

  /** Whether the professor already tried to send: errors show from then on. */
  private readonly attempted = signal(false);

  protected readonly errors = computed<GenerationFormErrors>(() =>
    validateGenerationForm(this.form(), this.documents()),
  );

  protected readonly visibleErrors = computed<GenerationFormErrors>(() =>
    this.attempted() ? this.errors() : {},
  );

  protected readonly submitting = signal(false);

  protected readonly submitError = signal<GeneratorErrorView | null>(null);

  /** The request whose status is followed. */
  protected readonly followedId = signal<string | undefined>(undefined);

  /** The followed request (E3), checked again until it is ready or failed. */
  protected readonly followed = this.generator.requestResource(
    () => this.cohortId(),
    () => this.followedId(),
  );

  protected readonly followedMessage = computed(() => {
    const request = this.followed.value();
    return request ? followedStatusMessage(request.status, request.failureCode) : '';
  });

  protected readonly followedTone = computed(() => {
    const status = this.followed.value()?.status;
    if (status === 'READY') {
      return 'success';
    }
    return status === 'FAILED' ? 'danger' : 'info';
  });

  protected readonly materialErrorMessage = computed(
    () => describeGeneratorError(this.material.error()).message,
  );

  /**
   * The key of the submission being sent. It is reused while the same form is
   * retried, so a lost answer never creates a second request (HU85 CA7).
   */
  private submission: { form: GenerationFormValue; key: string } | null = null;

  /** When the professor started following the current request, for the poll rhythm. */
  private followStartedAt = 0;

  /** Last status seen, to refresh the list only when it changes. */
  private lastStatus: GenerationRequestStatus | undefined;

  constructor() {
    // Check the followed request again until it is ready or failed: every 3 s
    // for a minute, then every 10 s. Leaving the page clears the timer.
    effect(onCleanup => {
      const request = this.followed.value();
      if (!request || isFinishedGeneration(request.status) || this.followed.isLoading()) {
        return;
      }
      const timer = setTimeout(
        () => this.followed.reload(),
        nextPollDelay(Date.now() - this.followStartedAt),
      );
      onCleanup(() => clearTimeout(timer));
    });

    // When the followed request changes status, the list shows the new one too.
    effect(() => {
      const status = this.followed.value()?.status;
      if (status && status !== this.lastStatus) {
        this.lastStatus = status;
        untracked(() => this.requests.reload());
      }
    });

    // A change of cohort stops following a request of the previous one.
    effect(() => {
      this.cohortId();
      untracked(() => {
        this.followedId.set(undefined);
        this.submitError.set(null);
        this.attempted.set(false);
      });
    });
  }

  protected selectCohort(cohortId: string): void {
    this.cohortId.set(cohortId || undefined);
  }

  /** Opens the review of a ready request (HU86). */
  protected review(request: GenerationRequest): void {
    const cohortId = this.cohortId();
    if (cohortId) {
      void this.router.navigate([
        '/challenges/theoretical/generator',
        cohortId,
        'requests',
        request.id,
      ]);
    }
  }

  protected follow(request: GenerationRequest): void {
    this.lastStatus = undefined;
    this.followStartedAt = Date.now();
    this.followedId.set(request.id);
  }

  /** Validates the form and asks for the generation (E1). */
  protected submit(): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.submitting()) {
      return;
    }
    this.attempted.set(true);
    if (Object.keys(this.errors()).length > 0) {
      return;
    }
    const form = this.form();
    if (this.submission?.form !== form) {
      this.submission = { form, key: crypto.randomUUID() };
    }
    this.submitting.set(true);
    this.submitError.set(null);
    this.generator
      .createRequest(cohortId, toGenerationPayload(form), this.submission.key)
      .subscribe({
        next: request => {
          this.submitting.set(false);
          this.submission = null;
          this.attempted.set(false);
          this.follow(request);
          this.requests.reload();
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.submitError.set(describeGeneratorError(error));
          // 422 idempotency_key_reused: the key went with another body, so the next try needs a new one.
          if (error instanceof HttpErrorResponse && error.status === 422) {
            this.submission = null;
          }
        },
      });
  }
}
