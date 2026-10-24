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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericBadge,
  GenericCallout,
  GenericCard,
  GenericPageLoading,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { StatementViewComponent } from '../../ui/statement-view/statement-view.component';
import { buildAttemptReview } from '../../data-access/attempt-review';
import { ReviewOutcome } from '../../data-access/attempt-review.models';
import {
  AttemptReviewService,
  AttemptReviewSource,
} from '../../data-access/attempt-review.service';
import { BackLinkComponent } from '../../../../../shared/ui/back-link/back-link.component';

/** Icon of each outcome, shown next to its text so the state never depends on color alone. */
export const REVIEW_OUTCOME_ICONS: Readonly<Record<ReviewOutcome, string>> = {
  correct: '✓',
  partial: '◐',
  incorrect: '✗',
  penalized: '✗',
  pending: '◷',
};

/** Tone of the badge of each outcome; the text and the icon carry the meaning too. */
const OUTCOME_TONES: Readonly<Record<ReviewOutcome, 'success' | 'gold' | 'danger' | 'primary'>> = {
  correct: 'success',
  partial: 'gold',
  incorrect: 'danger',
  penalized: 'danger',
  pending: 'primary',
};

/** Why the review could not open, as the i18n key of its message. */
export type ReviewLoadError =
  | 'theoretical.attempt.review.notFound'
  | 'theoretical.attempt.review.forbidden'
  | 'theoretical.attempt.review.generic';

/**
 * Maps a failed load to the message the student reads.
 * @param error the failed request
 * @returns the i18n key: 404 unknown attempt, 403 somebody else's attempt, anything else generic
 */
export const reviewErrorKey = (error: unknown): ReviewLoadError => {
  const status =
    error instanceof HttpErrorResponse
      ? error.status
      : typeof (error as { status?: unknown })?.status === 'number'
        ? (error as { status: number }).status
        : 0;
  return status === 404
    ? 'theoretical.attempt.review.notFound'
    : status === 403
      ? 'theoretical.attempt.review.forbidden'
      : 'theoretical.attempt.review.generic';
};

/** The notice of a state without a final grade, as the i18n keys of its title and text. */
const STATUS_NOTICES: Readonly<Record<string, { title: string; text: string }>> = {
  UNDER_REVIEW: {
    title: 'theoretical.attempt.result.pendingTitle',
    text: 'theoretical.attempt.result.pendingText',
  },
  NO_ANSWERS: {
    title: 'theoretical.attempt.result.noAnswersTitle',
    text: 'theoretical.attempt.result.noAnswersText',
  },
  CORRECTION_EXPIRED: {
    title: 'theoretical.attempt.result.expiredTitle',
    text: 'theoretical.attempt.result.expiredText',
  },
  // HU102: the review asks for a delivery, so it does not come up today; it says the same if it does.
  CLOSED_BY_ENGINE: {
    title: 'theoretical.attempt.result.closedTitle',
    text: 'theoretical.attempt.result.closedText',
  },
  LATE_REJECTED: {
    title: 'theoretical.attempt.result.rejectedTitle',
    text: 'theoretical.attempt.result.rejectedText',
  },
};

/**
 * "Ver mis respuestas" (HU74): after submitting, what the student answered in each question,
 * how it went and how many points it gave. Classic look in both presentation modes. The backend
 * does not send the correct answer, so the screen tells the state of each answer, not the key.
 */
@Component({
  selector: 'app-attempt-review-page',
  imports: [
    BackLinkComponent,
    StatementViewComponent,
    GenericBadge,
    GenericCallout,
    GenericCard,
    GenericPageLoading,
    GenericSubtitle,
    GenericTitle,
    TPipe,
  ],
  template: `
    <main class="review-page">
      <app-back-link [to]="backHref()" [label]="'theoretical.attempt.review.back' | t" />
      <header class="header">
        <generic-title [level]="1">{{ 'theoretical.attempt.review.title' | t }}</generic-title>
        <generic-subtitle>{{ 'theoretical.attempt.review.subtitle' | t }}</generic-subtitle>
      </header>

      <generic-page-loading
        [title]="'theoretical.attempt.review.loading' | t"
        [level]="2"
        [loading]="loading()"
      />
      @if (loading()) {
        <!-- The page loading above covers the first load. -->
      } @else if (errorKey(); as key) {
        <generic-callout tone="danger" [title]="'theoretical.attempt.review.loadErrorTitle' | t">
          <p>{{ key | t }}</p>
        </generic-callout>
      } @else if (review(); as current) {
        @if (!current.submitted) {
          <generic-callout
            tone="warning"
            [title]="'theoretical.attempt.review.notSubmittedTitle' | t"
          >
            <p>{{ 'theoretical.attempt.review.notSubmittedText' | t }}</p>
          </generic-callout>
        } @else {
          @if (notice(); as shown) {
            <generic-callout tone="info" [title]="shown.title | t">
              <p>{{ shown.text | t }}</p>
            </generic-callout>
          }
          <section class="summary" aria-labelledby="review-summary">
            <h2 id="review-summary" class="visually-hidden">
              {{ 'theoretical.attempt.result.title' | t }}
            </h2>
            @if (current.grade !== null) {
              <p class="grade">
                {{
                  'theoretical.attempt.review.grade'
                    | t: { grade: current.grade, scale: current.scale }
                }}
              </p>
            }
            <p>
              {{
                'theoretical.attempt.review.summary'
                  | t: { correct: current.correctCount, total: current.questions.length }
              }}
            </p>
            <p class="muted">{{ 'theoretical.attempt.review.noKeyNote' | t }}</p>
          </section>

          <ol class="questions" [attr.aria-label]="'theoretical.attempt.review.listLabel' | t">
            @for (question of current.questions; track question.itemVersionId) {
              <li class="question" [attr.data-outcome]="question.outcome">
                <generic-card padding="md">
                  <article [attr.aria-labelledby]="'review-q-' + question.position">
                    <h2 class="question-title" [id]="'review-q-' + question.position">
                      {{ 'theoretical.attempt.review.question' | t: { number: question.position } }}
                    </h2>
                    <app-statement-view class="statement" [statement]="question.statement" />

                    <div class="status">
                      <generic-badge [tone]="tone(question.outcome)" size="sm">
                        <span aria-hidden="true">{{ icon(question.outcome) }}</span>
                        {{ 'theoretical.attempt.review.outcome.' + question.outcome | t }}
                      </generic-badge>
                      <span class="points">
                        @if (question.pointsObtained !== null) {
                          {{
                            'theoretical.attempt.review.points'
                              | t
                                : {
                                    obtained: question.pointsObtained,
                                    possible: question.pointsPossible,
                                  }
                          }}
                        } @else {
                          {{
                            'theoretical.attempt.review.pointsPending'
                              | t: { possible: question.pointsPossible }
                          }}
                        }
                      </span>
                    </div>

                    @if (question.variables.length > 0) {
                      <h3 class="part-title">{{ 'theoretical.attempt.review.variables' | t }}</h3>
                      <ul class="variables">
                        @for (variable of question.variables; track variable.name) {
                          <li>
                            <code>{{ variable.name }} = {{ variable.text }}</code>
                          </li>
                        }
                      </ul>
                    }

                    <h3 class="part-title">{{ 'theoretical.attempt.review.yourAnswer' | t }}</h3>
                    @if (question.answered) {
                      <ul class="answer">
                        @for (line of question.lines; track $index) {
                          <li>
                            @if (line.label !== null) {
                              <span class="part-label">{{ line.label }}:</span>
                            }
                            {{ line.text }}
                          </li>
                        }
                      </ul>
                    } @else {
                      <p class="muted">{{ 'theoretical.attempt.review.noAnswer' | t }}</p>
                    }
                    @if (question.outcome === 'pending') {
                      <p class="muted">{{ 'theoretical.attempt.review.pendingNote' | t }}</p>
                    }
                  </article>
                </generic-card>
              </li>
            }
          </ol>
        }
      }
    </main>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .review-page {
        display: grid;
        gap: var(--page-gap);
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .summary p {
        margin: 0 0 0.25rem;
      }

      .grade {
        font-size: 1.25rem;
        font-weight: 600;
      }

      .muted {
        color: var(--tpi-muted, #6b7280);
        font-size: 0.875rem;
      }

      .questions {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .question-title {
        margin: 0 0 0.25rem;
        font-size: 1rem;
      }

      .statement {
        margin: 0 0 0.75rem;
      }

      .status {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
      }

      .points {
        font-variant-numeric: tabular-nums;
      }

      .part-title {
        margin: 1rem 0 0.25rem;
        font-size: 0.875rem;
        text-transform: none;
      }

      .variables,
      .answer {
        display: grid;
        gap: 0.25rem;
        margin: 0;
        padding-left: 1.25rem;
      }

      .variables {
        grid-auto-flow: row;
      }

      .part-label {
        font-weight: 600;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptReviewPageComponent {
  private readonly reviews = inject(AttemptReviewService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  /** The attempt of the route (`attempts/:attemptId/review`). */
  readonly attemptId = input.required<string>();
  readonly courseId = input<string>();
  readonly challengeId = input<string>();

  /** True while the data is on its way. */
  readonly loading = signal(true);

  /** Why it could not open, if it could not. */
  readonly errorKey = signal<ReviewLoadError | null>(null);

  private readonly source = signal<AttemptReviewSource | null>(null);

  /** The review in the language of the interface; it is built again when the language changes. */
  readonly review = computed(() => {
    const source = this.source();
    if (!source) {
      return null;
    }
    this.i18n.lang();
    return buildAttemptReview(source.view, source.result, this.i18n);
  });

  /** Where "Volver al intento" goes: the attempt page of the same attempt. */
  readonly backHref = computed(() => {
    const courseId = this.courseId();
    const challengeId = this.challengeId();
    return courseId
      ? `/courses/${encodeURIComponent(courseId)}/my-attempts${
          challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : ''
        }`
      : `/challenges/theoretical/attempts/${this.attemptId()}`;
  });

  /** The notice of a state without a final grade, or null. */
  readonly notice = computed(() => STATUS_NOTICES[this.review()?.status ?? ''] ?? null);

  constructor() {
    effect(() => {
      const attemptId = this.attemptId();
      untracked(() => this.load(attemptId));
    });
  }

  /**
   * Badge tone of an outcome.
   * @param outcome how the question went
   * @returns the tone
   */
  tone(outcome: ReviewOutcome): 'success' | 'gold' | 'danger' | 'primary' {
    return OUTCOME_TONES[outcome];
  }

  /**
   * Icon of an outcome.
   * @param outcome how the question went
   * @returns the icon
   */
  icon(outcome: ReviewOutcome): string {
    return REVIEW_OUTCOME_ICONS[outcome];
  }

  private load(attemptId: string): void {
    this.loading.set(true);
    this.errorKey.set(null);
    this.source.set(null);
    this.reviews
      .load(attemptId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: source => {
          this.source.set(source);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.errorKey.set(reviewErrorKey(error));
          this.loading.set(false);
        },
      });
  }
}
