import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericButtonStyle, GenericSearchField } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CohortGroup } from '../../data-access/cohort-groups.models';

/**
 * Side navigator of the cohort groups: filters the list by name on the client and marks the
 * selected group. Picking a group only emits its id; the page decides what the workspace shows.
 */
@Component({
  selector: 'app-cohort-groups-navigator',
  standalone: true,
  imports: [GenericButtonStyle, GenericSearchField, TPipe],
  templateUrl: './cohort-groups-navigator.component.html',
  styleUrl: './cohort-groups-navigator.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGroupsNavigatorComponent {
  readonly groups = input.required<readonly CohortGroup[]>();
  readonly selectedGroupId = input('');
  /** Members per group id; a group missing from the map shows no count. */
  readonly memberCounts = input<ReadonlyMap<string, number> | null>(null);

  /** Emits the id of the group the user picked. */
  readonly groupSelect = output<string>();

  readonly filter = signal('');

  readonly visibleGroups = computed(() => {
    const query = normalize(this.filter());
    if (!query) return this.groups();
    return this.groups().filter(group => normalize(group.name).includes(query));
  });

  countOf(groupId: string): number | undefined {
    return this.memberCounts()?.get(groupId);
  }

  select(groupId: string): void {
    this.groupSelect.emit(groupId);
  }
}

/** Lower-case text without diacritics, so "Pimpon" finds "Pimpón". */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}
