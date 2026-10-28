import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { TokenStoreService } from '../../../core/services/token-store.service';
import {
  CloneCourseCohortRequest,
  CohortProfessorRole,
  CohortRole,
  CohortStatus,
  CourseCohortItem,
  CourseCohortPageResponse,
  CourseCohortResponse,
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
  private readonly tokenStore = inject(TokenStoreService);

  /** Active lifecycle status filter tab. */
  readonly selectedTab = signal<CohortStatus | 'ALL'>('ACTIVE');

  /** Zero-based pagination page index. */
  readonly page = signal<number>(0);

  /** Maximum number of cohort items per page. */
  readonly pageSize = signal<number>(10);

  /**
   * The API is paginated but does not accept search or ordering parameters.
   * Keep the server request page separate from the UI page so the complete
   * result set can be assembled before applying local list controls.
   */
  private readonly queryPage = signal<number>(0);
  private readonly queryPageSize = 100;
  private readonly loadedCohorts = signal<CourseCohortItem[]>([]);
  private readonly collectionComplete = signal<boolean>(false);

  /**
   * Reactive HTTP resource querying cohorts for the authenticated professor.
   */
  readonly cohortsResource = this.coursesService.getMyCohortsResource(
    () => this.selectedTab(),
    () => this.queryPage(),
    () => this.queryPageSize,
  );

  private readonly resetCollectionOnTabChange = effect(() => {
    this.selectedTab();
    untracked(() => {
      this.loadedCohorts.set([]);
      this.collectionComplete.set(false);
      this.queryPage.set(0);
      this.page.set(0);
    });
  });

  private readonly collectCohortPages = effect(() => {
    const response = this.cohortsResource.value();
    const requestedPage = this.queryPage();
    if (!response || this.cohortsResource.isLoading() || response.page !== requestedPage) {
      return;
    }

    untracked(() => {
      const current = requestedPage === 0 ? [] : this.loadedCohorts();
      const next = [...current, ...response.content];
      this.loadedCohorts.set(next);

      if (requestedPage + 1 < response.totalPages) {
        this.queryPage.set(requestedPage + 1);
      } else {
        this.collectionComplete.set(true);
      }
    });
  });

  /** Overrides for invitation codes updated in the active session (e.g. regenerated). */
  private readonly codeOverrides = signal<Record<string, string>>({});

  /** List of cohort items for the complete active filter. */
  readonly cohorts = computed<CourseCohortItem[]>(() => {
    const data: CourseCohortPageResponse | undefined = this.cohortsResource.value();
    const list = this.collectionComplete()
      ? this.loadedCohorts()
      : data?.totalPages === 1
        ? data.content
        : [];
    const overrides = this.codeOverrides();
    if (Object.keys(overrides).length === 0) {
      return list;
    }
    return list.map(item =>
      overrides[item.id] ? { ...item, invitationCode: overrides[item.id] } : item,
    );
  });

  /** Updates an invitation code locally so navigation back to Home is instantly in sync. */
  updateInvitationCode(cohortId: string, newCode: string): void {
    this.codeOverrides.update(prev => ({ ...prev, [cohortId]: newCode }));
  }

  /** Total number of elements across all pages for the current filter. */
  readonly totalElements = computed<number>(() => {
    if (this.collectionComplete()) {
      return this.loadedCohorts().length;
    }
    return this.cohortsResource.value()?.totalElements ?? 0;
  });

  /** Total number of pages available. */
  readonly totalPages = computed<number>(() => {
    return Math.max(1, Math.ceil(this.totalElements() / this.pageSize()));
  });

  /** Whether the cohort query is currently loading. */
  readonly isLoading = computed<boolean>(() => {
    const data = this.cohortsResource.value();
    const collectingAdditionalPages = !this.collectionComplete() && (data?.totalPages ?? 0) > 1;
    return (
      this.cohortsResource.isLoading() ||
      (collectingAdditionalPages && !this.cohortsResource.error())
    );
  });

  /** Error state if the cohort request fails. */
  readonly error = computed<unknown>(() => {
    return this.cohortsResource.error();
  });

  /** Whether there are no cohorts returned and the query is not in a loading or error state. */
  readonly isEmpty = computed<boolean>(() => {
    return !this.isLoading() && !this.error() && this.cohorts().length === 0;
  });

  /** i18n key of the context-aware empty state message matching the active tab. */
  readonly emptyStateDescription = computed<string>(() => {
    switch (this.selectedTab()) {
      case 'ACTIVE':
        return 'courses.list.empty.ACTIVE';
      case 'DRAFT':
        return 'courses.list.empty.DRAFT';
      case 'ARCHIVED':
        return 'courses.list.empty.ARCHIVED';
      default:
        return 'courses.list.empty.ALL';
    }
  });

  /**
   * Whether the authenticated user is an administrator.
   * Admins have read-only access to courses and cannot create or mutate anything.
   */
  readonly isAdmin = computed<boolean>(() => {
    return (
      this.tokenStore.isAdmin() ||
      (this.authService.currentUser()?.role ?? '').toUpperCase() === 'ADMIN'
    );
  });

  /**
   * Whether the authenticated professor has manager privileges.
   * Evaluated via the authenticated user role claim ('gestor') or a cohort-level
   * manager assignment on any of the currently loaded cohorts.
   */
  readonly isGestor = computed<boolean>(() => {
    if (this.isAdmin()) {
      return false;
    }
    const user = this.authService.currentUser();
    if (!user) {
      return false;
    }
    const role = (user.role as string | undefined)?.toLowerCase();
    if (role === 'gestor') {
      return true;
    }
    return this.cohorts().some(cohort => cohort.professorRole === CohortRole.Manager);
  });

  /**
   * Whether the authenticated professor is allowed to manage the CSV roster
   * import. Business rule: the operation is restricted to a professor with
   * mutation access on at least one associated cohort, or to a manager.
   */
  readonly canManageRoster = computed<boolean>(() => {
    if (this.isAdmin()) {
      return false;
    }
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
    this.loadedCohorts.set([]);
    this.collectionComplete.set(false);
    if (this.queryPage() === 0) {
      this.cohortsResource.reload();
    } else {
      this.queryPage.set(0);
    }
  }

  /**
   * Clones an existing Course Cohort and reloads the cohort list.
   */
  cloneCohort(
    originCohortId: string,
    payload: CloneCourseCohortRequest,
  ): Observable<CourseCohortResponse> {
    return this.coursesService
      .cloneCourseCohort(originCohortId, payload)
      .pipe(tap(() => this.reload()));
  }

  /**
   * Evaluates if a role or cohort item permits mutation actions (managing, editing).
   * Professors and managers are granted mutation permissions; the read-only
   * professor role is strictly query-only. Admins have strictly read-only access.
   */
  canMutate(roleOrCohort: CohortProfessorRole | CourseCohortItem): boolean {
    if (this.isAdmin()) {
      return false;
    }
    const role: CohortProfessorRole =
      typeof roleOrCohort === 'string' ? roleOrCohort : roleOrCohort.professorRole;
    return role === CohortRole.Manager || role === CohortRole.Professor;
  }

  /**
   * Evaluates if the authenticated professor is authorized to create a Course Base.
   * Business rule: Course Base creation is strictly restricted to Gestors (and never Admins).
   */
  canCreateCourseBase(): boolean {
    if (this.isAdmin()) {
      return false;
    }
    return this.isGestor();
  }
}
