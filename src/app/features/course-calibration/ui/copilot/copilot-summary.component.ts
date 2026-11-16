import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** One dimension as the summary shows it: its name and its weight. */
export interface CopilotSummaryDimension {
  readonly name: string;
  readonly weight: number;
}

/**
 * The last task of the guide: everything the draft holds, the sentence "vas a calibrar con N
 * conversaciones y M notas que revisaste", the approval and the handoff to the final review. The
 * handoff answers 409 for now: the page shows the notice, it does not navigate.
 */
@Component({
  selector: 'app-copilot-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButtonStyle, TPipe],
  templateUrl: './copilot-summary.component.html',
  styleUrl: './copilot-summary.component.scss',
})
export class CopilotSummaryComponent {
  readonly dimensions = input<readonly CopilotSummaryDimension[]>([]);
  readonly criteriaCount = input(0);
  readonly caseCount = input(0);
  /** Conversations whose notes the teacher confirmed. */
  readonly notesReviewed = input(0);
  readonly approved = input(false);
  /** Whether the summary can be approved now (the checklist of the stage says so). */
  readonly canApprove = input(false);
  readonly canBack = input(false);

  readonly approve = output<void>();
  readonly handoff = output<void>();
  readonly back = output<void>();
}
