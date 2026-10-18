import { Injector } from '@angular/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { CohortCommunity, CohortMe, Forum, VoteResponse } from './community.models';
import { CommunityService } from './community.service';

describe('CommunityService', () => {
  let service: CommunityService;
  let httpMock: { get: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };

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
      put: vi.fn(),
    };

    const injector = Injector.create({
      providers: [
        CommunityService,
        {
          provide: HttpGenericService,
          useValue: httpMock,
        },
      ],
    });

    service = injector.get(CommunityService);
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

  it('calls PUT /community/posts/{postId}/vote with expected value', () => {
    const mockVoteResponse: VoteResponse = {
      score: 1,
      upvotesCount: 1,
      downvotesCount: 0,
      myVote: 1,
    };
    httpMock.put.mockReturnValue(of(mockVoteResponse));

    let response: VoteResponse | undefined;
    service.votePost('post-123', 1).subscribe(res => {
      response = res;
    });

    expect(httpMock.put).toHaveBeenCalledWith('/community/posts/post-123/vote', { value: 1 });
    expect(response).toEqual(mockVoteResponse);
  });

  it('calls PUT /community/answers/{answerId}/vote with expected value', () => {
    const mockVoteResponse: VoteResponse = {
      score: -1,
      upvotesCount: 0,
      downvotesCount: 1,
      myVote: -1,
    };
    httpMock.put.mockReturnValue(of(mockVoteResponse));

    let response: VoteResponse | undefined;
    service.voteAnswer('answer-456', -1).subscribe(res => {
      response = res;
    });

    expect(httpMock.put).toHaveBeenCalledWith('/community/answers/answer-456/vote', { value: -1 });
    expect(response?.myVote).toBe(-1);
  });
});
