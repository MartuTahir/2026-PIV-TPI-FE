import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericEmptyState } from '@2026-p4-fe/ui';

import {
  CohortParticipant,
  CohortParticipantRole,
  formatRelativeTime,
  getParticipantRoleBadge,
  getParticipantStatusBadge,
} from '../../data-access/cohort-participant.models';

/**
 * Presentational table displaying cohort participants (students, professors and gestors).
 * Adheres to OnPush change detection, semantic HTML accessibility, and responsive layouts.
 */
@Component({
  selector: 'app-cohort-participants-table',
  standalone: true,
  imports: [GenericBadge, GenericEmptyState],
  templateUrl: './cohort-participants-table.component.html',
  styleUrl: './cohort-participants-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParticipantsTableComponent {
  /** List of participants for the active page. */
  readonly participants = input.required<CohortParticipant[]>();

  /** Whether the user has permissions to modify roles or groups. */
  readonly canEdit = input<boolean>(true);

  /** Zero-based active page index. */
  readonly page = input<number>(0);

  /** Total pages available. */
  readonly totalPages = input<number>(1);

  /** Total count of items matching the query. */
  readonly total = input<number>(0);

  /** Empty state title when no participants match. */
  readonly emptyTitle = input<string>('No hay participantes');

  /** Empty state description when no participants match. */
  readonly emptyDescription = input<string>('No hay participantes registrados en esta cohorte.');

  /** Emitted when the user requests changing a participant's role. */
  readonly editRole = output<CohortParticipant>();

  /** Emitted when the user requests assigning or changing a student's group. */
  readonly editGroup = output<CohortParticipant>();

  /** Emitted when page navigation occurs. */
  readonly pageChange = output<number>();

  getDisplayName(participant: CohortParticipant): string {
    if (participant.fullName?.trim()) {
      return participant.fullName.trim();
    }
    const parts = [participant.firstName, participant.lastName].filter(Boolean);
    return parts.length > 0 ? parts.join(' ').trim() : '—';
  }

  formatTime(isoDate: string | null | undefined): string {
    return formatRelativeTime(isoDate);
  }

  getRoleTone(role: CohortParticipantRole): 'cyan' | 'magenta' | 'neutral' {
    return getParticipantRoleBadge(role).tone;
  }

  getRoleLabel(role: CohortParticipantRole): string {
    return getParticipantRoleBadge(role).label;
  }

  getStatusTone(status: string): 'green' | 'gold' | 'neutral' {
    return getParticipantStatusBadge(status).tone;
  }

  getStatusLabel(status: string): string {
    return getParticipantStatusBadge(status).label;
  }

  onEditRoleClick(participant: CohortParticipant): void {
    this.editRole.emit(participant);
  }

  onEditGroupClick(participant: CohortParticipant): void {
    this.editGroup.emit(participant);
  }

  onPageChange(nextPage: number): void {
    this.pageChange.emit(nextPage);
  }
}
