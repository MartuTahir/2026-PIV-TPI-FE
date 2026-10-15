import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortGroup } from '../../data-access/cohort-groups.models';

export type FilterSection = 'role' | 'group' | 'status';

/**
 * Body of the participants "Filter" popover: one accordion section per filter (role, group and
 * status) and a "clear filters" footer. The page owns the filter values and the open state.
 */
@Component({
  selector: 'app-participants-filter-panel',
  standalone: true,
  imports: [TPipe],
  templateUrl: './participants-filter-panel.component.html',
  styleUrl: './participants-filter-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParticipantsFilterPanelComponent {
  /** Selected role, `''` for every role. */
  readonly role = input('');
  /** Selected group name, `UNASSIGNED`, or `''` for every group. */
  readonly group = input('');
  /** Selected status (`ACTIVE` / `INACTIVE`), `''` for every status. */
  readonly status = input('');
  readonly groups = input<readonly CohortGroup[]>([]);
  /** Shows the "clear filters" footer (the page also counts the search box). */
  readonly hasActiveFilters = input(false);

  readonly roleChange = output<string>();
  readonly groupChange = output<string>();
  readonly statusChange = output<string>();
  readonly cleared = output<void>();

  private readonly i18n = inject(I18nPort);

  /** Open accordion section; the role one starts open. */
  readonly expandedSection = signal<FilterSection | null>('role');

  toggleSection(section: FilterSection): void {
    this.expandedSection.update(current => (current === section ? null : section));
  }

  protected roleLabel(role: string): string {
    switch (role) {
      case 'STUDENT':
      case 'PROFESSOR':
      case 'PROFESSOR_READ_ONLY':
      case 'GESTOR':
        return this.i18n.t(`courses.participants.roleFilterLabels.${role}`);
      default:
        return role;
    }
  }

  protected groupLabel(group: string): string {
    return group === 'UNASSIGNED' ? this.i18n.t('courses.participants.noGroup') : group;
  }

  protected statusLabel(status: string): string {
    switch (status) {
      case 'ACTIVE':
        return this.i18n.t('courses.participants.activeFilter');
      case 'INACTIVE':
        return this.i18n.t('courses.participants.inactiveFilter');
      default:
        return this.i18n.t('courses.participants.allStatuses');
    }
  }
}
