import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { beforeEach, describe, expect, it } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { CommunityStore } from './community.store';
import { CohortCommunity, CohortMe, Forum } from './community.models';

describe('CommunityStore', () => {
  let store: CommunityStore;

  const mockCohortId = 'cohort-abc-123';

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

  const mockCommunity: CohortCommunity = {
    id: 'comm-1',
    cohortId: mockCohortId,
    courseBaseId: 'base-1',
    name: 'Comunidad Programación IV',
    status: 'ACTIVE',
    createdAt: '2026-10-19T00:00:00Z',
    archivedAt: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CommunityStore],
    });
    store = TestBed.inject(CommunityStore);
  });

  it('initializes with default empty state', () => {
    expect(store.currentCohortId()).toBeNull();
    expect(store.community()).toBeNull();
    expect(store.me()).toBeNull();
    expect(store.forums()).toEqual([]);
    expect(store.selectedForumId()).toBeNull();
    expect(store.isReadOnly()).toBe(false);
  });

  it('updates state and reacts to read-only status', () => {
    store.setCohortId(mockCohortId);
    store.setCommunity(mockCommunity);
    store.setMe(mockMe);

    expect(store.currentCohortId()).toBe(mockCohortId);
    expect(store.isReadOnly()).toBe(false);
    expect(store.canCreatePosts()).toBe(true);

    // When community is archived
    store.setCommunity({ ...mockCommunity, status: 'READ_ONLY' });
    expect(store.isReadOnly()).toBe(true);
    expect(store.canCreatePosts()).toBe(false);
  });

  it('manages forums and computes active forums sorted by displayOrder', () => {
    const forums: Forum[] = [
      {
        id: 'f-2',
        cohortId: mockCohortId,
        title: 'Foro Práctico',
        description: null,
        displayOrder: 2,
        isOfficial: true,
        isArchived: false,
        createdByUserId: 'u-1',
        createdAt: '2026-10-19T00:00:00Z',
      },
      {
        id: 'f-1',
        cohortId: mockCohortId,
        title: 'Foro General',
        description: null,
        displayOrder: 1,
        isOfficial: true,
        isArchived: false,
        createdByUserId: 'u-1',
        createdAt: '2026-10-19T00:00:00Z',
      },
      {
        id: 'f-archived',
        cohortId: mockCohortId,
        title: 'Foro Viejo',
        description: null,
        displayOrder: 0,
        isOfficial: true,
        isArchived: true,
        createdByUserId: 'u-1',
        createdAt: '2026-10-19T00:00:00Z',
      },
    ];

    store.setForums(forums);

    expect(store.activeForums().map(f => f.id)).toEqual(['f-1', 'f-2']);
    // Fallback to first active forum when selectedForumId is null
    expect(store.selectedForum()?.title).toBe('Foro General');

    // Select valid active forum
    store.setSelectedForumId('f-2');
    expect(store.selectedForum()?.title).toBe('Foro Práctico');

    // Select archived or invalid forum -> falls back to first active forum
    store.setSelectedForumId('f-archived');
    expect(store.selectedForum()?.title).toBe('Foro General');

    store.setSelectedForumId('invalid-forum-id');
    expect(store.selectedForum()?.title).toBe('Foro General');
  });

  it('applies cohort data and sets preferred active forum with fallback', () => {
    const forums: Forum[] = [
      {
        id: 'f-1',
        cohortId: mockCohortId,
        title: 'Foro General',
        description: null,
        displayOrder: 1,
        isOfficial: true,
        isArchived: false,
        createdByUserId: 'u-1',
        createdAt: '2026-10-19T00:00:00Z',
      },
      {
        id: 'f-2',
        cohortId: mockCohortId,
        title: 'Foro Práctico',
        description: null,
        displayOrder: 2,
        isOfficial: true,
        isArchived: false,
        createdByUserId: 'u-1',
        createdAt: '2026-10-19T00:00:00Z',
      },
      {
        id: 'f-archived',
        cohortId: mockCohortId,
        title: 'Foro Viejo',
        description: null,
        displayOrder: 0,
        isOfficial: true,
        isArchived: true,
        createdByUserId: 'u-1',
        createdAt: '2026-10-19T00:00:00Z',
      },
    ];

    // With valid preferred forum
    store.applyCohortData({ me: mockMe, community: mockCommunity, forums }, 'f-2');
    expect(store.community()).toEqual(mockCommunity);
    expect(store.me()).toEqual(mockMe);
    expect(store.forums()).toEqual(forums);
    expect(store.selectedForumId()).toBe('f-2');

    // With archived preferred forum -> falls back to first active
    store.applyCohortData({ me: mockMe, community: mockCommunity, forums }, 'f-archived');
    expect(store.selectedForumId()).toBe('f-1');

    // Without preferred forum -> preserves existing if active
    store.setSelectedForumId('f-2');
    store.applyCohortData({ me: mockMe, community: mockCommunity, forums });
    expect(store.selectedForumId()).toBe('f-2');
  });

  it('resets state properly', () => {
    store.setCohortId(mockCohortId);
    store.setCommunity(mockCommunity);
    store.reset();

    expect(store.currentCohortId()).toBeNull();
    expect(store.community()).toBeNull();
  });
});
