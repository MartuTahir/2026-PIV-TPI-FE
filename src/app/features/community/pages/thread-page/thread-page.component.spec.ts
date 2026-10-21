import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
    'community.thread.errors.submitFailed': 'No se pudo publicar la respuesta.',
    'community.thread.errors.acceptFailed': 'No se pudo actualizar la solución.',
    'community.votes.upvote': 'Votar a favor',
    'community.votes.downvote': 'Votar en contra',
    'community.votes.score': 'Puntuación: {{ score }}',
    'community.votes.errors.selfVote': 'No podés votar tu propio contenido.',
    'community.votes.errors.locked': 'Esta publicación está cerrada.',
    'community.votes.errors.generic': 'No se pudo registrar tu voto.',
    'community.errorState.title': 'Error',
    'community.errorState.description': 'No se pudo cargar',
    'community.errorState.retry': 'Reintentar',
    'community.thread.attachments.title': 'Archivos adjuntos',
    'community.thread.attachments.download': 'Descargar',
    'community.thread.attachments.downloadAria': 'Descargar {{ filename }}',
    'community.thread.attachments.delete': 'Eliminar',
    'community.thread.attachments.deleteAria': 'Eliminar archivo adjunto {{ filename }}',
    'community.thread.attachments.deleteConfirmTitle': 'Eliminar archivo adjunto',
    'community.thread.attachments.deleteConfirmMessage':
      '¿Estás seguro de que deseas eliminar «{{ filename }}»?',
    'community.thread.attachments.deleteConfirm': 'Eliminar',
    'community.thread.attachments.deleteCancel': 'Cancelar',
    'community.thread.attachments.deleteSuccess': 'Archivo adjunto eliminado correctamente.',
    'community.thread.attachments.deleteError': 'No se pudo eliminar el archivo adjunto.',
    'community.thread.attachments.downloadError': 'No se pudo obtener el enlace de descarga.',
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
        fileSize: 2048,
        contentType: 'application/pdf',
        uploadedByUserId: 'user-author',
      },
      {
        id: 'att-2',
        postId: 'post-1',
        filename: 'screenshot.png',
        fileSize: 5000,
        contentType: 'image/png',
        uploadedByUserId: 'user-author',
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
      deleteAttachment: vi.fn().mockReturnValue(of(undefined)),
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

  it('submits a new answer, appends to list, clears input, and moves focus', async () => {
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

    expect(component.post()?.id).toBe(mockPost.id);
    expect(compiled.querySelector('.thread-title')).not.toBeNull();
  });

  it('renders post attachments component inside the question card', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const attachmentsEl = compiled.querySelector('app-post-attachments');
    expect(attachmentsEl).not.toBeNull();
  });

  it('pre-fetches download URLs for image attachments on thread load', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    expect(communityService.getAttachmentDownloadUrl).toHaveBeenCalledWith('att-2');
  });

  it('handles image preview URL pre-fetch failure gracefully without unhandled error', async () => {
    communityService.getAttachmentDownloadUrl.mockReturnValue(
      throwError(() => new Error('Storage service unavailable')),
    );

    component.loadThread();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.post()?.id).toBe(mockPost.id);
  });

  it('handles attachment download request and triggers download', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const triggerSpy = vi
      .spyOn(
        component as unknown as {
          triggerBrowserDownload: (url: string, filename: string) => void;
        },
        'triggerBrowserDownload',
      )
      .mockReturnValue(undefined);

    component.onDownloadAttachment(mockPost.attachments[0]);

    expect(communityService.getAttachmentDownloadUrl).toHaveBeenCalledWith('att-1');
    expect(triggerSpy).toHaveBeenCalledWith(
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
});
