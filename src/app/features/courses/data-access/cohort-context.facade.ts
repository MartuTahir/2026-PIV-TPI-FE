import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, of, tap } from 'rxjs';

import { CohortMembershipResponse, CourseCohortDetail } from './cohort-detail.models';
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
  readonly membership = signal<CohortMembershipResponse | null>(null);

  /** Loading indicator for cohort data retrieval. */
  readonly isLoading = signal<boolean>(false);

  /** Error message if cohort retrieval fails. */
  readonly error = signal<string | null>(null);

  /** Whether a code regeneration request is in flight. */
  readonly isRegeneratingCode = signal<boolean>(false);

  /** Error message if the last code regeneration request failed. */
  readonly regenerateCodeError = signal<string>('');

  /** Whether a cohort is currently loaded in context. */
  readonly isLoaded = computed<boolean>(() => this.cohort() !== null);

  /**
   * Whether the authenticated professor holds write/mutation permissions.
   * True for GESTOR or PROFESSOR with write rights; false for PROFESSOR_READ_ONLY.
   */
  readonly canWrite = computed<boolean>(() => {
    const mem = this.membership();
    if (mem) {
      return mem.canWrite;
    }
    const cohortItem = this.cohort();
    if (cohortItem?.professorRole) {
      return cohortItem.professorRole === 'PROFESSOR' || cohortItem.professorRole === 'GESTOR';
    }
    return true;
  });

  /** Whether the authenticated professor is restricted to read-only mode. */
  readonly isReadOnly = computed<boolean>(() => !this.canWrite());

  /** Descriptive role label for UI badges and screen readers. */
  readonly roleLabel = computed<string>(() => {
    const memRole = this.membership()?.role;
    if (memRole === 'GESTOR') {
      return 'Gestor';
    }
    if (memRole === 'PROFESSOR_READ_ONLY' || (!this.canWrite() && memRole)) {
      return 'Profesor Solo Lectura';
    }
    if (memRole === 'PROFESSOR') {
      return 'Profesor';
    }

    const legacyRole = this.cohort()?.professorRole;
    if (legacyRole === 'GESTOR') return 'Gestor';
    if (legacyRole === 'PROFESSOR_READ_ONLY') return 'Profesor Solo Lectura';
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
  setMembership(membership: CohortMembershipResponse): void {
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

  /**
   * Replaces the invitation code of the active cohort. The previous code
   * stops working immediately; students already enrolled are unaffected.
   */
  regenerateInvitationCode(): void {
    const cohortId = this.cohort()?.id;
    if (!cohortId || this.isRegeneratingCode()) {
      return;
    }

    this.isRegeneratingCode.set(true);
    this.regenerateCodeError.set('');

    this.coursesService
      .regenerateInvitationCode(cohortId)
      .pipe(
        tap(updated => {
          // CourseCohortResponse no trae professorRole/courseBaseName: se
          // mergean los campos nuevos sobre el detalle ya cargado en vez de
          // reemplazarlo entero, para no perder esos campos en el header.
          this.cohort.update(current => (current ? { ...current, ...updated } : current));
        }),
        catchError((err: unknown) => {
          let message = 'No se pudo regenerar el codigo de invitacion.';
          if (
            typeof err === 'object' &&
            err !== null &&
            'error' in err &&
            typeof err.error === 'object' &&
            err.error !== null &&
            'message' in err.error &&
            typeof err.error.message === 'string'
          ) {
            message = err.error.message;
          }
          this.regenerateCodeError.set(message);
          return of(null);
        }),
        finalize(() => {
          this.isRegeneratingCode.set(false);
        }),
      )
      .subscribe();
  }
}
