import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { CommunityService } from './community.service';
import { CohortCommunity, CohortMe, Forum } from './community.models';

describe('CommunityService', () => {
  let service: CommunityService;
  let httpMock: {
    get: ReturnType<typeof vi.fn>;
    post?: ReturnType<typeof vi.fn>;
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

  it('posts a new question or challenge resolution to the forum', () => {
    httpMock.post = vi.fn().mockReturnValue(
      of({
        id: 'post-1',
        forumId: 'f-1',
        cohortId: mockCohortId,
        authorUserId: 'u-1',
        postType: 'CHALLENGE_RESOLUTION',
        challengeId: 'ch-1',
        title: 'Resolución de desafío 1',
        contentMarkdown: '# Mi solución',
        status: 'OPEN',
        score: 0,
        answersCount: 0,
        createdAt: '2026-10-21T18:00:00Z',
        tags: [{ id: 1, name: 'java', slug: 'java' }],
      }),
    );

    service
      .createPost('f-1', {
        title: 'Resolución de desafío 1',
        contentMarkdown: '# Mi solución',
        tags: ['java'],
        postType: 'CHALLENGE_RESOLUTION',
        challengeId: 'ch-1',
      })
      .subscribe(res => {
        expect(res.id).toBe('post-1');
        expect(res.postType).toBe('CHALLENGE_RESOLUTION');
      });

    expect(httpMock.post).toHaveBeenCalledWith(
      '/community/forums/f-1/posts',
      {
        title: 'Resolución de desafío 1',
        contentMarkdown: '# Mi solución',
        tags: ['java'],
        postType: 'CHALLENGE_RESOLUTION',
        challengeId: 'ch-1',
      },
      expect.any(Object),
    );
  });
});
