import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { loadRowPreferences } from '../../data-access/bag-row-preferences';
import { sectionOfScope, type CourseAccounting } from '../../data-access/accounting.models';
import { BAG_ROWS, buildLayout, unitIds } from '../../data-access/equip-layout';

/**
 * The backpack of one course at a glance: each row with what is equipped in its slots, read
 * only. Arranging it stays on the equipment screen.
 */
@Component({
  selector: 'app-backpack-summary',
  imports: [GenericBadge, TPipe],
  template: `
    <ul class="rows">
      @for (row of rows(); track row.row) {
        <li class="row">
          <div class="row-head">
            <generic-badge
              [tone]="row.section.tone"
              [appearance]="row.section.appearance"
              size="sm"
            >
              {{ row.section.labelKey | t }}
            </generic-badge>
            <small>{{ 'accounting.inventory.scopeHints.' + row.row | t }}</small>
          </div>
          <ul class="slots">
            @for (name of row.slots; track $index) {
              <li class="slot" [class.free]="!name">
                {{ name ?? ('marketplace.store.backpackFree' | t) }}
              </li>
            }
          </ul>
        </li>
      }
    </ul>
  `,
  styleUrl: './backpack-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackpackSummaryComponent {
  readonly course = input.required<CourseAccounting>();

  /** Same layout as the equipment screen: what is EQUIPPED, in the row the student chose. */
  protected readonly rows = computed(() => {
    const course = this.course();
    const layout = buildLayout(course.equippedItems, loadRowPreferences(course.courseId));
    const names = new Map(
      course.equippedItems.flatMap(item => unitIds(item).map(id => [id, item.name] as const)),
    );
    return BAG_ROWS.map(row => ({
      row,
      section: sectionOfScope(row),
      slots: layout[row].map(id => (id === null ? null : (names.get(id) ?? null))),
    }));
  });
}
