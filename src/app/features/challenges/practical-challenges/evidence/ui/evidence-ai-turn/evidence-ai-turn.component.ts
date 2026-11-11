import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericButton, GenericEmptyState, GenericSkeleton } from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import {
  AI_EDIT_CLASSIFICATIONS,
  AiToolCall,
  AiTurn,
  evidenceAiTurnEndpoint,
} from '../../data-access/evidence-ai-usage';

/** Badge tone of what became of an edit: kept as is, edited afterwards, thrown away, or unknown. */
const CLASSIFICATION_TONES: Readonly<Record<string, 'danger' | 'gold' | 'neutral' | 'success'>> = {
  AGENT_APPLIED: 'danger',
  AGENT_APPLIED_THEN_EDITED: 'gold',
  DISCARDED: 'neutral',
  HUMAN: 'success',
  UNKNOWN: 'neutral',
};

/**
 * The reconstruction of one agent turn: its steps, the tools each step called, the files they
 * touched and what became of each edit in the final code. It tells what happened and in which
 * order; it does not say whether the student should have accepted it.
 */
@Component({
  selector: 'app-evidence-ai-turn',
  imports: [GenericBadge, GenericButton, GenericEmptyState, GenericSkeleton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (turn.isLoading()) {
      <generic-skeleton variant="text" [lines]="3" />
    } @else if (turn.error()) {
      <generic-empty-state
        [title]="'evidencePanel.aiTurn.loadError.title' | t"
        [description]="'evidencePanel.aiTurn.loadError.description' | t"
      >
        <generic-button action variant="secondary" (click)="turn.reload()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (data(); as value) {
      <p class="turn__summary">
        {{
          'evidencePanel.aiTurn.summary'
            | t
              : {
                  steps: steps().length,
                  tokens: (value.promptTokens ?? 0) + (value.completionTokens ?? 0),
                  reason: value.reason ? reasonText(value.reason) : '—',
                }
        }}
      </p>
      @if (steps().length === 0) {
        <p>{{ 'evidencePanel.aiTurn.noSteps' | t }}</p>
      } @else {
        <ol class="turn__steps">
          @for (step of steps(); track step.stepId) {
            <li class="turn__step" [attr.data-step]="step.stepId">
              <p class="turn__step-head">
                <strong>{{ 'evidencePanel.aiTurn.step' | t: { index: $index + 1 } }}</strong>
                @if (step.at) {
                  <span>{{ step.at }}</span>
                }
                @if (step.intentLabel) {
                  <generic-badge tone="neutral" size="sm">{{ step.intentLabel }}</generic-badge>
                }
              </p>
              @for (call of step.toolCalls ?? []; track $index) {
                <p class="turn__call" [attr.data-tool]="call.toolName">
                  <code>{{ call.toolName ?? '—' }}</code>
                  @if (call.path) {
                    <code>{{ call.path }}</code>
                  }
                  @if (call.linesAdded || call.linesRemoved) {
                    <span>
                      {{
                        'evidencePanel.aiTurn.lines'
                          | t: { added: call.linesAdded ?? 0, removed: call.linesRemoved ?? 0 }
                      }}
                    </span>
                  }
                  @if (call.allowed === false) {
                    <generic-badge tone="danger" size="sm">
                      {{ 'evidencePanel.aiTurn.denied' | t }}
                    </generic-badge>
                  }
                  @if (call.classification; as classification) {
                    <generic-badge [tone]="classificationTone(classification)" size="sm">
                      {{ classificationText(classification) }}
                    </generic-badge>
                  }
                  @if (call.studentDecision; as decision) {
                    <generic-badge tone="primary" size="sm">
                      {{ decisionText(decision) }}
                    </generic-badge>
                  }
                </p>
              }
            </li>
          }
        </ol>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      border-inline-start: 2px solid var(--tpi-border);
      min-width: 0;
    }
    .turn__summary,
    .turn__step-head,
    .turn__call {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
    }
    .turn__steps {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding-inline-start: var(--space-4);
    }
    .turn__call {
      font-size: var(--fs-small);
      overflow-wrap: anywhere;
    }
  `,
})
export class EvidenceAiTurnComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  readonly attemptId = input.required<string>();
  readonly turnId = input.required<string>();

  readonly turn = this.http.resource<AiTurn>(() => ({
    url: evidenceAiTurnEndpoint(this.attemptId(), this.turnId()),
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  }));

  readonly data = computed(() => (this.turn.status() === 'error' ? undefined : this.turn.value()));
  readonly steps = computed(() => this.data()?.steps ?? []);

  classificationTone(
    classification: AiToolCall['classification'],
  ): 'danger' | 'gold' | 'neutral' | 'success' {
    return CLASSIFICATION_TONES[classification ?? ''] ?? 'neutral';
  }

  /** What became of the edit; a classification this screen does not know is shown verbatim. */
  classificationText(classification: string): string {
    this.i18n.lang();
    return (AI_EDIT_CLASSIFICATIONS as readonly string[]).includes(classification)
      ? this.i18n.t(`evidencePanel.aiTurn.classification.${classification}`)
      : classification;
  }

  decisionText(decision: string): string {
    this.i18n.lang();
    const key = `evidencePanel.aiTurn.decision.${decision}`;
    return this.i18n.has(key) ? this.i18n.t(key) : decision;
  }

  reasonText(reason: string): string {
    this.i18n.lang();
    const key = `evidencePanel.aiUsage.turns.reasons.${reason}`;
    return this.i18n.has(key) ? this.i18n.t(key) : reason;
  }
}
