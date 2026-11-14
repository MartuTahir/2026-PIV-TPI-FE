import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDataList,
  GenericDisclosure,
  GenericIcon,
  GenericProgress,
  GenericStat,
  type GenericDataItem,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../../../../core/models/problem-details.model';
import {
  changeParts,
  detailGroups,
  intentParts,
  METRIC_TONES,
  type MetricState,
  profileMetrics,
} from '../../data-access/evidence-ai-profile-view';
import { AiTurnSummary, evidenceAiUsageProfileEndpoint } from '../../data-access/evidence-ai-usage';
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
import { EvidenceAiTurnComponent } from '../evidence-ai-turn/evidence-ai-turn.component';

/** A key metric ready to paint: the figure, what it measures and how it reads. */
interface MetricTile {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly hint: string;
  readonly state: MetricState;
}

/** A group of detail rows under its own heading. */
interface DetailBlock {
  readonly key: string;
  readonly items: GenericDataItem[];
}

const SHORT_ID = 8;
const PERCENT = 100;
const DECIMALS = 10;

/**
 * The usage profile of an attempt for the professor, summary first: a verdict (the strongest
 * pattern of use, explained in one line, with the others as chips that list the turns behind each
 * one), four key metrics, two stacked breakdowns, the feedback in two columns and, collapsed, the
 * remaining indicators without the zeros. It describes how the AI was used; it never grades. It
 * stays hidden when the backend has no profile (404) or says it is not available.
 */
@Component({
  selector: 'app-evidence-ai-profile',
  imports: [
    EvidenceAiBreakdownComponent,
    EvidenceAiTurnComponent,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericDisclosure,
    GenericIcon,
    GenericProgress,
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
          <p class="profile__note">{{ 'evidencePanel.aiProfile.note' | t }}</p>
        </header>

        @if (headline(); as main) {
          <article class="verdict" data-testid="ai-verdict" aria-labelledby="ai-verdict-title">
            <p class="verdict__kicker">{{ 'evidencePanel.aiProfile.verdict.kicker' | t }}</p>
            <h5 id="ai-verdict-title" class="verdict__title" data-testid="ai-verdict-title">
              {{ patternText(main) }}
            </h5>
            @if (explanation(main); as why) {
              <p class="verdict__why" data-testid="ai-verdict-why">{{ why }}</p>
            }
            <div class="verdict__meter">
              <generic-progress
                [value]="strengthPercent(main)"
                [max]="100"
                tone="primary"
                size="sm"
                [ariaLabel]="strengthLabel(main)"
              />
              <span class="verdict__strength" data-testid="ai-verdict-strength">
                {{ strengthText(main) }}
              </span>
            </div>
            <div class="verdict__actions">
              <generic-button
                size="sm"
                [variant]="selectedPattern() === main.code ? 'primary' : 'secondary'"
                [attr.aria-pressed]="selectedPattern() === main.code"
                [attr.data-pattern]="main.code"
                (click)="selectPattern(main.code)"
              >
                {{ 'evidencePanel.aiProfile.verdict.showTurns' | t }}
              </generic-button>
            </div>
            @if (others().length > 0) {
              <div class="verdict__others">
                <h5 class="profile__label">
                  {{ 'evidencePanel.aiProfile.patterns.title' | t }}
                </h5>
                <ul class="profile__chips" data-testid="ai-patterns">
                  @for (pattern of others(); track pattern.code) {
                    <li>
                      <generic-button
                        size="sm"
                        [variant]="selectedPattern() === pattern.code ? 'primary' : 'secondary'"
                        [attr.aria-pressed]="selectedPattern() === pattern.code"
                        [attr.data-pattern]="pattern.code"
                        (click)="selectPattern(pattern.code)"
                      >
                        {{ patternText(pattern) }} · {{ strengthText(pattern) }}
                      </generic-button>
                    </li>
                  }
                </ul>
              </div>
            }
          </article>
          @if (selected(); as pattern) {
            <div class="profile__turns" data-testid="ai-pattern-turns">
              <p class="profile__note">
                {{
                  'evidencePanel.aiProfile.patterns.turnsOf' | t: { pattern: patternText(pattern) }
                }}
              </p>
              @if ((pattern.turnIds ?? []).length === 0) {
                <p class="profile__note">{{ 'evidencePanel.aiProfile.patterns.noTurns' | t }}</p>
              } @else {
                <ul>
                  @for (turnId of pattern.turnIds; track turnId) {
                    <li>
                      <generic-button
                        variant="quiet"
                        size="sm"
                        [attr.aria-pressed]="openTurn() === turnId"
                        [attr.data-turn]="turnId"
                        (click)="toggleTurn(turnId)"
                      >
                        {{ turnLabel(turnId) }}
                      </generic-button>
                      @if (openTurn() === turnId) {
                        <app-evidence-ai-turn
                          [attemptId]="attemptId()"
                          [turnId]="turnId"
                          (eventSelected)="eventSelected.emit($event)"
                        />
                      }
                    </li>
                  }
                </ul>
              }
            </div>
          }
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

        <generic-disclosure
          density="compact"
          [title]="'evidencePanel.aiProfile.detail.title' | t"
          data-testid="ai-detail"
        >
          @if (detail().length === 0) {
            <p class="profile__note" data-testid="ai-detail-empty">
              {{ 'evidencePanel.aiProfile.detail.empty' | t }}
            </p>
          } @else {
            <div class="detail">
              @for (block of detail(); track block.key) {
                <section class="detail__group" [attr.data-group]="block.key">
                  <h5 class="profile__label">{{ groupTitle(block.key) }}</h5>
                  <generic-data-list [items]="block.items" [columns]="1" />
                </section>
              }
            </div>
          }
        </generic-disclosure>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .profile,
    .profile__block,
    .profile__turns,
    .profile__head,
    .detail__group {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
    }
    .profile {
      gap: var(--space-4);
    }
    .profile h4,
    .profile h5,
    .profile p {
      margin: 0;
    }
    .profile__note {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .profile__label {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
      font-weight: 600;
    }
    .verdict {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-3);
      border: 1px solid var(--tpi-border);
      border-inline-start: 4px solid var(--tpi-accent);
      border-radius: var(--radius-md);
    }
    .verdict__kicker {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .verdict__title {
      font-size: var(--fs-large);
    }
    .verdict__meter {
      display: grid;
      grid-template-columns: minmax(0, 14rem) auto;
      align-items: center;
      gap: var(--space-2);
    }
    .verdict__strength {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .verdict__others {
      display: grid;
      gap: var(--space-1);
    }
    .profile__chips,
    .profile__turns ul,
    .feedback ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .profile__chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .profile__turns ul {
      display: grid;
      gap: var(--space-1);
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
    .detail {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
      gap: var(--space-3);
    }
  `,
})
export class EvidenceAiProfileComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  /** The attempt whose usage profile is read. */
  readonly attemptId = input.required<string>();
  /** The turns the usage read lists, to name each turn of a pattern by its question or its time. */
  readonly turns = input<readonly AiTurnSummary[]>([]);
  /** Emitted with the event a tool row of an open turn points at. */
  readonly eventSelected = output<string>();

  readonly profile = this.http.resource<AiUsageProfile>(() => ({
    url: evidenceAiUsageProfileEndpoint(this.attemptId()),
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  }));

  /** The pattern whose turns are listed, and the turn whose reconstruction is open. */
  readonly selectedPattern = signal<string | null>(null);
  readonly openTurn = signal<string | null>(null);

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

  readonly patterns = computed(() => sortedPatterns(this.data()));
  /** The strongest pattern is the verdict; the rest are secondary chips. */
  readonly headline = computed(() => this.patterns()[0] ?? null);
  readonly others = computed(() => this.patterns().slice(1));
  readonly selected = computed(
    () => this.patterns().find(pattern => pattern.code === this.selectedPattern()) ?? null,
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

  /** The collapsed detail: only the rows with a value; empty when every group is zero. */
  readonly detail = computed<DetailBlock[]>(() => {
    this.i18n.lang();
    return detailGroups(this.data()?.indicators).map(group => ({
      key: group.key,
      items: group.rows.map(row => ({
        label: this.i18n.t(`evidencePanel.aiProfile.groups.${group.key}.${row.key}`),
        value: row.percent ? percentText(row.value) : Math.round(row.value * DECIMALS) / DECIMALS,
      })),
    }));
  });

  tone(state: MetricState): (typeof METRIC_TONES)[MetricState] {
    return METRIC_TONES[state];
  }

  groupTitle(key: string): string {
    this.i18n.lang();
    return this.i18n.t(`evidencePanel.aiProfile.groups.${key}.title`);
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

  strengthPercent(pattern: AiProfilePattern): number {
    const strength = pattern.strength;
    return typeof strength === 'number' && Number.isFinite(strength)
      ? Math.min(PERCENT, Math.max(0, Math.round(strength * PERCENT)))
      : 0;
  }

  strengthLabel(pattern: AiProfilePattern): string {
    this.i18n.lang();
    return this.i18n.t('evidencePanel.aiProfile.verdict.strengthLabel', {
      pattern: this.patternText(pattern),
      percent: this.strengthPercent(pattern),
    });
  }

  /** The feedback in the professor's wording, with its params; an unknown code reads verbatim. */
  feedbackText(item: AiProfileFeedback): string {
    this.i18n.lang();
    const key = `evidencePanel.aiProfile.feedback.teacher.${item.code}`;
    return this.i18n.has(key) ? this.i18n.t(key, feedbackParams(item.params)) : item.code;
  }

  /** A turn by its question, else by its time and steps when the usage read lists it, else by a short id. */
  turnLabel(turnId: string): string {
    this.i18n.lang();
    const turn = this.turns().find(candidate => candidate.turnId === turnId);
    if (turn?.questionPreview) {
      return this.i18n.t('evidencePanel.aiProfile.patterns.turnQuestion', {
        question: turn.questionPreview,
      });
    }
    return turn
      ? this.i18n.t('evidencePanel.aiUsage.turns.item', {
          time: turn.startedAt ?? '—',
          steps: turn.steps ?? 0,
        })
      : this.i18n.t('evidencePanel.aiProfile.patterns.turnFallback', {
          id: turnId.slice(0, SHORT_ID),
        });
  }

  selectPattern(code: string): void {
    this.selectedPattern.update(current => (current === code ? null : code));
    this.openTurn.set(null);
  }

  toggleTurn(turnId: string): void {
    this.openTurn.update(current => (current === turnId ? null : turnId));
  }
}
