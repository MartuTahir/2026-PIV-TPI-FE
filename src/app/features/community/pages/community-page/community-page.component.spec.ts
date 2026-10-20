import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { CohortCommunity, CohortMe, Forum } from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import { CommunityPageComponent } from './community-page.component';

describe('CommunityPageComponent', () => {
  let component: CommunityPageComponent;
  let fixture: ComponentFixture<CommunityPageComponent>;
  let store: CommunityStore;
  let router: Router;
  let communityService: {
    getCommunity: ReturnType<typeof vi.fn>;
    getMe: ReturnType<typeof vi.fn>;
    getForums: ReturnType<typeof vi.fn>;
    loadCohortData: ReturnType<typeof vi.fn>;
  };

  const mockCohortId = 'c-100';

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
      description: 'Consultas generales del curso',
      displayOrder: 1,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 't-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'f-2',
      cohortId: mockCohortId,
      title: 'Dudas TP',
      description: 'Consultas sobre el TP',
      displayOrder: 2,
      isOfficial: false,
      isArchived: false,
      createdByUserId: 't-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
  ];

  beforeEach(async () => {
    communityService = {
      getCommunity: vi.fn().mockReturnValue(of(mockCommunity)),
      getMe: vi.fn().mockReturnValue(of(mockMe)),
      getForums: vi.fn().mockReturnValue(of(mockForums)),
      loadCohortData: vi.fn().mockReturnValue(
        of({
          me: mockMe,
          community: mockCommunity,
          forums: mockForums,
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [CommunityPageComponent],
      providers: [
        CommunityStore,
        { provide: CommunityService, useValue: communityService },
        provideRouter([]),
        provideFakeI18n(),
      ],
    }).compileComponents();

    store = TestBed.inject(CommunityStore);
    router = TestBed.inject(Router);

    store.reset();
    store.setCohortId(mockCohortId);
    store.setCommunity(mockCommunity);
    store.setMe(mockMe);
    store.setForums(mockForums);

    fixture = TestBed.createComponent(CommunityPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders community name and help-hint component', () => {
    const root = fixture.nativeElement as HTMLElement;
    const title = root.querySelector('generic-title');
    expect(title?.textContent).toContain('Comunidad Programación IV');

    const helpHint = root.querySelector('app-help-hint');
    expect(helpHint).toBeTruthy();
  });

  it('shows read-only callout when community is archived', () => {
    store.setCommunity({ ...mockCommunity, status: 'READ_ONLY' });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const callout = root.querySelector('generic-callout');
    expect(callout).toBeTruthy();
  });

  it('updates selectedForumId and navigates with query param on forum selection', () => {
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.onForumSelected('f-1');

    expect(store.selectedForumId()).toBe('f-1');
    expect(navigateSpy).toHaveBeenCalled();
  });

  it('renders empty state when there are no forums', () => {
    store.setForums([]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const emptyState = root.querySelector('generic-empty-state');
    expect(emptyState).toBeTruthy();
  });

  it('renders error state with retry button when error signal is set', () => {
    store.setError('community.errorState');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const retryButton = root.querySelector('generic-empty-state button[action]');
    expect(retryButton).toBeTruthy();
  });

  it('invokes loadCohortData and clears error on retry', () => {
    store.setError('community.errorState');
    fixture.detectChanges();

    component.retry();

    expect(communityService.loadCohortData).toHaveBeenCalledWith(mockCohortId);
    expect(store.error()).toBeNull();
  });

  it('initializes selectedForumId from query param when present', () => {
    TestBed.resetTestingModule();

    TestBed.configureTestingModule({
      imports: [CommunityPageComponent],
      providers: [
        CommunityStore,
        { provide: CommunityService, useValue: communityService },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({ foro: 'f-2' }),
            },
          },
        },
        provideFakeI18n(),
      ],
    });

    const testStore = TestBed.inject(CommunityStore);
    testStore.reset();
    testStore.setCohortId(mockCohortId);
    testStore.setCommunity(mockCommunity);
    testStore.setMe(mockMe);
    testStore.setForums(mockForums);

    const testFixture = TestBed.createComponent(CommunityPageComponent);
    testFixture.detectChanges();

    expect(testStore.selectedForumId()).toBe('f-2');
  });
});
