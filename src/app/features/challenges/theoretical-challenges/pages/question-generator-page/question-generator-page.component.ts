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

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { TheoryTranslate } from '../../data-access/theory-translate';

import {
  GenerationRequest,
  GenerationRequestPayload,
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
  isRetryableFailure,
  nextPollDelay,
  toGenerationPayload,
  toRetryPayload,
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
  t: TheoryTranslate = key => key,
): string => {
  switch (status) {
    case 'PENDING':
      return t('theoretical.generator.followed.pending');
    case 'GENERATING':
      return t('theoretical.generator.followed.generating');
    case 'READY':
      return t('theoretical.generator.followed.ready');
    case 'FAILED':
      return failureMessage(failureCode, t);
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
    TPipe,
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
      <generic-back-link
        href="/challenges/theoretical/bank"
        [label]="'theoretical.generator.back' | t"
      />
      <header class="header">
        <generic-title [level]="1">{{ 'theoretical.generator.title' | t }}</generic-title>
        <generic-subtitle>{{ 'theoretical.generator.subtitle' | t }}</generic-subtitle>
      </header>

      <!-- Always in the DOM: a live region created together with its text may not be announced. -->
      <p id="followed-status" class="visually-hidden" aria-live="polite">{{ followedMessage() }}</p>

      @if (cohorts.isLoading()) {
        <div aria-busy="true">
          <generic-skeleton variant="text" [lines]="2" />
          <p class="visually-hidden" role="status">
            {{ 'theoretical.generator.cohortsLoading' | t }}
          </p>
        </div>
      } @else if (cohorts.error()) {
        <generic-empty-state
          [title]="'theoretical.generator.cohortsError' | t"
          [description]="'theoretical.generator.connectionHint' | t"
        >
          <generic-button action variant="secondary" (click)="cohorts.reload()">
            {{ 'theoretical.generator.retry' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (cohortOptions().length === 0) {
        <generic-empty-state
          [title]="'theoretical.generator.cohortsEmpty' | t"
          [description]="'theoretical.generator.cohortsHint' | t"
        />
      } @else {
        <section class="section" aria-labelledby="cohort-heading">
          <h2 id="cohort-heading" class="section-title">
            {{ 'theoretical.generator.course' | t }}
          </h2>
          <generic-select
            [label]="'theoretical.generator.courseLabel' | t"
            [options]="cohortOptions()"
            [disabled]="submitting()"
            [value]="cohortId() ?? ''"
            (valueChange)="selectCohort($event)"
          />
        </section>

        <section class="section" aria-labelledby="request-heading">
          <h2 id="request-heading" class="section-title">
            {{ 'theoretical.generator.newRequest' | t }}
          </h2>
          @if (material.isLoading()) {
            <div aria-busy="true">
              <generic-skeleton variant="card" />
              <p class="visually-hidden" role="status">
                {{ 'theoretical.generator.materialLoading' | t }}
              </p>
            </div>
          } @else if (material.error()) {
            <generic-empty-state
              [title]="'theoretical.generator.materialError' | t"
              [description]="materialErrorMessage()"
            >
              <generic-button action variant="secondary" (click)="material.reload()">
                {{ 'theoretical.generator.retry' | t }}
              </generic-button>
            </generic-empty-state>
          } @else if (documents().length === 0) {
            <generic-empty-state
              [title]="'theoretical.generator.materialEmpty' | t"
              [description]="'theoretical.generator.materialHint' | t"
            />
          } @else {
            @if (submitError(); as failure) {
              <generic-callout
                tone="danger"
                [title]="'theoretical.generator.submitError' | t"
                [live]="true"
              >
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

        @if (followedRequest() || followedError()) {
          <section class="section" aria-labelledby="followed-heading">
            <h2 id="followed-heading" class="section-title">
              {{ 'theoretical.generator.followedHeading' | t }}
            </h2>
            @if (followedRequest(); as request) {
              <generic-callout [tone]="followedTone()" [title]="statusLabels[request.status] | t">
                <p>{{ followedMessage() }}</p>
                @if (request.status === 'READY') {
                  <generic-button action variant="primary" (click)="review(request)">
                    {{ 'theoretical.generator.review' | t }}
                  </generic-button>
                }
                @if (retryPayload()) {
                  <generic-button
                    action
                    variant="secondary"
                    [disabled]="submitting()"
                    (click)="retry()"
                  >
                    {{ 'theoretical.generator.retryRequest' | t }}
                  </generic-button>
                }
              </generic-callout>
            }
            @if (followedError(); as failure) {
              <generic-callout tone="danger" [title]="'theoretical.generator.followedError' | t">
                <p>{{ failure.message }}</p>
                <generic-button action variant="secondary" (click)="checkAgain()">
                  {{ 'theoretical.generator.checkAgain' | t }}
                </generic-button>
              </generic-callout>
            }
            @if (retryError(); as message) {
              <generic-callout tone="danger" [title]="'theoretical.generator.submitError' | t">
                <p>{{ message }}</p>
              </generic-callout>
            }
          </section>
        }

        <section class="section" aria-labelledby="history-heading">
          <h2 id="history-heading" class="section-title">
            {{ 'theoretical.generator.history' | t }}
          </h2>
          @if (requests.isLoading() && !requests.hasValue()) {
            <div aria-busy="true">
              <generic-skeleton variant="text" [lines]="3" />
              <p class="visually-hidden" role="status">
                {{ 'theoretical.generator.historyLoading' | t }}
              </p>
            </div>
          } @else if (requests.error()) {
            <generic-empty-state
              [title]="'theoretical.generator.historyError' | t"
              [description]="'theoretical.generator.historyRetry' | t"
            >
              <generic-button action variant="secondary" (click)="requests.reload()">
                {{ 'theoretical.generator.retry' | t }}
              </generic-button>
            </generic-empty-state>
          } @else if (requestList().length === 0) {
            <generic-empty-state
              [title]="'theoretical.generator.historyEmpty' | t"
              [description]="'theoretical.generator.historyHint' | t"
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
  private readonly i18n = inject(I18nPort);
  private readonly t: TheoryTranslate = (key, params) => {
    this.i18n.lang();
    return this.i18n.t(key, params);
  };

  private readonly generator = inject(QuestionGeneratorService);
  private readonly router = inject(Router);

  protected readonly statusLabels = GENERATION_STATUS_LABELS;

  /** Cohorts where the user is a full professor. */
  protected readonly cohorts = this.generator.cohortsResource();

  protected readonly cohortOptions = computed<GenericSelectOption[]>(() =>
    generatorCohortsOf(this.cohorts.hasValue() ? this.cohorts.value() : undefined).map(cohort => ({
      value: cohort.id,
      label: this.t('theoretical.generator.cohortOption', {
        name: cohort.courseBaseName,
        date: cohort.startDate,
      }),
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
    validateGenerationForm(this.form(), this.documents(), this.t),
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

  /**
   * The followed request, read safely: `value()` of a resource in error state
   * throws, so a failed check (503, network, 404) must never reach the template or
   * an effect through it. While the check fails, the last request read for the same
   * id stays here, so the professor still sees where the request stood.
   */
  protected readonly followedRequest = linkedSignal<
    { id: string | undefined; request: GenerationRequest | undefined },
    GenerationRequest | undefined
  >({
    source: () => ({
      id: this.followedId(),
      request: this.followed.hasValue() ? this.followed.value() : undefined,
    }),
    computation: (source, previous) =>
      source.request ?? (previous?.source.id === source.id ? previous?.value : undefined),
  });

  /** Why the last check of the followed request failed, shown with a way to check again. */
  protected readonly followedError = computed<GeneratorErrorView | null>(() => {
    const error = this.followed.error();
    return error ? describeGeneratorError(error, this.t) : null;
  });

  protected readonly followedMessage = computed(() => {
    const request = this.followedRequest();
    return request ? followedStatusMessage(request.status, request.failureCode, this.t) : '';
  });

  protected readonly followedTone = computed(() => {
    const status = this.followedRequest()?.status;
    if (status === 'READY') {
      return 'success';
    }
    return status === 'FAILED' ? 'danger' : 'info';
  });

  /** Why the last retry could not be sent, shown next to the retry button. */
  protected readonly retryError = signal<string | null>(null);

  /**
   * The body to send again when the followed request failed and retrying makes
   * sense. It is built from what the service returned for that request, so it
   * works for requests of earlier visits too. Without `parameters` (llm-service
   * not upgraded yet) there is nothing to send and no retry is offered (HU92 CA4).
   */
  protected readonly retryPayload = computed<GenerationRequestPayload | undefined>(() => {
    const request = this.followedRequest();
    if (request?.status !== 'FAILED' || !isRetryableFailure(request.failureCode)) {
      return undefined;
    }
    return toRetryPayload(request);
  });

  protected readonly materialErrorMessage = computed(
    () => describeGeneratorError(this.material.error(), this.t).message,
  );

  /**
   * The key of the submission being sent. It is reused while the same form is
   * retried, so a lost answer never creates a second request (HU85 CA7).
   */
  private submission: { form: GenerationFormValue; key: string } | null = null;

  /**
   * The key of the retry being sent, per failed request. Like `submission`, it is
   * reused while the same retry is clicked again, so a lost answer never creates
   * a second request.
   */
  private retryAttempt: { requestId: string; key: string } | null = null;

  /** When the professor started following the current request, for the poll rhythm. */
  private followStartedAt = 0;

  /** Last status seen, to refresh the list only when it changes. */
  private lastStatus: GenerationRequestStatus | undefined;

  constructor() {
    // Check the followed request again until it is ready or failed: every 3 s
    // for a minute, then every 10 s. Leaving the page clears the timer. While a
    // check fails the polling stops: retrying a 404 or a dead connection by itself
    // only hides the problem, so the professor decides with "check again".
    effect(onCleanup => {
      const request = this.followedRequest();
      if (
        !request ||
        isFinishedGeneration(request.status) ||
        this.followed.isLoading() ||
        this.followed.error()
      ) {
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
      const status = this.followedRequest()?.status;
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
        this.retryError.set(null);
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

  /** Asks again for the status of the followed request after a failed check. */
  protected checkAgain(): void {
    this.followed.reload();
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
    this.dispatch(cohortId, toGenerationPayload(form), this.submission.key, 'submit');
  }

  /**
   * Sends the parameters of the failed request again as a new request: its own
   * key, so the service creates another one and the failed one stays as it is
   * (HU92 scenario 3). The key stays the same until the retry succeeds or the
   * service rejects it, so clicking again after a lost answer is safe.
   */
  protected retry(): void {
    const cohortId = this.cohortId();
    const failedId = this.followedRequest()?.id;
    const payload = this.retryPayload();
    if (!cohortId || !failedId || !payload || this.submitting()) {
      return;
    }
    if (this.retryAttempt?.requestId !== failedId) {
      this.retryAttempt = { requestId: failedId, key: crypto.randomUUID() };
    }
    this.dispatch(cohortId, payload, this.retryAttempt.key, 'retry');
  }

  /**
   * Asks for the generation (E1) and follows the request it creates. A failure is
   * shown where the professor acted: next to the form, or next to the retry button.
   */
  private dispatch(
    cohortId: string,
    payload: GenerationRequestPayload,
    key: string,
    origin: 'submit' | 'retry',
  ): void {
    this.submitting.set(true);
    this.submitError.set(null);
    this.retryError.set(null);
    this.generator.createRequest(cohortId, payload, key).subscribe({
      next: request => {
        this.submitting.set(false);
        this.submission = null;
        this.retryAttempt = null;
        this.attempted.set(false);
        this.follow(request);
        this.requests.reload();
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        const status = error instanceof HttpErrorResponse ? error.status : undefined;
        if (origin === 'retry') {
          // The service checks a retry like any request: 400 means it cannot be repeated as it is.
          this.retryError.set(
            status === 400
              ? this.t('theoretical.generator.errors.retryRejected')
              : describeGeneratorError(error, this.t).message,
          );
        } else {
          this.submitError.set(describeGeneratorError(error, this.t));
        }
        // 422 idempotency_key_reused: the key went with another body, so the next try needs a new one.
        // A rejected retry (400) created nothing and sends the same body, so it also starts over.
        if (status === 422 || (origin === 'retry' && status === 400)) {
          this.submission = null;
          this.retryAttempt = null;
        }
      },
    });
  }
}
