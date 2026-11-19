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
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDataList,
  type GenericDataItem,
  GenericEmptyState,
  GenericSkeleton,
  GenericStat,
  type Tone,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { HttpGenericService } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import {
  AI_POLICIES,
  AiTurnSummary,
  AiUsage,
  CodeOriginKey,
  codeOriginShares,
  evidenceAiUsageEndpoint,
  hasAiActivity,
  ratioPercent,
} from '../../data-access/evidence-ai-usage';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';
import { EvidenceAiProfileComponent } from '../evidence-ai-profile/evidence-ai-profile.component';
import { EvidenceAiTurnComponent } from '../evidence-ai-turn/evidence-ai-turn.component';
import {
  EvidenceStackedBarComponent,
  EvidenceSwatchComponent,
  type StackedBarSegment,
} from '../evidence-stacked-bar/evidence-stacked-bar.component';

/** Tone of each way a line of the final code appeared; the human line carries none. */
const ORIGIN_TONES: Readonly<Record<CodeOriginKey, Tone>> = {
  human: 'success',
  agentApplied: 'danger',
  agentAppliedThenEdited: 'gold',
  aiPasted: 'secondary',
  unknown: 'neutral',
};

/**
 * What the AI did in an attempt, for the professor: the policy the attempt froze, how many messages
 * and steps, the quality indicators, where the lines of the final code came from (as a stacked bar)
 * and the agent turns, each one opening its reconstruction. It describes activity; it never says
 * whether the student did anything wrong.
 */
@Component({
  selector: 'app-evidence-ai-usage',
  imports: [
    EvidenceAiProfileComponent,
    EvidenceAiTurnComponent,
    EvidenceStackedBarComponent,
    EvidenceSwatchComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericEmptyState,
    GenericSkeleton,
    GenericStat,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="usage__head">
      <h3>{{ 'evidencePanel.aiUsage.title' | t }}</h3>
    </header>
    @if (usage.isLoading()) {
      <generic-skeleton variant="text" [lines]="4" />
    } @else if (usage.error()) {
      <generic-empty-state
        [title]="'evidencePanel.aiUsage.loadError.title' | t"
        [description]="'evidencePanel.aiUsage.loadError.description' | t"
      >
        <generic-button action variant="secondary" (click)="usage.reload()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (data(); as value) {
      <div class="usage__policy">
        @if (value.aiPolicy) {
          <generic-badge tone="primary" size="sm" data-testid="ai-policy">
            {{ policyText(value.aiPolicy) }}
          </generic-badge>
        }
        @if (value.attemptMode) {
          <generic-badge tone="neutral" size="sm" data-testid="attempt-mode">
            {{ modeText(value.attemptMode) }}
          </generic-badge>
        }
      </div>
      @if (!active()) {
        <generic-empty-state
          [title]="'evidencePanel.aiUsage.empty.title' | t"
          [description]="'evidencePanel.aiUsage.empty.description' | t"
        />
      } @else {
        <app-evidence-ai-profile
          [attemptId]="attemptId()"
          [turns]="turns()"
          (eventSelected)="eventSelected.emit($event)"
        />
        <section class="usage__stats" [attr.aria-label]="'evidencePanel.aiUsage.stats.label' | t">
          <generic-stat
            [label]="'evidencePanel.aiUsage.stats.messages' | t"
            [value]="totalMessages()"
            [hint]="messagesHint()"
          />
          <generic-stat
            [label]="'evidencePanel.aiUsage.stats.steps' | t"
            [value]="value.steps ?? 0"
          />
          <generic-stat
            [label]="'evidencePanel.aiUsage.stats.tokens' | t"
            [value]="totalTokens()"
            [hint]="tokensHint()"
          />
          @if (budget(); as used) {
            <generic-stat
              data-testid="ai-budget-turns"
              [label]="'evidencePanel.aiUsage.stats.budgetTurns' | t"
              [value]="used.turnsUsed"
              [of]="budgetMax(used.turnsMax)"
            />
            <generic-stat
              data-testid="ai-budget-steps"
              [label]="'evidencePanel.aiUsage.stats.budgetSteps' | t"
              [value]="used.stepsUsed"
              [of]="budgetMax(used.stepsMax)"
            />
          }
        </section>
        <generic-data-list [items]="indicators()" [columns]="3" />
        @if (hasOrigin()) {
          <section
            class="usage__origin"
            [attr.aria-label]="'evidencePanel.aiUsage.origin.title' | t"
          >
            <h4>{{ 'evidencePanel.aiUsage.origin.title' | t }}</h4>
            <ul class="usage__legend">
              @for (share of visibleOrigin(); track share.key) {
                <li [attr.data-origin]="share.key">
                  <app-evidence-swatch [tone]="originTone(share.key)" />
                  <strong>{{ originLabel(share.key) }}</strong>
                  <span>
                    {{
                      'evidencePanel.aiUsage.origin.lines'
                        | t: { lines: share.lines, percent: share.percent }
                    }}
                  </span>
                </li>
              }
            </ul>
            <app-evidence-stacked-bar
              [segments]="originStack()"
              [ariaLabel]="'evidencePanel.aiUsage.origin.title' | t"
            />
            <p class="usage__note">{{ 'evidencePanel.aiUsage.origin.note' | t }}</p>
          </section>
        }
        @if (turns().length > 0) {
          <section class="usage__turns" [attr.aria-label]="'evidencePanel.aiUsage.turns.title' | t">
            <h4>{{ 'evidencePanel.aiUsage.turns.title' | t }}</h4>
            <ul>
              @for (turn of turns(); track turn.turnId) {
                <li>
                  <generic-button
                    variant="quiet"
                    size="sm"
                    [attr.aria-pressed]="openTurn() === turn.turnId"
                    (click)="toggleTurn(turn.turnId)"
                  >
                    {{ turnLabel(turn) }}
                    @if (turn.reason) {
                      · {{ reasonText(turn.reason) }}
                    }
                  </generic-button>
                  @if (openTurn() === turn.turnId) {
                    <app-evidence-ai-turn
                      [attemptId]="attemptId()"
                      [turnId]="turn.turnId"
                      (eventSelected)="eventSelected.emit($event)"
                    />
                  }
                </li>
              }
            </ul>
          </section>
        }
        @if ((value.policyDenials ?? 0) > 0) {
          <generic-callout tone="warning">
            {{ 'evidencePanel.aiUsage.denials' | t: { count: value.policyDenials ?? 0 } }}
          </generic-callout>
        }
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }
    .usage__head h3,
    .usage__origin h4,
    .usage__turns h4 {
      margin: 0;
    }
    .usage__policy {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .usage__stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: var(--space-3);
    }
    .usage__origin,
    .usage__turns {
      display: grid;
      gap: var(--space-2);
    }
    .usage__legend,
    .usage__turns ul {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .usage__legend li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .usage__note {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
  `,
})
export class EvidenceAiUsageComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  /** The attempt whose AI activity is read. */
  readonly attemptId = input.required<string>();

  readonly usage = this.http.resource<AiUsage>(() => ({
    url: evidenceAiUsageEndpoint(this.attemptId()),
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  }));

  /** The turn whose reconstruction is open, or none. */
  readonly openTurn = signal<string | null>(null);

  /** Emitted with the event a tool row of an open turn points at. */
  readonly eventSelected = output<string>();

  readonly data = computed(() =>
    this.usage.status() === 'error' ? undefined : this.usage.value(),
  );
  readonly active = computed(() => hasAiActivity(this.data()));
  readonly turns = computed(() => this.data()?.turns ?? []);
  readonly origin = computed(() => codeOriginShares(this.data()?.codeOriginBreakdown));
  /** Only the origins with lines: a colour with nothing behind it would only add noise. */
  readonly visibleOrigin = computed(() => this.origin().filter(share => share.lines > 0));
  readonly hasOrigin = computed(() => this.visibleOrigin().length > 0);

  /** Turns and steps used against the teacher's budget; nothing when the attempt has none. */
  readonly budget = computed(() => this.data()?.aiBudget ?? undefined);

  readonly totalMessages = computed(() => {
    const profiles = this.data()?.messagesByProfile;
    return (profiles?.tutor ?? 0) + (profiles?.ask ?? 0) + (profiles?.agent ?? 0);
  });

  readonly totalTokens = computed(() => {
    const value = this.data();
    return (value?.promptTokens ?? 0) + (value?.completionTokens ?? 0);
  });

  readonly messagesHint = computed(() => {
    this.i18n.lang();
    const profiles = this.data()?.messagesByProfile;
    return this.i18n.t('evidencePanel.aiUsage.stats.messagesHint', {
      tutor: profiles?.tutor ?? 0,
      ask: profiles?.ask ?? 0,
      agent: profiles?.agent ?? 0,
    });
  });

  readonly tokensHint = computed(() => {
    this.i18n.lang();
    const value = this.data();
    return this.i18n.t('evidencePanel.aiUsage.stats.tokensHint', {
      prompt: value?.promptTokens ?? 0,
      completion: value?.completionTokens ?? 0,
    });
  });

  /** The conversation quality indicators; a ratio the backend did not send reads as a dash. */
  readonly indicators = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const value = this.data();
    const percent = (ratio: number | null | undefined): string => {
      const result = ratioPercent(ratio);
      return result === null ? '—' : `${result} %`;
    };
    const label = (key: string): string => this.i18n.t(`evidencePanel.aiUsage.indicators.${key}`);
    return [
      { label: label('asksSolution'), value: percent(value?.asksSolutionRatio) },
      { label: label('reAsks'), value: value?.reAsks ?? 0 },
      { label: label('followedByEdit'), value: value?.interleaving?.requestsFollowedByEdit ?? 0 },
      { label: label('followedByRun'), value: value?.interleaving?.requestsFollowedByRun ?? 0 },
      {
        label: label('withoutActivity'),
        value: value?.interleaving?.requestsWithoutActivity ?? 0,
      },
      { label: label('finalSimilarity'), value: percent(value?.finalCodeAiSimilarity) },
    ];
  });

  /** One segment per origin, in the order of the legend. */
  readonly originStack = computed<StackedBarSegment[]>(() => {
    this.i18n.lang();
    return this.visibleOrigin().map(share => ({
      key: share.key,
      value: share.lines,
      valueText: this.i18n.t('evidencePanel.aiUsage.origin.linesCount', { lines: share.lines }),
      tone: ORIGIN_TONES[share.key],
      label: this.originLabel(share.key),
    }));
  });

  /** Tone of an origin: the colour of its segment and of its legend swatch. */
  originTone(key: CodeOriginKey): Tone {
    return ORIGIN_TONES[key];
  }

  /** A turn by what the student asked when the read says it, else by its start and steps. */
  turnLabel(turn: AiTurnSummary): string {
    this.i18n.lang();
    const params = { time: this.turnTime(turn.startedAt), steps: turn.steps ?? 0 };
    return turn.questionPreview
      ? this.i18n.t('evidencePanel.aiUsage.turns.itemQuestion', {
          ...params,
          question: turn.questionPreview,
        })
      : this.i18n.t('evidencePanel.aiUsage.turns.item', params);
  }

  /** The start of a turn in the regional format; a dash when the backend sent none. */
  turnTime(startedAt: string | null | undefined): string {
    return startedAt ? formatEvidenceTimestamp(startedAt, this.regionalFormat) : '—';
  }

  originLabel(key: CodeOriginKey): string {
    return this.i18n.t(`evidencePanel.aiUsage.origin.keys.${key}`);
  }

  /** The allowed part of a budget stat: the maximum, or the word for unlimited. */
  budgetMax(max: number | null | undefined): string {
    this.i18n.lang();
    return this.i18n.t('evidencePanel.aiUsage.stats.budgetOf', {
      max: max ?? this.i18n.t('evidencePanel.aiUsage.stats.budgetUnlimited'),
    });
  }

  /** The policy in words; a value this screen does not know is shown as the backend sent it. */
  policyText(policy: string): string {
    this.i18n.lang();
    return (AI_POLICIES as readonly string[]).includes(policy)
      ? this.i18n.t(`evidencePanel.aiUsage.policy.${policy}`)
      : policy;
  }

  modeText(mode: string): string {
    this.i18n.lang();
    return mode === 'PRACTICE' || mode === 'ASSESSMENT'
      ? this.i18n.t(`evidencePanel.aiUsage.mode.${mode}`)
      : mode;
  }

  reasonText(reason: string): string {
    this.i18n.lang();
    const key = `evidencePanel.aiUsage.turns.reasons.${reason}`;
    return this.i18n.has(key) ? this.i18n.t(key) : reason;
  }

  toggleTurn(turnId: string): void {
    this.openTurn.update(current => (current === turnId ? null : turnId));
  }
}
