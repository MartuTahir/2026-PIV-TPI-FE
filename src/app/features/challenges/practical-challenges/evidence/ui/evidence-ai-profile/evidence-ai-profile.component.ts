import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDataList,
  type GenericDataItem,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../../../../core/models/problem-details.model';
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
import { EvidenceAiTurnComponent } from '../evidence-ai-turn/evidence-ai-turn.component';

/** A group of indicators under its own heading. */
interface IndicatorGroup {
  readonly key: string;
  readonly items: GenericDataItem[];
}

const SHORT_ID = 8;

/**
 * The usage profile of an attempt for the professor: the patterns of use as chips with their
 * strength (each one lists the turns that justify it and opens their reconstruction), the feedback
 * the backend derived (strengths and things to improve) and the indicators in groups. It describes
 * how the AI was used; it never grades. It stays hidden when the backend has no profile (404) or
 * says it is not available.
 */
@Component({
  selector: 'app-evidence-ai-profile',
  imports: [EvidenceAiTurnComponent, GenericButton, GenericCallout, GenericDataList, TPipe],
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
        <h4 id="ai-profile-title">{{ 'evidencePanel.aiProfile.title' | t }}</h4>
        <p class="profile__note">{{ 'evidencePanel.aiProfile.note' | t }}</p>
        @if (patterns().length > 0) {
          <div class="profile__block">
            <h5>{{ 'evidencePanel.aiProfile.patterns.title' | t }}</h5>
            <ul class="profile__chips" data-testid="ai-patterns">
              @for (pattern of patterns(); track pattern.code) {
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
            @if (selected(); as pattern) {
              <div class="profile__turns" data-testid="ai-pattern-turns">
                <p class="profile__note">
                  {{
                    'evidencePanel.aiProfile.patterns.turnsOf'
                      | t: { pattern: patternText(pattern) }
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
                          <app-evidence-ai-turn [attemptId]="attemptId()" [turnId]="turnId" />
                        }
                      </li>
                    }
                  </ul>
                }
              </div>
            }
          </div>
        }
        @if (strengths().length > 0 || improvements().length > 0) {
          <div class="profile__feedback">
            @if (strengths().length > 0) {
              <div class="profile__block" data-testid="ai-strengths">
                <h5>{{ 'evidencePanel.aiProfile.feedback.strengths' | t }}</h5>
                <ul>
                  @for (item of strengths(); track item.code) {
                    <li>{{ feedbackText(item) }}</li>
                  }
                </ul>
              </div>
            }
            @if (improvements().length > 0) {
              <div class="profile__block" data-testid="ai-improvements">
                <h5>{{ 'evidencePanel.aiProfile.feedback.improvements' | t }}</h5>
                <ul>
                  @for (item of improvements(); track item.code) {
                    <li>{{ feedbackText(item) }}</li>
                  }
                </ul>
              </div>
            }
          </div>
        }
        @for (group of groups(); track group.key) {
          <div class="profile__block" [attr.data-group]="group.key">
            <h5>{{ groupTitle(group.key) }}</h5>
            <generic-data-list [items]="group.items" [columns]="3" />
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
    .profile__block,
    .profile__turns {
      display: grid;
      gap: var(--space-2);
    }
    .profile {
      gap: var(--space-3);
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
    .profile__chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .profile__turns ul,
    .profile__feedback ul {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .profile__feedback {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: var(--space-3);
    }
  `,
})
export class EvidenceAiProfileComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  /** The attempt whose usage profile is read. */
  readonly attemptId = input.required<string>();
  /** The turns the usage read lists, to name each turn of a pattern by its time. */
  readonly turns = input<readonly AiTurnSummary[]>([]);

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
  readonly selected = computed(
    () => this.patterns().find(pattern => pattern.code === this.selectedPattern()) ?? null,
  );
  readonly strengths = computed(() => feedbackOfKind(this.data(), 'STRENGTH'));
  readonly improvements = computed(() => feedbackOfKind(this.data(), 'IMPROVE'));

  /** The seven groups of indicators; a number the backend did not send reads as a dash. */
  readonly groups = computed<IndicatorGroup[]>(() => {
    this.i18n.lang();
    const indicators = this.data()?.indicators;
    if (!indicators) return [];
    const item = (
      group: string,
      key: string,
      value: string | number | null | undefined,
    ): GenericDataItem => ({
      label: this.i18n.t(`evidencePanel.aiProfile.groups.${group}.${key}`),
      value: value ?? '—',
    });
    const first = indicators.beforeFirstPrompt;
    const intents = indicators.intents;
    const quality = indicators.promptQuality;
    const iteration = indicators.iteration;
    const ownership = indicators.ownership;
    const origin = ownership?.codeOrigin;
    const changes = ownership?.agentChanges;
    const verification = indicators.verification;
    const limits = indicators.limits;
    return [
      {
        key: 'beforeAsking',
        items: [
          item('beforeAsking', 'minutes', first?.minutes),
          item('beforeAsking', 'ownEdits', first?.ownEdits),
          item('beforeAsking', 'ownRuns', first?.ownRuns),
          item(
            'beforeAsking',
            'priorActivity',
            percentText(indicators.turnsWithPriorOwnActivityRatio),
          ),
        ],
      },
      {
        key: 'intents',
        items: [
          item('intents', 'asksSolution', intents?.asksSolution),
          item('intents', 'asksHowTo', intents?.asksHowTo),
          item('intents', 'asksExplanation', intents?.asksExplanation),
          item('intents', 'asksDebug', intents?.asksDebug),
          item('intents', 'offTopic', intents?.offTopic),
          item('intents', 'other', intents?.other),
        ],
      },
      {
        key: 'quality',
        items: [
          item('quality', 'avgChars', quality?.avgChars),
          item('quality', 'withError', percentText(quality?.withErrorOrTraceRatio)),
          item('quality', 'withCodeReference', percentText(quality?.withCodeReferenceRatio)),
          item('quality', 'withContext', percentText(quality?.withContextRatio)),
          item('quality', 'planLike', quality?.planLikePrompts),
        ],
      },
      {
        key: 'iteration',
        items: [
          item('iteration', 'cycles', iteration?.cycles),
          item('iteration', 'reAsks', iteration?.reAsks),
          item('iteration', 'withoutFollowup', iteration?.answersWithoutFollowup),
        ],
      },
      {
        key: 'ownership',
        items: [
          item('ownership', 'similarity', percentText(ownership?.finalCodeAiSimilarity)),
          item('ownership', 'humanLines', origin?.humanLines),
          item('ownership', 'agentAppliedLines', origin?.agentAppliedLines),
          item('ownership', 'agentAppliedThenEditedLines', origin?.agentAppliedThenEditedLines),
          item('ownership', 'aiPastedLines', origin?.aiPastedLines),
          item('ownership', 'proposed', changes?.proposed),
          item('ownership', 'accepted', changes?.accepted),
          item('ownership', 'modified', changes?.modified),
          item('ownership', 'rejected', changes?.rejected),
          item('ownership', 'reverted', changes?.reverted),
          item('ownership', 'editedAfter', changes?.editedAfter),
        ],
      },
      {
        key: 'verification',
        items: [
          item(
            'verification',
            'followedByRun',
            percentText(verification?.aiChangesFollowedByOwnRunRatio),
          ),
          item('verification', 'testsImproved', verification?.testsImprovedAfterOwnEdits),
        ],
      },
      {
        key: 'limits',
        items: [
          item('limits', 'policyDenials', limits?.policyDenials),
          item('limits', 'solutionRequests', limits?.solutionRequests),
          item('limits', 'guardActions', limits?.guardActions),
        ],
      },
    ];
  });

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

  strengthText(pattern: AiProfilePattern): string {
    return percentText(pattern.strength);
  }

  /** The feedback in the professor's wording, with its params; an unknown code reads verbatim. */
  feedbackText(item: AiProfileFeedback): string {
    this.i18n.lang();
    const key = `evidencePanel.aiProfile.feedback.teacher.${item.code}`;
    return this.i18n.has(key) ? this.i18n.t(key, feedbackParams(item.params)) : item.code;
  }

  /** A turn by its time and steps when the usage read lists it, or by a short id. */
  turnLabel(turnId: string): string {
    this.i18n.lang();
    const turn = this.turns().find(candidate => candidate.turnId === turnId);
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
