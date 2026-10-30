import { HttpResourceRequest } from '@angular/common/http';
import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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
  let rows: WritableSignal<PracticalChallengeSummary[] | undefined>;
  let failed: WritableSignal<boolean>;
  let granted: Set<string>;
  let request: () => HttpResourceRequest | string | undefined;

  const httpStub = {
    resource: (fn: () => HttpResourceRequest | string | undefined) => {
      request = fn;
      return {
        hasValue: (): boolean => rows() !== undefined && !failed(),
        value: (): PracticalChallengeSummary[] | undefined => rows(),
        error: (): unknown => (failed() ? new Error('forbidden') : undefined),
        isLoading: (): boolean => false,
        reload: (): boolean => true,
      };
    },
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

  beforeEach(() => {
    rows = signal<PracticalChallengeSummary[] | undefined>(undefined);
    failed = signal(false);
    granted = new Set(['readChallengeVariants']);
    request = () => undefined;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('requests the base challenges of the selected cohort with the pool quiet context', () => {
    const counts = service();
    counts.select('cohort-1');

    const sent = request();
    expect(sent).toMatchObject({
      url: '/practical-challenge/challenges',
      params: { course_cohort_id: 'cohort-1' },
    });
    expect(typeof sent === 'object' && sent.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends no request while no cohort is selected', () => {
    service();

    expect(request()).toBeUndefined();
  });

  it('sends no request while the variants flag is off', () => {
    const counts = service(false);
    counts.select('cohort-1');

    expect(request()).toBeUndefined();
  });

  it('sends no request without the readChallengeVariants capability', () => {
    granted = new Set();
    const counts = service();
    counts.select('cohort-1');

    expect(request()).toBeUndefined();
  });

  it('maps every listed challenge to its pool size, the base included', () => {
    const counts = service();
    counts.select('cohort-1');
    rows.set([summary('demo-pool', 3), summary('demo-ready', 1)]);

    expect(counts.variantCounts()).toEqual(
      new Map([
        ['demo-pool', 3],
        ['demo-ready', 1],
      ]),
    );
  });

  it('keeps no count for a challenge the list does not name', () => {
    const counts = service();
    counts.select('cohort-1');
    rows.set([summary('demo-ready', 1)]);

    expect(counts.variantCounts().get('demo-pool')).toBeUndefined();
  });

  it('yields an empty map while unread and after a failed read', () => {
    const counts = service();
    counts.select('cohort-1');
    expect(counts.variantCounts().size).toBe(0);

    rows.set([summary('demo-pool', 3)]);
    expect(counts.variantCounts().size).toBe(1);

    failed.set(true);
    expect(counts.variantCounts().size).toBe(0);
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
