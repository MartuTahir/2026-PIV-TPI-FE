import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericStat,
  type Tone,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import {
  AI_POLICIES,
  AiUsage,
  CodeOriginKey,
  codeOriginShares,
  evidenceAiUsageEndpoint,
  hasAiActivity,
} from '../../data-access/evidence-ai-usage';
import { aiSpend } from '../../data-access/evidence-ai-spend';
import { EvidenceAiProfileComponent } from '../evidence-ai-profile/evidence-ai-profile.component';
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
 * What the AI did in an attempt, for the professor: the policy the attempt froze, what it spent (messages,
 * turns against the limit, steps and tokens) up front, the usage profile and where the lines of the final
 * code came from (as a stacked bar). It describes activity; it never says whether the student did anything
 * wrong.
 */
@Component({
  selector: 'app-evidence-ai-usage',
  imports: [
    EvidenceAiProfileComponent,
    EvidenceStackedBarComponent,
    EvidenceSwatchComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericStat,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="usage__head">
      <h3>{{ 'evidencePanel.aiUsage.title' | t }}</h3>
      @if (data(); as value) {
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
      }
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
      @if (!active()) {
        <generic-empty-state
          [title]="'evidencePanel.aiUsage.empty.title' | t"
          [description]="'evidencePanel.aiUsage.empty.description' | t"
        />
      } @else {
        @if (spend(); as used) {
          <section class="usage__stats" [attr.aria-label]="'evidencePanel.aiUsage.stats.label' | t">
            <generic-stat
              class="stat stat--sky"
              icon="chat"
              data-testid="ai-messages"
              [label]="'evidencePanel.aiUsage.stats.messages' | t"
              [value]="totalMessages()"
              [hint]="messagesHint()"
            />
            @if (used.turnsUsed !== null) {
              <generic-stat
                class="stat stat--lime"
                icon="bot"
                data-testid="ai-budget-turns"
                [label]="'evidencePanel.aiUsage.stats.budgetTurns' | t"
                [value]="used.turnsUsed"
                [of]="turnsAllowed(used.turnsMax)"
                [bar]="used.turnsPercent"
              />
            }
            <generic-stat
              class="stat stat--pink"
              icon="terminal"
              data-testid="ai-steps"
              [label]="'evidencePanel.aiUsage.stats.steps' | t"
              [value]="used.steps"
            />
            <generic-stat
              class="stat stat--orange"
              icon="numeric"
              data-testid="ai-tokens"
              [label]="'evidencePanel.aiUsage.stats.tokens' | t"
              [value]="number(used.tokens)"
              [hint]="tokensHint()"
            />
          </section>
        }
        <app-evidence-ai-profile [attemptId]="attemptId()" />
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
    .usage__head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .usage__head h3,
    .usage__origin h4 {
      margin: 0;
    }
    .usage__stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr));
      gap: var(--space-3);
    }
    /* Each figure framed and tinted in a color of the process screen, as in its summary band. */
    .stat--sky {
      --stat-color: var(--evidence-sky);
    }
    .stat--pink {
      --stat-color: var(--evidence-pink);
    }
    .stat--lime {
      --stat-color: var(--evidence-lime);
    }
    .stat--orange {
      --stat-color: var(--evidence-orange);
    }
    .stat[class*='stat--'] {
      --border-subtle: color-mix(in srgb, var(--stat-color) 70%, var(--tpi-text));
      --bg-surface: color-mix(in srgb, var(--stat-color) 9%, var(--tpi-surface));
    }
    .usage__origin {
      display: grid;
      gap: var(--space-2);
    }
    .usage__legend {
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

  readonly data = computed(() =>
    this.usage.status() === 'error' ? undefined : this.usage.value(),
  );
  readonly active = computed(() => hasAiActivity(this.data()));
  readonly origin = computed(() => codeOriginShares(this.data()?.codeOriginBreakdown));
  /** Only the origins with lines: a colour with nothing behind it would only add noise. */
  readonly visibleOrigin = computed(() => this.origin().filter(share => share.lines > 0));
  readonly hasOrigin = computed(() => this.visibleOrigin().length > 0);

  /** Tokens, steps and turns against the limit; null without AI activity. */
  readonly spend = computed(() => aiSpend(this.data()));

  readonly totalMessages = computed(() => {
    const profiles = this.data()?.messagesByProfile;
    return (profiles?.tutor ?? 0) + (profiles?.ask ?? 0) + (profiles?.agent ?? 0);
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
      prompt: this.number(value?.promptTokens ?? 0),
      completion: this.number(value?.completionTokens ?? 0),
    });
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

  /** A count in the regional format of the user. */
  number(value: number): string {
    return this.regionalFormat.number(value);
  }

  /** Tone of an origin: the colour of its segment and of its legend swatch. */
  originTone(key: CodeOriginKey): Tone {
    return ORIGIN_TONES[key];
  }

  originLabel(key: CodeOriginKey): string {
    return this.i18n.t(`evidencePanel.aiUsage.origin.keys.${key}`);
  }

  /** The allowed part of the turns stat: the maximum, or empty when the turns are unlimited. */
  turnsAllowed(max: number | null | undefined): string {
    this.i18n.lang();
    return max === null || max === undefined
      ? ''
      : this.i18n.t('evidencePanel.aiUsage.stats.budgetOf', { max });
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
}
