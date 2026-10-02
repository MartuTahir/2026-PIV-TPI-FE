import { computed, inject, Injectable, signal } from '@angular/core';

import { PaginatedResponse } from '../../../core/models';
import {
  ROSTER_DEFAULT_PAGE_SIZE,
  RosterStudent,
  toCohortRosterPaginatedResponse,
} from './roster.models';
import { CoursesService } from './courses.service';

/**
 * Facade coordinating the official cohort roster state: cohort context,
 * real-time search term, pagination, asynchronous loading states.
 * Consult-only: no role restriction is applied to view the roster.
 */
@Injectable({ providedIn: 'root' })
export class RosterFacade {
  private readonly coursesService = inject(CoursesService);

  /** Identifier of the cohort whose roster is being consulted. */
  readonly cohortId = signal<string>('');

  /** Real-time search term (institutional email or query string). */
  readonly searchTerm = signal('');

  /** Specific date filter (YYYY-MM-DD). */
  readonly specificDate = signal('');

  /** Date range filters (YYYY-MM-DD). */
  readonly startDate = signal('');
  readonly endDate = signal('');

  /** Zero-based pagination page index. */
  readonly page = signal<number>(0);

  /** Maximum number of student rows per page. */
  readonly pageSize = signal<number>(ROSTER_DEFAULT_PAGE_SIZE);

  /**
   * Reactive HTTP resource querying the official roster of the cohort.
   */
  private readonly rosterResource = this.coursesService.getCohortRosterResource(
    () => this.cohortId() || null,
    () => this.searchTerm(),
    () => this.page(),
    () => this.pageSize(),
  );

  /** Standard PaginatedResponse adapted from the backend Spring Page response. */
  readonly paginatedRoster = computed<PaginatedResponse<RosterStudent>>(() => {
    return toCohortRosterPaginatedResponse(this.rosterResource.value());
  });

  /** Student rows for the current page and search filter, refined by date criteria when present. */
  readonly students = computed<RosterStudent[]>(() => {
    const rawList = this.paginatedRoster().data;
    const specDate = this.specificDate().trim();
    const start = this.startDate().trim();
    const end = this.endDate().trim();

    if (!specDate && !start && !end) {
      return rawList;
    }

    return rawList.filter(student => {
      const studentDate = student.registrationDate ?? student.createdAt;
      if (!studentDate) {
        return true;
      }
      const datePart = studentDate.slice(0, 10);
      if (specDate) {
        return datePart === specDate;
      }
      if (start && datePart < start) {
        return false;
      }
      if (end && datePart > end) {
        return false;
      }
      return true;
    });
  });

  /** Total number of students across all pages for the current filter. */
  readonly totalElements = computed<number>(() => {
    return this.paginatedRoster().pagination.totalItems;
  });

  /** Total number of pages available. */
  readonly totalPages = computed<number>(() => {
    return this.paginatedRoster().pagination.totalPages;
  });

  /** Whether the roster query is currently loading. */
  readonly isLoading = computed<boolean>(() => {
    return this.rosterResource.isLoading();
  });

  /** Error state if the roster request fails. */
  readonly error = computed<unknown>(() => {
    return this.rosterResource.error();
  });

  /** Whether there are no students and the query is not in a loading or error state. */
  readonly isEmpty = computed<boolean>(() => {
    return !this.isLoading() && !this.error() && this.students().length === 0;
  });

  /** Whether a non-blank search term or date filter is currently applied. */
  readonly hasActiveSearch = computed<boolean>(() => {
    return (
      this.searchTerm().trim().length > 0 ||
      this.specificDate().trim().length > 0 ||
      this.startDate().trim().length > 0 ||
      this.endDate().trim().length > 0
    );
  });

  /**
   * Binds the roster query to a cohort and resets pagination when the context changes.
   */
  setCohortId(cohortId: string): void {
    if (this.cohortId() !== cohortId) {
      this.cohortId.set(cohortId);
      this.page.set(0);
    }
  }

  /**
   * Updates the search term (email filter) and resets to the first page (real-time filtering).
   */
  setSearch(term: string): void {
    if (this.searchTerm() !== term) {
      this.searchTerm.set(term);
      this.page.set(0);
    }
  }

  /**
   * Sets a specific date to filter by (YYYY-MM-DD).
   */
  setSpecificDate(date: string): void {
    this.specificDate.set(date);
    this.startDate.set('');
    this.endDate.set('');
    this.page.set(0);
  }

  /**
   * Sets a date range to filter by (from / to in YYYY-MM-DD).
   */
  setDateRange(from: string, to: string): void {
    this.specificDate.set('');
    this.startDate.set(from);
    this.endDate.set(to);
    this.page.set(0);
  }

  /**
   * Clears all date filters.
   */
  clearDateFilters(): void {
    this.specificDate.set('');
    this.startDate.set('');
    this.endDate.set('');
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
    this.rosterResource.reload();
  }
}
