import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { CommunityService } from './community.service';
import { CohortCommunity, CohortMe, Forum } from './community.models';

describe('CommunityService', () => {
  let service: CommunityService;
  let httpMock: { get: ReturnType<typeof vi.fn> };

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
    userId: 'user-1',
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
      id: 'forum-1',
      cohortId: mockCohortId,
      title: 'General',
      description: 'Consultas generales',
      displayOrder: 1,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 'teacher-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
  ];

  beforeEach(() => {
    httpMock = {
      get: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [CommunityService, { provide: HttpGenericService, useValue: httpMock }],
    });

    service = TestBed.inject(CommunityService);
  });

  it('calls GET /community/cohorts/{cohortId}', () => {
    httpMock.get.mockReturnValue(of(mockCommunity));

    let result: CohortCommunity | undefined;
    service.getCommunity(mockCohortId).subscribe(data => (result = data));

    expect(httpMock.get).toHaveBeenCalledWith(`/community/cohorts/${mockCohortId}`);
    expect(result).toEqual(mockCommunity);
  });

  it('calls GET /community/cohorts/{cohortId}/me', () => {
    httpMock.get.mockReturnValue(of(mockMe));

    let result: CohortMe | undefined;
    service.getMe(mockCohortId).subscribe(data => (result = data));

    expect(httpMock.get).toHaveBeenCalledWith(`/community/cohorts/${mockCohortId}/me`);
    expect(result).toEqual(mockMe);
  });

  it('calls GET /community/cohorts/{cohortId}/forums', () => {
    httpMock.get.mockReturnValue(of(mockForums));

    let result: Forum[] | undefined;
    service.getForums(mockCohortId).subscribe(data => (result = data));

    expect(httpMock.get).toHaveBeenCalledWith(`/community/cohorts/${mockCohortId}/forums`);
    expect(result).toEqual(mockForums);
  });

  it('loads full cohort context via loadCohortData', () => {
    httpMock.get.mockImplementation((url: string) => {
      if (url.endsWith('/me')) return of(mockMe);
      if (url.endsWith('/forums')) return of(mockForums);
      return of(mockCommunity);
    });

    let result: { me: CohortMe; community: CohortCommunity; forums: Forum[] } | undefined;
    service.loadCohortData(mockCohortId).subscribe(data => (result = data));

    expect(result).toEqual({
      me: mockMe,
      community: mockCommunity,
      forums: mockForums,
    });
  });
});
