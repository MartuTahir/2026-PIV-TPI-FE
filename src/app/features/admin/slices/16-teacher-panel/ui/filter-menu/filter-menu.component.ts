import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericDropdown, GenericMenuItem } from '@2026-p4-fe/ui';

/** Mark put before the chosen option: the kit menu does not show which item is selected. */
const SELECTED_MARK = '✓ ';

/** Id of the item that lifts the filter and shows everyone. */
const ALL = 'ALL';

/**
 * Filter of the teacher panel (HU12) as a drop-down menu, so it takes one button of room instead of
 * a whole group of options. The button names what is filtered and the choice in force, and the menu
 * marks the choice. The panel uses one for the risk level and another for the evolution.
 */
@Component({
  selector: 'app-teacher-panel-filter-menu',
  imports: [GenericDropdown],
  templateUrl: './filter-menu.component.html',
  styleUrl: './filter-menu.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelFilterMenuComponent {
  /** What the menu filters by, e.g. "Riesgo"; it starts the text of the button. */
  readonly title = input.required<string>();

  /** One item per choice: everyone first, with its student count. */
  readonly options = input.required<GenericMenuItem[]>();

  /** Id of the choice in force. */
  readonly selected = input(ALL);

  /** Emits the id of the choice the user made. */
  readonly chosen = output<string>();

  /** Text of the button: what is filtered and the choice in force. */
  readonly buttonLabel = computed(() => {
    const current = this.options().find(option => option.id === this.selected());
    return `${this.title()}: ${current?.label ?? 'Todos'}`;
  });

  readonly items = computed(() =>
    this.options().map(option =>
      option.id === this.selected()
        ? { ...option, label: `${SELECTED_MARK}${option.label}` }
        : option,
    ),
  );

  onSelect(item: GenericMenuItem): void {
    this.chosen.emit(item.id);
  }
}
