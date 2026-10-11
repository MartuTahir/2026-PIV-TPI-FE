import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { GenericBadge, GenericEmptyState } from '@2026-p4-fe/ui';

import { CohortGroup } from '../../data-access/cohort-groups.models';
import {
  canManageParticipantHierarchically,
  CohortParticipant,
  CohortParticipantRole,
  formatRelativeTime,
  getParticipantRoleBadge,
  getParticipantStatusBadge,
  isParticipantInactive,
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

  /** Available groups for selection in the group dropdown. */
  readonly availableGroups = input<CohortGroup[]>([]);

  /** Whether the user has permissions to modify roles or groups. */
  readonly canEdit = input<boolean>(true);

  /** Authenticated user's identifier for hierarchy and self-action prevention. */
  readonly currentUserId = input<string | null>(null);

  /** Authenticated user's active role ('ADMIN' | 'GESTOR' | 'PROFESSOR' | etc.). */
  readonly currentUserRole = input<string | null>(null);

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

  /** Emitted when edit mode is toggled for a participant. */
  readonly editRow = output<CohortParticipant>();

  /** Emitted when a role is selected from the dropdown. */
  readonly changeRole = output<{
    participant: CohortParticipant;
    newRole: CohortParticipantRole;
  }>();

  /** Emitted when a group is toggled (added or removed) from the multi-group dropdown. */
  readonly toggleGroup = output<{
    participant: CohortParticipant;
    group: CohortGroup;
    selected: boolean;
  }>();

  /** Emitted when the user requests deactivating a participant (dar de baja). */
  readonly deactivate = output<CohortParticipant>();

  /** Emitted when page navigation occurs. */
  readonly pageChange = output<number>();

  /** ID of the participant whose row is currently in edit mode. */
  readonly activeEditId = signal<string | null>(null);

  /** Currently open dropdown type ('role' | 'group' | null). */
  readonly openDropdownType = signal<'role' | 'group' | null>(null);

  /** ID of the participant whose dropdown is open. */
  readonly openDropdownParticipantId = signal<string | null>(null);

  /** Available roles list for role dropdown. */
  readonly availableRoles: { value: CohortParticipantRole; label: string }[] = [
    { value: 'STUDENT', label: 'Estudiante' },
    { value: 'PROFESSOR', label: 'Profesor Titular/Adjunto' },
    { value: 'PROFESSOR_READ_ONLY', label: 'Profesor Observador (Solo Lectura)' },
    { value: 'GESTOR', label: 'Gestor' },
  ];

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

  isInactive(participant: CohortParticipant): boolean {
    return isParticipantInactive(participant.status);
  }

  canManage(participant: CohortParticipant): boolean {
    return canManageParticipantHierarchically(
      this.currentUserRole(),
      this.currentUserId(),
      participant,
    );
  }

  getParticipantGroups(participant: CohortParticipant): CohortGroup[] {
    if (participant.groups && participant.groups.length > 0) {
      return participant.groups;
    }
    // Fallback if participant only had groupId or groupName from legacy mock
    if (participant.groupName) {
      return [
        {
          id: participant.groupId ?? participant.groupName,
          name: participant.groupName,
          courseCohortId: '',
        },
      ];
    }
    return [];
  }

  isParticipantInGroup(participant: CohortParticipant, groupId: string): boolean {
    const groups = this.getParticipantGroups(participant);
    return groups.some(g => g.id === groupId || g.name === groupId);
  }

  toggleGroupOption(participant: CohortParticipant, group: CohortGroup): void {
    const isCurrentlyMember = this.isParticipantInGroup(participant, group.id);
    this.toggleGroup.emit({
      participant,
      group,
      selected: !isCurrentlyMember,
    });
  }

  onDeactivateClick(participant: CohortParticipant): void {
    if (!this.canManage(participant)) {
      return;
    }
    this.closeDropdown();
    this.deactivate.emit(participant);
  }

  toggleEditRow(participant: CohortParticipant): void {
    if (this.activeEditId() === participant.id) {
      this.activeEditId.set(null);
      this.closeDropdown();
    } else {
      this.activeEditId.set(participant.id);
      this.closeDropdown();
      this.editRow.emit(participant);
    }
  }

  isDropdownOpen(type: 'role' | 'group', participantId: string): boolean {
    return this.openDropdownType() === type && this.openDropdownParticipantId() === participantId;
  }

  toggleDropdown(type: 'role' | 'group', participantId: string): void {
    if (this.isDropdownOpen(type, participantId)) {
      this.closeDropdown();
    } else {
      this.openDropdownType.set(type);
      this.openDropdownParticipantId.set(participantId);
    }
  }

  closeDropdown(): void {
    this.openDropdownType.set(null);
    this.openDropdownParticipantId.set(null);
  }

  onSelectRole(participant: CohortParticipant, newRole: CohortParticipantRole): void {
    this.closeDropdown();
    this.changeRole.emit({ participant, newRole });
  }

  onPageChange(nextPage: number): void {
    this.pageChange.emit(nextPage);
  }
}
