import '@angular/compiler';
import { Injector } from '@angular/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  AttachmentDownloadUrl,
  CohortCommunity,
  CohortMe,
  Forum,
  PostDetail,
  ThreadAnswer,
  VoteResponse,
} from './community.models';
import { CommunityService } from './community.service';

describe('CommunityService', () => {
  let service: CommunityService;
  let httpMock: {
    get: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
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
      put: vi.fn(),
      post: vi.fn(),
      delete: vi.fn(),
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

  it('fetches post thread with pagination parameters', () => {
    const mockPostDetail: PostDetail = {
      id: 'p-1',
      cohortId: mockCohortId,
      forumId: 'f-1',
      authorUserId: 'u-1',
      author: { userId: 'u-1', displayName: 'Ada Lovelace' },
      postType: 'QUESTION',
      challengeId: null,
      title: '¿Cómo funciona la recursión?',
      contentMarkdown: 'Tengo dudas con el caso base...',
      status: 'OPEN',
      canonicalPostId: null,
      score: 5,
      upvotesCount: 6,
      downvotesCount: 1,
      myVote: 1,
      answersCount: 1,
      viewsCount: 42,
      isFeatured: false,
      isTeacherValidated: false,
      isDeleted: false,
      createdAt: '2026-10-19T10:00:00Z',
      updatedAt: '2026-10-19T10:00:00Z',
      tags: [{ id: 1, name: 'Recursión', slug: 'recursion' }],
      attachments: [],
      comments: [],
      answers: [],
      page: 0,
      size: 50,
      totalAnswers: 0,
      totalPages: 0,
    };
    httpMock.get.mockReturnValue(of(mockPostDetail));

    let result: PostDetail | undefined;
    service.getPostThread('p-1', 1, 20).subscribe(res => {
      result = res;
    });

    expect(httpMock.get).toHaveBeenCalledWith('/community/posts/p-1', {
      params: { page: 1, size: 20 },
    });
    expect(result).toEqual(mockPostDetail);
  });

  it('submits a new answer to a post thread', () => {
    const mockAnswer: ThreadAnswer = {
      id: 'a-1',
      postId: 'p-1',
      authorUserId: 'u-2',
      author: { userId: 'u-2', displayName: 'Grace Hopper' },
      contentMarkdown: 'El caso base detiene las llamadas recursivas.',
      score: 0,
      upvotesCount: 0,
      downvotesCount: 0,
      myVote: 0,
      isAccepted: false,
      isTeacherValidated: false,
      isHidden: false,
      isDeleted: false,
      createdAt: '2026-10-19T11:00:00Z',
      updatedAt: '2026-10-19T11:00:00Z',
    };
    httpMock.post.mockReturnValue(of(mockAnswer));

    let result: ThreadAnswer | undefined;
    service.createAnswer('p-1', mockAnswer.contentMarkdown!).subscribe(res => {
      result = res;
    });

    expect(httpMock.post).toHaveBeenCalledWith('/community/posts/p-1/answers', {
      contentMarkdown: mockAnswer.contentMarkdown,
    });
    expect(result).toEqual(mockAnswer);
  });

  it('accepts an answer and returns updated post detail', () => {
    const mockPostDetail: Partial<PostDetail> = {
      id: 'p-1',
      status: 'SOLVED',
    };
    httpMock.post.mockReturnValue(of(mockPostDetail));

    let result: PostDetail | undefined;
    service.acceptAnswer('a-1', 0, 50).subscribe(res => {
      result = res;
    });

    expect(httpMock.post).toHaveBeenCalledWith('/community/answers/a-1/accept', null, {
      params: { page: 0, size: 50 },
    });
    expect(result?.status).toBe('SOLVED');
  });

  it('fetches pre-signed download URL for an attachment', () => {
    const mockDownloadUrl: AttachmentDownloadUrl = {
      url: 'https://garage.example.com/attachments/cohort-1/post-1/file.png?signed=true',
      expiresAt: '2026-10-21T18:00:00Z',
    };
    httpMock.get.mockReturnValue(of(mockDownloadUrl));

    let result: AttachmentDownloadUrl | undefined;
    service.getAttachmentDownloadUrl('att-1').subscribe(res => {
      result = res;
    });

    expect(httpMock.get).toHaveBeenCalledWith('/community/attachments/att-1/download-url');
    expect(result).toEqual(mockDownloadUrl);
  });

  it('deletes an attachment by id', () => {
    httpMock.delete.mockReturnValue(of(undefined));

    let completed = false;
    service.deleteAttachment('att-1').subscribe({
      next: () => {
        completed = true;
      },
    });

    expect(httpMock.delete).toHaveBeenCalledWith('/community/attachments/att-1');
    expect(completed).toBe(true);
  });
});
