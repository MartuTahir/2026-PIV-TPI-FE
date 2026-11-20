import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericStat,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../../../../core/models/problem-details.model';
import {
  changeParts,
  intentParts,
  METRIC_TONES,
  type MetricState,
  profileMetrics,
} from '../../data-access/evidence-ai-profile-view';
import { evidenceAiUsageProfileEndpoint } from '../../data-access/evidence-ai-usage';
import {
  AiProfileFeedback,
  AiProfilePattern,
  AiUsageProfile,
  feedbackOfKind,
  feedbackParams,
  isProfileAvailable,
  percentText,
  sortedPatterns,
} from '../../data-access/evidence-ai-usage-profile';
import { EvidenceAiBreakdownComponent } from '../evidence-ai-breakdown/evidence-ai-breakdown.component';
import { EvidenceInfoHintComponent } from '../evidence-info-hint/evidence-info-hint.component';

/** A key metric ready to paint: the figure, what it measures and how it reads. */
interface MetricTile {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly hint: string;
  readonly state: MetricState;
}

const DECIMALS = 10;

/**
 * The usage profile of an attempt for the professor: the patterns of use in one line (the strongest
 * first, what each means behind the "i"), four key metrics, two stacked breakdowns and the feedback in
 * two columns. It describes how the AI was used; it never grades. It stays hidden when the backend has
 * no profile (404) or says it is not available.
 */
@Component({
  selector: 'app-evidence-ai-profile',
  imports: [
    EvidenceAiBreakdownComponent,
    EvidenceInfoHintComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericStat,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (failed()) {
      <generic-callout tone="warning" data-testid="ai-profile-error">
        {{ 'evidencePanel.aiProfile.loadError' | t }}
        <generic-button action variant="secondary" size="sm" (click)="profile.reload()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      </generic-callout>
    } @else if (data()) {
      <section class="profile" data-testid="ai-profile" aria-labelledby="ai-profile-title">
        <header class="profile__head">
          <h4 id="ai-profile-title">{{ 'evidencePanel.aiProfile.title' | t }}</h4>
          <app-evidence-info-hint [text]="'evidencePanel.aiProfile.note' | t" />
        </header>

        @if (patterns().length > 0) {
          <div class="patterns" data-testid="ai-verdict">
            <span class="profile__label">{{ 'evidencePanel.aiProfile.patterns.title' | t }}</span>
            <ul class="patterns__list" data-testid="ai-patterns">
              @for (pattern of patterns(); track pattern.code; let first = $first) {
                <li>
                  <generic-badge
                    size="sm"
                    [tone]="first ? 'primary' : 'neutral'"
                    [attr.data-pattern]="pattern.code"
                    [attr.data-main]="first"
                  >
                    {{ patternText(pattern) }} · {{ strengthText(pattern) }}
                  </generic-badge>
                </li>
              }
            </ul>
            @if (explanations(); as why) {
              <app-evidence-info-hint [text]="why" />
            }
          </div>
        }

        <section class="profile__block" aria-labelledby="ai-metrics-title">
          <h5 id="ai-metrics-title" class="profile__label">
            {{ 'evidencePanel.aiProfile.metrics.title' | t }}
          </h5>
          <div class="metrics" data-testid="ai-metrics">
            @for (tile of tiles(); track tile.key) {
              <generic-stat
                [attr.data-metric]="tile.key"
                [attr.data-state]="tile.state"
                [label]="tile.label"
                [value]="tile.value"
                [hint]="tile.hint"
                [tone]="tone(tile.state)"
              />
            }
          </div>
        </section>

        @if (hasBreakdowns()) {
          <div class="breakdowns" data-testid="ai-breakdowns">
            <app-evidence-ai-breakdown
              [heading]="'evidencePanel.aiProfile.breakdown.intents.title' | t"
              [parts]="intents()"
            />
            <app-evidence-ai-breakdown
              [heading]="'evidencePanel.aiProfile.breakdown.changes.title' | t"
              [parts]="changes()"
            />
          </div>
        }

        @if (strengths().length > 0 || improvements().length > 0) {
          <div class="feedback">
            @if (strengths().length > 0) {
              <section class="feedback__col" data-testid="ai-strengths">
                <h5 class="profile__label">
                  {{ 'evidencePanel.aiProfile.feedback.strengths' | t }}
                </h5>
                <ul>
                  @for (item of strengths(); track item.code) {
                    <li>
                      <generic-icon
                        class="feedback__icon feedback__icon--good"
                        name="check"
                        [size]="16"
                      />
                      <span>{{ feedbackText(item) }}</span>
                    </li>
                  }
                </ul>
              </section>
            }
            @if (improvements().length > 0) {
              <section class="feedback__col" data-testid="ai-improvements">
                <h5 class="profile__label">
                  {{ 'evidencePanel.aiProfile.feedback.improvements' | t }}
                </h5>
                <ul>
                  @for (item of improvements(); track item.code) {
                    <li>
                      <generic-icon
                        class="feedback__icon feedback__icon--warn"
                        name="alert"
                        [size]="16"
                      />
                      <span>{{ feedbackText(item) }}</span>
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .profile,
    .profile__block {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
    }
    .profile {
      gap: var(--space-4);
    }
    .profile__head,
    .patterns {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .profile h4,
    .profile h5,
    .profile p {
      margin: 0;
    }
    .profile__label {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
      font-weight: 600;
    }
    .patterns__list,
    .feedback ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .patterns__list {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
      gap: var(--space-3);
    }
    .breakdowns,
    .feedback {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: var(--space-4);
    }
    .feedback__col {
      display: grid;
      align-content: start;
      gap: var(--space-2);
    }
    .feedback ul {
      display: grid;
      gap: var(--space-2);
    }
    .feedback li {
      display: grid;
      grid-template-columns: auto 1fr;
      align-items: start;
      gap: var(--space-2);
    }
    .feedback__icon--good {
      color: var(--tpi-success);
    }
    .feedback__icon--warn {
      color: var(--tpi-warning);
    }
  `,
})
export class EvidenceAiProfileComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  /** The attempt whose usage profile is read. */
  readonly attemptId = input.required<string>();

  readonly profile = this.http.resource<AiUsageProfile>(() => ({
    url: evidenceAiUsageProfileEndpoint(this.attemptId()),
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  }));

  /** A missing profile (404) is not a failure: the block is simply not shown. */
  readonly failed = computed(() => {
    const error = this.profile.error();
    return !!error && httpStatusOf(error) !== 404;
  });

  readonly data = computed(() => {
    if (this.profile.status() === 'error') return undefined;
    const value = this.profile.value();
    return isProfileAvailable(value) ? value : undefined;
  });

  /** The patterns of use, the strongest first. */
  readonly patterns = computed(() => sortedPatterns(this.data()));
  /** What each known pattern means, one after the other, for the "i" next to them; empty when none is known. */
  readonly explanations = computed(() =>
    this.patterns()
      .map(pattern => {
        const why = this.explanation(pattern);
        return why ? `${this.patternText(pattern)}: ${why}` : '';
      })
      .filter(line => line.length > 0)
      .join(' '),
  );
  readonly strengths = computed(() => feedbackOfKind(this.data(), 'STRENGTH'));
  readonly improvements = computed(() => feedbackOfKind(this.data(), 'IMPROVE'));

  readonly intents = computed(() => intentParts(this.data()?.indicators));
  readonly changes = computed(() => changeParts(this.data()?.indicators));
  readonly hasBreakdowns = computed(() =>
    [...this.intents(), ...this.changes()].some(part => part.value > 0),
  );

  /** The four key metrics, each one with the state it reads in. */
  readonly tiles = computed<MetricTile[]>(() => {
    this.i18n.lang();
    const metrics = profileMetrics(this.data()?.indicators);
    const text = (key: string, params?: Record<string, number | string>): string =>
      this.i18n.t(`evidencePanel.aiProfile.metrics.${key}`, params);
    const tile = (key: string, value: string, hint: string, state: MetricState): MetricTile => ({
      key,
      label: text(`${key}.label`),
      value,
      hint: `${text(`states.${state}`)} · ${hint}`,
      state,
    });
    const percent = (value: number | null): string => (value === null ? '—' : `${value} %`);
    const minutes = metrics.tried.minutes;
    return [
      tile(
        'ownCode',
        percent(metrics.ownCode.percent),
        text('ownCode.hint'),
        metrics.ownCode.state,
      ),
      tile(
        'verified',
        percent(metrics.verified.percent),
        text('verified.hint'),
        metrics.verified.state,
      ),
      tile(
        'solution',
        metrics.solution.total === 0
          ? '—'
          : text('solution.value', {
              count: metrics.solution.count,
              total: metrics.solution.total,
            }),
        text('solution.hint'),
        metrics.solution.state,
      ),
      tile(
        'tried',
        minutes === null
          ? '—'
          : text('tried.value', { minutes: Math.round(minutes * DECIMALS) / DECIMALS }),
        text('tried.hint', { edits: metrics.tried.ownEdits, runs: metrics.tried.ownRuns }),
        metrics.tried.state,
      ),
    ];
  });

  tone(state: MetricState): (typeof METRIC_TONES)[MetricState] {
    return METRIC_TONES[state];
  }

  /** The pattern in words; a code this screen does not know is shown as the backend sent it. */
  patternText(pattern: AiProfilePattern): string {
    this.i18n.lang();
    const key = `evidencePanel.aiProfile.patterns.codes.${pattern.code}`;
    return this.i18n.has(key) ? this.i18n.t(key) : pattern.code;
  }

  /** One line on what the pattern means; empty for a code this screen does not know. */
  explanation(pattern: AiProfilePattern): string {
    this.i18n.lang();
    const key = `evidencePanel.aiProfile.patterns.explanations.${pattern.code}`;
    return this.i18n.has(key) ? this.i18n.t(key) : '';
  }

  strengthText(pattern: AiProfilePattern): string {
    return percentText(pattern.strength);
  }

  /** The feedback in the professor's wording, with its params; an unknown code reads verbatim. */
  feedbackText(item: AiProfileFeedback): string {
    this.i18n.lang();
    const key = `evidencePanel.aiProfile.feedback.teacher.${item.code}`;
    return this.i18n.has(key) ? this.i18n.t(key, feedbackParams(item.params)) : item.code;
  }
}
