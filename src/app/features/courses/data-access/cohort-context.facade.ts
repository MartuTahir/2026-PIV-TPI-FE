import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, of, tap } from 'rxjs';

import { CourseCohortDetail } from './cohort-detail.models';
import { CohortMembership } from './cohort-membership.model';
import { CoursesService } from './courses.service';

/**
 * Facade managing the active cohort context for the professor layout.
 * Caches cohort data and permissions to avoid repeated HTTP calls when navigating submodules.
 */
@Injectable({ providedIn: 'root' })
export class CohortContextFacade {
  private readonly coursesService = inject(CoursesService);

  /** Currently active cohort details. */
  readonly cohort = signal<CourseCohortDetail | null>(null);

  /** Resolved membership permissions for the authenticated professor. */
  readonly membership = signal<CohortMembership | null>(null);

  /** Loading indicator for cohort data retrieval. */
  readonly isLoading = signal<boolean>(false);

  /** Error message if cohort retrieval fails. */
  readonly error = signal<string | null>(null);

  /** Whether a cohort is currently loaded in context. */
  readonly isLoaded = computed<boolean>(() => this.cohort() !== null);

  /**
   * Whether the authenticated user holds write permission, taken only from the
   * backend membership. Without a resolved membership it stays false rather than
   * guessing from roles on the client; the backend enforces it regardless.
   */
  readonly canWrite = computed<boolean>(() => this.membership()?.canWrite === true);

  /** Whether the authenticated professor is restricted to read-only mode. */
  readonly isReadOnly = computed<boolean>(() => !this.canWrite());

  /** Descriptive role label for UI badges and screen readers. */
  readonly roleLabel = computed<string>(() => {
    const memRole = this.membership()?.role;
    if (memRole === 'GESTOR') {
      return 'Gestor';
    }
    if (memRole === 'PROFESOR_LECTURA' || (!this.canWrite() && memRole)) {
      return 'Profesor Solo Lectura';
    }
    if (memRole === 'PROFESOR') {
      return 'Profesor';
    }

    const legacyRole = this.cohort()?.professorRole;
    if (legacyRole === 'GESTOR') return 'Gestor';
    if (legacyRole === 'PROFESOR_LECTURA') return 'Profesor Solo Lectura';
    return 'Profesor';
  });

  /**
   * Loads the cohort details if not already loaded or if the ID changed.
   * Avoids redundant roundtrips when navigating between cohort child routes.
   */
  loadCohort(cohortId: string, force = false): void {
    if (!force && this.cohort()?.id === cohortId && !this.error()) {
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);

    this.coursesService
      .getCohortById(cohortId)
      .pipe(
        tap(detail => {
          this.cohort.set(detail);
        }),
        catchError((err: unknown) => {
          let message = 'No se pudo cargar la información de la cohorte.';
          if (typeof err === 'object' && err !== null && 'message' in err) {
            const candidate = err.message;
            if (typeof candidate === 'string') {
              message = candidate;
            }
          }
          this.error.set(message);
          return of(null);
        }),
        finalize(() => {
          this.isLoading.set(false);
        }),
      )
      .subscribe();
  }

  /** Sets the resolved membership response in the context. */
  setMembership(membership: CohortMembership): void {
    this.membership.set(membership);
  }

  /** Sets the cohort directly (e.g. from tests or preloaded state). */
  setCohort(cohort: CourseCohortDetail | null): void {
    this.cohort.set(cohort);
    this.error.set(null);
  }

  /** Reloads the current cohort. */
  reload(): void {
    const currentId = this.cohort()?.id;
    if (currentId) {
      this.loadCohort(currentId, true);
    }
  }

  /** Clears the active cohort context. */
  clear(): void {
    this.cohort.set(null);
    this.membership.set(null);
    this.error.set(null);
    this.isLoading.set(false);
  }
}
