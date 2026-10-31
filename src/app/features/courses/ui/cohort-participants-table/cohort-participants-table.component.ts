import { NgStyle } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericCheckbox,
  GenericEmptyState,
  GenericPagination,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { UserMiniProfileComponent } from '../../../../shared/ui/user-mini-profile/user-mini-profile.component';

import { CohortGroup } from '../../data-access/cohort-groups.models';
import {
  canManageParticipantHierarchically,
  CohortParticipant,
  CohortParticipantRole,
  formatRelativeTime,
  getParticipantDisplayName,
  getParticipantLastConnection,
  getParticipantRoleBadge,
  getParticipantStatusBadge,
  isParticipantInactive,
  getParticipantGroups,
  isParticipantInGroup,
} from '../../data-access/cohort-participant.models';
import { ParticipantGroupsMenuComponent } from '../participant-groups-menu/participant-groups-menu.component';
import { ParticipantRowActionsComponent } from '../participant-row-actions/participant-row-actions.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** Supported columns for sorting in the participants table. */
export type ParticipantSortKey = 'name' | 'email' | 'role' | 'group' | 'status' | 'lastConnection';

/** Sort direction. */
export type ParticipantSortDir = 'asc' | 'desc';

/**
 * Presentational table displaying cohort participants (students, professors and gestors).
 * Adheres to OnPush change detection, semantic HTML accessibility, and responsive layouts.
 */
@Component({
  selector: 'app-cohort-participants-table',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    NgStyle,
    GenericBadge,
    GenericCheckbox,
    GenericEmptyState,
    GenericPagination,
    GenericTooltip,
    ParticipantGroupsMenuComponent,
    ParticipantRowActionsComponent,
    TPipe,
    UserMiniProfileComponent,
  ],
  templateUrl: './cohort-participants-table.component.html',
  styleUrl: './cohort-participants-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(keydown.escape)': 'closeDropdown()',
  },
})
export class CohortParticipantsTableComponent {
  private readonly i18n = inject(I18nPort);

  /** List of participants for the active page. */
  readonly participants = input.required<CohortParticipant[]>();

  /** Available groups for selection in the group dropdown. */
  readonly availableGroups = input<CohortGroup[]>([]);

  /** Whether the user has permissions to modify roles or groups. */
  readonly canEdit = input<boolean>(true);

  /** Whether each student row offers to open the progress of that student. */
  readonly showProgress = input<boolean>(false);

  /**
   * Whether the table has an actions column. Editing needs a write role, but reading the progress
   * of a student does not, so a read-only professor or an admin still gets the menu.
   */
  protected readonly showActions = computed<boolean>(() => this.canEdit() || this.showProgress());

  /** Authenticated user's identifier for hierarchy and self-action prevention. */
  readonly currentUserId = input<string | null>(null);

  /** Authenticated user's active role ('ADMIN' | 'GESTOR' | 'PROFESSOR' | etc.). */
  readonly currentUserRole = input<string | null>(null);

  /** Zero-based active page index. */
  readonly page = input<number>(0);

  /** Items per page. */
  readonly pageSize = input<number>(10);

  /** Total pages available. */
  readonly totalPages = input<number>(1);

  /** Total count of items matching the query. */
  readonly total = input<number>(0);

  /** i18n key of the empty state title when no participants match. */
  readonly emptyTitle = input<string>('courses.participants.emptyTitle');

  /** i18n key of the empty state description when no participants match. */
  readonly emptyDescription = input<string>('courses.participants.emptyDescription');

  /** Active column sort key. */
  readonly sortKey = input<ParticipantSortKey | null>(null);

  /** Active column sort direction ('asc' | 'desc'). */
  readonly sortDir = input<ParticipantSortDir>('asc');

  /** Emitted when a sortable column header is clicked. */
  readonly sortChange = output<{ key: ParticipantSortKey; dir: ParticipantSortDir }>();

  /** Emitted when the user asks to open the progress of a student. */
  readonly viewProgress = output<CohortParticipant>();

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

  /** Emitted when the user requests reactivating a participant (volver a activar). */
  readonly reactivate = output<CohortParticipant>();

  /** Emitted when page navigation occurs. */
  readonly pageChange = output<number>();

  /** Selected participant IDs for batch actions. */
  readonly selectedIds = input<string[]>([]);

  /** Emitted when row selection changes. */
  readonly selectionChange = output<string[]>();

  /** List of participants on the current page that can be selected. */
  readonly selectableParticipants = computed<CohortParticipant[]>(() =>
    this.participants().filter(p => !this.isInactive(p) && !this.isSelf(p)),
  );

  /** Whether every selectable participant on the current page is selected. */
  readonly isAllSelected = computed<boolean>(() => {
    const selectable = this.selectableParticipants();
    if (selectable.length === 0) return false;
    const selectedSet = new Set(this.selectedIds());
    return selectable.every(p => selectedSet.has(p.id));
  });

  isSelected(participantId: string): boolean {
    return this.selectedIds().includes(participantId);
  }

  toggleSelect(participantId: string, checked: boolean): void {
    const current = this.selectedIds();
    if (checked) {
      if (!current.includes(participantId)) {
        this.selectionChange.emit([...current, participantId]);
      }
    } else {
      this.selectionChange.emit(current.filter(id => id !== participantId));
    }
  }

  toggleSelectAll(checked: boolean): void {
    const current = this.selectedIds();
    const selectableIds = this.selectableParticipants().map(p => p.id);
    if (checked) {
      const combined = Array.from(new Set([...current, ...selectableIds]));
      this.selectionChange.emit(combined);
    } else {
      const selectableSet = new Set(selectableIds);
      this.selectionChange.emit(current.filter(id => !selectableSet.has(id)));
    }
  }

  /** Custom inline style for fixed positioning of the active dropdown. */
  readonly dropdownStyle = signal<Record<string, string>>({});

  /** ID of the participant whose row is currently in edit mode. */
  readonly activeEditId = signal<string | null>(null);

  /** Currently open dropdown type ('role' | 'group' | null). */
  readonly openDropdownType = signal<'role' | 'group' | null>(null);

  /** ID of the participant whose dropdown is open. */
  readonly openDropdownParticipantId = signal<string | null>(null);

  /** Available roles list for role dropdown; labels are i18n keys. */
  readonly availableRoles: { value: CohortParticipantRole; label: string }[] = (
    ['STUDENT', 'PROFESSOR', 'PROFESSOR_READ_ONLY', 'GESTOR'] as const
  ).map(value => ({ value, label: `courses.participantsTable.roles.${value}` }));

  ariaSort(key: ParticipantSortKey): 'ascending' | 'descending' | null {
    if (this.sortKey() !== key) return null;
    return this.sortDir() === 'asc' ? 'ascending' : 'descending';
  }

  toggleSort(key: ParticipantSortKey): void {
    const dir: ParticipantSortDir =
      this.sortKey() === key ? (this.sortDir() === 'asc' ? 'desc' : 'asc') : 'asc';
    this.sortChange.emit({ key, dir });
  }

  getDisplayName(participant: CohortParticipant): string {
    return getParticipantDisplayName(participant);
  }

  formatTime(participantOrDate: CohortParticipant | string | null | undefined): string {
    const translate = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t(key, params);
    if (typeof participantOrDate === 'object' && participantOrDate !== null) {
      return formatRelativeTime(
        getParticipantLastConnection(participantOrDate),
        translate,
        Date.now(),
        this.i18n.locale(),
      );
    }
    return formatRelativeTime(participantOrDate, translate, Date.now(), this.i18n.locale());
  }

  getRoleTone(role: CohortParticipantRole): 'primary' | 'neutral' {
    return getParticipantRoleBadge(role).tone;
  }

  getRoleLabel(role: CohortParticipantRole): string {
    return this.translateLabel(getParticipantRoleBadge(role).label);
  }

  getStatusTone(status: string): 'success' | 'gold' | 'neutral' {
    return getParticipantStatusBadge(status).tone;
  }

  getStatusLabel(status: string): string {
    return this.translateLabel(getParticipantStatusBadge(status).label);
  }

  /** Translates a label key; values that are not keys (unknown backend codes) are shown as is. */
  private translateLabel(label: string): string {
    return this.i18n.has(label) ? this.i18n.t(label) : label;
  }

  isSelf(participant: CohortParticipant): boolean {
    const myId = this.currentUserId();
    return Boolean(myId && (participant.userId === myId || participant.id === myId));
  }

  isRowEditing(participant: CohortParticipant): boolean {
    if (this.isInactive(participant) || this.isSelf(participant)) {
      return false;
    }
    return this.activeEditId() === participant.id;
  }

  isInactive(participant: CohortParticipant): boolean {
    return isParticipantInactive(participant.status);
  }

  isStudent(participant: CohortParticipant): boolean {
    return participant.role === 'STUDENT';
  }

  /**
   * Whether the row offers the progress of the participant. Only a student has progress, and the
   * screen is addressed by the user id of the student, which a participant without one cannot give.
   */
  canViewProgress(participant: CohortParticipant): boolean {
    return this.showProgress() && this.isStudent(participant) && !!participant.userId;
  }

  canManage(participant: CohortParticipant): boolean {
    return canManageParticipantHierarchically(
      this.currentUserRole(),
      this.currentUserId(),
      participant,
    );
  }

  readonly getParticipantGroups = getParticipantGroups;
  readonly isParticipantInGroup = isParticipantInGroup;

  toggleGroupOption(participant: CohortParticipant, group: CohortGroup): void {
    if (participant.role !== 'STUDENT' || this.isInactive(participant)) {
      return;
    }
    const isCurrentlyMember = this.isParticipantInGroup(participant, group.id);
    this.toggleGroup.emit({
      participant,
      group,
      selected: !isCurrentlyMember,
    });
  }

  onDeactivateClick(participant: CohortParticipant): void {
    if (!this.canManage(participant) || this.isInactive(participant)) {
      return;
    }
    this.closeDropdown();
    this.deactivate.emit(participant);
  }

  onReactivateClick(participant: CohortParticipant): void {
    if (!this.canManage(participant) || !this.isInactive(participant)) {
      return;
    }
    this.closeDropdown();
    this.reactivate.emit(participant);
  }

  toggleEditRow(participant: CohortParticipant): void {
    if (this.isInactive(participant) || this.isSelf(participant)) {
      return;
    }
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

  toggleDropdown(type: 'role' | 'group', participantId: string, event?: MouseEvent): void {
    if (this.isDropdownOpen(type, participantId)) {
      this.closeDropdown();
    } else {
      this.updateDropdownPosition(event);
      this.openDropdownType.set(type);
      this.openDropdownParticipantId.set(participantId);
    }
  }

  private updateDropdownPosition(event?: MouseEvent): void {
    if (!event) {
      this.dropdownStyle.set({});
      return;
    }
    const target = (event.currentTarget as HTMLElement) ?? (event.target as HTMLElement);
    const trigger = target.closest<HTMLElement>('button') ?? target;
    const rect = trigger?.getBoundingClientRect();
    if (!rect) {
      this.dropdownStyle.set({});
      return;
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards = spaceBelow < 260;

    const style: Record<string, string> = {
      position: 'fixed',
      left: `${Math.max(8, Math.min(window.innerWidth - 240, rect.left))}px`,
      'z-index': '9999',
    };

    if (openUpwards) {
      style['bottom'] = `${Math.max(8, window.innerHeight - rect.top + 4)}px`;
      style['top'] = 'auto';
    } else {
      style['top'] = `${rect.bottom + 4}px`;
      style['bottom'] = 'auto';
    }
    this.dropdownStyle.set(style);
  }

  closeDropdown(): void {
    this.openDropdownType.set(null);
    this.openDropdownParticipantId.set(null);
    this.dropdownStyle.set({});
  }

  onSelectRole(participant: CohortParticipant, newRole: CohortParticipantRole): void {
    this.closeDropdown();
    this.changeRole.emit({ participant, newRole });
  }

  onPageChange(nextPage: number): void {
    this.pageChange.emit(nextPage);
  }
}
