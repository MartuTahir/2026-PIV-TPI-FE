import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CHALLENGE_VARIANTS_ENABLED } from './challenge-variants.flag';
import {
  ChallengePoolCountService,
  PracticalChallengeSummary,
  poolBadgeOf,
} from './challenge-pool-count.service';

const summary = (id: string, variantCount: number): PracticalChallengeSummary => ({
  id,
  title: `Challenge ${id}`,
  difficulty: 'BASIC',
  creationDatetime: '2026-10-30T12:00:00Z',
  testCount: null,
  variantCount,
});

describe('ChallengePoolCountService', () => {
  let granted: Set<string>;
  let answer: (cohortId: string) => Observable<PracticalChallengeSummary[]>;
  interface GetOptions {
    params: { course_cohort_id: string };
    context: HttpContext;
  }
  const get =
    vi.fn<(endpoint: string, options: GetOptions) => Observable<PracticalChallengeSummary[]>>();

  const httpStub = {
    get: (endpoint: string, options: GetOptions): Observable<PracticalChallengeSummary[]> =>
      get(endpoint, options),
  };

  const service = (enabled = true): ChallengePoolCountService => {
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpGenericService, useValue: httpStub },
        { provide: CHALLENGE_VARIANTS_ENABLED, useValue: enabled },
        { provide: PermissionsService, useValue: { can: (c: string) => granted.has(c) } },
      ],
    });
    return TestBed.inject(ChallengePoolCountService);
  };

  const requestedCohorts = (): string[] =>
    get.mock.calls.map(([, options]) => options.params.course_cohort_id);

  beforeEach(() => {
    granted = new Set(['readChallengeVariants']);
    answer = () => of([]);
    get.mockReset();
    get.mockImplementation((_endpoint, options) => answer(options.params.course_cohort_id));
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('requests the base challenges of each selected cohort with the pool quiet context', () => {
    const counts = service();
    counts.select(['cohort-1', 'cohort-2']);

    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenCalledWith(
      '/practical-challenge/challenges',
      expect.objectContaining({ params: { course_cohort_id: 'cohort-1' } }),
    );
    const context = get.mock.calls[0][1].context;
    expect(context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends no request while no cohort is selected', () => {
    const counts = service();
    counts.select([]);

    expect(get).not.toHaveBeenCalled();
    expect(counts.variantCounts().size).toBe(0);
  });

  it('sends no request while the variants flag is off', () => {
    const counts = service(false);
    counts.select(['cohort-1']);

    expect(counts.enabled()).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  it('sends no request without the readChallengeVariants capability', () => {
    granted = new Set();
    const counts = service();
    counts.select(['cohort-1']);

    expect(counts.enabled()).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  it('merges the answers of every cohort into one map of pool rows', () => {
    answer = cohort =>
      of(
        cohort === 'cohort-1'
          ? [summary('demo-pool', 3), summary('demo-ready', 1)]
          : [summary('other-pool', 2)],
      );
    const counts = service();
    counts.select(['cohort-1', 'cohort-2']);

    expect(counts.variantCounts()).toEqual(
      new Map([
        ['demo-pool', 3],
        ['demo-ready', 1],
        ['other-pool', 2],
      ]),
    );
  });

  it('keeps no count for a challenge that no selected cohort lists', () => {
    answer = () => of([summary('demo-ready', 1)]);
    const counts = service();
    counts.select(['cohort-1']);

    expect(counts.variantCounts().get('demo-pool')).toBeUndefined();
  });

  it('lets a failed cohort contribute nothing while the others still count', () => {
    answer = cohort =>
      cohort === 'cohort-broken'
        ? throwError(() => new Error('forbidden'))
        : of([summary('demo-pool', 3)]);
    const counts = service();
    counts.select(['cohort-broken', 'cohort-1']);

    expect(counts.variantCounts()).toEqual(new Map([['demo-pool', 3]]));
  });

  it('drops the counts of a cohort that is no longer selected', () => {
    answer = cohort =>
      of(cohort === 'cohort-1' ? [summary('demo-pool', 3)] : [summary('other', 2)]);
    const counts = service();
    counts.select(['cohort-1']);
    expect(counts.variantCounts().size).toBe(1);

    counts.select(['cohort-2']);

    expect(counts.variantCounts()).toEqual(new Map([['other', 2]]));
  });

  it('reads each cohort once for a repeated selection in another order', () => {
    const counts = service();
    counts.select(['cohort-1', 'cohort-2']);
    counts.select(['cohort-2', 'cohort-1']);

    expect(requestedCohorts().sort()).toEqual(['cohort-1', 'cohort-2']);
  });

  it('keeps the previous counts until the new selection answers', () => {
    const pending = new Subject<PracticalChallengeSummary[]>();
    answer = cohort => (cohort === 'cohort-1' ? of([summary('demo-pool', 3)]) : pending);
    const counts = service();
    counts.select(['cohort-1']);

    counts.select(['cohort-1', 'cohort-2']);
    expect(counts.variantCounts()).toEqual(new Map([['demo-pool', 3]]));

    pending.next([summary('other', 2)]);
    pending.complete();
    expect(counts.variantCounts()).toEqual(
      new Map([
        ['demo-pool', 3],
        ['other', 2],
      ]),
    );
  });
});

describe('poolBadgeOf', () => {
  it('shows no badge for a challenge without variants or with an unknown size', () => {
    expect(poolBadgeOf(undefined)).toBeNull();
    expect(poolBadgeOf(0)).toBeNull();
    expect(poolBadgeOf(1)).toBeNull();
    expect(poolBadgeOf(1.5)).toBeNull();
  });

  it('names a single variant with the singular key', () => {
    expect(poolBadgeOf(2)).toEqual({ key: 'challengeVariants.poolBadgeOne', count: 1 });
  });

  it('counts the variants without the base row', () => {
    expect(poolBadgeOf(3)).toEqual({ key: 'challengeVariants.poolBadgeMany', count: 2 });
  });
});
