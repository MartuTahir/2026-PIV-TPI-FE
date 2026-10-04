import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';

import {
  GenericButton,
  GenericEmptyState,
  GenericModal,
  GenericSpinner,
  ToastService,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CohortParticipant,
  CohortParticipantRole,
} from '../../data-access/cohort-participant.models';
import { CohortParticipantsService } from '../../data-access/cohort-participants.service';
import { CoursesService } from '../../data-access/courses.service';
import { CohortParticipantsTableComponent } from '../../ui/cohort-participants-table/cohort-participants-table.component';

/** Active date filter criteria mode: specific single date vs range. */
export type DateFilterMode = 'specific' | 'range';

/** Which date field is matched by the date filter. */
export type DateFilterTarget = 'any' | 'lastConnection' | 'enrolled';

/**
 * Smart container page for cohort participants management.
 * Coordinates reactive data queries, live search, role/group/date filtering,
 * pagination, and role/group assignment modal workflows.
 * Unifies students with cohort professors to ensure complete staff visibility.
 */
@Component({
  selector: 'app-cohort-participants-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericModal,
    GenericSpinner,
    CohortParticipantsTableComponent,
  ],
  templateUrl: './cohort-participants-page.component.html',
  styleUrl: './cohort-participants-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParticipantsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly contextFacade = inject(CohortContextFacade);
  private readonly participantsService = inject(CohortParticipantsService);
  private readonly coursesService = inject(CoursesService);
  private readonly toast = inject(ToastService);

  /** Route parameter input if bound by the router. */
  readonly cohortId = input<string>();

  /** Effective cohort ID resolved from input, facade or route param hierarchy. */
  readonly effectiveCohortId = computed<string>(() => {
    const fromInput = this.cohortId();
    if (fromInput) {
      return fromInput;
    }
    const fromFacade = this.contextFacade.cohort()?.id;
    if (fromFacade) {
      return fromFacade;
    }
    return (
      this.route.snapshot.paramMap.get('cohortId') ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      ''
    );
  });

  /** Live search query term (matches name, email, or legajo/studentNumber). */
  readonly searchTerm = signal<string>('');

  /** Participant role filter ('', 'STUDENT', 'PROFESSOR', etc.). */
  readonly roleFilter = signal<string>('');

  /** Participant group filter ('', 'UNASSIGNED', or specific group identifier/name). */
  readonly groupFilter = signal<string>('');

  /** Active date filter mode: 'specific' (single date) or 'range' (start & end). */
  readonly dateFilterMode = signal<DateFilterMode>('specific');

  /** Field targeted by date filter: 'any', 'lastConnection', or 'enrolled'. */
  readonly dateFilterTarget = signal<DateFilterTarget>('any');

  /** Specific date filter value (YYYY-MM-DD). */
  readonly specificDate = signal<string>('');

  /** Date range filter start date (YYYY-MM-DD). */
  readonly startDate = signal<string>('');

  /** Date range filter end date (YYYY-MM-DD). */
  readonly endDate = signal<string>('');

  /** Active zero-based page index. */
  readonly page = signal<number>(0);

  /** Items per page. */
  readonly pageSize = signal<number>(10);

  /** Active participant being edited for role change. */
  readonly editingRoleParticipant = signal<CohortParticipant | null>(null);

  /** Target role selected in role change modal. */
  readonly selectedNewRole = signal<CohortParticipantRole>('STUDENT');

  /** Active participant being edited for group assignment. */
  readonly editingGroupParticipant = signal<CohortParticipant | null>(null);

  /** Target group identifier in group modal. */
  readonly newGroupId = signal<string>('');

  /** Submission in-flight indicator for modals. */
  readonly isSubmitting = signal<boolean>(false);

  /** Action error banner text. */
  readonly actionError = signal<string>('');

  /**
   * Cached map of user profiles from /users to enrich synthesized
   * or incomplete participant profiles with full names and emails.
   */
  readonly userDirectory = signal<
    Map<string, { id: string; name: string; email?: string; role?: string }>
  >(new Map());

  /**
   * Declarative query resource using Angular 22 httpResource for cohort participants.
   * Loads up to 100 participants per cohort so client-side group/date filtering and
   * synthesis remain fast and reactive.
   */
  readonly participantsResource = this.participantsService.getCohortParticipantsResource(
    () => this.effectiveCohortId(),
    () => this.searchTerm(),
    () => this.roleFilter(),
    () => 0,
    () => 100,
  );

  /**
   * Declarative query resource listing professors assigned to the cohort
   * via GET /course/course-cohorts/{cohortId}/professors.
   */
  readonly cohortProfessorsResource = this.coursesService.listCourseCohortProfessors(() =>
    this.effectiveCohortId(),
  );

  constructor() {
    this.loadUserDirectory();
  }

  /**
   * Loads user directory metadata to enrich professors and students.
   */
  loadUserDirectory(): void {
    this.coursesService.getProfessors().subscribe({
      next: users => {
        const map = new Map<string, { id: string; name: string; email?: string; role?: string }>();
        for (const u of users) {
          map.set(u.id, u);
        }
        this.userDirectory.set(map);
      },
      error: () => {
        // Fallback: directory remains empty map without throwing
      },
    });
  }

  /**
   * Combined participants list merging API participants with cohort professors
   * and cohort owner, de-duplicated and enriched with user directory data.
   */
  readonly combinedParticipants = computed<CohortParticipant[]>(() => {
    const apiParticipants = this.participantsResource.value()?.content ?? [];
    const professorsFromRoster = this.cohortProfessorsResource.value()?.content ?? [];
    const cohortDetail = this.contextFacade.cohort();
    const userDir = this.userDirectory();

    const result: CohortParticipant[] = [];
    const seenUserIds = new Set<string>();

    // 1. Process API participants, enriching missing names or emails
    for (const p of apiParticipants) {
      const uid = p.userId ? p.userId : p.id;
      seenUserIds.add(uid);

      const userInfo = userDir.get(uid);
      const enriched: CohortParticipant = {
        ...p,
        fullName: p.fullName ?? userInfo?.name,
        email: p.email.length > 0 ? p.email : (userInfo?.email ?? ''),
      };
      result.push(enriched);
    }

    // 2. Add cohort professors from roster resource not already present
    for (const prof of professorsFromRoster) {
      if (seenUserIds.has(prof.professorId)) {
        continue;
      }
      seenUserIds.add(prof.professorId);
      const userInfo = userDir.get(prof.professorId);
      const role: CohortParticipantRole =
        prof.rol === 'GESTOR'
          ? 'GESTOR'
          : prof.rol === 'PROFESSOR_READ_ONLY'
            ? 'PROFESSOR_READ_ONLY'
            : 'PROFESSOR';

      result.push({
        id: prof.id ? prof.id : `prof-${prof.professorId}`,
        userId: prof.professorId,
        fullName: userInfo?.name ?? 'Profesor de la Cohorte',
        firstName: userInfo?.name ? userInfo.name.split(' ')[0] : undefined,
        lastName: userInfo?.name ? userInfo.name.split(' ').slice(1).join(' ') : undefined,
        email:
          userInfo?.email ??
          (prof.professorId.includes('@') ? prof.professorId : 'profesor@utn.edu.ar'),
        role,
        status: prof.activo === false ? 'INACTIVE' : 'ACTIVE',
        groupId: null,
        groupName: null,
        lastConnectionDatetime: null,
        enrolledDatetime: prof.createdAt ?? cohortDetail?.createdAt ?? null,
        studentNumber: undefined,
      });
    }

    // 3. Add cohort owner/creator professor if present on cohortDetail and not seen
    if (cohortDetail?.professorId && !seenUserIds.has(cohortDetail.professorId)) {
      const profId = cohortDetail.professorId;
      seenUserIds.add(profId);
      const userInfo = userDir.get(profId);
      const role: CohortParticipantRole =
        cohortDetail.professorRole === 'GESTOR'
          ? 'GESTOR'
          : cohortDetail.professorRole === 'PROFESSOR_READ_ONLY'
            ? 'PROFESSOR_READ_ONLY'
            : 'PROFESSOR';

      result.push({
        id: `cohort-prof-${profId}`,
        userId: profId,
        fullName: userInfo?.name ?? 'Profesor Titular',
        firstName: userInfo?.name ? userInfo.name.split(' ')[0] : undefined,
        lastName: userInfo?.name ? userInfo.name.split(' ').slice(1).join(' ') : undefined,
        email: userInfo?.email ?? (profId.includes('@') ? profId : 'profesor@utn.edu.ar'),
        role,
        status: 'ACTIVE',
        groupId: null,
        groupName: null,
        lastConnectionDatetime: null,
        enrolledDatetime: cohortDetail.createdAt ?? null,
        studentNumber: undefined,
      });
    }

    return result;
  });

  /**
   * Dynamically derived list of distinct group names or identifiers
   * currently present across all participants.
   */
  readonly availableGroups = computed<string[]>(() => {
    const groups = new Set<string>();
    for (const p of this.combinedParticipants()) {
      if (p.groupName?.trim()) {
        groups.add(p.groupName.trim());
      } else if (p.groupId?.trim()) {
        groups.add(p.groupId.trim());
      }
    }
    return Array.from(groups).sort();
  });

  /** Whether any date filter criterion is currently set. */
  readonly hasActiveDateFilter = computed<boolean>(() => {
    return (
      this.specificDate().trim().length > 0 ||
      this.startDate().trim().length > 0 ||
      this.endDate().trim().length > 0
    );
  });

  /** Whether any search or filter criterion is active. */
  readonly hasActiveFilters = computed<boolean>(() => {
    return (
      this.searchTerm().trim().length > 0 ||
      this.roleFilter().trim().length > 0 ||
      this.groupFilter().trim().length > 0 ||
      this.hasActiveDateFilter()
    );
  });

  /**
   * Filtered participants applying live search, role, group, and date filters.
   */
  readonly filteredParticipants = computed<CohortParticipant[]>(() => {
    const list = this.combinedParticipants();
    const search = this.searchTerm().trim().toLowerCase();
    const role = this.roleFilter().trim();
    const group = this.groupFilter().trim();
    const dateMode = this.dateFilterMode();
    const dateTarget = this.dateFilterTarget();
    const specDate = this.specificDate().trim();
    const start = this.startDate().trim();
    const end = this.endDate().trim();

    return list.filter(participant => {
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
        if (group === 'UNASSIGNED') {
          if (participant.groupId || participant.groupName) {
            return false;
          }
        } else {
          const matchesName = participant.groupName?.toLowerCase() === group.toLowerCase();
          const matchesId = participant.groupId === group;
          if (!matchesName && !matchesId) {
            return false;
          }
        }
      }

      // 4. Date filter
      if (specDate || start || end) {
        const candidateDates: string[] = [];
        if (dateTarget === 'any' || dateTarget === 'lastConnection') {
          if (participant.lastConnectionDatetime) {
            candidateDates.push(participant.lastConnectionDatetime.slice(0, 10));
          }
        }
        if (dateTarget === 'any' || dateTarget === 'enrolled') {
          if (participant.enrolledDatetime) {
            candidateDates.push(participant.enrolledDatetime.slice(0, 10));
          }
        }

        if (candidateDates.length === 0) {
          return false;
        }

        const matchesAnyCandidate = candidateDates.some(dateStr => {
          if (dateMode === 'specific') {
            return specDate ? dateStr === specDate : true;
          }
          if (start && dateStr < start) {
            return false;
          }
          if (end && dateStr > end) {
            return false;
          }
          return true;
        });

        if (!matchesAnyCandidate) {
          return false;
        }
      }

      return true;
    });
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
  readonly isLoading = computed<boolean>(
    () => this.participantsResource.isLoading() && this.cohortProfessorsResource.isLoading(),
  );

  /** Error state flag (only if both requests error and no participants can be synthesized). */
  readonly hasError = computed<boolean>(
    () =>
      !!this.participantsResource.error() &&
      !!this.cohortProfessorsResource.error() &&
      this.combinedParticipants().length === 0,
  );

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchTerm.set(target.value);
    this.page.set(0);
  }

  onRoleFilterChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.roleFilter.set(target.value);
    this.page.set(0);
  }

  onGroupFilterChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.groupFilter.set(target.value);
    this.page.set(0);
  }

  setDateMode(mode: DateFilterMode): void {
    this.dateFilterMode.set(mode);
    this.page.set(0);
  }

  onDateTargetChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.dateFilterTarget.set(target.value as DateFilterTarget);
    this.page.set(0);
  }

  onSpecificDateInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.specificDate.set(target.value.trim());
    this.page.set(0);
  }

  onStartDateInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.startDate.set(target.value.trim());
    this.page.set(0);
  }

  onEndDateInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.endDate.set(target.value.trim());
    this.page.set(0);
  }

  clearDates(): void {
    this.specificDate.set('');
    this.startDate.set('');
    this.endDate.set('');
    this.page.set(0);
  }

  onPageChange(newPage: number): void {
    this.page.set(newPage);
  }

  refresh(): void {
    this.participantsResource.reload();
    this.cohortProfessorsResource.reload();
    this.loadUserDirectory();
  }

  openRoleModal(participant: CohortParticipant): void {
    this.editingRoleParticipant.set(participant);
    this.selectedNewRole.set(participant.role);
    this.actionError.set('');
  }

  closeRoleModal(): void {
    this.editingRoleParticipant.set(null);
  }

  onNewRoleChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.selectedNewRole.set(target.value as CohortParticipantRole);
  }

  saveRoleChange(): void {
    const participant = this.editingRoleParticipant();
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId) {
      return;
    }

    this.isSubmitting.set(true);
    this.actionError.set('');

    this.participantsService
      .changeParticipantRole(cohortId, participant.id, {
        newRole: this.selectedNewRole(),
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.closeRoleModal();
          this.participantsResource.reload();
          this.cohortProfessorsResource.reload();
          this.toast.show('Rol actualizado correctamente', { tone: 'green' });
        },
        error: (err: unknown) => {
          const message = err instanceof Error ? err.message : 'No se pudo actualizar el rol.';
          this.actionError.set(message);
        },
      });
  }

  openGroupModal(participant: CohortParticipant): void {
    this.editingGroupParticipant.set(participant);
    this.newGroupId.set(participant.groupName ?? participant.groupId ?? '');
    this.actionError.set('');
  }

  closeGroupModal(): void {
    this.editingGroupParticipant.set(null);
  }

  onGroupIdInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.newGroupId.set(target.value.trim());
  }

  saveGroupAssignment(): void {
    const participant = this.editingGroupParticipant();
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId) {
      return;
    }

    this.isSubmitting.set(true);
    this.actionError.set('');

    const trimmedGroup = this.newGroupId().trim();
    const targetGroup = trimmedGroup.length > 0 ? trimmedGroup : null;

    this.participantsService
      .assignParticipantGroup(cohortId, participant.id, {
        cohortGroupId: targetGroup,
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.closeGroupModal();
          this.participantsResource.reload();
          this.cohortProfessorsResource.reload();
          this.toast.show('Grupo actualizado correctamente', { tone: 'green' });
        },
        error: (err: unknown) => {
          const message = err instanceof Error ? err.message : 'No se pudo actualizar el grupo.';
          this.actionError.set(message);
        },
      });
  }

  dismissActionError(): void {
    this.actionError.set('');
  }

  getParticipantSubtitle(participant: CohortParticipant): string {
    return participant.email;
  }
}
