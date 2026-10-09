import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { Challenge } from '../../types/challenge-response';

/**
 * Domain-only temporary table, explicitly authorized for the catalog migration.
 * TODO(ui-kit#50): replace the table shell with GenericTable expandable detail rows.
 * https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/50
 */
@Component({
  selector: 'app-teacher-catalog-table',
  imports: [GenericBadge, GenericButton, GenericIcon, TPipe],
  templateUrl: './teacher-catalog-table.component.html',
  styleUrl: './teacher-catalog-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherCatalogTableComponent {
  readonly challenges = input.required<readonly Challenge[]>();
  readonly edit = output<Challenge>();
  readonly publish = output<Challenge>();
  readonly history = output<Challenge>();
  readonly remove = output<Challenge>();
  readonly content = output<Challenge>();
  readonly expandedIds = signal<ReadonlySet<string>>(new Set());

  toggle(id: string): void {
    this.expandedIds.update(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
}
