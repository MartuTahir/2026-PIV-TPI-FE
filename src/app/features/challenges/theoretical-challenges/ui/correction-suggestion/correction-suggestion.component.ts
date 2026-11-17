import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { SuggestionView } from '../../data-access/correction-suggestion.rules';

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
  imports: [GenericBadge, GenericCallout, TPipe],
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
            {{ 'manualCorrection.suggestion.points' | t: { points: rubric.points, scale: max() } }}
          </strong>
        </p>
        @if (rubric.justification) {
          <p class="justification">{{ rubric.justification }}</p>
        }
        @if (rubric.criteria.length > 0) {
          <!-- D24 (T-R3): the AI's reading of each criterion; the points above already add them up. -->
          <section class="criteria" [attr.aria-labelledby]="criteriaTitleId">
            <h4 class="criteria-title" [id]="criteriaTitleId">
              {{ 'manualCorrection.suggestion.criteria.title' | t }}
            </h4>
            <ul class="criteria-list">
              @for (criterion of rubric.criteria; track criterion.key) {
                <li class="criterion">
                  <p class="criterion-head">
                    <strong class="criterion-name">{{ criterion.name }}</strong>
                    <span class="criterion-numbers">
                      {{
                        'manualCorrection.suggestion.criteria.numbers'
                          | t: { weight: criterion.weight, score: criterion.score }
                      }}
                    </span>
                  </p>
                  <p class="justification">{{ criterion.justification }}</p>
                </li>
              }
            </ul>
          </section>
        }
        @if (rubric.penalties; as penalties) {
          <!--
            The penalties: what the rubric gave, what each broken rule took off and the final points.
            All of them are the back's numbers, each rounded on its own: nothing is subtracted here.
          -->
          <section class="criteria penalties" [attr.aria-labelledby]="penaltiesTitleId">
            <h4 class="criteria-title" [id]="penaltiesTitleId">
              {{ 'manualCorrection.suggestion.penalties.title' | t }}
            </h4>
            @if (penalties.rubricPoints; as rubricPoints) {
              <p class="penalties-line">
                {{
                  'manualCorrection.suggestion.penalties.rubricPoints'
                    | t: { points: rubricPoints, scale: max() }
                }}
              </p>
            }
            <ul class="criteria-list">
              @for (penalty of penalties.rows; track penalty.key) {
                <li class="criterion">
                  <p class="criterion-head">
                    <strong class="criterion-name">{{ penalty.name }}</strong>
                    <span class="criterion-numbers">
                      {{
                        (penalty.applied
                          ? 'manualCorrection.suggestion.penalties.applied'
                          : 'manualCorrection.suggestion.penalties.kept'
                        )
                          | t
                            : {
                                points: penalty.points,
                                weight: penalty.weight,
                                breach: penalty.breach,
                              }
                      }}
                    </span>
                  </p>
                  <p class="justification">{{ penalty.justification }}</p>
                </li>
              }
            </ul>
            <p class="penalties-line">
              <strong>
                {{
                  'manualCorrection.suggestion.penalties.final'
                    | t: { points: rubric.points, scale: max() }
                }}
              </strong>
            </p>
            @if (penalties.floored) {
              <p class="private">{{ 'manualCorrection.suggestion.penalties.floored' | t }}</p>
            }
          </section>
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
            {{ 'manualCorrection.suggestion.points' | t: { points: terms.points, scale: max() } }}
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
  /**
   * The maximum of the question, already written in the content's scale (e.g. "50,00"). The
   * suggested points are in the same unit, so every "X / Y" here divides by it, not by the scale.
   */
  readonly max = input.required<string>();
  /** Whether the answer seems to carry instructions for a model. */
  readonly suspect = input(false);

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
