import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';

import type { CohortParticipant } from '../../courses/data-access/cohort-participant.models';
import { CohortParticipantsService } from '../../courses/data-access/cohort-participants.service';
import { CohortModeratorsService } from './cohort-moderators.service';
import { describeCommunityFailure, handleCommunityMutationError } from './community.errors';
import type { AssignModeratorRequest, CohortModerator } from './community.models';
import { CommunityStore } from './community.store';

/** Where an assignment stands, for the history table. */
export type ModeratorStatus = 'active' | 'revoked' | 'expired';

/** Assignment enriched for the table. `studentName` is `null` when the student is unknown. */
export interface ModeratorRow extends CohortModerator {
  readonly studentName: string | null;
  readonly status: ModeratorStatus;
}

/** Field of the assign drawer or the revoke confirmation that can carry a backend error. */
export type ModeratorField = 'student' | 'expiresAt' | 'reason' | 'revocationReason';

/** Translation key of the error shown next to each field, when there is one. */
export type ModeratorFieldErrors = Partial<Record<ModeratorField, string>>;

/** Students per request; pages beyond the first are collected until `totalPages`. */
const STUDENTS_PAGE_SIZE = 100;

const FIELD_KEY_PREFIX = 'community.errors.field.';

/**
 * State of the moderators screen: the assignment history, the cohort students and the
 * errors of the assign and revoke calls. The page provides this store, so leaving the
 * screen drops the state. The page owns the form values and the toasts.
 */
@Injectable()
export class CohortModeratorsStore {
  private readonly service = inject(CohortModeratorsService);
  private readonly communityStore = inject(CommunityStore);
  private readonly participants = inject(CohortParticipantsService);

  private readonly cohortId = this.communityStore.currentCohortId;
  private readonly assignments = signal<readonly CohortModerator[]>([]);
  private readonly loadingModerators = signal(false);
  private readonly moderatorsError = signal<string | null>(null);
  private readonly studentPage = signal(0);
  private readonly studentPages = signal<Readonly<Record<number, readonly CohortParticipant[]>>>(
    {},
  );

  /** Whether the caller may assign and revoke moderators of this cohort. */
  readonly canAssign = computed(
    () => this.communityStore.me()?.permissions.canAssignModerators === true,
  );

  // Students only, every page: the resource tracks the page signal, and the effect below
  // asks for the next page until the backend says there are no more.
  private readonly studentsQuery = this.participants.getCohortParticipantsResource(
    () => (this.canAssign() ? this.cohortId() : null),
    () => '',
    () => 'STUDENT',
    () => this.studentPage(),
    () => STUDENTS_PAGE_SIZE,
  );

  /** Whether the assignments or the students are being read. */
  readonly loading = computed(() => this.loadingModerators() || this.studentsQuery.isLoading());

  /** Whether an assign or revoke call is in flight. */
  readonly saving = signal(false);

  /** Translation key of the failed load, or `null` while it is fine. */
  readonly loadError = computed(() => {
    const failed = this.studentsQuery.error();
    if (failed !== undefined && failed !== null) return describeCommunityFailure(failed, 'load');
    return this.moderatorsError();
  });

  private readonly fieldErrorsState = signal<ModeratorFieldErrors>({});
  private readonly actionErrorState = signal<string | null>(null);

  /** Errors to show next to the form fields. */
  readonly fieldErrors = this.fieldErrorsState.asReadonly();

  /** Translation key of a failure that belongs to no field, or `null`. */
  readonly actionError = this.actionErrorState.asReadonly();

  private readonly students = computed<readonly CohortParticipant[]>(() => {
    const pages = this.studentPages();
    return Object.keys(pages)
      .map(Number)
      .sort((a, b) => a - b)
      .flatMap(page => pages[page]);
  });

  /** Assignments of the cohort, newest first, with the student name and derived status. */
  readonly rows = computed<readonly ModeratorRow[]>(() => {
    const names = new Map(this.students().map(s => [s.userId, s.fullName ?? null]));
    const now = Date.now();
    return this.assignments().map(a => ({
      ...a,
      studentName: names.get(a.studentUserId) ?? null,
      status: statusOf(a, now),
    }));
  });

  /** Students without an active assignment, ready for the select. */
  readonly studentOptions = computed(() => {
    const taken = new Set(
      this.rows()
        .filter(r => r.status === 'active')
        .map(r => r.studentUserId),
    );
    return this.students()
      .filter(s => !taken.has(s.userId))
      .map(s => ({ value: s.userId, label: s.fullName ?? '' }));
  });

  constructor() {
    effect(() => {
      if (!this.studentsQuery.hasValue()) return;
      const answered = this.studentsQuery.value();
      if (!answered) return;
      untracked(() => {
        this.studentPages.update(pages => ({ ...pages, [answered.page]: answered.content }));
        if (answered.page + 1 < answered.totalPages) this.studentPage.set(answered.page + 1);
      });
    });
  }

  /** Reads the assignments (and retries the students if they failed). No-op without permission. */
  load(): void {
    const cohortId = this.cohortId();
    if (!cohortId || !this.canAssign()) return;
    this.loadingModerators.set(true);
    this.moderatorsError.set(null);
    if (this.studentsQuery.error()) this.studentsQuery.reload();
    this.service.list(cohortId).subscribe({
      next: list => {
        this.assignments.set(list);
        this.loadingModerators.set(false);
      },
      error: (error: unknown) => {
        this.moderatorsError.set(describeCommunityFailure(error, 'load'));
        this.loadingModerators.set(false);
      },
    });
  }

  /**
   * Makes a student a moderator.
   *
   * @returns `true` once the call and the refresh were issued; `false` when it failed, with
   *     the error in {@link fieldErrors} or {@link actionError}.
   */
  assign(request: AssignModeratorRequest): Promise<boolean> {
    return this.run(
      cohortId => this.service.assign(cohortId, request),
      (error, key) => {
        const field = fieldOfKey(key);
        // The shared mapper's text says 500 characters; an assign reason allows 1000.
        if (field === 'moderationReason')
          return { reason: 'community.errors.field.moderatorReason' };
        if (field === 'student' || field === 'expiresAt') return { [field]: key };
        return key === 'community.errors.assign.conflict' ? { student: key } : null;
      },
      'assign',
    );
  }

  /**
   * Ends the active assignment of a student.
   *
   * @returns `true` once the call and the refresh were issued; `false` when it failed.
   */
  revoke(studentUserId: string, revocationReason: string): Promise<boolean> {
    return this.run(
      cohortId => this.service.revoke(cohortId, studentUserId, { revocationReason }),
      // Only a validation error on the reason belongs under the textarea; a 404 or any other
      // failure is not about that field and shows as the action callout.
      (error, key) => (fieldOfKey(key) !== null ? { revocationReason: key } : null),
      'revoke',
    );
  }

  /** Drops the errors of the previous attempt; the page calls it when the form changes. */
  clearFieldErrors(): void {
    this.fieldErrorsState.set({});
    this.actionErrorState.set(null);
  }

  private async run(
    call: (cohortId: string) => Observable<unknown>,
    toFields: (error: unknown, key: string) => ModeratorFieldErrors | null,
    action: 'assign' | 'revoke',
  ): Promise<boolean> {
    const cohortId = this.cohortId();
    if (!cohortId || !this.canAssign()) return false;
    this.clearFieldErrors();
    this.saving.set(true);
    try {
      await firstValueFrom(call(cohortId), { defaultValue: undefined });
    } catch (error) {
      handleCommunityMutationError(error, this.communityStore);
      const key = describeCommunityFailure(error, action);
      const fields = toFields(error, key);
      if (fields) this.fieldErrorsState.set(fields);
      else this.actionErrorState.set(key);
      return false;
    } finally {
      this.saving.set(false);
    }
    this.load();
    return true;
  }
}

/** Suffix of a `community.errors.field.*` key, or `null` for any other key. */
function fieldOfKey(key: string): string | null {
  return key.startsWith(FIELD_KEY_PREFIX) ? key.slice(FIELD_KEY_PREFIX.length) : null;
}

/**
 * The backend derives `active` at read time (not revoked and no expiry or expiry after now),
 * so `active === false` already covers expiry. The `expiresAt` comparison stays only so a
 * list kept open past the expiry instant shows as expired without refetching.
 */
function statusOf(a: CohortModerator, now: number): ModeratorStatus {
  if (a.revokedAt) return 'revoked';
  if (!a.active || (a.expiresAt !== null && Date.parse(a.expiresAt) <= now)) return 'expired';
  return 'active';
}
