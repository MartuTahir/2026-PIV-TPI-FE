import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Action buttons of a participants-table row: the pencil that opens the inline edit and, while
 * editing, the withdrawal button. A withdrawn participant shows a reactivate button (if permitted)
 * or a dash.
 */
@Component({
  selector: 'app-participant-row-actions',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
  templateUrl: './participant-row-actions.component.html',
  styleUrl: './participant-row-actions.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParticipantRowActionsComponent {
  /** Display name, for the buttons' accessible labels. */
  readonly name = input.required<string>();
  readonly editing = input(false);
  readonly inactive = input(false);
  /** Whether the current user outranks this participant and so may withdraw or reactivate them. */
  readonly canWithdraw = input(false);

  readonly toggleEdit = output<void>();
  readonly withdraw = output<void>();
  readonly reactivate = output<void>();
}
