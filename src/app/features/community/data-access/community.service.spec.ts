import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { HttpContext } from '@angular/common/http';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { CommunityService } from './community.service';
import { CohortCommunity, CohortMe, Forum } from './community.models';

/** Arguments HttpGenericService.post / patch receive. */
type MutationCall = [string, unknown, { context: HttpContext }];

describe('CommunityService', () => {
  let service: CommunityService;
  let httpMock: {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
  };

  const mockCohortId = 'c1234567-89ab-cdef-0123-456789abcdef';

  const mockCommunity: CohortCommunity = {
    id: 'comm-1',
    cohortId: mockCohortId,
    courseBaseId: 'base-1',
    name: 'Comunidad Programación IV',
    status: 'ACTIVE',
    createdAt: '2026-10-19T00:00:00Z',
    archivedAt: null,
  };

  const mockMe: CohortMe = {
    userId: 'u-1',
    cohortId: mockCohortId,
    cohortRole: 'STUDENT',
    isCohortModerator: false,
    isReadOnly: false,
    permissions: {
      canCreatePosts: true,
      canReply: true,
      canVote: true,
      canEditTagsAndTitles: false,
      canCloseQuestions: false,
      canMarkDuplicates: false,
      canHideContent: false,
      canManageReports: false,
      canValidateOfficially: false,
      canLockPosts: false,
      canFeaturePosts: false,
      canAssignModerators: false,
      canViewAudit: false,
      canCreateForums: false,
    },
  };

  const mockForums: Forum[] = [
    {
      id: 'f-1',
      cohortId: mockCohortId,
      title: 'General',
      description: null,
      displayOrder: 1,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
  ];

  beforeEach(() => {
    httpMock = {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        CommunityService,
        {
          provide: HttpGenericService,
          useValue: httpMock,
        },
      ],
    });

    service = TestBed.inject(CommunityService);
  });

  it('fetches community by cohortId', () => {
    httpMock.get.mockReturnValue(of(mockCommunity));

    service.getCommunity(mockCohortId).subscribe(data => {
      expect(data).toEqual(mockCommunity);
    });

    expect(httpMock.get).toHaveBeenCalledWith(`/community/cohorts/${mockCohortId}`);
  });

  it('fetches me contextual permissions by cohortId', () => {
    httpMock.get.mockReturnValue(of(mockMe));

    service.getMe(mockCohortId).subscribe(data => {
      expect(data).toEqual(mockMe);
    });

    expect(httpMock.get).toHaveBeenCalledWith(`/community/cohorts/${mockCohortId}/me`);
  });

  it('fetches forums list by cohortId', () => {
    httpMock.get.mockReturnValue(of(mockForums));

    service.getForums(mockCohortId).subscribe(data => {
      expect(data).toEqual(mockForums);
    });

    expect(httpMock.get).toHaveBeenCalledWith(`/community/cohorts/${mockCohortId}/forums`);
  });

  it('loads entire cohort data via forkJoin', () => {
    httpMock.get.mockImplementation((url: string) => {
      if (url.endsWith('/me')) return of(mockMe);
      if (url.endsWith('/forums')) return of(mockForums);
      return of(mockCommunity);
    });

    service.loadCohortData(mockCohortId).subscribe(bundle => {
      expect(bundle).toEqual({
        community: mockCommunity,
        me: mockMe,
        forums: mockForums,
      });
    });

    expect(httpMock.get).toHaveBeenCalledTimes(3);
  });

  it('creates a forum with POST on the cohort forums collection', () => {
    httpMock.post.mockReturnValue(of(mockForums[0]));
    const request = { title: 'General', description: 'Dudas', displayOrder: 2 };
    let created: Forum | undefined;

    service.createForum(mockCohortId, request).subscribe(forum => (created = forum));

    expect(created).toEqual(mockForums[0]);
    expect(httpMock.post).toHaveBeenCalledTimes(1);
    const [url, body, options] = httpMock.post.mock.calls[0] as MutationCall;
    expect(url).toBe(`/community/cohorts/${mockCohortId}/forums`);
    expect(body).toEqual(request);
    // The form shows the error inline, so the global toast must not fire as well
    expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('updates a forum with PATCH on the forum resource', () => {
    httpMock.patch.mockReturnValue(of(mockForums[0]));
    const request = { title: 'Nuevo', isArchived: true };
    let updated: Forum | undefined;

    service.updateForum('f-1', request).subscribe(forum => (updated = forum));

    expect(updated).toEqual(mockForums[0]);
    expect(httpMock.patch).toHaveBeenCalledTimes(1);
    const [url, body, options] = httpMock.patch.mock.calls[0] as MutationCall;
    expect(url).toBe('/community/forums/f-1');
    expect(body).toEqual(request);
    expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});
