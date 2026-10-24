import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { ApiError, ProblemDetails } from '../../../core/models/problem-details.model';
import { CommunityStore } from './community.store';
import { CohortCommunity, CohortMe, Forum, isCommunityReadOnlyError } from './community.models';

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
      canCreateForums: true,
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

  describe('cohortColor', () => {
    it('is null while there is no community, and when the cohort has no color', () => {
      expect(store.cohortColor()).toBeNull();

      store.setCommunity(mockCommunity);
      expect(store.cohortColor()).toBeNull();

      store.setCommunity({ ...mockCommunity, cohortColor: null });
      expect(store.cohortColor()).toBeNull();
    });

    it('is the color the back sends', () => {
      store.setCommunity({ ...mockCommunity, cohortColor: '#3A86FF' });

      expect(store.cohortColor()).toBe('#3A86FF');
    });

    it.each(['blue', '#FFF', '3A86FF', '#3A86FFAA', ' #3A86FF', 'url(//evil.test/x)', '#3A86FF;x'])(
      'ignores %s: it ends in a style binding, so only #RRGGBB goes through',
      value => {
        store.setCommunity({ ...mockCommunity, cohortColor: value });

        expect(store.cohortColor()).toBeNull();
      },
    );
  });

  it('updates state and reacts to read-only status', () => {
    store.setCohortId(mockCohortId);
    store.setCommunity(mockCommunity);
    store.setMe({
      ...mockMe,
      permissions: { ...mockMe.permissions, canCreateForums: true },
    });

    expect(store.currentCohortId()).toBe(mockCohortId);
    expect(store.isReadOnly()).toBe(false);
    expect(store.canCreatePosts()).toBe(true);
    expect(store.canCreateForums()).toBe(true);

    // When community is archived
    store.setCommunity({ ...mockCommunity, status: 'READ_ONLY' });
    expect(store.isReadOnly()).toBe(true);
    expect(store.canCreatePosts()).toBe(false);
    expect(store.canCreateForums()).toBe(false);

    // When community is active but user is read-only
    store.setCommunity(mockCommunity);
    store.setMe({
      ...mockMe,
      isReadOnly: true,
      permissions: { ...mockMe.permissions, canCreateForums: true },
    });
    expect(store.isReadOnly()).toBe(true);
    expect(store.canCreatePosts()).toBe(false);
    expect(store.canCreateForums()).toBe(false);
  });

  it('sets read-only override via markReadOnly() upon 409 conflict', () => {
    store.setCohortId(mockCohortId);
    store.setCommunity(mockCommunity);
    store.setMe(mockMe);

    expect(store.isReadOnly()).toBe(false);
    expect(store.canCreatePosts()).toBe(true);

    store.markReadOnly();

    expect(store.isReadOnly()).toBe(true);
    expect(store.canCreatePosts()).toBe(false);
    expect(store.canCreateForums()).toBe(false);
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
    // Without a selection the fallback follows the server order of forums(), not displayOrder:
    // here the first non-archived forum as returned is f-2
    expect(store.selectedForum()?.title).toBe('Foro Práctico');

    // Select valid active forum
    store.setSelectedForumId('f-2');
    expect(store.selectedForum()?.title).toBe('Foro Práctico');

    // An archived forum stays selectable: it is listed and readable
    store.setSelectedForumId('f-archived');
    expect(store.selectedForum()?.title).toBe('Foro Viejo');

    // An unknown id falls back to the first active forum in server order (f-2 here)
    store.setSelectedForumId('f-1');
    expect(store.selectedForum()?.title).toBe('Foro General');
    store.setSelectedForumId('invalid-forum-id');
    expect(store.selectedForum()?.title).toBe('Foro Práctico');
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

    // With archived preferred forum -> archived forums are selectable, so it is kept
    store.applyCohortData({ me: mockMe, community: mockCommunity, forums }, 'f-archived');
    expect(store.selectedForumId()).toBe('f-archived');

    // With an unknown preferred forum -> falls back to the first active forum in server order
    store.applyCohortData({ me: mockMe, community: mockCommunity, forums }, 'f-unknown');
    expect(store.selectedForumId()).toBe('f-1');

    // Without preferred forum -> preserves the current selection if it still exists
    store.setSelectedForumId('f-2');
    store.applyCohortData({ me: mockMe, community: mockCommunity, forums });
    expect(store.selectedForumId()).toBe('f-2');

    // ... archived or not
    store.setSelectedForumId('f-archived');
    store.applyCohortData({ me: mockMe, community: mockCommunity, forums });
    expect(store.selectedForumId()).toBe('f-archived');

    // ... and falls back when the current selection no longer exists
    store.setSelectedForumId('f-gone');
    store.applyCohortData({ me: mockMe, community: mockCommunity, forums });
    expect(store.selectedForumId()).toBe('f-1');
  });

  describe('forum management', () => {
    const forum = (id: string, displayOrder: number, isArchived = false): Forum => ({
      id,
      cohortId: mockCohortId,
      title: `Foro ${id}`,
      description: null,
      displayOrder,
      isOfficial: true,
      isArchived,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    });

    const withCreateForums = (isReadOnly: boolean): CohortMe => ({
      ...mockMe,
      isReadOnly,
      permissions: { ...mockMe.permissions, canCreateForums: true },
    });

    it('keeps the server order in forums() without re-sorting', () => {
      const forums = [forum('b', 5), forum('a', 1), forum('c', 3, true)];
      store.setForums(forums);

      expect(store.forums().map(f => f.id)).toEqual(['b', 'a', 'c']);
    });

    it('canManageForums ignores read-only while canCreateForums requires an active community', () => {
      expect(store.canManageForums()).toBe(false);

      store.setMe(withCreateForums(false));
      store.setCommunity(mockCommunity);
      expect(store.canManageForums()).toBe(true);
      expect(store.canCreateForums()).toBe(true);

      store.setCommunity({ ...mockCommunity, status: 'READ_ONLY' });
      expect(store.canManageForums()).toBe(true);
      expect(store.canCreateForums()).toBe(false);

      store.setCommunity(mockCommunity);
      store.setMe(withCreateForums(true));
      expect(store.canManageForums()).toBe(true);
      expect(store.canCreateForums()).toBe(false);

      store.setMe(mockMe);
      expect(store.canManageForums()).toBe(false);
    });

    it('selectedForum falls back to the first forum when every forum is archived', () => {
      store.setForums([forum('x', 1, true), forum('y', 2, true)]);

      expect(store.selectedForum()?.id).toBe('x');
    });

    it('selectedForum is null without forums', () => {
      expect(store.selectedForum()).toBeNull();
    });

    it('selectedForum prefers the first non-archived forum in server order over archived ones', () => {
      store.setForums([forum('old', 0, true), forum('a', 1), forum('b', 2)]);

      expect(store.selectedForum()?.id).toBe('a');
    });

    it('applyCohortData selects the fallback forum when nothing is selected', () => {
      store.applyCohortData({
        me: mockMe,
        community: mockCommunity,
        forums: [forum('old', 0, true), forum('a', 1)],
      });

      expect(store.selectedForumId()).toBe('a');
    });

    it('applyCohortData with only archived forums selects the first one', () => {
      store.applyCohortData({
        me: mockMe,
        community: mockCommunity,
        forums: [forum('x', 1, true), forum('y', 2, true)],
      });

      expect(store.selectedForumId()).toBe('x');
    });

    it('applyCohortData with no forums clears the selection', () => {
      store.setSelectedForumId('f-1');
      store.applyCohortData({ me: mockMe, community: mockCommunity, forums: [] });

      expect(store.selectedForumId()).toBeNull();
      expect(store.selectedForum()).toBeNull();
    });

    describe('replaceForums', () => {
      it('replaces the list and keeps the selection while the forum still exists', () => {
        store.setForums([forum('a', 1), forum('b', 2)]);
        store.setSelectedForumId('b');

        store.replaceForums([forum('b', 1), forum('a', 2), forum('c', 3)]);

        expect(store.forums().map(f => f.id)).toEqual(['b', 'a', 'c']);
        expect(store.selectedForumId()).toBe('b');
      });

      it('keeps an archived forum selected', () => {
        store.setForums([forum('a', 1), forum('b', 2)]);
        store.setSelectedForumId('b');

        store.replaceForums([forum('a', 1), forum('b', 2, true)]);

        expect(store.selectedForumId()).toBe('b');
        expect(store.selectedForum()?.isArchived).toBe(true);
      });

      it('falls back to the first non-archived forum when the selection disappears', () => {
        store.setForums([forum('a', 1), forum('b', 2)]);
        store.setSelectedForumId('b');

        store.replaceForums([forum('z', 0, true), forum('a', 1)]);

        expect(store.selectedForumId()).toBe('a');
      });

      it('selects the first forum when all are archived and the selection disappears', () => {
        store.setSelectedForumId('gone');

        store.replaceForums([forum('x', 1, true), forum('y', 2, true)]);

        expect(store.selectedForumId()).toBe('x');
      });

      it('clears the selection when the new list is empty', () => {
        store.setSelectedForumId('a');

        store.replaceForums([]);

        expect(store.selectedForumId()).toBeNull();
      });
    });
  });

  it('resets state properly including read-only override', () => {
    store.setCohortId(mockCohortId);
    store.setCommunity(mockCommunity);
    store.markReadOnly();
    expect(store.isReadOnly()).toBe(true);

    store.reset();

    expect(store.currentCohortId()).toBeNull();
    expect(store.community()).toBeNull();
    expect(store.isReadOnly()).toBe(false);
  });

  describe('isCommunityReadOnlyError helper', () => {
    it('returns true for ApiError with slug community-read-only', () => {
      const problem: ProblemDetails = {
        type: 'https://api.tpi.com/errors/community-read-only',
        title: 'Community Read Only',
        status: 409,
        detail: 'The community is archived',
        instance: '/api/community/posts',
        requestId: 'req-1',
      };
      const apiError = new ApiError(problem, 'community-read-only');
      expect(isCommunityReadOnlyError(apiError)).toBe(true);
    });

    it('returns true for HttpErrorResponse with status 409 and community-read-only type', () => {
      const httpError = new HttpErrorResponse({
        status: 409,
        error: {
          type: 'https://api.tpi.com/errors/community-read-only',
          title: 'Community is archived',
        },
      });
      expect(isCommunityReadOnlyError(httpError)).toBe(true);
    });

    it('returns true for an object with status 409 and slug community-read-only', () => {
      const err = { status: 409, slug: 'community-read-only' };
      expect(isCommunityReadOnlyError(err)).toBe(true);
    });

    it('returns false for other 409 conflicts or different status codes', () => {
      const conflictError = new HttpErrorResponse({
        status: 409,
        error: { type: 'https://api.tpi.com/errors/edit-conflict' },
      });
      expect(isCommunityReadOnlyError(conflictError)).toBe(false);

      const serverError = new HttpErrorResponse({ status: 500 });
      expect(isCommunityReadOnlyError(serverError)).toBe(false);

      expect(isCommunityReadOnlyError(null)).toBe(false);
      expect(isCommunityReadOnlyError(undefined)).toBe(false);
      expect(isCommunityReadOnlyError('some error')).toBe(false);
    });
  });
});
