import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { describeCommunityFailure } from '../../data-access/community.errors';
import {
  classifyAttachmentUploadError,
  communityAttachmentContentType,
  createAttachmentUploadItem,
  revalidateAttachmentQueue,
} from '../../data-access/community-attachments';
import { AttachmentUploadItem, PostType } from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import {
  ChallengeOption,
  PostEditorComponent,
  SubmitPostEvent,
} from '../../ui/post-editor/post-editor.component';

/**
 * Smart container page for authoring posts (questions and challenge resolutions).
 * Reads cohort and forum context from the route/store, delegates form presentation
 * to PostEditorComponent, executes creation API calls, handles server errors,
 * toasts success and routes back to the community feed.
 */
@Component({
  selector: 'app-post-editor-page',
  standalone: true,
  imports: [PostEditorComponent],
  templateUrl: './post-editor-page.component.html',
  styleUrl: './post-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditorPageComponent {
  private readonly communityService = inject(CommunityService);
  private readonly attemptsService = inject(MyAttemptsService);
  private readonly store = inject(CommunityStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly attachmentUploads = signal<AttachmentUploadItem[]>([]);
  readonly postAlreadyCreated = signal(false);

  private createdPostId: string | null = null;
  private nextAttachmentUploadId = 0;

  protected readonly attemptsResource = this.attemptsService.resource(() => ({
    page: 0,
    size: 50,
    search: '',
    status: 'COMPLETED',
    type: '',
  }));

  readonly cohortId = computed(
    () =>
      this.store.currentCohortId() ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      this.route.snapshot.paramMap.get('cohortId') ??
      '',
  );

  readonly forums = this.store.activeForums;

  readonly selectedForumId = computed(() => {
    const qpForum =
      this.route.snapshot.queryParamMap.get('foro') ??
      this.route.snapshot.queryParamMap.get('forumId');
    const available = this.forums();
    if (qpForum && available.some(f => f.id === qpForum)) {
      return qpForum;
    }
    const storeSelected = this.store.selectedForumId();
    if (storeSelected && available.some(f => f.id === storeSelected)) {
      return storeSelected;
    }
    return available[0]?.id ?? '';
  });

  readonly routeChallengeId = computed(() => {
    return (
      this.route.snapshot.queryParamMap.get('desafio') ??
      this.route.snapshot.queryParamMap.get('challengeId') ??
      this.route.snapshot.queryParamMap.get('challenge') ??
      ''
    );
  });

  readonly routeChallengeTitle = computed(() => {
    return (
      this.route.snapshot.queryParamMap.get('desafioTitulo') ??
      this.route.snapshot.queryParamMap.get('challengeTitle') ??
      ''
    );
  });

  readonly initialType = computed<PostType>(() => {
    const qpType = (
      this.route.snapshot.queryParamMap.get('tipo') ?? this.route.snapshot.queryParamMap.get('type')
    )?.toUpperCase();
    if (
      qpType === 'CHALLENGE_RESOLUTION' ||
      qpType === 'RESOLUTION' ||
      qpType === 'RESOLUCION' ||
      Boolean(this.routeChallengeId())
    ) {
      return 'CHALLENGE_RESOLUTION';
    }
    return 'QUESTION';
  });

  readonly challengesList = computed<ChallengeOption[]>(() => {
    const fromRouteId = this.routeChallengeId();
    const fromRouteTitle = this.routeChallengeTitle();
    const currentCohortId = this.cohortId();

    const attempts = this.attemptsResource.hasValue()
      ? (this.attemptsResource.value()?.data ?? [])
      : [];

    const list: ChallengeOption[] = [];
    const seen = new Set<string>();

    if (fromRouteId) {
      const fallbackTitle = fromRouteTitle.trim() ? fromRouteTitle : fromRouteId;
      list.push({ id: fromRouteId, title: fallbackTitle });
      seen.add(fromRouteId);
    }

    for (const attempt of attempts) {
      if (!attempt.challengeId) continue;
      if (attempt.detail?.status && attempt.detail.status !== 'COMPLETED') {
        continue;
      }
      if (currentCohortId && attempt.courseId && attempt.courseId !== currentCohortId) {
        continue;
      }
      if (!seen.has(attempt.challengeId)) {
        seen.add(attempt.challengeId);
        const label = attempt.title?.trim();
        list.push({
          id: attempt.challengeId,
          title: label && label.length > 0 ? label : attempt.challengeId,
        });
      }
    }

    return list;
  });

  onSubmit(event: SubmitPostEvent): void {
    this.serverError.set(null);
    if (this.attachmentUploads().some(item => item.status === 'invalid')) return;

    if (this.createdPostId) {
      this.uploadPendingAttachments(this.createdPostId, event.forumId, event.postType);
      return;
    }

    this.loading.set(true);
    const { forumId, ...requestBody } = event;

    this.communityService
      .createPost(forumId, requestBody)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: post => {
          this.createdPostId = post.id;
          this.postAlreadyCreated.set(true);
          this.uploadPendingAttachments(post.id, forumId, event.postType);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          const errorKey = describeCommunityFailure(err, 'publish');
          this.serverError.set(this.i18n.t(errorKey));
        },
      });
  }

  /** Adds and validates user-selected files before any upload endpoint can be called. */
  onAttachmentFilesSelected(files: File[]): void {
    const selected = files.map(file =>
      createAttachmentUploadItem(file, `attachment-${++this.nextAttachmentUploadId}`),
    );
    this.attachmentUploads.update(items => revalidateAttachmentQueue([...items, ...selected], 0));
  }

  /** Removes one file and recalculates queue-limit errors for the remaining selections. */
  onAttachmentUploadRemoved(id: string): void {
    this.attachmentUploads.update(items =>
      revalidateAttachmentQueue(
        items.filter(item => item.id !== id),
        0,
      ),
    );
  }

  /** Uploads files in selection order and leaves failures on screen for retry without recreating the post. */
  private uploadPendingAttachments(postId: string, forumId?: string, postType?: PostType): void {
    const pending = this.attachmentUploads().filter(
      item => item.status === 'queued' || (item.status === 'failed' && item.retryable !== false),
    );
    if (pending.length === 0) {
      this.loading.set(false);
      if (this.attachmentUploads().length === 0) this.finishPostNavigation(forumId, postType);
      return;
    }

    this.loading.set(true);
    this.uploadNextAttachment(postId, pending, 0, forumId, postType);
  }

  /** Executes the upload-url, raw Garage PUT, and confirmation sequence for each queued file. */
  private uploadNextAttachment(
    postId: string,
    pending: AttachmentUploadItem[],
    index: number,
    forumId?: string,
    postType?: PostType,
  ): void {
    if (index >= pending.length) {
      this.loading.set(false);
      if (this.attachmentUploads().length === 0) this.finishPostNavigation(forumId, postType);
      return;
    }

    const item = pending[index];
    this.updateAttachmentItem(item.id, {
      status: 'uploading',
      progress: 0,
      errorKey: null,
    });

    this.communityService
      .uploadAttachment(
        postId,
        item.file,
        {
          filename: item.file.name,
          contentType: communityAttachmentContentType(item.file),
          size: item.file.size,
        },
        progress =>
          this.updateAttachmentItem(item.id, {
            status: progress.phase,
            progress: progress.percent,
            errorKey: null,
          }),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.attachmentUploads.update(items => items.filter(entry => entry.id !== item.id));
          this.uploadNextAttachment(postId, pending, index + 1, forumId, postType);
        },
        error: (err: unknown) => {
          const failure = classifyAttachmentUploadError(err);
          this.updateAttachmentItem(item.id, {
            status: 'failed',
            errorKey: failure.errorKey,
            retryable: failure.retryable,
          });
          this.uploadNextAttachment(postId, pending, index + 1, forumId, postType);
        },
      });
  }

  /** Applies a server-owned upload transition to the corresponding visible queue item. */
  private updateAttachmentItem(
    id: string,
    patch: Partial<Pick<AttachmentUploadItem, 'status' | 'progress' | 'errorKey' | 'retryable'>>,
  ): void {
    this.attachmentUploads.update(items =>
      items.map(item => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  /** Announces successful publication and returns to the destination feed. */
  private finishPostNavigation(forumId?: string, postType?: PostType): void {
    if (!forumId || !postType) return;
    const title = this.i18n.t('community.postEditor.successToastTitle');
    const detail =
      postType === 'CHALLENGE_RESOLUTION'
        ? this.i18n.t('community.postEditor.successResolutionBody')
        : this.i18n.t('community.postEditor.successQuestionBody');
    this.toast.success(title, detail);

    const cohort = this.cohortId();
    if (cohort) {
      void this.router.navigate(['/courses', cohort, 'community'], {
        queryParams: { foro: forumId },
      });
    } else {
      void this.router.navigate(['..'], { relativeTo: this.route });
    }
  }

  onCancel(): void {
    const cohort = this.cohortId();
    if (cohort) {
      void this.router.navigate(['/courses', cohort, 'community']);
    } else {
      void this.router.navigate(['..'], { relativeTo: this.route });
    }
  }
}
