import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { debounceTime, distinctUntilChanged, finalize } from 'rxjs';

import { GenericCallout, GenericConfirmModal, GenericPageLoading } from '@2026-p4-fe/ui';

import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { CohortChallengesService } from '../../data-access/cohort-challenges.service';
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
import { parseFeedQuery, toFeedReturnParams } from '../../data-access/feed-view';
import { QuestionErrors, QuestionField } from '../../data-access/question-editor.models';
import { QuestionEditorService } from '../../data-access/question-editor.service';
import { questionServerErrors } from '../../data-access/question-editor.validation';
import {
  ChallengeOption,
  PostEditorComponent,
  SubmitPostEvent,
} from '../../ui/post-editor/post-editor.component';

/**
 * Smart container page for authoring posts (questions and challenge resolutions).
 * Reads cohort and forum context from the route/store, delegates form presentation
 * to PostEditorComponent, executes creation API calls, handles server errors,
 * toasts success and opens the created question or destination resolution feed.
 */
@Component({
  selector: 'app-post-editor-page',
  standalone: true,
  imports: [
    BackLinkComponent,
    PostEditorComponent,
    GenericConfirmModal,
    GenericPageLoading,
    GenericCallout,
    ErrorStateComponent,
    TPipe,
  ],
  templateUrl: './post-editor-page.component.html',
  styleUrl: './post-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditorPageComponent {
  private readonly communityService = inject(CommunityService);
  private readonly attemptsService = inject(MyAttemptsService);
  private readonly cohortChallengesService = inject(CohortChallengesService);
  private readonly permissions = inject(PermissionsService);
  readonly store = inject(CommunityStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  private readonly editorService = inject(QuestionEditorService);

  /** Hosted in the feed drawer: the drawer owns the heading, the back way and the close. */
  readonly embedded = input(false);
  /** Embedded only: the person asked to close (cancel). The host decides, asking with canLeave(). */
  readonly closeRequested = output<void>();
  /** The post was published; the page still opens it as usual. */
  readonly published = output<void>();
  readonly fieldErrors = signal<QuestionErrors>({});
  readonly formDirty = signal(false);
  readonly dirty = computed(() => this.formDirty() || this.attachmentUploads().length > 0);
  readonly confirmLeave = signal(false);
  readonly tagPrefix = signal('');
  private readonly debouncedPrefix = signal<string | null>(null);
  private leaveDecision?: Promise<boolean>;
  private leaveResolver?: (leave: boolean) => void;
  private publicationCompleted = false;
  readonly loading = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly attachmentUploads = signal<AttachmentUploadItem[]>([]);
  readonly postAlreadyCreated = signal(false);

  private createdPostId: string | null = null;
  private nextAttachmentUploadId = 0;

  // Only a student has its own attempts (engine-challenge.my-attempt.read); Motor caps the page at 48.
  protected readonly attemptsResource = this.attemptsService.resource(
    () =>
      this.permissions.can('viewOwnAttempts')
        ? { page: 0, size: 48, search: '', status: 'COMPLETED', type: '' }
        : undefined,
    new HttpContext().set(SKIP_ERROR_TOAST, true),
  );

  readonly cohortId = computed(
    () =>
      this.store.currentCohortId() ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      this.route.snapshot.paramMap.get('cohortId') ??
      '',
  );

  readonly forums = this.store.activeForums;

  /** Forum and feed tab to return to, as they were when the editor was opened. */
  readonly returnParams = computed(() =>
    toFeedReturnParams(
      this.selectedForumId(),
      parseFeedQuery(this.route.snapshot.queryParamMap).tab,
    ),
  );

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

  /** Staff see every published challenge of the cohort; a student only those he completed. */
  private readonly isStaff = computed(() => {
    const role = this.store.me()?.cohortRole;
    return role === 'PROFESSOR' || role === 'ADMIN' || role === 'GESTOR';
  });

  /** Published challenges of the cohort (Roadmap); 403 and 503 are shown inline, not as a toast. */
  protected readonly cohortChallenges = rxResource({
    params: () => this.cohortId() || undefined,
    stream: ({ params }) => this.cohortChallengesService.list(params),
  });

  readonly challengesLoading = computed(
    () =>
      this.cohortChallenges.isLoading() || (!this.isStaff() && this.attemptsResource.isLoading()),
  );

  readonly challengesFailed = computed(
    () => !!this.cohortChallenges.error() || (!this.isStaff() && !!this.attemptsResource.error()),
  );

  /** Challenge ids the student closed with a COMPLETED attempt. */
  private readonly completedChallengeIds = computed(() => {
    const attempts =
      !this.attemptsResource.error() && this.attemptsResource.hasValue()
        ? (this.attemptsResource.value()?.data ?? [])
        : [];
    return new Set(
      attempts
        .filter(attempt => !attempt.detail?.status || attempt.detail.status === 'COMPLETED')
        .map(attempt => attempt.challengeId)
        .filter(Boolean),
    );
  });

  /** Options of the picker: always labelled by title, never by the identifier. */
  readonly challengesList = computed<ChallengeOption[]>(() => {
    if (this.cohortChallenges.error() || !this.cohortChallenges.hasValue()) return [];
    const untitled = this.i18n.t('community.postEditor.challengeUntitled');
    const completed = this.completedChallengeIds();
    return (this.cohortChallenges.value() ?? [])
      .filter(challenge => this.isStaff() || completed.has(challenge.challengeId))
      .map(challenge => {
        const title = challenge.title?.trim() ?? '';
        return { id: challenge.challengeId, title: title.length > 0 ? title : untitled };
      });
  });

  /** The challenge of the route, only when the person can actually resolve it. */
  readonly initialChallengeId = computed(() => {
    const id = this.routeChallengeId();
    return this.challengesList().some(option => option.id === id) ? id : '';
  });

  retryChallenges(): void {
    this.cohortChallenges.reload();
    if (!this.isStaff()) this.attemptsResource.reload();
  }

  readonly tags = this.editorService.tags(() => {
    const prefix = this.debouncedPrefix();
    return this.store.canCreatePosts() &&
      !this.store.error() &&
      this.cohortId() &&
      prefix !== null &&
      [...prefix].length <= 50
      ? { cohortId: this.cohortId(), prefix }
      : undefined;
  });
  readonly tagSuggestions = computed(() =>
    !this.tags.error() && this.tags.hasValue() && this.tagPrefix() === this.debouncedPrefix()
      ? (this.tags.value() ?? [])
      : [],
  );

  constructor() {
    toObservable(this.tagPrefix)
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(prefix => this.debouncedPrefix.set(prefix));
    this.destroyRef.onDestroy(() => this.resolveLeave(false));
  }

  clearField(field: QuestionField): void {
    this.fieldErrors.update(errors => {
      const next = { ...errors };
      delete next[field];
      return next;
    });
    this.serverError.set(null);
  }

  onSubmit(event: SubmitPostEvent): void {
    if (
      this.loading() ||
      !this.store.canCreatePosts() ||
      this.store.error() ||
      this.store.isLoading() ||
      !this.forums().some(forum => forum.id === event.forumId)
    )
      return;
    this.serverError.set(null);
    this.fieldErrors.set({});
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
          this.fieldErrors.set(questionServerErrors(err));
          const errorKey = describeCommunityFailure(err, 'publish');
          this.serverError.set(this.i18n.t(errorKey));
        },
      });
  }

  /** Adds and validates user-selected files before any upload endpoint can be called. */
  onAttachmentFilesSelected(files: File[]): void {
    if (this.loading()) return;
    const selected = files.map(file =>
      createAttachmentUploadItem(file, `attachment-${++this.nextAttachmentUploadId}`),
    );
    this.attachmentUploads.update(items => revalidateAttachmentQueue([...items, ...selected], 0));
  }

  /** Removes one file and recalculates queue-limit errors for the remaining selections. */
  onAttachmentUploadRemoved(id: string): void {
    if (this.loading()) return;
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

  /** Announces publication after uploads and opens the feed of its forum. */
  private finishPostNavigation(forumId?: string, postType?: PostType): void {
    if (!forumId || !postType) return;
    const title = this.i18n.t('community.postEditor.successToastTitle');
    const detail =
      postType === 'CHALLENGE_RESOLUTION'
        ? this.i18n.t('community.postEditor.successResolutionBody')
        : this.i18n.t('community.postEditor.successQuestionBody');
    this.publicationCompleted = true;
    this.formDirty.set(false);
    this.toast.success(title, detail);
    this.published.emit();

    const cohort = this.cohortId();
    if (cohort) {
      void this.router.navigate(['/courses', cohort, 'community'], {
        queryParams: { foro: forumId },
      });
    } else {
      void this.router.navigate(['..'], { relativeTo: this.route });
    }
  }

  retry(): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.store.isLoading()) return;
    this.store.setLoading(true);
    this.communityService
      .loadCohortData(cohortId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.store.setLoading(false)),
      )
      .subscribe({
        next: data => {
          this.store.applyCohortData(data);
          this.store.setError(null);
        },
        error: () => this.store.setError('community.errorState'),
      });
  }

  canLeave(): boolean | Promise<boolean> {
    if (this.publicationCompleted || (!this.dirty() && !this.loading())) return true;
    this.confirmLeave.set(true);
    this.leaveDecision ??= new Promise<boolean>(resolve => {
      this.leaveResolver = resolve;
    });
    return this.leaveDecision;
  }

  resolveLeave(leave: boolean): void {
    this.confirmLeave.set(false);
    this.leaveResolver?.(leave);
    this.leaveResolver = undefined;
    this.leaveDecision = undefined;
  }

  onCancel(): void {
    if (this.embedded()) {
      this.closeRequested.emit();
      return;
    }
    const cohort = this.cohortId();
    if (cohort) {
      void this.router.navigate(['/courses', cohort, 'community'], {
        queryParams: this.returnParams(),
      });
    } else {
      void this.router.navigate(['..'], { relativeTo: this.route });
    }
  }
}
