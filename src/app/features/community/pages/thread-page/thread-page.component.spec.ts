import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';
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
    getAttachmentDownloadUrl: ReturnType<typeof vi.fn>;
    deleteAttachment: ReturnType<typeof vi.fn>;
    validatePost: ReturnType<typeof vi.fn>;
    invalidatePost: ReturnType<typeof vi.fn>;
    validateAnswer: ReturnType<typeof vi.fn>;
    invalidateAnswer: ReturnType<typeof vi.fn>;
  };
  let toastService: {
    error: ReturnType<typeof vi.fn>;
    success: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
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
    'community.thread.validateOfficially': 'Validar',
    'community.thread.unvalidateOfficially': 'Quitar validación',
    'community.thread.errors.validateFailed': 'No se pudo actualizar la validación docente.',
    'community.thread.errors.locked': 'Esta publicación está cerrada.',
    'community.thread.errors.readOnly': 'La comunidad se encuentra en modo solo lectura.',
    'community.thread.errors.accessDenied': 'No tenés permisos para realizar esta acción.',
    'community.thread.lockedNotice': 'Esta publicación está cerrada.',
    'community.thread.readOnlyNotice': 'La comunidad está en solo lectura.',
    'community.thread.deletedPost': 'Publicación eliminada.',
    'community.thread.deletedAnswer': 'Respuesta eliminada.',
    'community.thread.badgeFeatured': 'Destacada',
    'community.thread.loadMore': 'Cargar más respuestas',
    'community.thread.loadingMore': 'Cargando más respuestas...',
    'community.thread.report': 'Reportar',
    'community.thread.reportSent': 'Reporte enviado para moderación.',
    'community.thread.status.OPEN': 'Abierta',
    'community.thread.status.ANSWERED': 'Respondida',
    'community.thread.status.SOLVED': 'Resuelta',
    'community.thread.status.LOCKED': 'Cerrada',
    'community.thread.status.DUPLICATE': 'Duplicada',
    'community.thread.attachments.title': 'Archivos adjuntos',
    'community.thread.attachments.download': 'Descargar',
    'community.thread.attachments.downloadAria': 'Descargar {{ filename }}',
    'community.thread.attachments.delete': 'Eliminar',
    'community.thread.attachments.deleteAria': 'Eliminar archivo adjunto {{ filename }}',
    'community.thread.attachments.deleteConfirmTitle': 'Eliminar archivo adjunto',
    'community.thread.attachments.deleteConfirmMessage':
      '¿Estás seguro de que deseas eliminar «{{ filename }}»? Esta acción no se puede deshacer.',
    'community.thread.attachments.deleteConfirm': 'Eliminar',
    'community.thread.attachments.deleteCancel': 'Cancelar',
    'community.thread.attachments.deleteSuccess': 'Archivo adjunto eliminado correctamente.',
    'community.thread.attachments.deleteError': 'No se pudo eliminar el archivo adjunto.',
    'community.thread.attachments.downloadError': 'No se pudo obtener el enlace de descarga.',
    'community.thread.errors.submitFailed': 'No se pudo publicar la respuesta.',
    'community.thread.errors.acceptFailed': 'No se pudo actualizar la solución.',
    'community.votes.upvote': 'Votar a favor',
    'community.votes.downvote': 'Votar en contra',
    'community.votes.score': 'Puntuación: {{ score }}',
    'community.votes.errors.selfVote': 'No podés votar tu propio contenido.',
    'community.votes.errors.conflict': 'Esta publicación se encuentra cerrada.',
    'community.votes.errors.forbidden': 'No tenés permiso para votar en esta cohorte.',
    'community.votes.errors.readOnly': 'La comunidad se encuentra en modo solo lectura.',
    'community.votes.errors.generic': 'No se pudo registrar tu voto.',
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
    myVote: 0,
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
    attachments: [
      {
        id: 'att-1',
        postId: 'post-1',
        filename: 'manual.pdf',
        fileSize: 1024,
        contentType: 'application/pdf',
        uploadedByUserId: 'user-author',
      },
      {
        id: 'att-2',
        postId: 'post-1',
        filename: 'diagram.png',
        fileSize: 2048,
        contentType: 'image/png',
        uploadedByUserId: 'user-other',
      },
    ],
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

  afterEach(() => {
    TestBed.resetTestingModule();
  });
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
      getAttachmentDownloadUrl: vi.fn().mockReturnValue(
        of({
          url: 'https://garage.example.com/file?signed=true',
          expiresAt: '2026-10-21T18:00:00Z',
        }),
      ),
      deleteAttachment: vi.fn().mockReturnValue(of(void 0)),
      validatePost: vi.fn().mockReturnValue(of(void 0)),
      invalidatePost: vi.fn().mockReturnValue(of(void 0)),
      validateAnswer: vi.fn().mockReturnValue(of(void 0)),
      invalidateAnswer: vi.fn().mockReturnValue(of(void 0)),
    };

    toastService = {
      error: vi.fn(),
      success: vi.fn(),
      info: vi.fn(),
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
            paramMap: of({
              get: (key: string): string | null => (key === 'postId' ? 'post-1' : null),
            }),
            snapshot: {
              paramMap: {
                get: (key: string): string | null => (key === 'postId' ? 'post-1' : null),
              },
            },
            parent: {
              paramMap: of({
                get: (key: string): string | null => (key === 'cohortId' ? 'c-100' : null),
              }),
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
    expect(answersHeading?.textContent).toContain('Respuestas (1)');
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

  it('guards against double-click while accepting an answer', async () => {
    communityService.acceptAnswer.mockReturnValue(of(mockPost));

    fixture.detectChanges();
    await fixture.whenStable();

    component.isAcceptingAnswer.set(true);
    component.onToggleAccept(mockPost.answers[0]);

    expect(communityService.acceptAnswer).not.toHaveBeenCalled();
  });

  it('shows translated error toast when acceptAnswer fails', async () => {
    communityService.acceptAnswer.mockReturnValue(throwError(() => new Error('Server error')));

    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const acceptBtn = compiled.querySelector<HTMLButtonElement>('.actions-right button');
    acceptBtn!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(toastService.error).toHaveBeenCalledWith('No se pudo actualizar la solución.');
  });

  it('submits a new answer, appends to list, clears input, and updates totalAnswers', async () => {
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

    component.answerText.set('¡Gracias a todos por las respuestas!');
    component.onSubmitAnswer();

    expect(communityService.createAnswer).toHaveBeenCalledWith(
      'post-1',
      '¡Gracias a todos por las respuestas!',
    );
    expect(component.answers().length).toBe(2);
    expect(component.answerText()).toBe('');
    expect(component.post()?.totalAnswers).toBe(2);
  });

  it('shows translated error toast when submitAnswer fails', async () => {
    communityService.createAnswer.mockReturnValue(throwError(() => new Error('Server failure')));

    fixture.detectChanges();
    await fixture.whenStable();

    component.answerText.set('Una respuesta cualquiera');
    component.onSubmitAnswer();

    expect(toastService.error).toHaveBeenCalledWith('No se pudo publicar la respuesta.');
    expect(component.isSubmitting()).toBe(false);
  });

  it('validates that empty answer text cannot be submitted', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    component.answerText.set('   ');
    component.onSubmitAnswer();

    expect(communityService.createAnswer).not.toHaveBeenCalled();
    expect(component.answerError()).toBe('community.thread.answerRequired');
  });

  it('optimistically updates post score and vote, and confirms on server response', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    communityService.votePost.mockReturnValue(
      of({ score: 11, upvotesCount: 13, downvotesCount: 2, myVote: 1 }),
    );

    component.onVotePost(1);

    expect(component.post()?.score).toBe(11);
    expect(component.post()?.myVote).toBe(1);
    expect(communityService.votePost).toHaveBeenCalledWith('post-1', 1);
  });

  it('disables vote capability when user lacks canVote permission', async () => {
    store.setMe({
      ...store.me()!,
      permissions: {
        ...store.me()!.permissions,
        canVote: false,
      },
    });

    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.canVote()).toBe(false);

    component.onVotePost(1);
    expect(communityService.votePost).not.toHaveBeenCalled();
  });

  it('rolls back post vote and score on failure and shows error toast', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const apiError = new ApiError(
      {
        type: 'https://tpi.utn.frc/errors/self-vote',
        title: 'Self vote',
        status: 422,
        detail: 'Cannot vote own post',
        instance: '/api/community/posts/post-1/vote',
        requestId: 'req-1',
      },
      null,
    );
    communityService.votePost.mockReturnValue(throwError(() => apiError));

    component.onVotePost(1);

    expect(component.post()?.score).toBe(10);
    expect(component.post()?.myVote).toBe(0);
    expect(toastService.error).toHaveBeenCalledWith('No podés votar tu propio contenido.');
  });

  it('optimistically updates answer vote and rolls back on failure', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    communityService.voteAnswer.mockReturnValue(throwError(() => new Error('Vote network error')));

    component.onVoteAnswer('answer-1', 1);

    expect(component.answers()[0].score).toBe(5);
    expect(component.answers()[0].myVote).toBe(0);
    expect(toastService.error).toHaveBeenCalledWith('No se pudo registrar tu voto.');
  });

  it('paginates additional answers when hasMoreAnswers is true', async () => {
    const postWithMore: PostDetail = {
      ...mockPost,
      totalAnswers: 55,
      answers: [mockPost.answers[0]],
    };
    communityService.getPostThread.mockReturnValue(of(postWithMore));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.hasMoreAnswers()).toBe(true);

    const pageTwoAnswer: ThreadAnswer = {
      ...mockPost.answers[0],
      id: 'answer-2',
      contentMarkdown: 'Segunda respuesta',
    };
    const nextPagePost: PostDetail = {
      ...postWithMore,
      page: 1,
      answers: [pageTwoAnswer],
    };
    communityService.getPostThread.mockReturnValue(of(nextPagePost));

    component.onLoadMoreAnswers();

    expect(communityService.getPostThread).toHaveBeenCalledWith('post-1', 0, 50);
    expect(component.answers().length).toBe(2);
    expect(component.isLoadingMore()).toBe(false);
  });

  it('handles attachment download request and creates download link', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const downloadSpy = vi
      .spyOn(component, 'triggerBrowserDownload')
      .mockImplementation(() => undefined);

    component.onDownloadAttachment(mockPost.attachments[0]);

    expect(communityService.getAttachmentDownloadUrl).toHaveBeenCalledWith('att-1');
    expect(downloadSpy).toHaveBeenCalledWith(
      'https://garage.example.com/file?signed=true',
      'manual.pdf',
    );
  });

  it('shows error toast when attachment download fails', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    communityService.getAttachmentDownloadUrl.mockReturnValue(
      throwError(() => new Error('Forbidden')),
    );

    component.onDownloadAttachment(mockPost.attachments[0]);

    expect(toastService.error).toHaveBeenCalledWith('No se pudo obtener el enlace de descarga.');
  });

  it('handles attachment deletion, updates post state and announces success toast', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.post()?.attachments.length).toBe(2);

    component.onDeleteAttachment(mockPost.attachments[0]);

    expect(communityService.deleteAttachment).toHaveBeenCalledWith('att-1');
    expect(component.post()?.attachments.length).toBe(1);
    expect(component.post()?.attachments[0].id).toBe('att-2');
    expect(toastService.success).toHaveBeenCalledWith('Archivo adjunto eliminado correctamente.');
  });

  it('shows error toast when attachment deletion fails', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    communityService.deleteAttachment.mockReturnValue(throwError(() => new Error('Server error')));

    component.onDeleteAttachment(mockPost.attachments[0]);

    expect(toastService.error).toHaveBeenCalledWith('No se pudo eliminar el archivo adjunto.');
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

  it('renders danger callout when thread loading fails and allows retry', async () => {
    communityService.getPostThread.mockReturnValue(throwError(() => new Error('Network error')));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-callout[tone="danger"]')).not.toBeNull();

    // Now restore mock and click retry
    communityService.getPostThread.mockReturnValue(of(mockPost));
    component.loadThread();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.post()).toEqual(mockPost);
    expect(compiled.querySelector('.thread-title')).not.toBeNull();
  });
  it('allows teacher to validate an unvalidated answer', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    const unvalidatedAnswer: ThreadAnswer = {
      ...mockPost.answers[0],
      isTeacherValidated: false,
    };
    const testPost = { ...mockPost, answers: [unvalidatedAnswer] };
    communityService.getPostThread.mockReturnValue(of(testPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(
      compiled.querySelectorAll<HTMLButtonElement>('.answer-actions-bar button'),
    );
    const validateBtn = buttons.find(b => b.textContent?.includes('Validar'));
    expect(validateBtn).toBeDefined();

    validateBtn!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(communityService.validateAnswer).toHaveBeenCalledWith('answer-1');
    expect(component.answers()[0].isTeacherValidated).toBe(true);
  });

  it('allows teacher to remove validation from a validated answer', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(
      compiled.querySelectorAll<HTMLButtonElement>('.answer-actions-bar button'),
    );
    const unvalidateBtn = buttons.find(b => b.textContent?.includes('Quitar validación'));
    expect(unvalidateBtn).toBeDefined();

    unvalidateBtn!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(communityService.invalidateAnswer).toHaveBeenCalledWith('answer-1');
    expect(component.answers()[0].isTeacherValidated).toBe(false);
  });

  it('allows teacher to validate a challenge resolution post', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    const resolutionPost: PostDetail = {
      ...mockPost,
      postType: 'CHALLENGE_RESOLUTION',
      isTeacherValidated: false,
    };
    communityService.getPostThread.mockReturnValue(of(resolutionPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const validateBtn = compiled.querySelector<HTMLButtonElement>(
      '.thread-actions-bar .actions-right button',
    );
    expect(validateBtn).not.toBeNull();
    expect(validateBtn?.textContent).toContain('Validar');

    validateBtn!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(communityService.validatePost).toHaveBeenCalledWith('post-1');
    expect(component.post()?.isTeacherValidated).toBe(true);
  });

  it('allows teacher to remove validation from a challenge resolution post', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    const resolutionPost: PostDetail = {
      ...mockPost,
      postType: 'CHALLENGE_RESOLUTION',
      isTeacherValidated: true,
    };
    communityService.getPostThread.mockReturnValue(of(resolutionPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const headerBadge = compiled.querySelector('.thread-header generic-badge[tone="primary"]');
    expect(headerBadge?.textContent).toContain('Validada por el docente');

    const unvalidateBtn = compiled.querySelector<HTMLButtonElement>(
      '.thread-actions-bar .actions-right button',
    );
    expect(unvalidateBtn?.textContent).toContain('Quitar validación');

    unvalidateBtn!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(communityService.invalidatePost).toHaveBeenCalledWith('post-1');
    expect(component.post()?.isTeacherValidated).toBe(false);
  });

  it('handles 403 ApiError when user is forbidden from validating (PROFESSOR_READ_ONLY)', async () => {
    store.setMe({
      userId: 'user-ro-prof',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR_READ_ONLY',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: false,
        canReply: false,
        canVote: false,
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
    fixture.detectChanges();
    await fixture.whenStable();

    // Verify button is not rendered for PROFESSOR_READ_ONLY
    const compiled = fixture.nativeElement as HTMLElement;
    const validateBtns = Array.from(
      compiled.querySelectorAll<HTMLButtonElement>('.answer-actions-bar button'),
    ).filter(
      b => b.textContent?.includes('Validar') || b.textContent?.includes('Quitar validación'),
    );
    expect(validateBtns.length).toBe(0);

    // If an error is returned directly (e.g. via direct call)
    const error403 = new ApiError({
      type: 'https://example.com/errors/access-denied',
      title: 'Forbidden',
      status: 403,
      detail: 'PROFESSOR_READ_ONLY cannot validate officially',
      instance: '/api/community/answers/answer-1/validation',
    });

    communityService.validateAnswer.mockReturnValue(throwError(() => error403));
    // Manually invoking toggle method simulating unauthorized action
    component.onToggleValidateAnswer(mockPost.answers[0]);
    // Since canValidateOfficially is false, onToggleValidateAnswer exits early without calling service
    expect(communityService.validateAnswer).not.toHaveBeenCalled();
  });

  it('displays both accepted and teacher validated marks on an answer (CA3)', async () => {
    const doubleMarkedAnswer: ThreadAnswer = {
      ...mockPost.answers[0],
      isAccepted: true,
      isTeacherValidated: true,
    };
    const testPost = { ...mockPost, answers: [doubleMarkedAnswer] };
    communityService.getPostThread.mockReturnValue(of(testPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const answerCard = compiled.querySelector('.answer-card');
    expect(answerCard).not.toBeNull();
    expect(answerCard?.textContent).toContain('Respuesta aceptada');
    expect(answerCard?.textContent).toContain('Validada por el docente');

    const badges = answerCard?.querySelectorAll('.answer-badges generic-badge');
    expect(badges?.length).toBe(2);
  });
  it('guards against double-click while validating the main post', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    const resolutionPost: PostDetail = {
      ...mockPost,
      postType: 'CHALLENGE_RESOLUTION',
      isTeacherValidated: false,
    };
    communityService.getPostThread.mockReturnValue(of(resolutionPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.isValidatingPost.set(true);
    component.onToggleValidatePost();

    expect(communityService.validatePost).not.toHaveBeenCalled();
  });

  it('guards against double-click while validating an answer', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.validatingAnswerIds.set(new Set(['answer-1']));
    component.onToggleValidateAnswer(mockPost.answers[0]);

    expect(communityService.validateAnswer).not.toHaveBeenCalled();
    expect(communityService.invalidateAnswer).not.toHaveBeenCalled();
  });

  it('hides validation buttons when post is LOCKED', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    const lockedResolutionPost: PostDetail = {
      ...mockPost,
      postType: 'CHALLENGE_RESOLUTION',
      status: 'LOCKED',
      isTeacherValidated: true,
    };
    communityService.getPostThread.mockReturnValue(of(lockedResolutionPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.canValidatePost()).toBe(false);
    expect(component.canValidateOfficially()).toBe(false);

    const compiled = fixture.nativeElement as HTMLElement;
    const validateBtns = Array.from(compiled.querySelectorAll<HTMLButtonElement>('button')).filter(
      b => b.textContent?.includes('Validar') || b.textContent?.includes('Quitar validación'),
    );
    expect(validateBtns.length).toBe(0);
  });

  it('hides validation buttons when community is in read-only mode', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: true,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    const resolutionPost: PostDetail = {
      ...mockPost,
      postType: 'CHALLENGE_RESOLUTION',
      isTeacherValidated: false,
    };
    communityService.getPostThread.mockReturnValue(of(resolutionPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.canValidatePost()).toBe(false);
    expect(component.canValidateOfficially()).toBe(false);

    const compiled = fixture.nativeElement as HTMLElement;
    const validateBtns = Array.from(compiled.querySelectorAll<HTMLButtonElement>('button')).filter(
      b => b.textContent?.includes('Validar') || b.textContent?.includes('Quitar validación'),
    );
    expect(validateBtns.length).toBe(0);
  });

  it('does not display validate action on question post type, only on answers', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    const questionPost: PostDetail = {
      ...mockPost,
      postType: 'QUESTION',
      isTeacherValidated: false,
    };
    communityService.getPostThread.mockReturnValue(of(questionPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.canValidatePost()).toBe(false);
    expect(component.canValidateOfficially()).toBe(true);

    const compiled = fixture.nativeElement as HTMLElement;
    const postActionBtn = compiled.querySelector<HTMLButtonElement>(
      '.thread-actions-bar .actions-right button',
    );
    expect(postActionBtn).toBeNull();

    const answerActionBtn = compiled.querySelector<HTMLButtonElement>('.answer-actions-bar button');
    expect(answerActionBtn).not.toBeNull();
  });

  it('shows error toast when validatePost fails with conflict (409)', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    const resolutionPost: PostDetail = {
      ...mockPost,
      postType: 'CHALLENGE_RESOLUTION',
      isTeacherValidated: false,
    };
    communityService.getPostThread.mockReturnValue(of(resolutionPost));

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const error409 = new ApiError({
      type: 'https://example.com/errors/conflict',
      title: 'Conflict',
      status: 409,
      detail: 'Post is locked',
      instance: '/api/community/posts/post-1/validation',
    });
    communityService.validatePost.mockReturnValue(throwError(() => error409));

    component.onToggleValidatePost();

    expect(toastService.error).toHaveBeenCalledWith('Esta publicación está cerrada.');
    expect(component.post()?.isTeacherValidated).toBe(false);
  });

  it('shows error toast when validateAnswer fails with read-only error', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const readOnlyError = new ApiError({
      type: 'https://example.com/errors/community-read-only',
      title: 'Read Only',
      status: 409,
      detail: 'Community is read only',
      instance: '/api/community/answers/answer-1/validation',
    });
    communityService.validateAnswer.mockReturnValue(throwError(() => readOnlyError));

    component.onToggleValidateAnswer(mockPost.answers[0]);

    expect(toastService.error).toHaveBeenCalledWith(
      'La comunidad se encuentra en modo solo lectura.',
    );
    expect(component.answers()[0].isTeacherValidated).toBe(true);
  });

  it('shows generic error toast when validateAnswer fails with network error', async () => {
    store.setMe({
      userId: 'user-teacher',
      cohortId: 'c-100',
      cohortRole: 'PROFESSOR',
      isCohortModerator: false,
      isReadOnly: false,
      permissions: {
        canCreatePosts: true,
        canReply: true,
        canVote: true,
        canEditTagsAndTitles: true,
        canCloseQuestions: true,
        canMarkDuplicates: true,
        canHideContent: true,
        canManageReports: true,
        canValidateOfficially: true,
        canLockPosts: true,
        canFeaturePosts: true,
        canAssignModerators: false,
        canViewAudit: true,
        canCreateForums: true,
      },
    });

    fixture = TestBed.createComponent(ThreadPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    communityService.validateAnswer.mockReturnValue(throwError(() => new Error('Server 500')));

    component.onToggleValidateAnswer(mockPost.answers[0]);

    expect(toastService.error).toHaveBeenCalledWith('No se pudo actualizar la validación docente.');
  });
});
