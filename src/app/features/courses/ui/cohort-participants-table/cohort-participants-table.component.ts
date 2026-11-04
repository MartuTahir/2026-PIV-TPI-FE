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
  GenericEmptyState,
  GenericPagination,
  GenericSelect,
  type GenericSelectOption,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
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
  ROLE_HIERARCHY_LEVEL,
} from '../../data-access/cohort-participant.models';
import { ParticipantGroupsMenuComponent } from '../participant-groups-menu/participant-groups-menu.component';
import { ParticipantRowActionsComponent } from '../participant-row-actions/participant-row-actions.component';

/** Supported columns for sorting in the participants table. */
export type ParticipantSortKey = 'name' | 'email' | 'role' | 'group' | 'status' | 'lastConnection';

/** Sort direction. */
export type ParticipantSortDir = 'asc' | 'desc';

/** Columns the header can sort by; the page sorts the whole roster by them. */
const SORTABLE_COLUMNS: readonly ParticipantSortKey[] = [
  'name',
  'role',
  'group',
  'status',
  'lastConnection',
];

/**
 * Presentational table displaying cohort participants (students, professors and gestors), built
 * on `GenericTable`. The page filters, sorts and slices the whole roster; this table shows one page
 * of it, the column headers are the only sort control and `GenericPagination` moves between pages.
 */
@Component({
  selector: 'app-cohort-participants-table',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    GenericBadge,
    GenericEmptyState,
    GenericPagination,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    GenericTooltip,
    ParticipantGroupsMenuComponent,
    ParticipantRowActionsComponent,
    TPipe,
    UserMiniProfileComponent,
  ],
  templateUrl: './cohort-participants-table.component.html',
  styleUrl: './cohort-participants-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParticipantsTableComponent {
  private readonly i18n = inject(I18nPort);

  /** List of participants for the active page. */
  readonly participants = input.required<CohortParticipant[]>();

  /** Available groups for selection in the group menu. */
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

  /** Emitted when a role is selected in the role select of an edited row. */
  readonly changeRole = output<{
    participant: CohortParticipant;
    newRole: CohortParticipantRole;
  }>();

  /** Emitted when a group is toggled (added or removed) in the groups menu. */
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

  /** ID of the participant whose row is currently in edit mode. */
  readonly activeEditId = signal<string | null>(null);

  /** Roles the role select offers: those up to the rank of the current user; labels are i18n keys. */
  readonly assignableRoles = computed<{ value: CohortParticipantRole; label: string }[]>(() => {
    const actorLevel = ROLE_HIERARCHY_LEVEL[this.currentUserRole()?.toUpperCase() ?? ''] ?? -1;
    const allRoles: CohortParticipantRole[] = [
      'STUDENT',
      'PROFESSOR_READ_ONLY',
      'PROFESSOR',
      'GESTOR',
    ];
    return allRoles
      .filter(role => (ROLE_HIERARCHY_LEVEL[role] ?? 0) <= actorLevel)
      .map(value => ({ value, label: `courses.participantsTable.roles.${value}` }));
  });

  /** Assignable roles as translated options of the role select. */
  private readonly assignableRoleOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.assignableRoles().map(option => ({
      value: option.value,
      label: this.i18n.t(option.label),
    }));
  });

  /** Columns of the table; the actions column only when the row menu has something to offer. */
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.participantsTable.${key}`);
    const columns: GenericTableColumn[] = [
      { key: 'name', header: header('name'), sortable: true, width: '32%', minWidth: '16rem' },
      // Fixed width: the longest role ("Profesor de solo lectura") fits whole in its select.
      {
        key: 'role',
        header: header('role'),
        sortable: true,
        width: '15rem',
        minWidth: '15rem',
        priority: 'secondary',
      },
      {
        key: 'group',
        header: header('group'),
        sortable: true,
        width: '18%',
        minWidth: '10rem',
        priority: 'secondary',
      },
      { key: 'status', header: header('status'), sortable: true, width: '15%', minWidth: '8rem' },
      {
        key: 'lastConnection',
        header: header('lastConnection'),
        sortable: true,
        width: '20%',
        minWidth: '9rem',
        priority: 'secondary',
      },
    ];
    if (this.showActions()) {
      columns.push({ key: 'actions', header: header('actions'), align: 'right', width: '6rem' });
    }
    return columns;
  });

  /** Participants of the page by id, so each cell template finds the participant of its row. */
  private readonly participantsById = computed(
    () => new Map(this.participants().map(participant => [participant.id, participant])),
  );

  /**
   * Rows of the table, in the order the page sorted them. `GenericTable` re-sorts the rows it gets
   * by the clicked column, and it has no controlled sort (TODO(ui-kit#K2)), so every sortable
   * column carries the position of the row in the page's order (negated when descending): the
   * kit's own sort then leaves that order as it is, and the page keeps its comparators (missing
   * dates and groups last, roles by rank) across the whole roster.
   */
  readonly rows = computed<GenericTableRow[]>(() => {
    const descending = this.sortDir() === 'desc';
    return this.participants().map((participant, index) => {
      const position = descending ? -index : index;
      const row: GenericTableRow = { id: participant.id, actions: null };
      for (const key of SORTABLE_COLUMNS) {
        row[key] = position;
      }
      return row;
    });
  });

  /** One page of rows: the kit never paginates them; `GenericPagination` does it below. */
  readonly tablePageSize = computed<number>(() => Math.max(1, this.participants().length));

  /** Participant of a table row. */
  participantOf(row: GenericTableRow): CohortParticipant | undefined {
    return this.participantsById().get(String(row['id']));
  }

  /** Role options for a participant; a role above the current user stays shown, but disabled. */
  roleOptionsFor(participant: CohortParticipant): GenericSelectOption[] {
    const options = this.assignableRoleOptions();
    if (options.some(option => option.value === participant.role)) {
      return options;
    }
    return [
      { value: participant.role, label: this.getRoleLabel(participant.role), disabled: true },
      ...options,
    ];
  }

  /** The kit emitted a header sort; the page sorts the whole roster by it. */
  onTableSort(event: { key: string; direction: 'asc' | 'desc' }): void {
    if (!(SORTABLE_COLUMNS as readonly string[]).includes(event.key)) {
      return;
    }
    this.sortChange.emit({ key: event.key as ParticipantSortKey, dir: event.direction });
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
    this.deactivate.emit(participant);
  }

  onReactivateClick(participant: CohortParticipant): void {
    if (!this.canManage(participant) || !this.isInactive(participant)) {
      return;
    }
    this.reactivate.emit(participant);
  }

  toggleEditRow(participant: CohortParticipant): void {
    if (this.isInactive(participant) || this.isSelf(participant)) {
      return;
    }
    if (this.activeEditId() === participant.id) {
      this.activeEditId.set(null);
    } else {
      this.activeEditId.set(participant.id);
      this.editRow.emit(participant);
    }
  }

  /** The role select of an edited row changed; picking the current role again does nothing. */
  onSelectRole(participant: CohortParticipant, newRole: string): void {
    if (!newRole || newRole === participant.role) {
      return;
    }
    this.changeRole.emit({ participant, newRole: newRole as CohortParticipantRole });
  }

  onPageChange(nextPage: number): void {
    this.pageChange.emit(nextPage);
  }
}
