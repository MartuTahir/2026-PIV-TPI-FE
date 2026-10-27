import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCallout, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PlanPromptEntry } from '../../data-access/grading-plan.models';
import { promptsMarkdown, readablePolicy } from '../../data-access/llm-grading-prompt.markdown';

/**
 * Review of the prompt the AI items of a plan will send, read-only, with the action that approves
 * exactly the versions on screen. The backend keeps one prompt per AI item and evaluates each one
 * on its own, but the teacher reads them together as one text and approves them in one step. A plan
 * with AI items only activates once each of these is approved.
 */
@Component({
  selector: 'app-grading-plan-prompt',
  imports: [GenericBadge, GenericButton, GenericCallout, GenericSkeleton, TPipe],
  template: `
    <section class="prompt" [attr.aria-label]="'rubricAuthoring.gradingPlan.prompt.title' | t">
      <header class="head">
        <h3 class="title">{{ 'rubricAuthoring.gradingPlan.prompt.title' | t }}</h3>
        <generic-badge size="sm" [tone]="draft() ? 'neutral' : approved() ? 'success' : 'gold'">
          {{
            (draft()
              ? 'rubricAuthoring.gradingPlan.prompt.draft'
              : approved()
                ? 'rubricAuthoring.gradingPlan.prompt.approved'
                : 'rubricAuthoring.gradingPlan.prompt.pending'
            ) | t
          }}
        </generic-badge>
      </header>

      @if (loading()) {
        <generic-skeleton variant="card" [lines]="3" />
      } @else if (failed()) {
        <generic-callout tone="danger" density="compact">
          <p>{{ 'rubricAuthoring.gradingPlan.prompt.loadFailed' | t }}</p>
          <generic-button action variant="secondary" size="sm" (click)="retry.emit()">
            {{ 'rubricAuthoring.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (first(); as current) {
        <p class="note">
          {{
            (draft()
              ? 'rubricAuthoring.gradingPlan.prompt.draftNote'
              : 'rubricAuthoring.gradingPlan.prompt.note'
            ) | t
          }}
        </p>
        @if (entries().length > 1) {
          <p class="note">{{ 'rubricAuthoring.gradingPlan.prompt.perItemNote' | t }}</p>
        }
        @if (translated()) {
          <p class="note">{{ 'llmPromptApproval.policy.note' | t }}</p>
        }
        <div
          class="text document"
          role="region"
          tabindex="0"
          [attr.aria-label]="'llmPromptApproval.document.label' | t"
          [textContent]="markdown()"
        ></div>
        <footer class="foot">
          <span class="meta">
            {{
              'rubricAuthoring.gradingPlan.prompt.template'
                | t: { version: current.prompt.promptTemplateVersion }
            }}
            @if (approved() && current.prompt.approvedBy) {
              ·
              {{
                'rubricAuthoring.gradingPlan.prompt.approvedBy'
                  | t: { by: current.prompt.approvedBy }
              }}
            }
          </span>
          @if (!approved() && !draft()) {
            <generic-button
              variant="primary"
              size="sm"
              [disabled]="approving()"
              (click)="approve.emit(pending())"
            >
              {{
                (approving()
                  ? 'rubricAuthoring.gradingPlan.prompt.approving'
                  : 'rubricAuthoring.gradingPlan.prompt.approve'
                ) | t
              }}
            </generic-button>
          }
        </footer>
      }
    </section>
  `,
  styleUrl: './grading-plan-prompt.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingPlanPromptComponent {
  /** The prompts of every AI item of the plan, in the order of the plan; empty while not loaded. */
  readonly entries = input<readonly PlanPromptEntry[]>([]);
  /** The weight each AI item has in the plan, by item id. */
  readonly weights = input<ReadonlyMap<string, number>>(new Map());
  readonly loading = input(false);
  readonly failed = input(false);
  /** The approval of the pending prompts is in flight. */
  readonly approving = input(false);
  /** The prompts are a live preview of the unsaved plan: they are approved when the plan is saved. */
  readonly draft = input(false);

  /** The prompts that still wait for approval, which the button approves together. */
  readonly approve = output<readonly PlanPromptEntry[]>();
  readonly retry = output<void>();

  private readonly i18n = inject(I18nPort);

  readonly first = computed(() => this.entries()[0] ?? null);
  readonly pending = computed(() =>
    this.entries().filter(entry => entry.prompt.approvalStatus !== 'APPROVED'),
  );
  readonly approved = computed(() => this.entries().length > 0 && this.pending().length === 0);

  /** The prompts as one Markdown text, in the language of the screen. */
  readonly markdown = computed(() => {
    this.i18n.lang();
    const entries = this.entries();
    return promptsMarkdown(
      entries.map(entry => entry.prompt),
      (key, params) => this.i18n.t(key, params),
      index => this.weights().get(entries[index].itemId) ?? null,
    );
  });

  /** The rules on screen are a translation of the original text the model receives. */
  readonly translated = computed(() => {
    this.i18n.lang();
    const current = this.first();
    return (
      !!current &&
      readablePolicy(current.prompt, (key, params) => this.i18n.t(key, params)) !== null
    );
  });
}
