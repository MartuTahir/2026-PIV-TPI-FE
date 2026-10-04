import { HttpResourceRef } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable, finalize } from 'rxjs';

import {
  GenericButton,
  GenericEmptyState,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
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

/** Sorting options for cohort participants. */
export type SortOption = 'DEFAULT' | 'NEWEST_CONNECTION' | 'OLDEST_CONNECTION';

/** Safely extracts content array from an HttpResourceRef without throwing on error status. */
function safeResourceContent<T>(resource: HttpResourceRef<{ content?: T[] } | undefined>): T[] {
  try {
    if (resource.status?.() === 'error') {
      return [];
    }
    if (typeof resource.hasValue === 'function' && !resource.hasValue()) {
      return [];
    }
    return resource.value()?.content ?? [];
  } catch {
    return [];
  }
}

/**
 * Smart container page for cohort participants management.
 * Coordinates reactive data queries, live search, hierarchical role/group filtering,
 * last connection sorting, pagination, and role/group assignment modal workflows.
 * Unifies students with cohort professors to ensure complete staff visibility.
 */
@Component({
  selector: 'app-cohort-participants-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericModal,
    GenericSelect,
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

  /** Active sort criterion (Default, Newest connection, Oldest connection). */
  readonly sortBy = signal<SortOption>('DEFAULT');

  /** Options for sorting by last connection. */
  readonly sortOptions: GenericSelectOption[] = [
    { value: 'DEFAULT', label: 'Por defecto' },
    { value: 'NEWEST_CONNECTION', label: 'Más recientes' },
    { value: 'OLDEST_CONNECTION', label: 'Más antiguos' },
  ];

  /** Options for changing a participant's role. */
  readonly roleSelectOptions: GenericSelectOption[] = [
    { value: 'STUDENT', label: 'Estudiante' },
    { value: 'PROFESSOR', label: 'Profesor Titular/Adjunto' },
    { value: 'PROFESSOR_READ_ONLY', label: 'Profesor Observador (Solo Lectura)' },
    { value: 'GESTOR', label: 'Gestor' },
  ];

  /** Whether the dropdown filter menu popover is currently open. */
  readonly isFilterMenuOpen = signal<boolean>(false);

  /** Currently expanded accordion section within the filter menu ('role' | 'group' | null). */
  readonly expandedSection = signal<'role' | 'group' | null>('role');

  /** Active zero-based page index. */
  readonly page = signal<number>(0);

  /** Items per page. */
  readonly pageSize = signal<number>(10);

  /** Active participant being edited for role change. */
  readonly editingRoleParticipant = signal<CohortParticipant | null>(null);

  /** Target role selected in role change modal. */
  readonly selectedNewRole = signal<CohortParticipantRole>('STUDENT');

  /** Whether role edit modal is open. */
  readonly isRoleModalOpen = signal<boolean>(false);

  /** Active participant being edited for group assignment. */
  readonly editingGroupParticipant = signal<CohortParticipant | null>(null);

  /** Target group identifier in group modal. */
  readonly newGroupId = signal<string>('');

  /** Whether group edit modal is open. */
  readonly isGroupModalOpen = signal<boolean>(false);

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

  /** Local overrides to ensure immediate UI reactivity and resilience against missing backend endpoints. */
  readonly localRoleOverrides = signal<Map<string, CohortParticipantRole>>(new Map());
  readonly localGroupOverrides = signal<Map<string, string | null>>(new Map());

  /**
   * Declarative query resource using Angular 22 httpResource for cohort participants.
   * Loads up to 100 participants per cohort so client-side group/role filtering,
   * sorting and synthesis remain fast and reactive.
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

  /**
   * Declarative query resource fetching official cohort roster students
   * via GET /course/course-cohorts/{cohortId}/students.
   */
  readonly cohortRosterResource = this.coursesService.getCohortRosterResource(
    () => this.effectiveCohortId(),
    () => '',
    () => 0,
    () => 100,
  );

  /**
   * Declarative query resource fetching cohort student enrollments
   * via GET /course/course-cohorts/{cohortId}/enrollments.
   */
  readonly cohortEnrollmentsResource = this.coursesService.getCohortEnrollmentsResource(() =>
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
   * Combined participants list merging API participants with cohort professors,
   * roster students, enrolled students and cohort owner.
   * De-duplicated, enriched with user directory data and local overrides.
   */
  readonly combinedParticipants = computed<CohortParticipant[]>(() => {
    const apiParticipants = safeResourceContent(this.participantsResource);
    const professorsFromRoster = safeResourceContent(this.cohortProfessorsResource);
    const rosterStudents = safeResourceContent(this.cohortRosterResource);
    const enrollments = safeResourceContent(this.cohortEnrollmentsResource);
    const cohortDetail = this.contextFacade.cohort();
    const userDir = this.userDirectory();
    const roleOverrides = this.localRoleOverrides();
    const groupOverrides = this.localGroupOverrides();

    const result: CohortParticipant[] = [];
    const seenUserIds = new Set<string>();

    const applyOverrides = (p: CohortParticipant): CohortParticipant => {
      const overrideRole =
        roleOverrides.get(p.id) ?? (p.userId ? roleOverrides.get(p.userId) : undefined);
      const overrideGroup =
        groupOverrides.get(p.id) ?? (p.userId ? groupOverrides.get(p.userId) : undefined);
      return {
        ...p,
        role: overrideRole ?? p.role,
        groupName: overrideGroup !== undefined ? overrideGroup : p.groupName,
        groupId: overrideGroup !== undefined ? overrideGroup : p.groupId,
      };
    };

    // 1. Process API participants (if participants endpoint is available)
    for (const p of apiParticipants) {
      const uid = p.userId ? p.userId : p.id;
      seenUserIds.add(uid);
      if (p.studentNumber) {
        seenUserIds.add(p.studentNumber);
      }

      const userInfo = userDir.get(uid);
      const enriched: CohortParticipant = {
        ...p,
        fullName: p.fullName ?? userInfo?.name,
        email: p.email.length > 0 ? p.email : (userInfo?.email ?? ''),
      };
      result.push(applyOverrides(enriched));
    }

    // 2. Add roster students (from GET /students)
    for (const st of rosterStudents) {
      const studentKey = st.studentNumber || st.institutionalEmail;
      if (seenUserIds.has(studentKey)) {
        continue;
      }
      seenUserIds.add(studentKey);
      if (st.institutionalEmail) {
        seenUserIds.add(st.institutionalEmail);
      }
      const fullName = [st.firstName, st.lastName].filter(Boolean).join(' ').trim();
      result.push(
        applyOverrides({
          id: `student-${st.studentNumber || st.institutionalEmail}`,
          userId: st.studentNumber || st.institutionalEmail,
          fullName: fullName.length > 0 ? fullName : `Estudiante ${st.studentNumber}`,
          firstName: st.firstName,
          lastName: st.lastName,
          email: st.institutionalEmail,
          role: 'STUDENT',
          status: 'ACTIVE',
          groupId: null,
          groupName: null,
          lastConnectionDatetime: null,
          enrolledDatetime: null,
          studentNumber: st.studentNumber,
        }),
      );
    }

    // 3. Add enrollments (from GET /enrollments)
    for (const en of enrollments) {
      if (
        seenUserIds.has(en.studentId) ||
        (en.studentNumber && seenUserIds.has(en.studentNumber))
      ) {
        continue;
      }
      seenUserIds.add(en.studentId);
      if (en.studentNumber) {
        seenUserIds.add(en.studentNumber);
      }
      const userInfo = userDir.get(en.studentId);
      result.push(
        applyOverrides({
          id: en.id,
          userId: en.studentId,
          fullName:
            userInfo?.name ?? (en.studentNumber ? `Estudiante ${en.studentNumber}` : 'Estudiante'),
          email: userInfo?.email ?? 'alumno@utn.edu.ar',
          role: 'STUDENT',
          status: en.status === 'VALIDATED' ? 'ACTIVE' : en.status,
          groupId: null,
          groupName: null,
          lastConnectionDatetime: null,
          enrolledDatetime: en.createdAt ?? null,
          studentNumber: en.studentNumber,
        }),
      );
    }

    // 4. Add cohort professors from roster resource (GET /professors)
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

      result.push(
        applyOverrides({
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
        }),
      );
    }

    // 5. Add cohort owner/creator professor if present on cohortDetail and not seen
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

      result.push(
        applyOverrides({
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
        }),
      );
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

  /** Whether any filter (role, group, or search) is active. */
  readonly hasActiveFilters = computed<boolean>(() => {
    return (
      this.searchTerm().trim().length > 0 ||
      this.roleFilter().trim().length > 0 ||
      this.groupFilter().trim().length > 0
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
    return count;
  });

  /**
   * Filtered and sorted participants applying live search, role, group,
   * and sort options.
   */
  readonly filteredParticipants = computed<CohortParticipant[]>(() => {
    const list = this.combinedParticipants();
    const search = this.searchTerm().trim().toLowerCase();
    const role = this.roleFilter().trim();
    const group = this.groupFilter().trim();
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

      return true;
    });

    // 4. Sort by last connection datetime if requested
    if (sort === 'NEWEST_CONNECTION') {
      return [...filtered].sort((a, b) => {
        const timeA = a.lastConnectionDatetime ? new Date(a.lastConnectionDatetime).getTime() : -1;
        const timeB = b.lastConnectionDatetime ? new Date(b.lastConnectionDatetime).getTime() : -1;
        return timeB - timeA;
      });
    }

    if (sort === 'OLDEST_CONNECTION') {
      return [...filtered].sort((a, b) => {
        const timeA = a.lastConnectionDatetime
          ? new Date(a.lastConnectionDatetime).getTime()
          : Number.MAX_SAFE_INTEGER;
        const timeB = b.lastConnectionDatetime
          ? new Date(b.lastConnectionDatetime).getTime()
          : Number.MAX_SAFE_INTEGER;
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
  readonly isLoading = computed<boolean>(
    () =>
      (this.cohortProfessorsResource.isLoading() ||
        this.cohortRosterResource.isLoading() ||
        this.cohortEnrollmentsResource.isLoading()) &&
      this.combinedParticipants().length === 0,
  );

  /** Error state flag (only if all queries error and no participants can be synthesized). */
  readonly hasError = computed<boolean>(
    () =>
      this.cohortProfessorsResource.status?.() === 'error' &&
      this.cohortRosterResource.status?.() === 'error' &&
      this.cohortEnrollmentsResource.status?.() === 'error' &&
      this.combinedParticipants().length === 0,
  );

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchTerm.set(target.value);
    this.page.set(0);
  }

  toggleFilterMenu(): void {
    this.isFilterMenuOpen.update(open => !open);
  }

  closeFilterMenu(): void {
    this.isFilterMenuOpen.set(false);
  }

  toggleSection(section: 'role' | 'group'): void {
    this.expandedSection.update(curr => (curr === section ? null : section));
  }

  selectRole(role: string): void {
    this.roleFilter.set(role);
    this.page.set(0);
  }

  selectGroup(group: string): void {
    this.groupFilter.set(group);
    this.page.set(0);
  }

  onSortChange(value: string | Event): void {
    if (typeof value === 'string') {
      this.sortBy.set(value as SortOption);
    } else {
      const target = value.target as HTMLSelectElement;
      this.sortBy.set(target.value as SortOption);
    }
    this.page.set(0);
  }

  clearAllFilters(): void {
    this.roleFilter.set('');
    this.groupFilter.set('');
    this.page.set(0);
  }

  getRoleLabel(role: string): string {
    switch (role) {
      case 'STUDENT':
        return 'Estudiantes';
      case 'PROFESSOR':
        return 'Profesores';
      case 'PROFESSOR_READ_ONLY':
        return 'Observadores';
      case 'GESTOR':
        return 'Gestores';
      default:
        return role;
    }
  }

  getGroupDisplayLabel(group: string): string {
    if (group === 'UNASSIGNED') {
      return 'Sin grupo';
    }
    return group;
  }

  onPageChange(newPage: number): void {
    this.page.set(newPage);
  }

  openRoleModal(participant: CohortParticipant): void {
    this.editingRoleParticipant.set(participant);
    this.selectedNewRole.set(participant.role);
    this.actionError.set('');
    this.isRoleModalOpen.set(true);
  }

  closeRoleModal(): void {
    this.isRoleModalOpen.set(false);
    this.editingRoleParticipant.set(null);
    this.actionError.set('');
  }

  onNewRoleChange(value: string | Event): void {
    if (typeof value === 'string') {
      this.selectedNewRole.set(value as CohortParticipantRole);
    } else {
      const target = value.target as HTMLSelectElement;
      this.selectedNewRole.set(target.value as CohortParticipantRole);
    }
  }

  saveRoleChange(): void {
    const participant = this.editingRoleParticipant();
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId) {
      return;
    }

    const newRole = this.selectedNewRole();
    this.isSubmitting.set(true);
    this.actionError.set('');

    const targetKey = participant.id;
    const userKey = participant.userId;

    // Apply optimistic local update so the UI reflects the change immediately
    this.localRoleOverrides.update(map => {
      const next = new Map(map);
      next.set(targetKey, newRole);
      if (userKey) {
        next.set(userKey, newRole);
      }
      return next;
    });

    const isProfessor =
      participant.role === 'PROFESSOR' ||
      participant.role === 'PROFESSOR_READ_ONLY' ||
      participant.id.startsWith('cohort-prof-') ||
      participant.id.startsWith('prof-');

    const targetId = isProfessor && participant.userId ? participant.userId : participant.id;

    const roleObservable: Observable<unknown> =
      isProfessor &&
      participant.userId &&
      (newRole === 'PROFESSOR' || newRole === 'PROFESSOR_READ_ONLY')
        ? this.coursesService.inviteProfessor(cohortId, {
            professorId: participant.userId,
            rol: newRole,
          })
        : this.participantsService.changeParticipantRole(cohortId, targetId, {
            newRole,
          });

    roleObservable.pipe(finalize(() => this.isSubmitting.set(false))).subscribe({
      next: () => {
        this.closeRoleModal();
        this.participantsResource.reload();
        this.cohortProfessorsResource.reload();
        this.cohortRosterResource.reload();
        this.cohortEnrollmentsResource.reload();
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
    this.isGroupModalOpen.set(true);
  }

  closeGroupModal(): void {
    this.isGroupModalOpen.set(false);
    this.editingGroupParticipant.set(null);
    this.actionError.set('');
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
    const targetKey = participant.id;
    const userKey = participant.userId;

    this.localGroupOverrides.update(map => {
      const next = new Map(map);
      next.set(targetKey, targetGroup);
      if (userKey) {
        next.set(userKey, targetGroup);
      }
      return next;
    });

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
          this.cohortRosterResource.reload();
          this.cohortEnrollmentsResource.reload();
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
