import { HttpResourceRef } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';

import { Observable, catchError, finalize, forkJoin, map, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericConfirmModal,
  GenericDropdown,
  type GenericMenuItem,
  GenericModal,
  GenericPopover,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSpinner,
  type GenericTabItem,
  GenericTabs,
  GenericTextarea,
  ToastService,
} from '@2026-p4-fe/ui';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ExportService } from '../../../../core/services/export.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroup } from '../../data-access/cohort-groups.models';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import {
  CohortParticipant,
  CohortParticipantRole,
  getParticipantDisplayName,
  getParticipantLastConnection,
  getParticipantRoleBadge,
  getParticipantStatusBadge,
  isParticipantInactive,
  matchesParticipantStatusFilter,
} from '../../data-access/cohort-participant.models';
import {
  PARTICIPANT_CSV_COLUMNS,
  ParticipantCsvColumn,
  participantsCsv,
} from '../../data-access/participants-csv';
import { studentProgressLink } from '../../data-access/student-progress-link';
import { ParticipantsExportModalComponent } from '../../ui/participants-export-modal/participants-export-modal.component';
import { CohortParticipantsService } from '../../data-access/cohort-participants.service';
import { cohortDisplayName } from '../../data-access/cohort-settings.models';
import { CoursesService } from '../../data-access/courses.service';
import { userErrorMessage } from '../../data-access/http-error.utils';
import { RosterUploadFacade } from '../../data-access/roster-upload.facade';
import { RosterUploadOutcome } from '../../data-access/roster-upload.models';
import { CohortInvitationsPageComponent } from '../cohort-invitations-page/cohort-invitations-page.component';
import { InvitationCodeChipComponent } from '../../ui/invitation-code-chip/invitation-code-chip.component';
import { InvitationCodeModalComponent } from '../../ui/invitation-code-modal/invitation-code-modal.component';
import {
  CohortParticipantsTableComponent,
  ParticipantSortDir,
  ParticipantSortKey,
} from '../../ui/cohort-participants-table/cohort-participants-table.component';
import { ParticipantSummaryComponent } from '../../ui/participant-summary/participant-summary.component';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { RosterUploadModalComponent } from '../../ui/roster-upload-modal/roster-upload-modal.component';

/** Sorting options for cohort participants. */
export type SortOption = 'DEFAULT' | 'NEWEST_CONNECTION' | 'OLDEST_CONNECTION';

/** Segmented view tabs for participants and invitations. */
export type ParticipantsViewTab = 'participants' | 'invitations';

/** Safely extracts content array from an HttpResourceRef without throwing on error status. */
function safeResourceContent<T>(
  resource: HttpResourceRef<{ content?: T[]; data?: T[] | { content?: T[] } } | T[] | undefined>,
): T[] {
  try {
    const val = resource.value();
    if (val) {
      if (Array.isArray(val)) {
        return val;
      }
      if ('content' in val && Array.isArray(val.content)) {
        return val.content;
      }
      const raw = val as unknown as Record<string, unknown>;
      if (Array.isArray(raw['data'])) {
        return raw['data'] as T[];
      }
      if (
        raw['data'] &&
        typeof raw['data'] === 'object' &&
        Array.isArray((raw['data'] as Record<string, unknown>)['content'])
      ) {
        return (raw['data'] as Record<string, unknown>)['content'] as T[];
      }
    }
    if (resource.status?.() === 'error') {
      return [];
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Smart container page for cohort participants management.
 * Coordinates reactive data queries, live search, hierarchical role/group filtering,
 * last connection sorting, pagination, and role/group assignment modal workflows.
 * Consumes exclusively the official participants endpoint (GET /participants).
 */
interface BulkMutationResult {
  id: string;
  userKey?: string;
  success: boolean;
  error?: unknown;
}

@Component({
  selector: 'app-cohort-participants-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericTabs,
    CourseTabHeaderComponent,
    GenericConfirmModal,
    GenericDropdown,
    GenericModal,
    GenericPopover,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericSpinner,
    GenericTextarea,
    OverlayFocusDirective,
    CohortParticipantsTableComponent,
    ParticipantSummaryComponent,
    CohortInvitationsPageComponent,
    InvitationCodeChipComponent,
    InvitationCodeModalComponent,
    RosterUploadModalComponent,
    ParticipantsExportModalComponent,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './cohort-participants-page.component.html',
  styleUrl: './cohort-participants-page.component.css',
  providers: [RosterUploadFacade],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParticipantsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contextFacade = inject(CohortContextFacade);
  private readonly participantsService = inject(CohortParticipantsService);
  private readonly coursesService = inject(CoursesService);
  private readonly cohortGroupsService = inject(CohortGroupsService);
  /** Saves the generated files: the shared download of core (audit #1314, B-02). */
  private readonly exportService = inject(ExportService);
  private readonly toast = inject(ToastService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly i18n = inject(I18nPort);
  /** State and mutations of the shared manual/CSV upload modal. */
  readonly upload = inject(RosterUploadFacade);

  private readonly selfParamMap = toSignal(this.route.paramMap);
  private readonly parentParamMap = toSignal(
    this.route.parent ? this.route.parent.paramMap : of(convertToParamMap({})),
  );

  /** Authenticated user's ID. */
  readonly currentUserId = computed<string | null>(() => this.tokenStore.userId());

  /** Authenticated user's effective role. */
  readonly currentUserRole = computed<string>(() => {
    if (this.tokenStore.isAdmin()) {
      return 'ADMIN';
    }
    const cohortMemRole = this.contextFacade.membership()?.role;
    if (cohortMemRole) {
      return cohortMemRole;
    }
    const cohortProfRole = this.contextFacade.cohort()?.professorRole;
    if (cohortProfRole) {
      return cohortProfRole;
    }
    const roles = this.tokenStore.roles();
    return roles.length > 0 ? roles[0] : 'PROFESSOR';
  });

  /** Route parameter input if bound by the router. */
  readonly cohortId = input<string>();

  /** Effective cohort ID resolved from input, facade or route param hierarchy. */
  readonly effectiveCohortId = computed<string>(() => {
    const fromInput = this.cohortId();
    if (fromInput?.trim()) {
      return fromInput.trim();
    }
    const fromFacade = this.contextFacade.cohort()?.id;
    if (fromFacade?.trim()) {
      return fromFacade.trim();
    }
    const fromSelf = this.selfParamMap()?.get('cohortId');
    if (fromSelf?.trim()) {
      return fromSelf.trim();
    }
    const fromParent = this.parentParamMap()?.get('cohortId');
    if (fromParent?.trim()) {
      return fromParent.trim();
    }
    return (
      this.route.snapshot.paramMap.get('cohortId') ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      ''
    ).trim();
  });

  /** Live search query term (matches name or email). */
  readonly searchTerm = signal<string>('');

  /** Participant role filter ('', 'STUDENT', 'PROFESSOR', etc.). */
  readonly roleFilter = signal<string>('');

  /** Participant group filter ('', 'UNASSIGNED', or specific group identifier/name). */
  readonly groupFilter = signal<string>('');

  /** Participant status filter ('' for active and pending, 'ACTIVE', 'PENDING', 'INACTIVE'). */
  readonly statusFilter = signal<string>('');

  /** Active sort criterion (Default, Newest connection, Oldest connection). */
  readonly sortBy = signal<SortOption>('DEFAULT');

  /** Active column sort key for the participants table. */
  readonly sortKey = signal<ParticipantSortKey | null>(null);

  /** Active column sort direction ('asc' | 'desc'). */
  readonly sortDir = signal<ParticipantSortDir>('asc');

  /** Options for sorting by last connection; labels are i18n keys. */
  readonly sortOptions: GenericSelectOption[] = (
    ['DEFAULT', 'NEWEST_CONNECTION', 'OLDEST_CONNECTION'] as const
  ).map(value => ({ value, label: `courses.participants.sort.${value}` }));

  /** Options for changing a participant's role. */
  readonly roleSelectOptions: GenericSelectOption[] = [
    { value: 'STUDENT', label: 'Estudiante' },
    { value: 'PROFESSOR', label: 'Profesor Titular/Adjunto' },
    { value: 'PROFESSOR_READ_ONLY', label: 'Profesor Observador (Solo Lectura)' },
    { value: 'GESTOR', label: 'Gestor' },
  ];

  /** Options of the sort select, translated. */
  readonly sortSelectOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.sortOptions.map(option => ({ ...option, label: this.i18n.t(option.label) }));
  });

  /** Options of the role filter; `''` lists every role. */
  readonly roleFilterOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('courses.participants.allRoles') },
      { value: 'STUDENT', label: this.i18n.t('courses.participants.students') },
      { value: 'PROFESSOR', label: this.i18n.t('courses.participants.professors') },
      { value: 'PROFESSOR_READ_ONLY', label: this.i18n.t('courses.participants.observers') },
      { value: 'GESTOR', label: this.i18n.t('courses.participants.managers') },
    ];
  });

  /** Options of the status filter; `''` lists the active and pending participants. */
  readonly statusFilterOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('courses.participants.activeAndPendingFilter') },
      { value: 'ACTIVE', label: this.i18n.t('courses.participants.activeFilter') },
      { value: 'PENDING', label: this.i18n.t('courses.participants.pendingFilter') },
      { value: 'INACTIVE', label: this.i18n.t('courses.participants.inactiveFilter') },
    ];
  });

  /** Active zero-based page index. */
  readonly page = signal<number>(0);

  /** Items per page. */
  readonly pageSize = signal<number>(10);

  /** Active participant being confirmed for status change (deactivate). */
  readonly statusModalParticipant = signal<CohortParticipant | null>(null);

  /** Reason justification for withdrawal (mandatory). */
  readonly statusWithdrawReason = signal<string>('');

  /** Whether the user touched or attempted to submit the withdrawal reason. */
  readonly statusReasonTouched = signal<boolean>(false);

  /** Specific error text for status modal. */
  readonly statusModalError = signal<string>('');

  /** In-flight indicator for status change mutation. */
  readonly isSubmittingStatus = signal<boolean>(false);

  /** Active participant being confirmed for reactivation. */
  readonly reactivateModalParticipant = signal<CohortParticipant | null>(null);

  /** In-flight indicator for reactivation mutation. */
  readonly isSubmittingReactivation = signal<boolean>(false);

  /** Action error banner text. */
  readonly actionError = signal<string>('');

  /** Whether the user has write/edit permissions. */
  readonly canWrite = this.contextFacade.canWrite;

  /** Whether the current user is a student (hides the invitation code panel). */
  readonly isStudent = this.contextFacade.isStudent;

  /** Help of the participants (roles and statuses) and of the invitation code. */
  protected readonly help = COURSES_HELP_TOPICS;

  /** Current invitation code of the cohort. */
  readonly invitationCode = computed<string>(
    () => this.contextFacade.cohort()?.invitationCode ?? '',
  );

  /** In-flight indicator while the invitation code is being regenerated. */
  readonly isRegeneratingCode = this.contextFacade.isRegeneratingCode;

  /** Error text when regenerating the invitation code fails. */
  readonly regenerateCodeError = this.contextFacade.regenerateCodeError;

  /** In-flight indicator while a custom invitation code is being saved. */
  readonly isSavingCode = this.contextFacade.isSavingCode;

  /** Error text when saving a custom invitation code fails. */
  readonly saveCodeError = this.contextFacade.saveCodeError;

  /** Whether the custom invitation code modal is open. */
  readonly isCodeModalOpen = signal<boolean>(false);

  /** Active segmented view tab ('participants' | 'requests'). */
  readonly activeViewTab = signal<ParticipantsViewTab>('participants');

  /** Whether the dialog that picks the columns of the CSV is open. */
  readonly isExportModalOpen = signal<boolean>(false);

  /** Whether the CSV import modal is open. */
  readonly isImportModalOpen = signal<boolean>(false);

  constructor() {
    const tab = this.route.snapshot?.queryParamMap?.get('tab');
    if (tab === 'invitations') {
      this.activeViewTab.set('invitations');
    }
  }

  /** Local overrides to ensure immediate UI reactivity upon role, group, or status updates. */
  readonly localRoleOverrides = signal<Map<string, CohortParticipantRole>>(new Map());
  readonly localGroupOverrides = signal<Map<string, CohortGroup[]>>(new Map());
  readonly localStatusOverrides = signal<Map<string, string>>(new Map());

  /**
   * Declarative query resource using Angular 22 httpResource for cohort groups.
   * Loads groups directly from GET /course/course-cohorts/{cohortId}/groups.
   */
  readonly cohortGroupsResource = this.cohortGroupsService.listGroups(() =>
    this.effectiveCohortId(),
  );

  /**
   * Available groups in the cohort, loaded from the cohort groups endpoint.
   */
  readonly availableGroups = computed<CohortGroup[]>(() => {
    return this.cohortGroupsResource.value() ?? [];
  });

  /** Options of the group filter: every group, the unassigned students, or all of them. */
  readonly groupFilterOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('courses.participants.allGroups') },
      { value: 'UNASSIGNED', label: this.i18n.t('courses.participants.unassigned') },
      ...this.availableGroups().map(group => ({ value: group.name, label: group.name })),
    ];
  });

  /** Selected participant IDs for bulk actions. */
  readonly selectedParticipantIds = signal<string[]>([]);

  /** Whether the bulk group change modal is open. */
  readonly bulkGroupModalOpen = signal(false);

  /** Selected target group id in the bulk group modal ('' means remove from groups). */
  readonly selectedTargetGroupId = signal<string>('');

  /** Whether a bulk operation is currently in progress. */
  readonly isMutatingBulk = signal(false);

  /** Error message displayed inside the bulk modal. */
  readonly bulkGroupError = signal('');

  /** Options for selecting a group in the bulk assignment modal. */
  readonly bulkGroupSelectOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('courses.participants.bulkGroupModal.noGroupOption') },
      ...this.availableGroups().map(group => ({ value: group.id, label: group.name })),
    ];
  });

  /**
   * Declarative query resource using Angular 22 httpResource for cohort participants.
   * Loads participants directly from GET /course/course-cohorts/{cohortId}/participants.
   */
  readonly participantsResource = this.participantsService.getCohortParticipantsResource(() => {
    this.contextFacade.participantsRefreshTrigger();
    return this.effectiveCohortId();
  });

  /**
   * Participants list from the official participants endpoint, with optimistic local overrides applied.
   */
  readonly combinedParticipants = computed<CohortParticipant[]>(() => {
    const raw = safeResourceContent(this.participantsResource);
    const roleOverrides = this.localRoleOverrides();
    const groupOverrides = this.localGroupOverrides();
    const statusOverrides = this.localStatusOverrides();

    // Deduplicate by unique user identity (userId || email || id) to prevent duplicate rows
    const dedupMap = new Map<string, CohortParticipant>();
    for (const p of raw) {
      const key = (p.userId || p.email || p.id || '').trim().toLowerCase();
      if (!key) {
        dedupMap.set(p.id, p);
        continue;
      }
      const existing = dedupMap.get(key);
      if (!existing) {
        dedupMap.set(key, p);
      } else {
        const existingInactive = isParticipantInactive(existing.status);
        const pInactive = isParticipantInactive(p.status);
        if (pInactive && !existingInactive) {
          dedupMap.set(key, p);
        } else if (!pInactive && existingInactive) {
          // Keep existing inactive record
        } else {
          dedupMap.set(key, {
            ...existing,
            ...p,
            groups: p.groups?.length ? p.groups : existing.groups,
          });
        }
      }
    }
    const dedupedList = Array.from(dedupMap.values());

    return dedupedList.map(p => {
      const overrideRole =
        roleOverrides.get(p.id) ?? (p.userId ? roleOverrides.get(p.userId) : undefined);
      const effectiveRole = overrideRole ?? p.role;
      const overrideGroups =
        groupOverrides.get(p.id) ?? (p.userId ? groupOverrides.get(p.userId) : undefined);
      const overrideStatus =
        statusOverrides.get(p.id) ?? (p.userId ? statusOverrides.get(p.userId) : undefined);

      let groups = p.groups;
      if (overrideGroups !== undefined) {
        groups = overrideGroups;
      } else if (!groups && p.groupName) {
        groups = [
          {
            id: p.groupId ?? p.groupName,
            name: p.groupName,
            courseCohortId: '',
          },
        ];
      }

      // Only students can have groups
      if (effectiveRole !== 'STUDENT') {
        groups = [];
      }

      return {
        ...p,
        role: effectiveRole,
        groups: groups ?? [],
        groupName: groups && groups.length > 0 ? groups[0].name : null,
        groupId: groups && groups.length > 0 ? groups[0].id : null,
        status: overrideStatus ?? p.status,
      };
    });
  });

  /** Whether any filter (role, group, status, or search) is active. */
  readonly hasActiveFilters = computed<boolean>(() => {
    return (
      this.searchTerm().trim().length > 0 ||
      this.roleFilter().trim().length > 0 ||
      this.groupFilter().trim().length > 0 ||
      this.statusFilter().trim().length > 0
    );
  });

  /** Number of active filters applied in the filter menu. */
  readonly activeFiltersCount = computed<number>(() => {
    let count = 0;
    if (this.roleFilter().trim().length > 0) {
      count++;
    }
    if (this.groupFilter().trim().length > 0) {
      count++;
    }
    if (this.statusFilter().trim().length > 0) {
      count++;
    }
    return count;
  });

  /**
   * Filtered and sorted participants applying live search, role, group,
   * status, and sort options.
   */
  readonly filteredParticipants = computed<CohortParticipant[]>(() => {
    const list = this.combinedParticipants();
    const search = this.searchTerm().trim().toLowerCase();
    const role = this.roleFilter().trim();
    const group = this.groupFilter().trim();
    const status = this.statusFilter().trim();
    const sort = this.sortBy();

    const filtered = list.filter(participant => {
      // 1. Search term (fullName, firstName, lastName, email, studentNumber)
      if (search) {
        const name = (
          participant.fullName ?? `${participant.firstName ?? ''} ${participant.lastName ?? ''}`
        ).toLowerCase();
        const email = (participant.email ?? '').toLowerCase();
        const studentNum = (participant.studentNumber ?? '').toLowerCase();
        if (!name.includes(search) && !email.includes(search) && !studentNum.includes(search)) {
          return false;
        }
      }

      // 2. Role filter
      if (role && participant.role !== role) {
        return false;
      }

      // 3. Group filter
      if (group && group !== 'ALL') {
        const hasAnyGroup =
          Boolean(participant.groups && participant.groups.length > 0) ||
          Boolean(participant.groupId) ||
          Boolean(participant.groupName);
        if (group === 'UNASSIGNED') {
          if (hasAnyGroup) {
            return false;
          }
        } else {
          const matchesInGroups = participant.groups?.some(
            g => g.id === group || g.name.toLowerCase() === group.toLowerCase(),
          );
          const matchesName = participant.groupName?.toLowerCase() === group.toLowerCase();
          const matchesId = participant.groupId === group;
          if (!matchesInGroups && !matchesName && !matchesId) {
            return false;
          }
        }
      }

      // 4. Status filter: without one, the inactive participants stay out of the list
      if (!matchesParticipantStatusFilter(participant.status, status)) {
        return false;
      }

      return true;
    });

    // 4. Sort by selected column if requested
    if (this.sortKey()) {
      const key = this.sortKey()!;
      const factor = this.sortDir() === 'asc' ? 1 : -1;

      return [...filtered].sort((a, b) => {
        switch (key) {
          case 'name': {
            const nameA = getParticipantDisplayName(a);
            const nameB = getParticipantDisplayName(b);
            return factor * nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
          }
          case 'email': {
            const emailA = a.email ?? '';
            const emailB = b.email ?? '';
            return factor * emailA.localeCompare(emailB, 'es', { sensitivity: 'base' });
          }
          case 'role': {
            const roleRank: Record<string, number> = {
              GESTOR: 0,
              PROFESSOR: 1,
              PROFESSOR_READ_ONLY: 2,
              STUDENT: 3,
            };
            const rankA = roleRank[a.role] ?? 99;
            const rankB = roleRank[b.role] ?? 99;
            if (rankA !== rankB) return factor * (rankA - rankB);
            return factor * (a.role ?? '').localeCompare(b.role ?? '');
          }
          case 'group': {
            const ga = a.groups?.[0]?.name ?? a.groupName ?? '';
            const gb = b.groups?.[0]?.name ?? b.groupName ?? '';
            if (!ga && !gb) return 0;
            if (!ga) return 1;
            if (!gb) return -1;
            return factor * ga.localeCompare(gb, 'es', { sensitivity: 'base' });
          }
          case 'status': {
            const inactA = isParticipantInactive(a.status) ? 1 : 0;
            const inactB = isParticipantInactive(b.status) ? 1 : 0;
            if (inactA !== inactB) return factor * (inactA - inactB);
            return factor * (a.status ?? '').localeCompare(b.status ?? '');
          }
          case 'lastConnection': {
            const dateA = getParticipantLastConnection(a);
            const dateB = getParticipantLastConnection(b);
            const timeA = dateA ? new Date(dateA).getTime() : NaN;
            const timeB = dateB ? new Date(dateB).getTime() : NaN;
            if (Number.isNaN(timeA) || Number.isNaN(timeB)) {
              return Number.isNaN(timeA) === Number.isNaN(timeB) ? 0 : Number.isNaN(timeA) ? 1 : -1;
            }
            return factor * (timeA - timeB);
          }
          default:
            return 0;
        }
      });
    }

    // 5. Fallback sort by last connection datetime if requested via toolbar dropdown
    if (sort === 'NEWEST_CONNECTION') {
      return [...filtered].sort((a, b) => {
        const dateA = getParticipantLastConnection(a);
        const dateB = getParticipantLastConnection(b);
        const timeA = dateA ? new Date(dateA).getTime() : -1;
        const timeB = dateB ? new Date(dateB).getTime() : -1;
        return timeB - timeA;
      });
    }

    if (sort === 'OLDEST_CONNECTION') {
      return [...filtered].sort((a, b) => {
        const dateA = getParticipantLastConnection(a);
        const dateB = getParticipantLastConnection(b);
        const timeA = dateA ? new Date(dateA).getTime() : Number.MAX_SAFE_INTEGER;
        const timeB = dateB ? new Date(dateB).getTime() : Number.MAX_SAFE_INTEGER;
        return timeA - timeB;
      });
    }

    return filtered;
  });

  /** Total matching items across all active filters. */
  readonly totalElements = computed<number>(() => this.filteredParticipants().length);

  /** Total page count. */
  readonly totalPages = computed<number>(() =>
    Math.max(1, Math.ceil(this.totalElements() / this.pageSize())),
  );

  /** Active slice of participants displayed in the table. */
  readonly paginatedParticipants = computed<CohortParticipant[]>(() => {
    const list = this.filteredParticipants();
    const start = this.page() * this.pageSize();
    return list.slice(start, start + this.pageSize());
  });

  /** Loading state indicator. */
  readonly isLoading = computed<boolean>(() => this.participantsResource.isLoading());

  /** Error state flag (only if query failed and no participants are present). */
  /** Error state flag when reloading failed while previously cached participants exist. */
  readonly hasReloadError = computed<boolean>(() => {
    const status = this.participantsResource.status?.();
    const error = this.participantsResource.error?.();
    return (status === 'error' || !!error) && this.combinedParticipants().length > 0;
  });

  /** Retries reloading the participants resource. */
  reloadParticipants(): void {
    this.participantsResource.reload();
  }

  readonly hasError = computed<boolean>(() => {
    const status = this.participantsResource.status?.();
    const error = this.participantsResource.error?.();
    return (status === 'error' || !!error) && this.combinedParticipants().length === 0;
  });

  /** Differentiated user-facing error title. */
  readonly errorTitle = computed<string>(() => {
    this.i18n.lang();
    const err = this.participantsResource.error();
    if (err && typeof err === 'object') {
      const status = (err as { status?: number }).status;
      if (status === 401 || status === 403) {
        return this.i18n.t('courses.participants.errors.unauthorizedTitle');
      }
      if (status === 404) {
        return this.i18n.t('courses.participants.errors.notFoundTitle');
      }
    }
    return this.i18n.t('courses.participants.errors.loadTitle');
  });

  /** Differentiated user-facing error message. */
  readonly errorMessage = computed<string>(() => {
    this.i18n.lang();
    const err = this.participantsResource.error();
    if (err && typeof err === 'object') {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        return this.i18n.t('courses.participants.errors.sessionExpired');
      }
      if (status === 403) {
        return this.i18n.t('courses.participants.errors.forbidden');
      }
      if (status === 404) {
        return this.i18n.t('courses.participants.errors.notFound');
      }
    }
    return userErrorMessage(err, this.i18n, this.i18n.t('courses.participants.errors.generic'));
  });

  onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.page.set(0);
  }

  selectSort(option: string): void {
    if (option === 'NEWEST_CONNECTION' || option === 'OLDEST_CONNECTION') {
      this.sortBy.set(option);
      this.sortKey.set('lastConnection');
      this.sortDir.set(option === 'NEWEST_CONNECTION' ? 'desc' : 'asc');
    } else {
      this.sortBy.set('DEFAULT');
      this.sortKey.set(null);
      this.sortDir.set('asc');
    }
    this.page.set(0);
  }

  onSortChange(event: { key: ParticipantSortKey; dir: ParticipantSortDir }): void {
    this.sortKey.set(event.key);
    this.sortDir.set(event.dir);
    if (event.key === 'lastConnection') {
      this.sortBy.set(event.dir === 'desc' ? 'NEWEST_CONNECTION' : 'OLDEST_CONNECTION');
    } else {
      this.sortBy.set('DEFAULT');
    }
    this.page.set(0);
  }

  selectRole(role: string): void {
    this.roleFilter.set(role);
    this.page.set(0);
  }

  selectGroup(group: string): void {
    this.groupFilter.set(group);
    this.page.set(0);
  }

  selectStatus(status: string): void {
    this.statusFilter.set(status);
    this.page.set(0);
  }

  clearAllFilters(): void {
    this.roleFilter.set('');
    this.groupFilter.set('');
    this.statusFilter.set('');
    this.sortBy.set('DEFAULT');
    this.sortKey.set(null);
    this.sortDir.set('asc');
    this.page.set(0);
  }

  /** Opens the progress of a student; the route is addressed by the user id, not the membership. */
  openProgress(participant: CohortParticipant): void {
    const cohortId = this.effectiveCohortId();
    if (!cohortId || !participant.userId) {
      return;
    }
    const link = studentProgressLink(cohortId, participant.userId);
    void this.router.navigate([...link.commands], { queryParams: link.queryParams });
  }

  /** Students are withdrawn through their enrollment; everyone else is teaching staff. */
  isStudentParticipant(participant: CohortParticipant): boolean {
    return participant.role === 'STUDENT';
  }

  openStatusModal(participant: CohortParticipant): void {
    this.statusModalParticipant.set(participant);
    this.statusWithdrawReason.set('');
    this.statusReasonTouched.set(false);
    this.statusModalError.set('');
    this.actionError.set('');
  }

  closeStatusModal(): void {
    if (this.isSubmittingStatus()) {
      return;
    }
    this.statusModalParticipant.set(null);
    this.statusWithdrawReason.set('');
    this.statusReasonTouched.set(false);
    this.statusModalError.set('');
  }

  onWithdrawReasonChange(value: string): void {
    this.statusWithdrawReason.set(value);
  }

  confirmStatusChange(): void {
    const participant = this.statusModalParticipant();
    const cohortId = this.effectiveCohortId();

    if (!participant || !cohortId) {
      return;
    }

    this.statusReasonTouched.set(true);
    const reason = this.statusWithdrawReason().trim();
    if (!reason) {
      this.statusModalError.set(this.i18n.t('courses.participants.reasonRequired'));
      return;
    }

    const targetKey = participant.id;
    const userKey = participant.userId;

    this.isSubmittingStatus.set(true);
    this.statusModalError.set('');
    this.actionError.set('');

    // Apply optimistic override to INACTIVE
    this.localStatusOverrides.update(map => {
      const next = new Map(map);
      next.set(targetKey, 'INACTIVE');
      if (userKey) {
        next.set(userKey, 'INACTIVE');
      }
      return next;
    });

    // A student leaves through the enrollment; the teaching staff through its assignment.
    const withdraw$: Observable<unknown> = this.isStudentParticipant(participant)
      ? this.coursesService.withdrawEnrollment(participant.id, reason)
      : this.participantsService.updateProfessorStatus(cohortId, participant.id, {
          active: false,
          reason,
        });

    withdraw$.subscribe({
      next: () => {
        this.isSubmittingStatus.set(false);
        this.closeStatusModal();
        // Clear optimistic override so the real status from the backend takes effect upon reload
        this.localStatusOverrides.update(map => {
          const next = new Map(map);
          next.delete(targetKey);
          if (userKey) {
            next.delete(userKey);
          }
          return next;
        });
        this.participantsResource.reload();
        this.contextFacade?.notifyParticipantsChanged();
        this.toast.show(this.i18n.t('courses.participants.toasts.withdrawn'), { tone: 'green' });
      },
      error: (err: unknown) => {
        this.isSubmittingStatus.set(false);
        // Revert optimistic override
        this.localStatusOverrides.update(map => {
          const next = new Map(map);
          next.delete(targetKey);
          if (userKey) {
            next.delete(userKey);
          }
          return next;
        });
        const message = userErrorMessage(
          err,
          this.i18n,
          this.i18n.t('courses.participants.errors.withdraw'),
        );
        this.statusModalError.set(message);
        this.actionError.set(message);
        this.toast.show(message, { tone: 'danger' });
      },
    });
  }

  openReactivateModal(participant: CohortParticipant): void {
    this.reactivateModalParticipant.set(participant);
    this.actionError.set('');
  }

  closeReactivateModal(): void {
    if (this.isSubmittingReactivation()) {
      return;
    }
    this.reactivateModalParticipant.set(null);
  }

  confirmReactivation(): void {
    const participant = this.reactivateModalParticipant();
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId) {
      return;
    }

    const targetKey = participant.id;
    const userKey = participant.userId;

    this.isSubmittingReactivation.set(true);
    this.actionError.set('');

    // Apply optimistic override to ACTIVE
    this.localStatusOverrides.update(map => {
      const next = new Map(map);
      next.set(targetKey, 'ACTIVE');
      if (userKey) {
        next.set(userKey, 'ACTIVE');
      }
      return next;
    });

    const reactivate$: Observable<unknown> = this.isStudentParticipant(participant)
      ? this.coursesService.reactivateEnrollment(participant.id)
      : this.participantsService.updateProfessorStatus(cohortId, participant.id, { active: true });

    reactivate$.subscribe({
      next: () => {
        this.isSubmittingReactivation.set(false);
        this.closeReactivateModal();
        this.localStatusOverrides.update(map => {
          const next = new Map(map);
          next.delete(targetKey);
          if (userKey) {
            next.delete(userKey);
          }
          return next;
        });
        this.participantsResource.reload();
        this.contextFacade?.notifyParticipantsChanged();
        this.toast.show(this.i18n.t('courses.participants.toasts.reactivated'), { tone: 'green' });
      },
      error: (err: unknown) => {
        this.isSubmittingReactivation.set(false);
        this.localStatusOverrides.update(map => {
          const next = new Map(map);
          next.delete(targetKey);
          if (userKey) {
            next.delete(userKey);
          }
          return next;
        });
        const message = userErrorMessage(
          err,
          this.i18n,
          this.i18n.t('courses.participants.errors.reactivate'),
        );
        this.actionError.set(message);
        this.toast.show(message, { tone: 'danger' });
      },
    });
  }

  onPageChange(newPage: number): void {
    this.page.set(newPage);
  }

  onDirectRoleChange(event: {
    participant: CohortParticipant;
    newRole: CohortParticipantRole;
  }): void {
    const { participant, newRole } = event;
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId) {
      return;
    }

    const isBulk =
      this.selectedParticipantIds().includes(participant.id) &&
      this.selectedParticipantIds().length > 1;
    const all = this.combinedParticipants();
    const targets: CohortParticipant[] = isBulk
      ? all.filter(
          p => this.selectedParticipantIds().includes(p.id) && !isParticipantInactive(p.status),
        )
      : [participant];

    this.actionError.set('');

    this.localRoleOverrides.update(map => {
      const next = new Map(map);
      for (const t of targets) {
        next.set(t.id, newRole);
        if (t.userId) {
          next.set(t.userId, newRole);
        }
      }
      return next;
    });

    if (newRole !== 'STUDENT') {
      this.localGroupOverrides.update(map => {
        const next = new Map(map);
        for (const t of targets) {
          next.delete(t.id);
          if (t.userId) {
            next.delete(t.userId);
          }
        }
        return next;
      });
    }

    const requests: Observable<BulkMutationResult>[] = targets.map(t =>
      this.participantsService.changeParticipantRole(cohortId, t.id, { newRole }).pipe(
        map((): BulkMutationResult => ({ id: t.id, userKey: t.userId, success: true })),
        catchError((err: unknown) =>
          of<BulkMutationResult>({ id: t.id, userKey: t.userId, success: false, error: err }),
        ),
      ),
    );

    forkJoin(requests).subscribe({
      next: (results: BulkMutationResult[]) => {
        const failed = results.filter(r => !r.success);
        if (failed.length > 0) {
          this.localRoleOverrides.update(map => {
            const next = new Map(map);
            for (const f of failed) {
              next.delete(f.id);
              if (f.userKey) {
                next.delete(f.userKey);
              }
            }
            return next;
          });
        }
        this.participantsResource.reload();
        if (failed.length === 0) {
          this.toast.show(this.i18n.t('courses.participants.toasts.roleUpdated'), {
            tone: 'green',
          });
        } else {
          this.toast.show(this.i18n.t('courses.participants.errors.role'), { tone: 'red' });
        }
      },
    });
  }

  onToggleParticipantGroup(event: {
    participant: CohortParticipant;
    group: CohortGroup;
    selected: boolean;
  }): void {
    const { participant, group, selected } = event;
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId || participant.role !== 'STUDENT') {
      return;
    }

    const isBulk =
      this.selectedParticipantIds().includes(participant.id) &&
      this.selectedParticipantIds().length > 1;
    const all = this.combinedParticipants();
    const targets: CohortParticipant[] = isBulk
      ? all.filter(
          p =>
            this.selectedParticipantIds().includes(p.id) &&
            p.role === 'STUDENT' &&
            !isParticipantInactive(p.status),
        )
      : [participant];

    this.actionError.set('');

    const previousGroupsMap = new Map<string, CohortGroup[]>();
    for (const t of targets) {
      previousGroupsMap.set(t.id, t.groups ?? []);
    }

    this.localGroupOverrides.update(map => {
      const next = new Map(map);
      for (const t of targets) {
        const currentGroups = t.groups ?? [];
        const nextGroups = selected
          ? [...currentGroups.filter(g => g.id !== group.id), group]
          : currentGroups.filter(g => g.id !== group.id);
        next.set(t.id, nextGroups);
        if (t.userId) {
          next.set(t.userId, nextGroups);
        }
      }
      return next;
    });

    const requests: Observable<BulkMutationResult>[] = targets.map(t =>
      (selected
        ? this.cohortGroupsService.addStudentToGroup(cohortId, t.id, group.id)
        : this.cohortGroupsService.removeStudentFromGroup(cohortId, t.id, group.id)
      ).pipe(
        map((): BulkMutationResult => ({ id: t.id, userKey: t.userId, success: true })),
        catchError((err: unknown) =>
          of<BulkMutationResult>({ id: t.id, userKey: t.userId, success: false, error: err }),
        ),
      ),
    );

    forkJoin(requests).subscribe({
      next: (results: BulkMutationResult[]) => {
        const failed = results.filter(r => !r.success);
        if (failed.length > 0) {
          this.localGroupOverrides.update(map => {
            const next = new Map(map);
            for (const f of failed) {
              const prev = previousGroupsMap.get(f.id) ?? [];
              next.set(f.id, prev);
              if (f.userKey) {
                next.set(f.userKey, prev);
              }
            }
            return next;
          });
        }
        this.participantsResource.reload();
        if (failed.length === 0) {
          const actionLabel = selected ? `Agregado a ${group.name}` : `Removido de ${group.name}`;
          this.toast.show(actionLabel, { tone: 'green' });
        } else {
          const message = this.i18n.t('courses.participants.errors.group');
          this.actionError.set(message);
          this.toast.show(message, { tone: 'danger' });
        }
      },
    });
  }

  dismissActionError(): void {
    this.actionError.set('');
  }

  getDisplayName(participant: CohortParticipant): string {
    if (participant.fullName?.trim()) {
      return participant.fullName.trim();
    }
    const parts = [participant.firstName, participant.lastName].filter(Boolean);
    return parts.length > 0 ? parts.join(' ').trim() : participant.email;
  }

  getParticipantSubtitle(participant: CohortParticipant): string {
    return participant.email;
  }

  selectViewTab(tab: ParticipantsViewTab): void {
    this.activeViewTab.set(tab);
  }

  /** The two views of the tab, switched by the tabs under the header. */
  readonly viewTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      {
        id: 'participants',
        label: this.i18n.t('courses.participants.participantsTab'),
        count: this.totalElements(),
      },
      { id: 'invitations', label: this.i18n.t('courses.participants.invitationsTab') },
    ];
  });

  onViewTabChange(id: string): void {
    if (id === 'participants' || id === 'invitations') this.selectViewTab(id);
  }

  /** Whether the confirmation to regenerate the invitation code is open. */
  readonly regenerateConfirmOpen = signal(false);
  /** Whether the filters panel is open. */
  readonly filtersOpen = signal(false);

  /** "Administrar" menu of the invitation code: rare actions, regenerating marked as risky. */
  readonly codeMenuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    const busy = this.isRegeneratingCode() || this.isSavingCode();
    return [
      { id: 'customize', label: this.i18n.t('courses.participants.customizeCode'), disabled: busy },
      {
        id: 'regenerate',
        label: this.i18n.t(
          this.isRegeneratingCode()
            ? 'courses.header.regenerating'
            : 'courses.participants.regenerateCode',
        ),
        disabled: busy,
        danger: true,
      },
    ];
  });

  /** Accessible name of the filters button, with how many filters are on. */
  readonly filtersButtonLabel = computed(() => {
    this.i18n.lang();
    const count = this.activeFiltersCount();
    return count > 0
      ? this.i18n.t('courses.participants.filtersButtonActive', { count })
      : this.i18n.t('courses.participants.filtersButton');
  });

  onCodeAction(item: GenericMenuItem): void {
    if (item.id === 'customize') this.openCodeModal();
    if (item.id === 'regenerate') this.regenerateConfirmOpen.set(true);
  }

  confirmRegenerateCode(): void {
    this.regenerateConfirmOpen.set(false);
    this.regenerateInvitationCode();
  }

  regenerateInvitationCode(): void {
    this.contextFacade.regenerateInvitationCode();
  }

  openCodeModal(): void {
    this.contextFacade.clearSaveCodeError();
    this.isCodeModalOpen.set(true);
  }

  closeCodeModal(): void {
    if (this.isSavingCode()) {
      return;
    }
    this.isCodeModalOpen.set(false);
  }

  saveInvitationCode(code: string): void {
    this.contextFacade.setInvitationCode(code, () => this.isCodeModalOpen.set(false));
  }

  /** CSV name built from the cohort name: the file must not expose the cohort id. */
  private exportFileName(): string {
    const cohort = this.contextFacade.cohort();
    const slug = (cohort ? cohortDisplayName(cohort) : '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return slug ? `participantes-${slug}.csv` : 'participantes-curso.csv';
  }

  /** Opens the dialog where the professor picks the columns of the CSV. */
  exportCsv(): void {
    if (!this.effectiveCohortId()) {
      return;
    }
    this.isExportModalOpen.set(true);
  }

  closeExportModal(): void {
    this.isExportModalOpen.set(false);
  }

  /**
   * Downloads what the professor is looking at (current filters and order) with the chosen
   * columns. The roster CSV only had the emails; this file carries the data of the table.
   */
  exportParticipants(columns: readonly ParticipantCsvColumn[]): void {
    const id = this.effectiveCohortId();
    if (!id || columns.length === 0) {
      return;
    }
    const header = Object.fromEntries(
      PARTICIPANT_CSV_COLUMNS.map(column => [
        column,
        this.i18n.t('courses.participants.exportModal.column.' + column),
      ]),
    ) as Record<ParticipantCsvColumn, string>;
    const csv = participantsCsv(
      this.filteredParticipants(),
      columns,
      {
        header,
        role: role => this.i18n.t(getParticipantRoleBadge(role).label),
        status: status => this.i18n.t(getParticipantStatusBadge(status).label),
      },
      this.i18n.locale(),
    );
    this.exportService.saveBlob(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      this.exportFileName(),
    );
    this.isExportModalOpen.set(false);
    this.toast.show(this.i18n.t('courses.participants.toasts.exported'), { tone: 'green' });
  }

  openImportModal(): void {
    // A previous attempt must not colour a fresh one.
    this.upload.reset();
    this.isImportModalOpen.set(true);
  }

  /** Enrolls one student through the manual channel of the upload modal. */
  submitManual(email: string): void {
    this.upload
      .enrollManually(this.effectiveCohortId(), email)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(outcome => {
        if (outcome) this.onUploadCompleted(outcome);
      });
  }

  /** Imports a roster file through the CSV channel of the upload modal. */
  submitCsv(file: File): void {
    this.upload
      .importCsv(this.effectiveCohortId(), file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(outcome => {
        if (outcome) this.onUploadCompleted(outcome);
      });
  }

  /** Closes the import modal, resetting the upload state first. */
  closeImportModal(): void {
    this.upload.reset();
    this.isImportModalOpen.set(false);
  }

  onUploadCompleted(outcome: RosterUploadOutcome): void {
    if (outcome.channel === 'CSV') {
      this.participantsResource.reload();
      this.toast.show(this.i18n.t('courses.participants.toasts.csvProcessed'), { tone: 'green' });
    } else {
      if (outcome.result.addedCount > 0) {
        this.participantsResource.reload();
        this.toast.show(
          this.i18n.t('courses.participants.toasts.added', { email: outcome.email }),
          {
            tone: 'green',
          },
        );
      } else if (outcome.result.duplicateCount > 0) {
        this.toast.show(
          this.i18n.t('courses.participants.toasts.duplicate', { email: outcome.email }),
          { tone: 'gold' },
        );
      }
    }
  }

  onSelectionChange(ids: string[]): void {
    this.selectedParticipantIds.set(ids);
  }

  clearSelection(): void {
    this.selectedParticipantIds.set([]);
  }

  openBulkGroupModal(): void {
    this.bulkGroupError.set('');
    this.selectedTargetGroupId.set('');
    this.bulkGroupModalOpen.set(true);
  }

  closeBulkGroupModal(): void {
    if (this.isMutatingBulk()) return;
    this.bulkGroupModalOpen.set(false);
    this.bulkGroupError.set('');
  }

  applyBulkGroupAssignment(): void {
    const cohortId = this.effectiveCohortId();
    if (!cohortId) return;

    const selectedSet = new Set(this.selectedParticipantIds());
    const eligibleStudents = this.combinedParticipants().filter(
      p => selectedSet.has(p.id) && p.role === 'STUDENT' && !isParticipantInactive(p.status),
    );

    if (eligibleStudents.length === 0) {
      this.closeBulkGroupModal();
      return;
    }

    const targetGroupId = this.selectedTargetGroupId();
    const requests: Observable<boolean>[] = [];

    if (targetGroupId) {
      for (const student of eligibleStudents) {
        const studentGroups = student.groups ?? [];
        if (studentGroups.some(g => g.id === targetGroupId)) {
          continue;
        }
        const req$ =
          studentGroups.length > 0
            ? this.cohortGroupsService.moveStudentToGroup(cohortId, student.id, targetGroupId)
            : this.cohortGroupsService.addStudentToGroup(cohortId, student.id, targetGroupId);
        requests.push(
          req$.pipe(
            map(() => true),
            catchError(() => of(false)),
          ),
        );
      }
    } else {
      for (const student of eligibleStudents) {
        const studentGroups = student.groups ?? [];
        for (const g of studentGroups) {
          requests.push(
            this.cohortGroupsService.removeStudentFromGroup(cohortId, student.id, g.id).pipe(
              map(() => true),
              catchError(() => of(false)),
            ),
          );
        }
      }
    }

    if (requests.length === 0) {
      this.closeBulkGroupModal();
      this.selectedParticipantIds.set([]);
      return;
    }

    this.isMutatingBulk.set(true);
    this.bulkGroupError.set('');

    forkJoin(requests)
      .pipe(finalize(() => this.isMutatingBulk.set(false)))
      .subscribe(results => {
        const successCount = results.filter(Boolean).length;
        const failureCount = results.filter(r => !r).length;

        if (successCount > 0) {
          this.participantsResource.reload();
          this.selectedParticipantIds.set([]);
          this.closeBulkGroupModal();
          const message = targetGroupId
            ? this.i18n.t('courses.participants.bulkGroupSuccess', {
                count: eligibleStudents.length,
              })
            : this.i18n.t('courses.participants.bulkGroupRemovedSuccess', {
                count: eligibleStudents.length,
              });
          this.toast.show(message, { tone: 'green' });
        }

        if (failureCount > 0) {
          this.bulkGroupError.set(this.i18n.t('courses.participants.bulkGroupError'));
          this.toast.show(this.i18n.t('courses.participants.bulkGroupError'), { tone: 'red' });
        }
      });
  }
}
