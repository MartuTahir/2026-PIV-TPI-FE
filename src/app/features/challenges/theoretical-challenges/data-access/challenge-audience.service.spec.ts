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

describe('ChallengeAudienceService', () => {
  const resourceCallbacks: (() => string | HttpResourceRequest | undefined)[] = [];
  const httpStub = {
    resource: (fn: () => string | HttpResourceRequest | undefined): object => {
      resourceCallbacks.push(fn);
      return {};
    },
    get: vi.fn().mockReturnValue(of({ mode: 'ALL' })),
    put: vi.fn().mockReturnValue(of({ mode: 'ALL' })),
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

  it('sends groups and students as uuid lists on save, with no extra fields', () => {
    service()
      .saveAudience(CHALLENGE, { groups: ['g-1'], students: ['s-1'] })
      .subscribe();
    expect(httpStub.put).toHaveBeenCalledWith(
      AUDIENCE_PATH,
      { groups: ['g-1'], students: ['s-1'] },
      undefined,
    );
  });

  it('sends an empty selection as an empty audience, which means every student', () => {
    service().saveAudience(CHALLENGE, { groups: [], students: [] }).subscribe();
    expect(httpStub.put).toHaveBeenCalledWith(
      AUDIENCE_PATH,
      { groups: [], students: [] },
      undefined,
    );
  });

  it('skips the global toast on a quiet save, because the caller shows the failure', () => {
    service().saveAudience(CHALLENGE, { groups: [], students: [] }, true).subscribe();
    const options = httpStub.put.mock.calls[0][2] as { context: HttpContext };
    expect(options.context.has(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads eligibility quietly and only while there is a challenge id', () => {
    const current = signal<string | undefined>(undefined);
    const resource = service().getEligibility(() => current());
    TestBed.tick();
    expect(httpStub.get).not.toHaveBeenCalled();
    current.set(CHALLENGE);
    TestBed.tick();
    const [path, options] = httpStub.get.mock.calls[0] as [string, { context: HttpContext }];
    expect(path).toBe(ELIGIBILITY_PATH);
    expect(options.context.has(SKIP_ERROR_TOAST)).toBe(true);
    resource.destroy();
  });

  it('treats a failed eligibility read as no restriction', () => {
    httpStub.get.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    const resource = service().getEligibility(() => CHALLENGE);
    TestBed.tick();
    expect(resource.value()).toEqual({ eligible: true, reason: null });
    expect(resource.error()).toBeUndefined();
    resource.destroy();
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
