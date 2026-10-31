import { NgStyle } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CohortGroup } from '../../data-access/cohort-groups.models';

/**
 * Checkbox menu of the cohort groups a student belongs to, opened from the participants table.
 * The table owns the open state and the fixed position; this only draws the options.
 */
@Component({
  selector: 'app-participant-groups-menu',
  standalone: true,
  imports: [NgStyle, GenericButtonStyle, TPipe],
  templateUrl: './participant-groups-menu.component.html',
  styleUrl: './participant-groups-menu.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParticipantGroupsMenuComponent {
  /** Every group of the cohort. */
  readonly groups = input.required<readonly CohortGroup[]>();
  /** Groups the student is in now. */
  readonly memberOf = input.required<readonly CohortGroup[]>();
  /** Fixed position computed by the table from the trigger. */
  readonly menuStyle = input<Record<string, string>>({});

  /** A group was checked or unchecked. */
  readonly groupToggle = output<CohortGroup>();

  /** Legacy rows only carry the group name, so it matches by id or by name. */
  protected isMember(group: CohortGroup): boolean {
    return this.memberOf().some(
      g => g.id === group.id || g.name === group.name || g.name === group.id || g.id === group.name,
    );
  }
}
