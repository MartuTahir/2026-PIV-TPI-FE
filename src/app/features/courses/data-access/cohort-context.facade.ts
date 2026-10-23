import { computed, inject, Injectable, Injector, signal } from '@angular/core';
import { catchError, finalize, of, tap } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { I18nPort } from '../../../core/i18n';
import { ApiError } from '../../../core/models/problem-details.model';

import { CohortMembershipResponse, CourseCohortDetail } from './cohort-detail.models';
import { CohortRole, CourseCohortResponse, MembershipRole } from './course-cohort.models';
import { CohortFacade } from './cohort.facade';
import { CoursesService } from './courses.service';

/**
 * Facade managing the active cohort context for the professor layout.
 * Caches cohort data and permissions to avoid repeated HTTP calls when navigating submodules.
 */
@Injectable({ providedIn: 'root' })
export class CohortContextFacade {
  private readonly coursesService = inject(CoursesService);
  private readonly authService = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nPort);

  /** Currently active cohort details. */
  readonly cohort = signal<CourseCohortDetail | null>(null);

  /** Tracks in-flight load requests to avoid duplicate concurrent HTTP calls. */
  private inFlightCohortId: string | null = null;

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

  /** Whether a custom invitation code is being saved. */
  readonly isSavingCode = signal<boolean>(false);

  /** Error message if the last custom invitation code request failed. */
  readonly saveCodeError = signal<string>('');

  /** Whether a cohort is currently loaded in context. */
  readonly isLoaded = computed<boolean>(() => this.cohort() !== null);

  /** Whether the cohort is archived, which leaves it read-only for everyone (US-06, CA6). */
  readonly isArchived = computed<boolean>(() => this.cohort()?.status === 'ARCHIVED');

  /**
   * Whether the authenticated user is an enrolled student in this cohort.
   */
  readonly isStudent = computed<boolean>(() =>
    isCohortStudent(this.membership(), this.cohort(), this.authService.currentUser()?.role),
  );

  /**
   * Whether the role of the authenticated professor allows changes.
   * True for GESTOR or PROFESSOR with write rights; false for PROFESSOR_READ_ONLY and STUDENT.
   */
  readonly hasWriteRole = computed<boolean>(() =>
    hasCohortWriteRole(this.membership(), this.cohort(), this.authService.currentUser()?.role),
  );

  /** Whether the user can change the cohort: a write role on a cohort that is not archived. */
  readonly canWrite = computed<boolean>(() => this.hasWriteRole() && !this.isArchived());

  /** Whether the authenticated professor is restricted to read-only mode. */
  readonly isReadOnly = computed<boolean>(() => !this.canWrite());

  /** i18n key of the descriptive role label for UI badges and screen readers. */
  readonly roleLabel = computed<string>(() => {
    const memRole = this.membership()?.role;
    if (memRole === MembershipRole.Manager) {
      return 'courses.roles.manager';
    }
    if (memRole === MembershipRole.Student) {
      return 'courses.roles.student';
    }
    if (memRole === MembershipRole.ReadOnlyProfessor || (!this.hasWriteRole() && memRole)) {
      return 'courses.roles.readOnlyProfessor';
    }
    if (memRole === MembershipRole.Professor) {
      return 'courses.roles.professor';
    }

    const legacyRole = this.cohort()?.professorRole;
    if (legacyRole === CohortRole.Manager) return 'courses.roles.manager';
    if (legacyRole === CohortRole.ReadOnlyProfessor) return 'courses.roles.readOnlyProfessor';
    if (legacyRole === CohortRole.Professor) return 'courses.roles.professor';

    if (this.isStudent()) {
      return 'courses.roles.student';
    }
    return 'courses.roles.professor';
  });

  /**
   * Loads the cohort details if not already loaded or if the ID changed.
   * Avoids redundant roundtrips when navigating between cohort child routes.
   */
  loadCohort(cohortId: string, force = false): void {
    if (
      !force &&
      (this.cohort()?.id === cohortId || this.inFlightCohortId === cohortId) &&
      !this.error()
    ) {
      return;
    }

    this.inFlightCohortId = cohortId;
    this.isLoading.set(true);
    this.error.set(null);

    this.coursesService
      .getCohortById(cohortId)
      .pipe(
        tap(detail => {
          this.cohort.set(detail);
        }),
        catchError((err: unknown) => {
          let message = this.i18n.t('courses.layout.loadError');
          if (err instanceof ApiError) {
            message = err.problem.detail ?? message;
          } else if (typeof err === 'object' && err !== null && 'message' in err) {
            const candidate = err.message;
            if (typeof candidate === 'string') {
              message = candidate;
            }
          }
          this.error.set(message);
          return of(null);
        }),
        finalize(() => {
          this.inFlightCohortId = null;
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

  /**
   * Applies a saved configuration to the active cohort so the layout reflects it
   * right away. Keeps the professor role, which the update response does not carry.
   */
  applyConfiguration(updated: CourseCohortDetail): void {
    this.cohort.update(current =>
      current?.id === updated.id
        ? {
            ...current,
            startDate: updated.startDate,
            endDate: updated.endDate,
            settings: updated.settings,
            aiEnabled: updated.aiEnabled,
          }
        : current,
    );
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
    this.isSavingCode.set(false);
    this.saveCodeError.set('');
  }

  /**
   * Replaces the invitation code of the active cohort. The previous code
   * stops working immediately; students already enrolled are unaffected.
   */
  regenerateInvitationCode(): void {
    const cohortId = this.cohort()?.id;
    if (!cohortId || !this.canWrite() || this.isRegeneratingCode() || this.isSavingCode()) {
      return;
    }

    this.isRegeneratingCode.set(true);
    this.regenerateCodeError.set('');

    this.coursesService
      .regenerateInvitationCode(cohortId)
      .pipe(
        tap(updated => this.applyInvitationCode(cohortId, updated)),
        catchError((err: unknown) => {
          this.regenerateCodeError.set(this.errorMessage(err, 'courses.layout.regenerateError'));
          return of(null);
        }),
        finalize(() => {
          this.isRegeneratingCode.set(false);
        }),
      )
      .subscribe();
  }

  /**
   * Replaces the invitation code of the active cohort with one typed by the
   * professor or manager. The backend trims and upper-cases it; the previous
   * code stops working. `onSaved` runs only when the backend accepts it.
   */
  setInvitationCode(code: string, onSaved?: () => void): void {
    const cohortId = this.cohort()?.id;
    if (!cohortId || !this.canWrite() || this.isSavingCode() || this.isRegeneratingCode()) {
      return;
    }

    this.isSavingCode.set(true);
    this.saveCodeError.set('');

    this.coursesService
      .setInvitationCode(cohortId, code)
      .pipe(
        tap(updated => {
          this.applyInvitationCode(cohortId, updated);
          // The callback belongs to the cohort the request was sent for.
          if (this.cohort()?.id === cohortId) {
            onSaved?.();
          }
        }),
        catchError((err: unknown) => {
          if (this.cohort()?.id === cohortId) {
            this.saveCodeError.set(this.errorMessage(err, 'courses.layout.setCodeError'));
          }
          return of(null);
        }),
        finalize(() => {
          this.isSavingCode.set(false);
        }),
      )
      .subscribe();
  }

  /** Clears the error left by a previous custom code attempt. */
  clearSaveCodeError(): void {
    this.saveCodeError.set('');
  }

  private applyInvitationCode(cohortId: string, updated: CourseCohortResponse): void {
    // CourseCohortResponse carries no professorRole/courseBaseName: merge the
    // new fields over the already loaded detail instead of replacing it
    // outright, so the header does not lose those fields. Skip it if the user
    // moved to another cohort while the request was in flight.
    this.cohort.update(current =>
      current?.id === cohortId ? { ...current, ...updated } : current,
    );
    if (updated.invitationCode) {
      try {
        const facade = this.injector.get(CohortFacade, null, { optional: true });
        facade?.updateInvitationCode(cohortId, updated.invitationCode);
      } catch {
        // Ignore in isolated test environments where CohortFacade is not provided
      }
    }
  }

  private errorMessage(err: unknown, fallbackKey: string): string {
    const fallback = this.i18n.t(fallbackKey);
    return err instanceof ApiError ? (err.problem.detail ?? fallback) : fallback;
  }
}

/** What the write rule reads from a cohort. */
type CohortForAccess = Pick<CourseCohortDetail, 'status' | 'professorRole'>;

/**
 * @param membership the user's membership in the cohort, when known
 * @param cohort the cohort, when known
 * @param authRole the role of the signed-in user
 * @returns whether the user takes part in the cohort as a student
 */
export function isCohortStudent(
  membership: CohortMembershipResponse | null | undefined,
  cohort: CohortForAccess | null | undefined,
  authRole: string | null | undefined,
): boolean {
  const memRole = membership?.role;
  if (memRole === MembershipRole.Student) {
    return true;
  }
  if (
    memRole === MembershipRole.Manager ||
    memRole === MembershipRole.Professor ||
    memRole === MembershipRole.ReadOnlyProfessor
  ) {
    return false;
  }
  if (cohort?.professorRole) {
    return false;
  }
  return authRole?.toUpperCase() === 'STUDENT';
}

/**
 * The write rule of a cohort, shared by every screen that edits it.
 * True for GESTOR or PROFESSOR with write rights; false for PROFESSOR_READ_ONLY, STUDENT, and ADMIN.
 *
 * @returns whether the user's role allows changes, archived or not
 */
export function hasCohortWriteRole(
  membership: CohortMembershipResponse | null | undefined,
  cohort: CohortForAccess | null | undefined,
  authRole: string | null | undefined,
): boolean {
  if (authRole?.toUpperCase() === 'ADMIN') {
    return false;
  }
  if (isCohortStudent(membership, cohort, authRole)) {
    return false;
  }
  if (membership) {
    return membership.canWrite;
  }
  if (cohort?.professorRole) {
    const role = cohort.professorRole;
    return role === CohortRole.Manager || role === CohortRole.Professor;
  }
  return true;
}

/** @returns whether the user can change the cohort: a write role on a cohort that is not archived */
export function canWriteCohort(
  membership: CohortMembershipResponse | null | undefined,
  cohort: CohortForAccess | null | undefined,
  authRole: string | null | undefined,
): boolean {
  return hasCohortWriteRole(membership, cohort, authRole) && cohort?.status !== 'ARCHIVED';
}
