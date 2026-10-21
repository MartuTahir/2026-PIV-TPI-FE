import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortMe, Forum, PostResponse } from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import { SubmitPostEvent } from '../../ui/post-editor/post-editor.component';
import { PostEditorPageComponent } from './post-editor-page.component';

describe('PostEditorPageComponent', () => {
  let fixture: ComponentFixture<PostEditorPageComponent>;
  let component: PostEditorPageComponent;
  let communityServiceMock: { createPost: ReturnType<typeof vi.fn> };
  let store: InstanceType<typeof CommunityStore>;
  let routerMock: { navigate: ReturnType<typeof vi.fn> };
  let toastMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let activatedRouteMock: {
    snapshot: {
      paramMap: { get: ReturnType<typeof vi.fn> };
      queryParamMap: { get: ReturnType<typeof vi.fn> };
    };
    parent?: { snapshot: { paramMap: { get: ReturnType<typeof vi.fn> } } };
  };

  const mockMe: CohortMe = {
    userId: 'u-1',
    cohortId: 'cohort-100',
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
      cohortId: 'cohort-100',
      title: 'Dudas generales',
      description: 'Consultas',
      displayOrder: 1,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'f-2',
      cohortId: 'cohort-100',
      title: 'Desafíos prácticos',
      description: 'Soluciones',
      displayOrder: 2,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
  ];

  const mockPostResponse: PostResponse = {
    id: 'post-1',
    forumId: 'f-1',
    cohortId: 'cohort-100',
    postType: 'QUESTION',
    status: 'OPEN',
    title: 'Pregunta sobre grafos',
    contentMarkdown: 'Explicación detallada...',
    authorUserId: 'u-99',
    challengeId: null,
    score: 0,
    answersCount: 0,
    tags: [{ id: 1, name: 'grafos', slug: 'grafos' }],
    createdAt: '2026-10-21T12:00:00Z',
  };

  beforeEach(async () => {
    communityServiceMock = {
      createPost: vi.fn().mockReturnValue(of(mockPostResponse)),
    };

    routerMock = {
      navigate: vi.fn().mockResolvedValue(true),
    };

    toastMock = {
      success: vi.fn(),
      error: vi.fn(),
    };

    activatedRouteMock = {
      snapshot: {
        paramMap: { get: vi.fn().mockReturnValue(null) },
        queryParamMap: { get: vi.fn().mockReturnValue(null) },
      },
      parent: {
        snapshot: {
          paramMap: {
            get: vi
              .fn()
              .mockImplementation((k: string) => (k === 'cohortId' ? 'cohort-100' : null)),
          },
        },
      },
    };

    await TestBed.configureTestingModule({
      imports: [PostEditorPageComponent],
      providers: [
        provideSpanishI18n(),
        CommunityStore,
        { provide: CommunityService, useValue: communityServiceMock },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: activatedRouteMock },
        { provide: ToastService, useValue: toastMock },
      ],
    }).compileComponents();

    store = TestBed.inject(CommunityStore);
    store.applyCohortData({
      me: mockMe,
      community: {
        id: 'comm-1',
        cohortId: 'cohort-100',
        courseBaseId: 'course-1',
        name: 'Comunidad Cohorte 100',
        status: 'ACTIVE',
        createdAt: '2026-10-19T00:00:00Z',
        archivedAt: null,
      },
      forums: mockForums,
    });

    fixture = TestBed.createComponent(PostEditorPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('initializes forums from store and resolves cohortId from parent route', () => {
    expect(component.cohortId()).toBe('cohort-100');
    expect(component.forums().length).toBe(2);
    expect(component.initialType()).toBe('QUESTION');
  });

  it('preselects forum and resolution post type when query parameters are present in URL', () => {
    activatedRouteMock.snapshot.queryParamMap.get = vi.fn().mockImplementation((key: string) => {
      if (key === 'foro') return 'f-2';
      if (key === 'tipo') return 'resolution';
      return null;
    });

    const queryFixture = TestBed.createComponent(PostEditorPageComponent);
    const queryComponent = queryFixture.componentInstance;
    queryFixture.detectChanges();

    expect(queryComponent.selectedForumId()).toBe('f-2');
    expect(queryComponent.initialType()).toBe('CHALLENGE_RESOLUTION');
  });

  it('submits a valid QUESTION, invokes service, toasts success, and navigates to community feed', () => {
    const payload: SubmitPostEvent = {
      forumId: 'f-1',
      postType: 'QUESTION',
      challengeId: null,
      title: '¿Cómo implementar DFS en Java?',
      contentMarkdown: 'Tengo una duda con el algoritmo...',
      tags: ['java', 'dfs'],
    };

    component.onSubmit(payload);

    expect(communityServiceMock.createPost).toHaveBeenCalledWith('f-1', {
      postType: 'QUESTION',
      challengeId: null,
      title: '¿Cómo implementar DFS en Java?',
      contentMarkdown: 'Tengo una duda con el algoritmo...',
      tags: ['java', 'dfs'],
    });

    expect(toastMock.success).toHaveBeenCalledWith(
      expect.stringContaining('Publicación creada'),
      expect.stringContaining('pregunta ha sido publicada'),
    );

    expect(routerMock.navigate).toHaveBeenCalledWith(['/courses', 'cohort-100', 'community'], {
      queryParams: { foro: 'f-1' },
    });
  });

  it('submits a valid CHALLENGE_RESOLUTION with challengeId, and toasts resolution message', () => {
    const payload: SubmitPostEvent = {
      forumId: 'f-2',
      postType: 'CHALLENGE_RESOLUTION',
      challengeId: '123e4567-e89b-12d3-a456-426614174000',
      title: 'Mi solución en Java con Dijkstra',
      contentMarkdown: 'Comparto mi código...',
      tags: ['java', 'dijkstra'],
    };

    component.onSubmit(payload);

    expect(communityServiceMock.createPost).toHaveBeenCalledWith('f-2', {
      postType: 'CHALLENGE_RESOLUTION',
      challengeId: '123e4567-e89b-12d3-a456-426614174000',
      title: 'Mi solución en Java con Dijkstra',
      contentMarkdown: 'Comparto mi código...',
      tags: ['java', 'dijkstra'],
    });

    expect(toastMock.success).toHaveBeenCalledWith(
      expect.stringContaining('Publicación creada'),
      expect.stringContaining('resolución ha sido publicada'),
    );
  });

  it('handles backend 403 resolution-not-allowed-yet error and exposes user-friendly message', () => {
    const errorResponse = new HttpErrorResponse({
      status: 403,
      error: {
        type: 'https://api.tpi.com/errors/resolution-not-allowed-yet',
        title: 'Forbidden',
        detail: 'User has not closed attempt yet',
      },
    });

    communityServiceMock.createPost.mockReturnValue(throwError(() => errorResponse));

    const payload: SubmitPostEvent = {
      forumId: 'f-2',
      postType: 'CHALLENGE_RESOLUTION',
      challengeId: '123e4567-e89b-12d3-a456-426614174000',
      title: 'Resolución de desafío',
      contentMarkdown: 'Código...',
      tags: ['java'],
    };

    component.onSubmit(payload);

    expect(component.loading()).toBe(false);
    expect(component.serverError()).toContain(
      'No podés publicar una resolución hasta que hayas cerrado tu intento',
    );
    expect(routerMock.navigate).not.toHaveBeenCalled();
  });

  it('handles backend 422 challenge-not-found error', () => {
    const errorResponse = new HttpErrorResponse({
      status: 422,
      error: {
        type: 'https://api.tpi.com/errors/challenge-not-found',
        title: 'Unprocessable Entity',
      },
    });

    communityServiceMock.createPost.mockReturnValue(throwError(() => errorResponse));

    const payload: SubmitPostEvent = {
      forumId: 'f-2',
      postType: 'CHALLENGE_RESOLUTION',
      challengeId: '123e4567-e89b-12d3-a456-426614174000',
      title: 'Resolución de desafío',
      contentMarkdown: 'Código...',
      tags: ['java'],
    };

    component.onSubmit(payload);

    expect(component.loading()).toBe(false);
    expect(component.serverError()).toContain('El desafío especificado no existe en el catálogo');
  });

  it('handles backend 409 community-read-only error', () => {
    const errorResponse = new HttpErrorResponse({
      status: 409,
      error: {
        type: 'https://api.tpi.com/errors/community-read-only',
        title: 'Conflict',
      },
    });

    communityServiceMock.createPost.mockReturnValue(throwError(() => errorResponse));

    const payload: SubmitPostEvent = {
      forumId: 'f-1',
      postType: 'QUESTION',
      challengeId: null,
      title: 'Pregunta en comunidad archivada',
      contentMarkdown: 'Texto...',
      tags: ['duda'],
    };

    component.onSubmit(payload);

    expect(component.loading()).toBe(false);
    expect(component.serverError()).toContain('La comunidad está archivada');
  });

  it('navigates back to community feed upon cancellation', () => {
    component.onCancel();
    expect(routerMock.navigate).toHaveBeenCalledWith(['/courses', 'cohort-100', 'community']);
  });
});
