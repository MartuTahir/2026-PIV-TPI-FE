import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericDropdown, GenericMenuItem } from '@2026-p4-fe/ui';

import { RiskFilter } from '../../data-access/teacher-panel.models';
import { toRiskFilter } from '../../data-access/teacher-panel.view';

/** Mark put before the chosen option: the kit menu does not show which item is selected. */
const SELECTED_MARK = '✓ ';

/**
 * Risk filter of the teacher panel (HU12) as a drop-down menu, so it takes one button of room
 * instead of a whole group of options. The button names the chosen level, and the menu marks it.
 */
@Component({
  selector: 'app-teacher-panel-risk-filter',
  imports: [GenericDropdown],
  templateUrl: './risk-filter.component.html',
  styleUrl: './risk-filter.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelRiskFilterComponent {
  /** One item per filter: everyone first, then each level, with its student count. */
  readonly options = input.required<GenericMenuItem[]>();

  /** Filter in force. */
  readonly selected = input<RiskFilter>('ALL');

  /** Emits the filter the user chose. */
  readonly filterChange = output<RiskFilter>();

  /** Text of the button: the filter in force. */
  readonly buttonLabel = computed(() => {
    const chosen = this.options().find(option => option.id === this.selected());
    return `Filtrar: ${chosen?.label ?? 'Todos'}`;
  });

  readonly items = computed(() =>
    this.options().map(option =>
      option.id === this.selected()
        ? { ...option, label: `${SELECTED_MARK}${option.label}` }
        : option,
    ),
  );

  onSelect(item: GenericMenuItem): void {
    this.filterChange.emit(toRiskFilter(item.id));
  }
}
