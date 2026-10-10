import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { Challenge } from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';

/**
 * Domain-only temporary table, explicitly authorized for the catalog migration.
 * TODO(ui-kit#50): replace the table shell with GenericTable expandable detail rows.
 * https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/50
 */
@Component({
  selector: 'app-teacher-catalog-table',
  imports: [GenericBadge, GenericButton, GenericButtonStyle, GenericIcon, TPipe],
  templateUrl: './teacher-catalog-table.component.html',
  styleUrl: './teacher-catalog-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherCatalogTableComponent {
  readonly challenges = input.required<readonly Challenge[]>();
  /** Authenticated user; the engine only accepts authoring actions from the author or an admin. */
  readonly currentUserId = input<string | null>(null);
  readonly isAdmin = input(false);
  readonly edit = output<Challenge>();
  readonly publish = output<Challenge>();
  readonly history = output<Challenge>();
  readonly remove = output<Challenge>();
  readonly content = output<Challenge>();
  readonly expandedIds = signal<ReadonlySet<string>>(new Set());

  canManage(item: Challenge): boolean {
    return this.isAdmin() || (!!this.currentUserId() && item.authorId === this.currentUserId());
  }

  /** Top of the score scale of the version in force, which the approval threshold is read against. */
  scoreScale(item: Challenge): number {
    return item.settings?.maxScore ?? CHALLENGE_SETTINGS_DEFAULTS.maxScore;
  }

  toggle(id: string): void {
    this.expandedIds.update(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
}
