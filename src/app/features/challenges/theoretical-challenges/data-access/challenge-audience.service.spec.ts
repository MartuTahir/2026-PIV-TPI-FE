import { HttpContext, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService, SKIP_ERROR_TOAST } from '../../../../core/http';

import {
  ChallengeAudience,
  EVERYONE_AUDIENCE,
  audienceToSelection,
  isRestricted,
} from './challenge-audience.models';
import { ChallengeAudienceService } from './challenge-audience.service';

const CHALLENGE = 'c-1';
const AUDIENCE_PATH = '/theoretical-challenge/contents/by-challenge/c-1/audience';
const ELIGIBILITY_PATH = '/theoretical-challenge/contents/by-challenge/c-1/eligibility';
const BATCH_PATH = '/theoretical-challenge/contents/eligibility';

describe('ChallengeAudienceService', () => {
  const resourceCallbacks: (() => string | HttpResourceRequest | undefined)[] = [];
  const httpStub = {
    resource: (fn: () => string | HttpResourceRequest | undefined): object => {
      resourceCallbacks.push(fn);
      return {};
    },
    get: vi.fn().mockReturnValue(of({ mode: 'ALL' })),
    put: vi.fn().mockReturnValue(of({ mode: 'ALL' })),
    post: vi.fn().mockReturnValue(of({ items: [] })),
  };

  const service = (): ChallengeAudienceService => {
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
    return TestBed.inject(ChallengeAudienceService);
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('sends RESTRICTED with groups and students as uuid lists on save, with no extra fields', () => {
    service()
      .saveAudience(CHALLENGE, { groups: ['g-1'], students: ['s-1'] })
      .subscribe();
    expect(httpStub.put).toHaveBeenCalledWith(
      AUDIENCE_PATH,
      { mode: 'RESTRICTED', groups: ['g-1'], students: ['s-1'] },
      undefined,
    );
  });

  it('sends an empty selection as mode ALL with empty lists, which means every student', () => {
    service().saveAudience(CHALLENGE, { groups: [], students: [] }).subscribe();
    expect(httpStub.put).toHaveBeenCalledWith(
      AUDIENCE_PATH,
      { mode: 'ALL', groups: [], students: [] },
      undefined,
    );
  });

  it('skips the global toast on a quiet save, because the caller shows the failure', () => {
    service().saveAudience(CHALLENGE, { groups: [], students: [] }, true).subscribe();
    const options = httpStub.put.mock.calls[0][2] as { context: HttpContext };
    expect(options.context.has(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads eligibility quietly and only while there is a challenge id', () => {
    const current = { id: undefined as string | undefined };
    service().getEligibility(() => current.id);
    const fn = resourceCallbacks[0];
    expect(fn()).toBeUndefined();
    current.id = CHALLENGE;
    expect(fn()).toMatchObject({ url: ELIGIBILITY_PATH });
  });

  it('asks the batch eligibility of a screen with one POST and the challenge ids', () => {
    service().getEligibilityBatch(['c-1', 'c-2']).subscribe();
    expect(httpStub.post.mock.calls[0][0]).toBe(BATCH_PATH);
    expect(httpStub.post.mock.calls[0][1]).toEqual({ challengeIds: ['c-1', 'c-2'] });
    const options = httpStub.post.mock.calls[0][2] as { context: HttpContext };
    expect(options.context.has(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads the restricted challenges of a screen once while the list of ids does not change', () => {
    httpStub.post.mockReturnValueOnce(
      of({
        items: [
          { challengeId: 'c-1', eligible: false, reason: 'NOT_IN_AUDIENCE' },
          { challengeId: 'c-2', eligible: true, reason: null },
          // Missing or not the student's: refused without a reason, and not shown as a lock.
          { challengeId: 'c-3', eligible: false, reason: null },
        ],
      }),
    );
    const ids = signal(['c-1', 'c-2', 'c-3']);
    const svc = service();
    const restricted = TestBed.runInInjectionContext(() => svc.restrictedChallenges(() => ids()));
    TestBed.flushEffects();
    ids.set(['c-1', 'c-2', 'c-3']);
    TestBed.flushEffects();

    expect(httpStub.post).toHaveBeenCalledTimes(1);
    expect([...restricted()]).toEqual(['c-1']);
  });

  it('blocks nothing when the batch read fails', () => {
    httpStub.post.mockReturnValueOnce(throwError(() => new Error('down')));
    const svc = service();
    const restricted = TestBed.runInInjectionContext(() => svc.restrictedChallenges(() => ['c-1']));
    TestBed.flushEffects();

    expect(httpStub.post).toHaveBeenCalledTimes(1);
    expect(restricted().size).toBe(0);
  });

  it('asks nothing for an empty list, which is how a teacher is left unchecked', () => {
    const svc = service();
    const restricted = TestBed.runInInjectionContext(() => svc.restrictedChallenges(() => []));
    TestBed.flushEffects();

    expect(httpStub.post).not.toHaveBeenCalled();
    expect(restricted().size).toBe(0);
  });

  it('reads the audience as a resource only while the drawer has a challenge id', () => {
    const current = { id: undefined as string | undefined };
    service().audienceResource(() => current.id);
    const fn = resourceCallbacks[resourceCallbacks.length - 1];
    expect(fn()).toBeUndefined();
    current.id = CHALLENGE;
    expect(fn()).toMatchObject({ url: AUDIENCE_PATH });
  });

  it('cannot be polluted: the shared "everyone" audience is frozen', () => {
    expect(Object.isFrozen(EVERYONE_AUDIENCE)).toBe(true);
    expect(Object.isFrozen(EVERYONE_AUDIENCE.groups)).toBe(true);
    expect(() => EVERYONE_AUDIENCE.groups.push('g-1')).toThrow();
  });

  it('maps an audience to the picker selection, and "all" to an empty one', () => {
    const restricted: ChallengeAudience = {
      mode: 'RESTRICTED',
      groups: [{ id: 'g-1', name: 'A' }],
      students: [{ id: 's-1' }],
      updatedBy: null,
      updatedAt: null,
    };
    expect(audienceToSelection(restricted)).toEqual({ groups: ['g-1'], students: ['s-1'] });
    expect(audienceToSelection({ ...restricted, mode: 'ALL' })).toEqual({
      groups: [],
      students: [],
    });
    expect(isRestricted({ groups: [], students: [] })).toBe(false);
    expect(isRestricted({ groups: ['g-1'], students: [] })).toBe(true);
  });
});
