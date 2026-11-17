import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import { GenericBadge, GenericCallout, GenericDisclosure, GenericProgress } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { SuggestionView } from '../../data-access/correction-suggestion.rules';
import { GradeScale } from '../../data-access/grade-scale';

type RubricView = Extract<SuggestionView, { kind: 'rubric' }>;
type TermsView = Extract<SuggestionView, { kind: 'terms' }>;

let nextId = 0;

/** The one-line message of each case without a usable suggestion. */
const NOTICE_KEYS: Partial<Record<SuggestionView['kind'], string>> = {
  requested: 'manualCorrection.suggestion.requested',
  unavailable: 'manualCorrection.suggestion.unavailable',
  noMaterial: 'manualCorrection.suggestion.noMaterial',
  review: 'manualCorrection.suggestion.review',
};

/**
 * The Tema 07 suggestion of an open answer, as the professor reads it in the
 * correction queue (HU123): the verdict, the points and the reasons, all in
 * sight, so grading needs no extra click. Presentational: the queue decides
 * what to do with it. The verdict is always text, never color alone, and
 * everything that comes from the service is shown as text.
 */
@Component({
  selector: 'app-correction-suggestion',
  imports: [GenericBadge, GenericCallout, GenericDisclosure, GenericProgress, TPipe],
  template: `
    @if (suspect()) {
      <generic-callout
        tone="warning"
        density="compact"
        [title]="'manualCorrection.suggestion.suspectTitle' | t"
      >
        <p>{{ 'manualCorrection.suggestion.suspectBody' | t }}</p>
      </generic-callout>
    }

    @if (rubric(); as rubric) {
      <div class="suggestion">
        <span class="source">{{ 'manualCorrection.suggestion.rubricSource' | t }}</span>
        <p class="verdict">
          <generic-badge [tone]="rubric.met ? 'success' : 'danger'" appearance="soft" size="sm">
            {{
              (rubric.met
                ? 'manualCorrection.suggestion.rubricMet'
                : 'manualCorrection.suggestion.rubricNotMet'
              ) | t
            }}
          </generic-badge>
          <strong>
            {{
              'manualCorrection.suggestion.points' | t: { points: rubric.points, scale: scale() }
            }}
          </strong>
        </p>
        @if (rubric.justification) {
          <p class="justification">{{ rubric.justification }}</p>
        }
        @if (rubric.criteria.length > 0 || rubric.penalties) {
          <!--
            How the AI reached its points, closed until asked for: the verdict and its reason above
            are enough to grade, the breakdown justifies them. Its content stays in the page, so the
            browser's search finds it and opens it.
          -->
          <generic-disclosure
            class="breakdown"
            density="compact"
            [title]="'manualCorrection.suggestion.breakdown' | t"
            [(open)]="breakdownOpen"
          >
            <div class="breakdown-body">
              <!-- What the rubric gave: the criteria add up to it, before any penalty. -->
              <section class="criteria" [attr.aria-labelledby]="criteriaTitleId">
                <div class="block-head">
                  <h4 class="criteria-title" [id]="criteriaTitleId">
                    {{
                      (rubric.criteria.length > 0
                        ? 'manualCorrection.suggestion.criteria.title'
                        : 'manualCorrection.suggestion.penalties.subtotal'
                      ) | t
                    }}
                  </h4>
                  <strong class="block-total subtotal">
                    {{
                      'manualCorrection.suggestion.penalties.outOf'
                        | t
                          : {
                              points: rubric.penalties?.rubricPoints ?? rubric.points,
                              scale: scale(),
                            }
                    }}
                  </strong>
                </div>
                @if (rubric.criteria.length > 0) {
                  <ul class="criteria-list">
                    @for (criterion of rubric.criteria; track criterion.key) {
                      <li class="criterion">
                        <p class="criterion-head">
                          <strong class="criterion-name">{{ criterion.name }}</strong>
                          @if (criterion.points !== null && criterion.max !== null) {
                            <strong class="criterion-points">
                              {{
                                'manualCorrection.suggestion.criteria.points'
                                  | t: { points: criterion.points, max: criterion.max }
                              }}
                            </strong>
                          }
                        </p>
                        <generic-progress
                          size="sm"
                          [value]="criterion.percent"
                          [max]="100"
                          [tone]="criterion.percent >= 100 ? 'success' : 'primary'"
                          [ariaLabel]="criterion.name"
                          [valueText]="
                            'manualCorrection.suggestion.criteria.score'
                              | t: { score: criterion.score }
                          "
                        />
                        <p class="criterion-numbers">
                          {{
                            (criterion.points !== null
                              ? 'manualCorrection.suggestion.criteria.score'
                              : 'manualCorrection.suggestion.criteria.numbers'
                            ) | t: { weight: criterion.weight, score: criterion.score }
                          }}
                        </p>
                        <p class="justification criterion-reason">{{ criterion.justification }}</p>
                      </li>
                    }
                  </ul>
                }
              </section>
              @if (rubric.penalties; as penalties) {
                <!--
                  Each broken rule and what it took off, then the final points. They are the back's
                  numbers: the subtraction is shown only when it adds up to the cent as written.
                -->
                <section class="criteria penalties" [attr.aria-labelledby]="penaltiesTitleId">
                  <h4 class="criteria-title" [id]="penaltiesTitleId">
                    {{ 'manualCorrection.suggestion.penalties.title' | t }}
                  </h4>
                  <ul class="criteria-list">
                    @for (penalty of penalties.rows; track penalty.key) {
                      <li class="criterion">
                        <p class="criterion-head">
                          <strong class="criterion-name">{{ penalty.name }}</strong>
                          @if (penalty.applied) {
                            <strong class="deduction">
                              {{
                                'manualCorrection.suggestion.penalties.minus'
                                  | t: { points: penalty.points }
                              }}
                            </strong>
                          } @else {
                            <span class="criterion-numbers">
                              {{ 'manualCorrection.suggestion.penalties.none' | t }}
                            </span>
                          }
                        </p>
                        <p class="criterion-numbers">
                          {{
                            (penalty.applied
                              ? penalty.max === null
                                ? 'manualCorrection.suggestion.penalties.appliedOn100'
                                : 'manualCorrection.suggestion.penalties.applied'
                              : penalty.max === null
                                ? 'manualCorrection.suggestion.penalties.keptOn100'
                                : 'manualCorrection.suggestion.penalties.kept'
                            )
                              | t
                                : {
                                    max: penalty.max ?? '',
                                    weight: penalty.weight,
                                    breach: penalty.breach,
                                  }
                          }}
                        </p>
                        <p class="justification criterion-reason">{{ penalty.justification }}</p>
                      </li>
                    }
                  </ul>
                  <p class="block-head taken">
                    <span>{{ 'manualCorrection.suggestion.penalties.taken' | t }}</span>
                    <strong class="deduction">
                      {{
                        'manualCorrection.suggestion.penalties.minus'
                          | t: { points: penalties.taken }
                      }}
                    </strong>
                  </p>
                </section>
                <div class="final">
                  <p class="block-head">
                    <strong>{{ 'manualCorrection.suggestion.penalties.finalTitle' | t }}</strong>
                    <strong class="final-points" [class.met]="rubric.met">
                      {{
                        'manualCorrection.suggestion.penalties.outOf'
                          | t: { points: rubric.points, scale: scale() }
                      }}
                    </strong>
                  </p>
                  @if (penalties.closes && penalties.rubricPoints) {
                    <p class="criterion-numbers final-sum">
                      {{
                        'manualCorrection.suggestion.penalties.finalSum'
                          | t
                            : {
                                rubric: penalties.rubricPoints,
                                taken: penalties.taken,
                                points: rubric.points,
                              }
                      }}
                    </p>
                  }
                  @if (penalties.floored) {
                    <p class="private">
                      {{ 'manualCorrection.suggestion.penalties.floored' | t }}
                    </p>
                  }
                </div>
              }
            </div>
          </generic-disclosure>
        }
        <p class="private">{{ 'manualCorrection.suggestion.private' | t }}</p>
      </div>
    } @else if (terms(); as terms) {
      <div class="suggestion">
        @if (terms.aiFailed) {
          <!-- The AI failed: this is the fallback by key terms, so it is flagged before the verdict. -->
          <generic-callout tone="warning" density="compact">
            <p>{{ 'manualCorrection.suggestion.aiFailedTerms' | t }}</p>
          </generic-callout>
        }
        <span class="source">{{ 'manualCorrection.suggestion.termsSource' | t }}</span>
        <p class="verdict">
          <generic-badge [tone]="terms.correct ? 'success' : 'danger'" appearance="soft" size="sm">
            {{
              (terms.correct
                ? 'manualCorrection.suggestion.correct'
                : 'manualCorrection.suggestion.incorrect'
              ) | t
            }}
          </generic-badge>
          <strong>
            {{ 'manualCorrection.suggestion.points' | t: { points: terms.points, scale: scale() } }}
          </strong>
        </p>
        @if (terms.matchedTerms.length > 0) {
          <div class="terms">
            <span class="terms-label">{{ 'manualCorrection.suggestion.matched' | t }}</span>
            <ul class="term-list">
              @for (term of terms.matchedTerms; track term) {
                <li>
                  <generic-badge tone="neutral" appearance="outline" size="sm">
                    {{ term }}
                  </generic-badge>
                </li>
              }
            </ul>
          </div>
        }
        @if (terms.missingTerms.length > 0) {
          <div class="terms">
            <span class="terms-label">{{ 'manualCorrection.suggestion.missing' | t }}</span>
            <ul class="term-list">
              @for (term of terms.missingTerms; track term) {
                <li>
                  <generic-badge tone="neutral" appearance="outline" size="sm">
                    {{ term }}
                  </generic-badge>
                </li>
              }
            </ul>
          </div>
        }
        <p class="private">{{ 'manualCorrection.suggestion.private' | t }}</p>
      </div>
    } @else if (noticeKey(); as key) {
      <generic-callout tone="info" density="compact">
        <p>{{ key | t }}</p>
      </generic-callout>
    }
  `,
  styleUrl: './correction-suggestion.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CorrectionSuggestionComponent {
  /** What the professor sees of the suggestion. */
  readonly view = input.required<SuggestionView>();
  /** The scale the professor reads grades in: the suggested points are already on it. */
  readonly scale = input.required<GradeScale>();
  /** Whether the answer seems to carry instructions for a model. */
  readonly suspect = input(false);
  /** Whether the breakdown of the evaluation is open; closed until the professor asks for it. */
  readonly breakdownOpen = model(false);

  /** Names the breakdown by criterion for screen readers; one per suggestion on the page. */
  protected readonly criteriaTitleId = `suggestion-criteria-${nextId++}`;
  /** Names the penalties for screen readers, as the criteria. */
  protected readonly penaltiesTitleId = `${this.criteriaTitleId}-penalties`;

  /** The suggestion by the professor's rubric, if that is the case. */
  protected readonly rubric = computed((): RubricView | null => {
    const view = this.view();
    return view.kind === 'rubric' ? view : null;
  });

  /** The suggestion by the key terms, if that is the case. */
  protected readonly terms = computed((): TermsView | null => {
    const view = this.view();
    return view.kind === 'terms' ? view : null;
  });

  /** The message of a case without a usable suggestion; none for an answer without one. */
  protected readonly noticeKey = computed(
    (): string | null => NOTICE_KEYS[this.view().kind] ?? null,
  );
}
