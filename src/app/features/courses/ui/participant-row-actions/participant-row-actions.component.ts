import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericDropdown, type GenericMenuItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * ⋮ menu of a participants-table row: opens or closes the inline edit of role and group and
 * withdraws an active participant; a withdrawn one can be reactivated (if permitted) or shows a
 * dash.
 */
@Component({
  selector: 'app-participant-row-actions',
  standalone: true,
  imports: [GenericDropdown, TPipe],
  templateUrl: './participant-row-actions.component.html',
  styleUrl: './participant-row-actions.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParticipantRowActionsComponent {
  private readonly i18n = inject(I18nPort);

  /** Display name, for the menu's accessible label. */
  readonly name = input.required<string>();
  readonly editing = input(false);
  readonly inactive = input(false);
  /** Whether the current user outranks this participant and so may withdraw or reactivate them. */
  readonly canWithdraw = input(false);

  readonly toggleEdit = output<void>();
  readonly withdraw = output<void>();
  readonly reactivate = output<void>();

  /** Entries of the row menu; empty when nothing can be done (a withdrawn row without rights). */
  readonly items = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    if (this.inactive()) {
      return this.canWithdraw()
        ? [{ id: 'reactivate', label: this.i18n.t('courses.participantsTable.reactivate') }]
        : [];
    }
    return [
      {
        id: 'edit',
        label: this.i18n.t(
          this.editing()
            ? 'courses.participantsTable.closeEdit'
            : 'courses.participantsTable.editParticipant',
        ),
      },
      {
        id: 'withdraw',
        label: this.i18n.t('courses.participantsTable.withdraw'),
        disabled: !this.canWithdraw(),
        danger: true,
      },
    ];
  });

  onSelect(item: GenericMenuItem): void {
    if (item.id === 'edit') this.toggleEdit.emit();
    if (item.id === 'withdraw') this.withdraw.emit();
    if (item.id === 'reactivate') this.reactivate.emit();
  }
}
