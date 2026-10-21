import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { PostDetail, ThreadAnswer } from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import { ThreadPageComponent } from './thread-page.component';

describe('ThreadPageComponent', () => {
  let component: ThreadPageComponent;
  let fixture: ComponentFixture<ThreadPageComponent>;
  let store: CommunityStore;
  let communityService: {
    getPostThread: ReturnType<typeof vi.fn>;
    createAnswer: ReturnType<typeof vi.fn>;
    acceptAnswer: ReturnType<typeof vi.fn>;
    votePost: ReturnType<typeof vi.fn>;
    voteAnswer: ReturnType<typeof vi.fn>;
  };
  let toastService: {
    error: ReturnType<typeof vi.fn>;
    success: ReturnType<typeof vi.fn>;
  };

  const fakeDictionary = {
    'community.thread.back': 'Volver a la comunidad',
    'community.thread.answersCount': 'Respuestas ({{ count }})',
    'community.thread.answersTitle': 'Respuestas',
    'community.thread.yourAnswerTitle': 'Tu respuesta',
    'community.thread.answerPlaceholder': 'Escribe tu respuesta...',
    'community.thread.submitAnswer': 'Publicar respuesta',
    'community.thread.submitting': 'Publicando...',
    'community.thread.answerRequired': 'La respuesta no puede estar vacía',
    'community.thread.noAnswers': 'Todavía no hay respuestas.',
    'community.thread.acceptedBadge': 'Respuesta aceptada',
    'community.thread.teacherValidatedBadge': 'Validada por el docente',
    'community.thread.acceptAsSolution': 'Aceptar respuesta',
    'community.thread.unacceptSolution': 'Quitar aceptación',
    'community.thread.lockedNotice': 'Esta publicación está cerrada.',
    'community.thread.readOnlyNotice': 'La comunidad está en solo lectura.',
    'community.thread.deletedPost': 'Publicación eliminada.',
    'community.thread.deletedAnswer': 'Respuesta eliminada.',
    'community.thread.badgeFeatured': 'Destacada',
    'community.thread.status.OPEN': 'Abierta',
    'community.thread.status.ANSWERED': 'Respondida',
    'community.thread.status.SOLVED': 'Resuelta',
    'community.thread.status.LOCKED': 'Cerrada',
    'community.thread.status.DUPLICATE': 'Duplicada',
    'community.errorState.title': 'Error',
    'community.errorState.description': 'No se pudo cargar',
    'community.errorState.retry': 'Reintentar',
  };

  const mockPost: PostDetail = {
    id: 'post-1',
    cohortId: 'c-100',
    forumId: 'f-1',
    authorUserId: 'user-author',
    author: {
      userId: 'user-author',
      displayName: 'Ada Lovelace',
      avatarUrl: null,
    },
    postType: 'QUESTION',
    challengeId: null,
    title: '¿Cómo funciona la recursión?',
    contentMarkdown: 'Tengo dudas sobre cómo definir el caso base.',
    status: 'OPEN',
    canonicalPostId: null,
    score: 10,
    upvotesCount: 12,
    downvotesCount: 2,
    myVote: 1,
    answersCount: 1,
    viewsCount: 45,
    isFeatured: true,
    isTeacherValidated: false,
    isDeleted: false,
    createdAt: '2026-10-19T10:00:00Z',
    updatedAt: '2026-10-19T10:00:00Z',
    tags: [
      { id: 1, name: 'Recursión', slug: 'recursion' },
      { id: 2, name: 'Algoritmos', slug: 'algoritmos' },
    ],
    attachments: [],
    comments: [],
    answers: [
      {
        id: 'answer-1',
        postId: 'post-1',
        authorUserId: 'user-other',
        author: {
          userId: 'user-other',
          displayName: 'Alan Turing',
          avatarUrl: null,
        },
        contentMarkdown: 'El caso base detiene la recursión retornando un valor constante.',
        score: 5,
        upvotesCount: 5,
        downvotesCount: 0,
        myVote: 0,
        isAccepted: false,
        isTeacherValidated: true,
        isHidden: false,
        isDeleted: false,
        createdAt: '2026-10-19T11:00:00Z',
        updatedAt: '2026-10-19T11:00:00Z',
      },
    ],
    page: 0,
    size: 50,
    totalAnswers: 1,
    totalPages: 1,
  };

  beforeEach(async () => {
    communityService = {
      getPostThread: vi.fn().mockReturnValue(of(mockPost)),
      createAnswer: vi.fn(),
      acceptAnswer: vi.fn(),
      votePost: vi
        .fn()
        .mockReturnValue(of({ score: 11, upvotesCount: 13, downvotesCount: 2, myVote: 1 })),
      voteAnswer: vi
        .fn()
        .mockReturnValue(of({ score: 6, upvotesCount: 6, downvotesCount: 0, myVote: 1 })),
    };

    toastService = {
      error: vi.fn(),
      success: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ThreadPageComponent],
      providers: [
        CommunityStore,
        provideFakeI18n(fakeDictionary),
        provideRouter([]),
        { provide: CommunityService, useValue: communityService },
        { provide: ToastService, useValue: toastService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string): string | null => (key === 'postId' ? 'post-1' : null),
              },
            },
            parent: {
              snapshot: {
                paramMap: {
                  get: (key: string): string | null => (key === 'cohortId' ? 'c-100' : null),
                },
              },
            },
          },
        },
      ],
    }).compileComponents();

    store = TestBed.inject(CommunityStore);
    store.setMe({
      userId: 'user-author',
      cohortId: 'c-100',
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
    });

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
  });

  it('renders question details, tags, author, and answers count', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const title = compiled.querySelector('.thread-title');
    expect(title?.textContent?.trim()).toBe('¿Cómo funciona la recursión?');

    const author = compiled.querySelector('.author-name');
    expect(author?.textContent?.trim()).toBe('Ada Lovelace');

    const body = compiled.querySelector('.markdown-content');
    expect(body?.textContent).toContain('Tengo dudas sobre cómo definir el caso base.');

    const tags = compiled.querySelectorAll('.tags-row generic-badge');
    expect(tags.length).toBe(2);

    const answersHeading = compiled.querySelector('#answers-heading');
    expect(answersHeading?.textContent).toContain('Respuestas');
  });

  it('displays answers list with teacher validated badge', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const answerCard = compiled.querySelector('.answer-card');
    expect(answerCard).not.toBeNull();
    expect(answerCard?.textContent).toContain('Alan Turing');
    expect(answerCard?.textContent).toContain('Validada por el docente');
  });

  it('allows post author to toggle answer acceptance', async () => {
    const updatedPost = {
      ...mockPost,
      status: 'SOLVED' as const,
      answers: [
        {
          ...mockPost.answers[0],
          isAccepted: true,
        },
      ],
    };
    communityService.acceptAnswer.mockReturnValue(of(updatedPost));

    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const acceptBtn = compiled.querySelector<HTMLButtonElement>('.actions-right button');
    expect(acceptBtn).not.toBeNull();

    acceptBtn!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(communityService.acceptAnswer).toHaveBeenCalledWith('answer-1');
    expect(component.post()?.status).toBe('SOLVED');
    expect(component.answers()[0].isAccepted).toBe(true);
  });

  it('submits a new answer and appends it to the list', async () => {
    const createdAnswer: ThreadAnswer = {
      id: 'answer-new',
      postId: 'post-1',
      authorUserId: 'user-author',
      author: {
        userId: 'user-author',
        displayName: 'Ada Lovelace',
        avatarUrl: null,
      },
      contentMarkdown: '¡Gracias a todos por las respuestas!',
      score: 0,
      upvotesCount: 0,
      downvotesCount: 0,
      myVote: 0,
      isAccepted: false,
      isTeacherValidated: false,
      isHidden: false,
      isDeleted: false,
      createdAt: '2026-10-19T12:00:00Z',
      updatedAt: '2026-10-19T12:00:00Z',
    };
    communityService.createAnswer.mockReturnValue(of(createdAnswer));

    fixture.detectChanges();
    await fixture.whenStable();

    component.answerText = '¡Gracias a todos por las respuestas!';
    component.onSubmitAnswer();

    expect(communityService.createAnswer).toHaveBeenCalledWith(
      'post-1',
      '¡Gracias a todos por las respuestas!',
    );
    expect(component.answers().length).toBe(2);
    expect(component.answerText).toBe('');
  });

  it('validates that empty answer text cannot be submitted', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    component.answerText = '   ';
    component.onSubmitAnswer();

    expect(communityService.createAnswer).not.toHaveBeenCalled();
    expect(component.answerError()).toBe('community.thread.answerRequired');
  });

  it('renders locked callout and hides answer form when post is LOCKED', async () => {
    const lockedPost = { ...mockPost, status: 'LOCKED' as const };
    communityService.getPostThread.mockReturnValue(of(lockedPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Esta publicación está cerrada.');
    expect(compiled.querySelector('.your-answer-section')).toBeNull();
  });

  it('renders error state when thread loading fails and allows retry', async () => {
    communityService.getPostThread.mockReturnValue(throwError(() => new Error('Network error')));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-empty-state')).not.toBeNull();

    // Now restore mock and click retry
    communityService.getPostThread.mockReturnValue(of(mockPost));
    component.loadThread();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.post()).toEqual(mockPost);
    expect(compiled.querySelector('.thread-title')).not.toBeNull();
  });
});
