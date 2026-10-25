import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericDisclosure,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { PlanPromptEntry } from '../../data-access/grading-plan.models';

/**
 * Review of the prompt an AI item will send, read-only, with the action that approves exactly the
 * version on screen. A plan with AI items only activates once each of these is approved.
 */
@Component({
  selector: 'app-grading-plan-prompt',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericDisclosure,
    GenericSkeleton,
    TPipe,
  ],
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
        <generic-disclosure
          flush
          [order]="1"
          [title]="'rubricAuthoring.gradingPlan.prompt.system' | t"
          [open]="true"
        >
          <pre class="text">{{ current.prompt.systemInstructions }}</pre>
        </generic-disclosure>
        <generic-disclosure
          flush
          [order]="2"
          [title]="'rubricAuthoring.gradingPlan.prompt.input' | t"
        >
          <generic-code-block
            [code]="current.prompt.inputJson"
            language="json"
            [showCopyButton]="false"
          />
        </generic-disclosure>
        <generic-disclosure
          flush
          [order]="3"
          [title]="'rubricAuthoring.gradingPlan.prompt.schema' | t"
        >
          <generic-code-block
            [code]="current.prompt.outputSchemaJson"
            language="json"
            [showCopyButton]="false"
          />
        </generic-disclosure>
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
}
