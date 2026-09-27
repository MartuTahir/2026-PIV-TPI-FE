import { computed, inject, Injectable, signal } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import { PaginatedResponse } from '../../../core/models';
import {
  CohortProfessorRole,
  CohortRole,
  CohortStatus,
  CourseCohortItem,
  toCourseCohortPaginatedResponse,
} from './course-cohort.models';
import { CoursesService } from './courses.service';

/**
 * Facade coordinating course cohort state, pagination, filtering,
 * asynchronous loading states, and professor role-based permissions.
 */
@Injectable({ providedIn: 'root' })
export class CohortFacade {
  private readonly coursesService = inject(CoursesService);
  private readonly authService = inject(AuthService);

  /** Active lifecycle status filter tab. */
  readonly selectedTab = signal<CohortStatus | 'ALL'>('ACTIVE');

  /** Zero-based pagination page index. */
  readonly page = signal<number>(0);

  /** Maximum number of cohort items per page. */
  readonly pageSize = signal<number>(10);

  /**
   * Reactive HTTP resource querying cohorts for the authenticated professor.
   */
  readonly cohortsResource = this.coursesService.getMyCohortsResource(
    () => this.selectedTab(),
    () => this.page(),
    () => this.pageSize(),
  );

  /**
   * Standard PaginatedResponse adapted from the backend Spring Page response.
   */
  readonly paginatedCohorts = computed<PaginatedResponse<CourseCohortItem>>(() => {
    return toCourseCohortPaginatedResponse(this.cohortsResource.value());
  });

  /** List of cohort items for the current page and filter. */
  readonly cohorts = computed<CourseCohortItem[]>(() => {
    return this.paginatedCohorts().data;
  });

  /** Total number of elements across all pages for the current filter. */
  readonly totalElements = computed<number>(() => {
    return this.paginatedCohorts().pagination.totalItems;
  });

  /** Total number of pages available. */
  readonly totalPages = computed<number>(() => {
    return this.paginatedCohorts().pagination.totalPages;
  });

  /** Whether the cohort query is currently loading. */
  readonly isLoading = computed<boolean>(() => {
    return this.cohortsResource.isLoading();
  });

  /** Error state if the cohort request fails. */
  readonly error = computed<unknown>(() => {
    return this.cohortsResource.error();
  });

  /** Whether there are no cohorts returned and the query is not in a loading or error state. */
  readonly isEmpty = computed<boolean>(() => {
    return !this.isLoading() && !this.error() && this.cohorts().length === 0;
  });

  /** Context-aware empty state message matching the active tab. */
  readonly emptyStateDescription = computed<string>(() => {
    switch (this.selectedTab()) {
      case 'ACTIVE':
        return 'No tenés cohortes activas asociadas actualmente.';
      case 'DRAFT':
        return 'No tenés cohortes en estado borrador.';
      case 'ARCHIVED':
        return 'No tenés cohortes archivadas.';
      default:
        return 'No tenés ninguna cohorte asociada a tu cuenta docente.';
    }
  });

  /**
   * Whether the authenticated professor has manager privileges.
   * Evaluated strictly via authenticated user identity/role claims,
   * avoiding fragile dependencies on current-page paginated cohort lists.
   */
  readonly isGestor = computed<boolean>(() => {
    const user = this.authService.currentUser();
    if (!user) {
      return false;
    }
    const role = (user.role as string | undefined)?.toLowerCase();
    return role === 'gestor';
  });

  /**
   * Whether the authenticated professor is allowed to manage the CSV roster
   * import. Business rule: the operation is restricted to a professor with
   * mutation access on at least one associated cohort, or to a manager.
   */
  readonly canManageRoster = computed<boolean>(() => {
    if (this.isGestor()) {
      return true;
    }
    return this.cohorts().some(cohort => this.canMutate(cohort));
  });

  /**
   * Switches the active lifecycle filter tab and resets page index to 0.
   */
  setTab(tab: CohortStatus | 'ALL'): void {
    this.selectedTab.set(tab);
    this.page.set(0);
  }

  /**
   * Navigates to the next page if not on the last page.
   */
  nextPage(): void {
    if (this.page() < this.totalPages() - 1) {
      this.page.update(p => p + 1);
    }
  }

  /**
   * Navigates to the previous page if not on the first page.
   */
  prevPage(): void {
    if (this.page() > 0) {
      this.page.update(p => p - 1);
    }
  }

  /**
   * Sets an explicit page index within bounds.
   */
  goToPage(pageIndex: number): void {
    if (pageIndex >= 0 && (this.totalPages() === 0 || pageIndex < this.totalPages())) {
      this.page.set(pageIndex);
    }
  }

  /**
   * Reloads the underlying reactive HTTP resource.
   */
  reload(): void {
    this.cohortsResource.reload();
  }

  /**
   * Evaluates if a role or cohort item permits mutation actions (managing, editing).
   * Professors and managers are granted mutation permissions; the read-only
   * professor role is strictly query-only.
   */
  canMutate(roleOrCohort: CohortProfessorRole | CourseCohortItem): boolean {
    const role: CohortProfessorRole =
      typeof roleOrCohort === 'string' ? roleOrCohort : roleOrCohort.professorRole;
    return role === CohortRole.Manager || role === CohortRole.Professor;
  }

  /**
   * Evaluates if the authenticated professor is authorized to create a Course Base.
   * Business rule: Course Base creation is strictly restricted to Gestors.
   */
  canCreateCourseBase(): boolean {
    return this.isGestor();
  }
}
