import { HttpErrorResponse } from '@angular/common/http';
import { computed, signal, type Signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ApiError, type ProblemDetails } from '../../../core/models/problem-details.model';
import type {
  CohortParticipant,
  CohortParticipantPageResponse,
} from '../../courses/data-access/cohort-participant.models';
import { CohortParticipantsService } from '../../courses/data-access/cohort-participants.service';
import { CohortModeratorsService } from './cohort-moderators.service';
import { CohortModeratorsStore } from './cohort-moderators.store';
import { CommunityStore } from './community.store';
import type { CohortMe, CohortModerator } from './community.models';

interface FakeResource {
  readonly value: Signal<CohortParticipantPageResponse | undefined>;
  readonly isLoading: WritableSignal<boolean>;
  readonly error: WritableSignal<unknown>;
  hasValue(): boolean;
  reload: ReturnType<typeof vi.fn>;
  set(value: CohortParticipantPageResponse | undefined): void;
}

function fakeResource(): FakeResource {
  const value = signal<CohortParticipantPageResponse | undefined>(undefined);
  const isLoading = signal(false);
  const error = signal<unknown>(undefined);
  return {
    value: computed(() => {
      if (error() !== undefined) throw new Error('ResourceValueError');
      return value();
    }),
    isLoading,
    error,
    hasValue: () => error() === undefined && value() !== undefined,
    reload: vi.fn(),
    set: next => value.set(next),
  };
}

const permissions = (canAssignModerators: boolean): CohortMe['permissions'] => ({
  canCreatePosts: true,
  canReply: true,
  canVote: true,
  canEditTagsAndTitles: true,
  canCloseQuestions: true,
  canMarkDuplicates: true,
  canHideContent: true,
  canManageReports: true,
  canValidateOfficially: true,
  canLockPosts: true,
  canFeaturePosts: true,
  canAssignModerators,
  canViewAudit: true,
  canCreateForums: true,
});

const me = (canAssignModerators: boolean): CohortMe => ({
  userId: 'prof-1',
  cohortId: 'cohort-1',
  cohortRole: 'PROFESSOR',
  isCohortModerator: false,
  isReadOnly: false,
  permissions: permissions(canAssignModerators),
});

const moderator = (id: string, overrides: Partial<CohortModerator> = {}): CohortModerator => ({
  id,
  studentUserId: `student-${id}`,
  assignedByUserId: 'prof-1',
  assignedAt: '2026-10-01T10:00:00Z',
  expiresAt: null,
  revokedAt: null,
  revokedByUserId: null,
  reason: null,
  revocationReason: null,
  active: true,
  ...overrides,
});

const student = (userId: string, fullName: string): CohortParticipant => ({
  id: `p-${userId}`,
  userId,
  fullName,
  email: `${userId}@utn.test`,
  role: 'STUDENT',
  status: 'ACTIVE',
});

const pageOf = (
  content: CohortParticipant[],
  page = 0,
  totalPages = 1,
): CohortParticipantPageResponse => ({
  content,
  page,
  size: 100,
  totalElements: content.length,
  totalPages,
});

const problemBody = (status: number, extra: object = {}): ProblemDetails => ({
  type: 'https://tpi.utn.frc/errors/validation-failed',
  title: 'Invalid',
  status,
  detail: 'detail',
  instance: '/api/community',
  requestId: 'req-1',
  ...extra,
});

const invalid = (field: string): ApiError =>
  new ApiError(problemBody(422, { errors: [{ field, message: 'bad' }] }), 'validation-failed');

const problemError = (status: number, slug: string): ApiError =>
  new ApiError(
    { ...problemBody(status), type: `https://tpi.utn.frc/errors/${slug}` },
    slug as never,
  );

describe('CohortModeratorsStore', () => {
  let moderators: {
    list: ReturnType<typeof vi.fn>;
    assign: ReturnType<typeof vi.fn>;
    revoke: ReturnType<typeof vi.fn>;
  };
  let participants: FakeResource;
  let pageFn: () => number;
  let roleFn: () => string;
  let communityStore: CommunityStore;

  const setup = (canAssign = true): CohortModeratorsStore => {
    communityStore = TestBed.inject(CommunityStore);
    communityStore.setCohortId('cohort-1');
    communityStore.setMe(me(canAssign));
    return TestBed.inject(CohortModeratorsStore);
  };

  beforeEach(() => {
    moderators = {
      list: vi.fn(() => of([])),
      assign: vi.fn(() => of(moderator('new'))),
      revoke: vi.fn(() => of(undefined)),
    };
    participants = fakeResource();
    TestBed.configureTestingModule({
      providers: [
        CohortModeratorsStore,
        { provide: CohortModeratorsService, useValue: moderators },
        {
          provide: CohortParticipantsService,
          useValue: {
            getCohortParticipantsResource: (
              _cohort: () => string | null | undefined,
              _search: () => string,
              role: () => string,
              page: () => number,
            ): FakeResource => {
              roleFn = role;
              pageFn = page;
              return participants;
            },
          },
        },
      ],
    });
  });

  it('does not load when the caller cannot assign moderators', () => {
    const store = setup(false);

    store.load();

    expect(store.canAssign()).toBe(false);
    expect(moderators.list).not.toHaveBeenCalled();
  });

  it('asks the participants endpoint for students only', () => {
    setup();

    expect(roleFn()).toBe('STUDENT');
  });

  it('loads assignments and maps rows with status and student names', () => {
    const past = '2020-01-01T00:00:00Z';
    const future = '2999-01-01T00:00:00Z';
    moderators.list.mockReturnValue(
      of([
        moderator('1'),
        moderator('2', { revokedAt: past, active: false }),
        moderator('3', { active: false }),
        moderator('4', { expiresAt: past }),
        moderator('5', { expiresAt: future }),
        moderator('6', { studentUserId: 'ghost' }),
      ]),
    );
    const store = setup();
    participants.set(
      pageOf([
        student('student-1', 'Ana'),
        student('student-2', 'Beto'),
        student('student-3', 'Cris'),
      ]),
    );

    TestBed.tick();
    store.load();

    expect(moderators.list).toHaveBeenCalledWith('cohort-1');
    const rows = store.rows();
    expect(rows.map(r => r.status)).toEqual([
      'active',
      'revoked',
      'expired',
      'expired',
      'active',
      'active',
    ]);
    expect(rows[0].studentName).toBe('Ana');
    expect(rows[5].studentName).toBeNull();
    expect(store.loadError()).toBeNull();
    expect(store.loading()).toBe(false);
  });

  it('offers only students without an active assignment', () => {
    moderators.list.mockReturnValue(
      of([
        moderator('1'),
        moderator('2', {
          studentUserId: 'student-2',
          revokedAt: '2020-01-01T00:00:00Z',
          active: false,
        }),
      ]),
    );
    const store = setup();
    participants.set(pageOf([student('student-1', 'Ana'), student('student-2', 'Beto')]));

    TestBed.tick();
    store.load();

    expect(store.studentOptions()).toEqual([{ value: 'student-2', label: 'Beto' }]);
  });

  it('collects every page of students', () => {
    const store = setup();
    participants.set(pageOf([student('a', 'Ana')], 0, 2));
    TestBed.tick();
    expect(pageFn()).toBe(1);

    participants.set(pageOf([student('b', 'Beto')], 1, 2));
    TestBed.tick();

    expect(store.studentOptions().map(o => o.value)).toEqual(['a', 'b']);
    expect(pageFn()).toBe(1);
  });

  it('sets the load error key when the list fails', () => {
    moderators.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    const store = setup();

    store.load();

    expect(store.loadError()).toBe('community.errors.load.unavailable');
    expect(store.rows()).toEqual([]);
    expect(store.loading()).toBe(false);
  });

  it('assigns, refreshes and reports success', async () => {
    const store = setup();
    const saving: boolean[] = [];
    moderators.assign.mockImplementation(() => {
      saving.push(store.saving());
      return of(moderator('new'));
    });

    const ok = await store.assign({ studentUserId: 'student-1', reason: 'helps' });

    expect(ok).toBe(true);
    expect(moderators.assign).toHaveBeenCalledWith('cohort-1', {
      studentUserId: 'student-1',
      reason: 'helps',
    });
    expect(saving).toEqual([true]);
    expect(store.saving()).toBe(false);
    expect(moderators.list).toHaveBeenCalledTimes(1);
  });

  it('routes an assign 409 to the student field', async () => {
    moderators.assign.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    const store = setup();

    const ok = await store.assign({ studentUserId: 'student-1' });

    expect(ok).toBe(false);
    expect(store.fieldErrors().student).toBe('community.errors.assign.conflict');
    expect(store.saving()).toBe(false);
    expect(moderators.list).not.toHaveBeenCalled();
  });

  it('routes an assign 422 to the field the backend names', async () => {
    moderators.assign.mockReturnValue(throwError(() => invalid('expires_at')));
    const store = setup();

    await store.assign({ studentUserId: 'student-1', expiresAt: '2020-01-01T00:00:00Z' });

    expect(store.fieldErrors().expiresAt).toBe('community.errors.field.expiresAt');
  });

  it('routes an assign 422 on reason to the reason field', async () => {
    moderators.assign.mockReturnValue(throwError(() => invalid('reason')));
    const store = setup();

    await store.assign({ studentUserId: 'student-1' });

    expect(store.fieldErrors().reason).toBe('community.errors.field.moderatorReason');
  });

  it('keeps other assign failures out of the fields', async () => {
    moderators.assign.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const store = setup();

    await store.assign({ studentUserId: 'student-1' });

    expect(store.fieldErrors()).toEqual({});
    expect(store.actionError()).toBe('community.errors.assign.server');
  });

  it('clears field errors', async () => {
    moderators.assign.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    const store = setup();
    await store.assign({ studentUserId: 'student-1' });

    store.clearFieldErrors();

    expect(store.fieldErrors()).toEqual({});
    expect(store.actionError()).toBeNull();
  });

  it('switches the community to read-only when an assign hits community-read-only', async () => {
    moderators.assign.mockReturnValue(throwError(() => problemError(409, 'community-read-only')));
    const store = setup();

    await store.assign({ studentUserId: 'student-1' });

    expect(communityStore.isReadOnly()).toBe(true);
  });

  it('switches the community to read-only when a revoke hits community-read-only', async () => {
    moderators.revoke.mockReturnValue(throwError(() => problemError(409, 'community-read-only')));
    const store = setup();

    await store.revoke('student-1', 'x');

    expect(communityStore.isReadOnly()).toBe(true);
  });

  it('keeps the community writable on a plain 409 conflict', async () => {
    moderators.assign.mockReturnValue(throwError(() => problemError(409, 'conflict')));
    const store = setup();

    await store.assign({ studentUserId: 'student-1' });

    expect(communityStore.isReadOnly()).toBe(false);
  });

  it('revokes, refreshes and reports success', async () => {
    const store = setup();

    const ok = await store.revoke('student-1', 'left the course');

    expect(ok).toBe(true);
    expect(moderators.revoke).toHaveBeenCalledWith('cohort-1', 'student-1', {
      revocationReason: 'left the course',
    });
    expect(moderators.list).toHaveBeenCalledTimes(1);
    expect(store.saving()).toBe(false);
  });

  it('routes a revoke 404 to the action error, not to a field', async () => {
    moderators.revoke.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const store = setup();

    const ok = await store.revoke('student-1', 'x');

    expect(ok).toBe(false);
    expect(store.actionError()).toBe('community.errors.revoke.notFound');
    expect(store.fieldErrors()).toEqual({});
  });

  it('routes a revoke 422 to the revocation reason field', async () => {
    moderators.revoke.mockReturnValue(throwError(() => invalid('revocation_reason')));
    const store = setup();

    await store.revoke('student-1', '');

    expect(store.fieldErrors().revocationReason).toBe('community.errors.field.revocationReason');
    expect(store.actionError()).toBeNull();
  });
});
