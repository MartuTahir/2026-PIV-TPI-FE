import { HttpResourceRef } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { finalize, of } from 'rxjs';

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
import { CohortParticipantsTableComponent } from '../../ui/cohort-participants-table/cohort-participants-table.component';

/** Sorting options for cohort participants. */
export type SortOption = 'DEFAULT' | 'NEWEST_CONNECTION' | 'OLDEST_CONNECTION';

/** Safely extracts content array from an HttpResourceRef without throwing on error status. */
function safeResourceContent<T>(
  resource: HttpResourceRef<{ content?: T[]; data?: T[] | { content?: T[] } } | T[] | undefined>,
): T[] {
  try {
    if (resource.status?.() === 'error') {
      return [];
    }
    const val = resource.value();
    if (!val) {
      return [];
    }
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
  private readonly toast = inject(ToastService);

  private readonly selfParamMap = toSignal(this.route.paramMap);
  private readonly parentParamMap = toSignal(
    this.route.parent ? this.route.parent.paramMap : of(convertToParamMap({})),
  );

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

  /** Whether the dropdown sort menu popover is currently open. */
  readonly isSortMenuOpen = signal<boolean>(false);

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

  /** Local overrides to ensure immediate UI reactivity upon role or group updates. */
  readonly localRoleOverrides = signal<Map<string, CohortParticipantRole>>(new Map());
  readonly localGroupOverrides = signal<Map<string, string | null>>(new Map());

  /**
   * Declarative query resource using Angular 22 httpResource for cohort participants.
   * Loads participants directly from GET /course/course-cohorts/{cohortId}/participants.
   */
  readonly participantsResource = this.participantsService.getCohortParticipantsResource(() =>
    this.effectiveCohortId(),
  );

  /**
   * Participants list from the official participants endpoint, with optimistic local overrides applied.
   */
  readonly combinedParticipants = computed<CohortParticipant[]>(() => {
    const raw = safeResourceContent(this.participantsResource);
    const roleOverrides = this.localRoleOverrides();
    const groupOverrides = this.localGroupOverrides();

    return raw.map(p => {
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
    });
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
  readonly isLoading = computed<boolean>(() => this.participantsResource.isLoading());

  /** Error state flag (only if query failed and no participants are present). */
  readonly hasError = computed<boolean>(() => {
    const status = this.participantsResource.status?.();
    const error = this.participantsResource.error?.();
    return (status === 'error' || !!error) && this.combinedParticipants().length === 0;
  });

  /** Differentiated user-facing error title. */
  readonly errorTitle = computed<string>(() => {
    const err = this.participantsResource.error();
    if (err && typeof err === 'object') {
      const status = (err as { status?: number }).status;
      if (status === 401 || status === 403) {
        return 'Acceso no autorizado';
      }
      if (status === 404) {
        return 'Cohorte no encontrada';
      }
    }
    return 'No se pudieron cargar los participantes';
  });

  /** Differentiated user-facing error message. */
  readonly errorMessage = computed<string>(() => {
    const err = this.participantsResource.error();
    if (err && typeof err === 'object') {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        return 'Tu sesión expiró o no estás autenticado. Por favor, iniciá sesión nuevamente.';
      }
      if (status === 403) {
        return 'No tenés permisos para ver la nómina de participantes de esta cohorte.';
      }
      if (status === 404) {
        return 'La cohorte solicitada no existe o fue dada de baja.';
      }
      if ('message' in err && typeof (err as { message?: unknown }).message === 'string') {
        return (err as { message: string }).message;
      }
    }
    return 'Ocurrió un error al consultar el servidor. Por favor, verificá tu conexión e intentá nuevamente.';
  });

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchTerm.set(target.value);
    this.page.set(0);
  }

  toggleFilterMenu(): void {
    if (this.isFilterMenuOpen()) {
      this.isFilterMenuOpen.set(false);
    } else {
      this.isSortMenuOpen.set(false);
      this.isFilterMenuOpen.set(true);
    }
  }

  closeFilterMenu(): void {
    this.isFilterMenuOpen.set(false);
  }

  toggleSortMenu(): void {
    if (this.isSortMenuOpen()) {
      this.isSortMenuOpen.set(false);
    } else {
      this.isFilterMenuOpen.set(false);
      this.isSortMenuOpen.set(true);
    }
  }

  closeSortMenu(): void {
    this.isSortMenuOpen.set(false);
  }

  selectSort(option: string): void {
    if (option === 'NEWEST_CONNECTION' || option === 'OLDEST_CONNECTION') {
      this.sortBy.set(option);
    } else {
      this.sortBy.set('DEFAULT');
    }
    this.page.set(0);
    this.closeSortMenu();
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
      this.selectSort(value);
    } else {
      const target = value.target as HTMLSelectElement;
      this.selectSort(target.value);
    }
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

    this.participantsService
      .changeParticipantRole(cohortId, participant.id, { newRole })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.closeRoleModal();
          this.participantsResource.reload();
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
          this.toast.show('Grupo actualizado correctamente', { tone: 'green' });
        },
        error: (err: unknown) => {
          const message = err instanceof Error ? err.message : 'No se pudo actualizar el grupo.';
          this.actionError.set(message);
        },
      });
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

    this.actionError.set('');
    const targetKey = participant.id;
    const userKey = participant.userId;

    this.localRoleOverrides.update(map => {
      const next = new Map(map);
      next.set(targetKey, newRole);
      if (userKey) {
        next.set(userKey, newRole);
      }
      return next;
    });

    this.participantsService
      .changeParticipantRole(cohortId, participant.id, { newRole })
      .subscribe({
        next: () => {
          this.participantsResource.reload();
          this.toast.show('Rol actualizado correctamente', { tone: 'green' });
        },
        error: (err: unknown) => {
          this.localRoleOverrides.update(map => {
            const next = new Map(map);
            next.delete(targetKey);
            if (userKey) {
              next.delete(userKey);
            }
            return next;
          });
          const message = err instanceof Error ? err.message : 'No se pudo actualizar el rol.';
          this.actionError.set(message);
        },
      });
  }

  onDirectGroupChange(event: { participant: CohortParticipant; newGroupId: string | null }): void {
    const { participant, newGroupId } = event;
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId) {
      return;
    }

    this.actionError.set('');
    const targetKey = participant.id;
    const userKey = participant.userId;
    const targetGroup = newGroupId?.trim() ?? '';
    const storedGroup = targetGroup.length > 0 ? targetGroup : null;

    this.localGroupOverrides.update(map => {
      const next = new Map(map);
      next.set(targetKey, storedGroup);
      if (userKey) {
        next.set(userKey, storedGroup);
      }
      return next;
    });

    this.participantsService
      .assignParticipantGroup(cohortId, participant.id, {
        cohortGroupId: targetGroup,
      })
      .subscribe({
        next: () => {
          this.participantsResource.reload();
          this.toast.show('Grupo actualizado correctamente', { tone: 'green' });
        },
        error: (err: unknown) => {
          this.localGroupOverrides.update(map => {
            const next = new Map(map);
            next.delete(targetKey);
            if (userKey) {
              next.delete(userKey);
            }
            return next;
          });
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
