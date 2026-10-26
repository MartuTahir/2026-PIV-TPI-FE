import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCallout, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PlanPromptEntry } from '../../data-access/grading-plan.models';
import { promptMarkdown, readablePolicy } from '../../data-access/llm-grading-prompt.markdown';

/**
 * Review of the prompt an AI item will send, read-only, with the action that approves exactly the
 * version on screen. A plan with AI items only activates once each of these is approved.
 */
@Component({
  selector: 'app-grading-plan-prompt',
  imports: [GenericBadge, GenericButton, GenericCallout, GenericSkeleton, TPipe],
  template: `
    <section class="prompt" [attr.aria-label]="'rubricAuthoring.gradingPlan.prompt.title' | t">
      <header class="head">
        <h3 class="title">{{ 'rubricAuthoring.gradingPlan.prompt.title' | t }}</h3>
        <generic-badge size="sm" [tone]="approved() ? 'success' : 'gold'">
          {{
            (approved()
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
      } @else if (entry(); as current) {
        <p class="note">{{ 'rubricAuthoring.gradingPlan.prompt.note' | t }}</p>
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
          @if (!approved()) {
            <generic-button
              variant="primary"
              size="sm"
              [disabled]="approving()"
              (click)="approve.emit(current)"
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
  /** The prompt of the item, or null while it is not loaded. */
  readonly entry = input<PlanPromptEntry | null>(null);
  readonly loading = input(false);
  readonly failed = input(false);
  /** An approval of this prompt is in flight. */
  readonly approving = input(false);

  readonly approve = output<PlanPromptEntry>();
  readonly retry = output<void>();

  readonly approved = computed(() => this.entry()?.prompt.approvalStatus === 'APPROVED');

  private readonly i18n = inject(I18nPort);

  /** The prompt as one Markdown text, in the language of the screen. */
  readonly markdown = computed(() => {
    this.i18n.lang();
    const current = this.entry();
    return current ? promptMarkdown(current.prompt, (key, params) => this.i18n.t(key, params)) : '';
  });

  /** The rules on screen are a translation of the original text the model receives. */
  readonly translated = computed(() => {
    this.i18n.lang();
    const current = this.entry();
    return (
      !!current &&
      readablePolicy(current.prompt, (key, params) => this.i18n.t(key, params)) !== null
    );
  });
}
