import { DOCUMENT, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericDropdown,
  GenericIcon,
  GenericInput,
  type GenericMenuItem,
  GenericSkeleton,
  GenericSpinner,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { LoggerService } from '../../../../core/logger/logger.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { pollEvery } from '../../../../core/utils/poll-every';
import { appendAgentMention, mentionsAgent } from '../../../../shared/agent/agent.models';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import {
  classifyAttachmentUploadError,
  communityAttachmentContentType,
  createAttachmentUploadItem,
  revalidateAttachmentQueue,
} from '../../data-access/community-attachments';
import {
  communityFailureCause,
  handleCommunityMutationError,
} from '../../data-access/community.errors';
import {
  AttachmentUploadItem,
  AGENT_NOTE_STATUSES,
  AgentNote,
  PostAttachment,
  FeedItem,
  PostComment,
  PostDetail,
  PostModerationAction,
  PostStatus,
  ThreadAnswer,
  UpdateAnswerRequest,
  UpdatePostRequest,
  UserVote,
  VoteValue,
  getAttachmentDisplayName,
  isImageAttachment,
} from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { acceptsAnswers, availableStatusActions } from '../../data-access/post-moderation';
import { CommunityStore } from '../../data-access/community.store';
import { COMMUNITY_HELP_TOPICS } from '../../help-topics';
import { CommentButtonComponent } from '../../ui/comment-button/comment-button.component';
import { CommentThreadComponent } from '../../ui/comment-thread/comment-thread.component';
import { CommunityAuthorComponent } from '../../ui/community-author/community-author.component';
import { CommunityMarkdownComponent } from '../../ui/community-markdown/community-markdown.component';
import { PostAttachmentsComponent } from '../../ui/post-attachments/post-attachments.component';
import {
  PostModerationPanelComponent,
  type ModerationSubmission,
  type PostModerationPanelAction,
} from '../../ui/post-moderation-panel/post-moderation-panel.component';
import { PostAttachmentUploadComponent } from '../../ui/post-attachment-upload/post-attachment-upload.component';
import { RelativeTimePipe } from '../../ui/relative-time.pipe';
import { ReportButtonComponent } from '../../ui/report-button/report-button.component';
import { VoteButtonsComponent } from '../../ui/vote-buttons/vote-buttons.component';
import { AgentNoteComponent } from '../../ui/agent-note/agent-note.component';

/** Most reads while waiting for the agent: two minutes at the default poll interval. */
export const AGENT_MAX_CHECKS = 24;

/**
 * Container page displaying a complete community question thread,
 * its answers with accepted solution marking, and an answer submission form.
 */
/** Prefix of the menu item ids that run a status action on the post. */
const MODERATION_ITEM_PREFIX = 'moderate:';

/** Menu item id that opens the mark-as-duplicate panel. */
const DUPLICATE_ITEM_ID = 'duplicate';

@Component({
  selector: 'app-thread-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BackLinkComponent,
    DatePipe,
    RouterLink,
    TPipe,
    GenericBadge,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericDropdown,
    GenericIcon,
    GenericInput,
    GenericSkeleton,
    GenericSpinner,
    GenericTextarea,
    GenericTooltip,
    CommentButtonComponent,
    CommentThreadComponent,
    CommunityAuthorComponent,
    CommunityMarkdownComponent,
    HelpHintComponent,
    PostAttachmentsComponent,
    PostModerationPanelComponent,
    PostAttachmentUploadComponent,
    RelativeTimePipe,
    ReportButtonComponent,
    VoteButtonsComponent,
    AgentNoteComponent,
  ],
  templateUrl: './thread-page.component.html',
  styleUrl: './thread-page.component.css',
})
export class ThreadPageComponent implements OnInit {
  readonly store = inject(CommunityStore);
  private readonly communityService = inject(CommunityService);
  private readonly toastService = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly logger = inject(LoggerService);

  readonly helpTopics = COMMUNITY_HELP_TOPICS;

  /** Active thread detail. */
  readonly post = signal<PostDetail | null>(null);

  /** Ordered list of answers for the thread. */
  readonly answers = signal<ThreadAnswer[]>([]);

  /** Map of preview URLs for attachments, keeping view-state out of the domain model. */
  readonly attachmentUrls = signal<Map<string, string>>(new Map());

  /** Per-file upload state for the post author, kept separate from persisted attachments. */
  readonly attachmentUploads = signal<AttachmentUploadItem[]>([]);

  /** Prevents concurrent upload batches from starting in the same thread. */
  readonly isUploadingAttachments = signal(false);

  private nextAttachmentUploadId = 0;
  private readonly pageToastIds = new Set<string>();

  /** Loading state flag for initial thread load. */
  readonly isLoading = signal(true);

  /** Loading state flag for pagination. */
  readonly isLoadingMore = signal(false);

  /** Submitting state flag for answer form. */
  readonly isSubmitting = signal(false);

  /** Error state flag. */
  readonly hasError = signal(false);

  /** Why the thread could not be loaded, so the callout names the cause instead of the connection. */
  private readonly loadFailureCause = signal<'notFound' | 'forbidden' | null>(null);

  /** Key prefix of the callout text for the current load failure. */
  readonly loadErrorKey = computed(() => {
    const cause = this.loadFailureCause();
    return cause ? `community.errorState.${cause}` : 'community.errorState';
  });

  /** Double-click guard for accepting an answer. */
  readonly isAcceptingAnswer = signal(false);

  /** Bound value for the new answer textarea. Backed by a signal for zoneless support. */
  readonly answerText = signal('');

  /** Notes of the course @agente in the thread, under the post or the answer that asked. */
  readonly agentNotes = computed(() =>
    (this.post()?.agentNotes ?? []).filter(note => !note.isHidden),
  );

  /** Notes of the agent that answer the post itself or its comments. */
  readonly postAgentNotes = computed(() => this.agentNotes().filter(note => !note.answerId));

  /** The agent can be mentioned here: never in a challenge resolution, so it gives no solution. */
  readonly canMentionAgent = computed(() => {
    const p = this.post();
    return !!p && p.postType !== 'CHALLENGE_RESOLUTION';
  });

  /**
   * What the one live region of the page says about the agent: that it is writing, that its note
   * arrived or why it did not answer. The notes themselves are not live regions, so a long answer
   * is never read out whole.
   */
  readonly agentAnnouncement = signal('');

  /** Reads left while waiting for the agent, so a note that never arrives stops the polling. */
  private readonly agentChecksLeft = signal(0);
  /** True while the notes are being read again. */
  private readonly refreshingAgent = signal(false);
  /** Answer that just mentioned the agent: its note may not exist yet on the first reads. */
  private expectedAgentTrigger: string | null = null;

  /** Validation error for the new answer textarea. */
  readonly answerError = signal('');

  /** Tracks in-flight vote on the main post. */
  readonly isVotingPost = signal(false);

  /** Tracks in-flight votes on answers by their ID. */
  readonly votingAnswerIds = signal<Set<string>>(new Set());

  /** Double-click guard for validating the main post. */
  readonly isValidatingPost = signal(false);

  /** Tracks in-flight validations on answers by their ID. */
  readonly validatingAnswerIds = signal<Set<string>>(new Set());

  /** Whether the user has permission to validate content officially in this cohort. */
  readonly canValidateOfficially = computed(() => {
    const p = this.post();
    if (!p || p.status === 'LOCKED' || this.store.isReadOnly()) return false;
    return this.store.me()?.permissions.canValidateOfficially ?? false;
  });

  /** Whether the main post can be officially validated (must be a challenge resolution). */
  readonly canValidatePost = computed(
    () => this.post()?.postType === 'CHALLENGE_RESOLUTION' && this.canValidateOfficially(),
  );

  /** Current cohort ID resolved from store or route tree. */
  readonly cohortId = computed(
    () =>
      this.store.currentCohortId() ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      this.route.snapshot.paramMap.get('cohortId') ??
      '',
  );

  /** Current post UUID from route params. */
  readonly postId = signal<string>('');

  /** Authenticated user ID. */
  readonly currentUserId = computed(() => this.store.me()?.userId ?? '');

  /** Current viewer's effective cohort role. */
  readonly cohortRole = computed(() => this.store.me()?.cohortRole ?? 'STUDENT');

  /** Whether the current viewer has staff privileges (docent, admin, gestor). */
  readonly isStaff = computed(() => {
    const role = this.cohortRole();
    return role === 'PROFESSOR' || role === 'ADMIN' || role === 'GESTOR';
  });

  /** Whether user can edit the post. */
  canEditPost(post: PostDetail): boolean {
    if (post.isDeleted || this.store.isReadOnly()) return false;
    const isPostAuthor = post.authorUserId === this.currentUserId();
    if (isPostAuthor) {
      return post.status !== 'LOCKED';
    }
    if (this.isStaff()) {
      return true;
    }
    if (this.store.me()?.permissions.canEditTagsAndTitles) {
      return true;
    }
    return false;
  }

  /** Whether user can delete the post. */
  canDeletePost(post: PostDetail): boolean {
    if (post.isDeleted || this.store.isReadOnly()) return false;
    const isPostAuthor = post.authorUserId === this.currentUserId();
    return isPostAuthor || this.isStaff();
  }

  /** Whether user can edit an answer. */
  canEditAnswer(answer: ThreadAnswer): boolean {
    if (answer.isDeleted || this.store.isReadOnly()) return false;
    const isAnswerAuthor = answer.authorUserId === this.currentUserId();
    if (isAnswerAuthor) {
      return this.post()?.status !== 'LOCKED';
    }
    if (this.isStaff()) {
      return true;
    }
    return false;
  }

  /** Whether user can delete an answer. */
  canDeleteAnswer(answer: ThreadAnswer): boolean {
    if (answer.isDeleted || this.store.isReadOnly()) return false;
    const isAnswerAuthor = answer.authorUserId === this.currentUserId();
    return isAnswerAuthor || this.isStaff();
  }

  /**
   * Whether the viewer can report content by the given author: the backend refuses
   * reports in a read-only community, and reporting your own content makes no sense.
   */
  canReport(authorUserId: string): boolean {
    if (this.store.isReadOnly() || !this.store.me()) return false;
    return authorUserId !== this.currentUserId();
  }

  /** Gets menu items for post ⋮ dropdown. */
  getPostMenuItems(post: PostDetail): GenericMenuItem[] {
    const items: GenericMenuItem[] = [];
    if (this.canEditPost(post)) {
      items.push({
        id: 'edit',
        label: this.i18n.t('community.thread.actions.edit'),
      });
    }
    if (this.canDeletePost(post)) {
      items.push({
        id: 'delete',
        label: this.i18n.t('community.thread.actions.delete'),
        danger: true,
      });
    }
    for (const action of this.getStatusActions(post)) {
      items.push({
        id: `${MODERATION_ITEM_PREFIX}${action}`,
        label: this.i18n.t(`community.thread.actions.${action.toLowerCase()}`),
      });
    }
    if (this.canFeature(post)) {
      items.push({
        id: `${MODERATION_ITEM_PREFIX}${post.isFeatured ? 'UNFEATURE' : 'FEATURE'}`,
        label: this.i18n.t(`community.thread.actions.${post.isFeatured ? 'unfeature' : 'feature'}`),
      });
    }
    if (this.canMarkDuplicate(post)) {
      items.push({
        id: DUPLICATE_ITEM_ID,
        label: this.i18n.t('community.thread.actions.duplicate'),
      });
    }
    return items;
  }

  /** Whether the viewer can feature the question, or take the feature off. */
  private canFeature(post: PostDetail): boolean {
    return (
      (this.store.me()?.permissions.canFeaturePosts ?? false) &&
      post.postType === 'QUESTION' &&
      !post.isDeleted &&
      !this.store.isReadOnly()
    );
  }

  /** Whether the viewer can mark the post as a duplicate of another question. */
  private canMarkDuplicate(post: PostDetail): boolean {
    return (
      (this.store.me()?.permissions.canMarkDuplicates ?? false) &&
      post.postType === 'QUESTION' &&
      post.status !== 'DUPLICATE' &&
      !post.isDeleted &&
      !this.store.isReadOnly()
    );
  }

  /** State changes the viewer can apply to the post, by permission and current status. */
  private getStatusActions(post: PostDetail): PostModerationAction[] {
    const permissions = this.store.me()?.permissions;
    if (!permissions || post.isDeleted || this.store.isReadOnly()) return [];
    return availableStatusActions(post.status, permissions);
  }

  /** Gets menu items for answer ⋮ dropdown. */
  getAnswerMenuItems(answer: ThreadAnswer): GenericMenuItem[] {
    const items: GenericMenuItem[] = [];
    if (this.canEditAnswer(answer)) {
      items.push({
        id: 'edit',
        label: this.i18n.t('community.thread.actions.edit'),
      });
    }
    if (this.canDeleteAnswer(answer)) {
      items.push({
        id: 'delete',
        label: this.i18n.t('community.thread.actions.delete'),
        danger: true,
      });
    }
    return items;
  }

  /** Whether the main post is currently being edited inline. */
  readonly isEditingPost = signal(false);

  /** Form fields for editing post. */
  readonly editPostTitle = signal('');
  readonly editPostTags = signal('');
  readonly editPostContent = signal('');
  readonly editPostReason = signal('');

  /** Tracks whether submit was attempted for post edit form. */
  readonly editPostSubmitted = signal(false);

  /** Whether post update request is in flight. */
  readonly isUpdatingPost = signal(false);

  /** Whether current editor can edit the post markdown body (author or staff). */
  readonly canEditPostBody = computed(() => {
    return this.isAuthor() || this.isStaff();
  });

  /** Whether reason is required for post edit (mandatory if editing third-party post). */
  readonly isPostReasonRequired = computed(() => {
    return !this.isAuthor();
  });

  /** Validation issues for editing post. */
  readonly editPostIssues = computed<{
    title?: string;
    tags?: string;
    content?: string;
    reason?: string;
  }>(() => {
    const issues: { title?: string; tags?: string; content?: string; reason?: string } = {};
    const title = this.editPostTitle().trim();
    if (!title) {
      issues.title = 'community.thread.edit.errors.titleRequired';
    } else if (title.length < 10 || title.length > 255) {
      issues.title = 'community.thread.edit.errors.titleLength';
    }

    const tags = this.parseTags(this.editPostTags());
    if (tags.length === 0 || tags.length > 5) {
      issues.tags = 'community.thread.edit.errors.tagsCount';
    }

    if (this.canEditPostBody()) {
      const content = this.editPostContent().trim();
      if (!content) {
        issues.content = 'community.thread.edit.errors.contentRequired';
      } else if (content.length > 30000) {
        issues.content = 'community.thread.edit.errors.contentLength';
      }
    }

    if (this.isPostReasonRequired()) {
      const reason = this.editPostReason().trim();
      if (!reason) {
        issues.reason = 'community.thread.edit.errors.reasonRequired';
      } else if (reason.length > 500) {
        issues.reason = 'community.thread.edit.errors.reasonLength';
      }
    }

    return issues;
  });

  /** Summary items to show in the error banner for post edit form. */
  readonly editPostSummary = computed<string[]>(() => {
    if (!this.editPostSubmitted()) return [];
    const issues = this.editPostIssues();
    const items: string[] = [];
    if (issues.title) items.push(this.i18n.t(issues.title));
    if (issues.tags) items.push(this.i18n.t(issues.tags));
    if (issues.content) items.push(this.i18n.t(issues.content));
    if (issues.reason) items.push(this.i18n.t(issues.reason));
    return items;
  });

  /** ID of answer currently being edited inline, or null. */
  readonly editingAnswerId = signal<string | null>(null);

  /** Form fields for editing answer. */
  readonly editAnswerContent = signal('');
  readonly editAnswerReason = signal('');

  /** Tracks whether submit was attempted for answer edit form. */
  readonly editAnswerSubmitted = signal(false);

  /** Whether answer update request is in flight. */
  readonly isUpdatingAnswer = signal(false);

  /** The answer entity currently being edited. */
  readonly currentEditingAnswer = computed(() => {
    const id = this.editingAnswerId();
    if (!id) return null;
    return this.answers().find(a => a.id === id) ?? null;
  });

  /** Whether reason is required for editing current answer. */
  readonly isAnswerReasonRequired = computed(() => {
    const answer = this.currentEditingAnswer();
    if (!answer) return false;
    return answer.authorUserId !== this.currentUserId();
  });

  /** Validation issues for editing answer. */
  readonly editAnswerIssues = computed<{ content?: string; reason?: string }>(() => {
    const issues: { content?: string; reason?: string } = {};
    const content = this.editAnswerContent().trim();
    if (!content) {
      issues.content = 'community.thread.edit.errors.contentRequired';
    } else if (content.length > 30000) {
      issues.content = 'community.thread.edit.errors.contentLength';
    }

    if (this.isAnswerReasonRequired()) {
      const reason = this.editAnswerReason().trim();
      if (!reason) {
        issues.reason = 'community.thread.edit.errors.reasonRequired';
      } else if (reason.length > 500) {
        issues.reason = 'community.thread.edit.errors.reasonLength';
      }
    }

    return issues;
  });

  /** Summary items to show in the error banner for answer edit form. */
  readonly editAnswerSummary = computed<string[]>(() => {
    if (!this.editAnswerSubmitted()) return [];
    const issues = this.editAnswerIssues();
    const items: string[] = [];
    if (issues.content) items.push(this.i18n.t(issues.content));
    if (issues.reason) items.push(this.i18n.t(issues.reason));
    return items;
  });

  /** Target being confirmed for deletion. */
  readonly deleteTarget = signal<{ type: 'post' | 'answer'; id: string } | null>(null);

  /** Whether the confirm modal is open. */
  readonly isDeleteConfirmOpen = signal(false);

  /** ID of the comment whose inline delete confirmation is open (one at a time). */
  readonly confirmingCommentId = signal('');

  /** Failure of the last comment delete attempt, shown in that comment. */
  readonly commentDeleteFailure = signal<{ commentId: string; message: string } | null>(null);

  /** Whether deletion request is in flight. */
  readonly isDeleting = signal(false);

  /** Title of the deletion confirm modal. */
  readonly deleteConfirmTitle = computed(() => {
    const target = this.deleteTarget();
    if (target?.type === 'post') {
      return this.i18n.t('community.thread.deleteConfirm.postTitle');
    }
    return this.i18n.t('community.thread.deleteConfirm.answerTitle');
  });

  /** Message of the deletion confirm modal. */
  readonly deleteConfirmMessage = computed(() => {
    const target = this.deleteTarget();
    if (target?.type === 'post') {
      return this.i18n.t('community.thread.deleteConfirm.postMessage');
    }
    return this.i18n.t('community.thread.deleteConfirm.answerMessage');
  });

  /** Target whose comment composer is open: `'post'` or an answer ID. */
  readonly commentComposerTarget = signal<string | null>(null);

  /** Whether a comment is being sent. */
  readonly isCommenting = signal(false);

  /** Translation key of the last failed comment, or an empty string. */
  readonly commentSubmitError = signal('');

  /** Comments of the question that are still visible. */
  readonly postCommentCount = computed(() => this.countVisibleComments(this.post()?.comments));

  /**
   * Whether the viewer can comment the question. Only a locked thread or a read-only community
   * refuse comments (tpi-community CommentService): a closed or duplicated question still takes
   * them, so this does not depend on {@link canReply}, which closing a question turns off.
   */
  readonly canCommentPost = computed(() => {
    const p = this.post();
    if (!p || p.isDeleted || p.status === 'LOCKED' || this.store.isReadOnly()) return false;
    return this.store.me()?.permissions.canReply ?? false;
  });

  /** Comments of an answer that are still visible. */
  answerCommentCount(answer: ThreadAnswer): number {
    return this.countVisibleComments(answer.comments);
  }

  /** Whether the viewer can comment this answer. */
  canCommentAnswer(answer: ThreadAnswer): boolean {
    return !answer.isDeleted && this.canCommentPost();
  }

  /** Only the author deletes a comment, and never in a read-only community. */
  canDeleteComment(comment: PostComment): boolean {
    return (
      !comment.isDeleted &&
      !this.store.isReadOnly() &&
      comment.authorUserId === this.currentUserId()
    );
  }

  private countVisibleComments(comments: readonly PostComment[] | undefined): number {
    return comments?.filter(comment => !comment.isDeleted).length ?? 0;
  }

  private parseTags(tagsStr: string): string[] {
    return tagsStr
      .split(',')
      .map(t => t.trim().replace(/^#+/, ''))
      .filter(t => t.length > 0);
  }

  private postEditTrigger: HTMLElement | null = null;
  private readonly answerEditTriggers = new Map<string, HTMLElement | null>();

  isPostEditDirty(): boolean {
    if (!this.isEditingPost()) return false;
    const p = this.post();
    if (!p) return false;
    const originalTags = p.tags?.map(t => t.name).join(', ') ?? '';
    const originalContent = p.contentMarkdown ?? '';
    return (
      this.editPostTitle() !== p.title ||
      this.editPostTags() !== originalTags ||
      this.editPostContent() !== originalContent ||
      this.editPostReason().trim() !== ''
    );
  }

  isAnswerEditDirty(): boolean {
    const answerId = this.editingAnswerId();
    if (!answerId) return false;
    const answer = this.answers().find(a => a.id === answerId);
    if (!answer) return false;
    const originalContent = answer.contentMarkdown ?? '';
    return this.editAnswerContent() !== originalContent || this.editAnswerReason().trim() !== '';
  }

  startEditPost(): void {
    const p = this.post();
    if (!p) return;
    if (this.isEditingPost()) return;

    if (this.isAnswerEditDirty()) {
      this.showPageToast('info', this.i18n.t('community.thread.edit.unsavedWarning'));
      return;
    }

    this.postEditTrigger = (this.document.activeElement as HTMLElement) ?? null;
    this.cancelEditAnswer();
    this.editPostTitle.set(p.title);
    this.editPostTags.set(p.tags?.map(t => t.name).join(', ') ?? '');
    this.editPostContent.set(p.contentMarkdown ?? '');
    this.editPostReason.set('');
    this.editPostSubmitted.set(false);
    this.isEditingPost.set(true);

    afterNextRender(
      () => {
        const input =
          this.document.querySelector<HTMLElement>('#edit-post-title-input input') ??
          this.document.querySelector<HTMLElement>('#edit-post-title-input') ??
          this.document.querySelector<HTMLElement>('.post-section .inline-edit-form input');
        input?.focus();
      },
      { injector: this.injector },
    );
  }

  cancelEditPost(): void {
    this.isEditingPost.set(false);
    this.restorePostFocus();
  }

  private restorePostFocus(): void {
    afterNextRender(
      () => {
        const trigger =
          this.document.querySelector<HTMLElement>('#post-actions-dropdown button') ??
          this.document.querySelector<HTMLElement>('#post-actions-dropdown') ??
          this.postEditTrigger;
        trigger?.focus();
      },
      { injector: this.injector },
    );
  }

  submitEditPost(): void {
    this.editPostSubmitted.set(true);
    const issues = this.editPostIssues();
    if (Object.keys(issues).length > 0) {
      return;
    }

    const p = this.post();
    if (!p) return;

    this.isUpdatingPost.set(true);
    const tags = this.parseTags(this.editPostTags());
    const request: UpdatePostRequest = {
      title: this.editPostTitle().trim(),
      tags,
    };

    if (this.canEditPostBody()) {
      request.contentMarkdown = this.editPostContent().trim();
    }
    if (this.isPostReasonRequired()) {
      request.reason = this.editPostReason().trim();
    }

    this.communityService
      .updatePost(p.id, request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => {
          this.post.set(updated);
          this.isEditingPost.set(false);
          this.isUpdatingPost.set(false);
          this.showPageToast('success', this.i18n.t('community.thread.edit.successPost'));
          this.restorePostFocus();
        },
        error: err => {
          handleCommunityMutationError(err, this.store);
          this.isUpdatingPost.set(false);
          this.showPageToast('error', this.resolveEditError(err));
        },
      });
  }

  startEditAnswer(answer: ThreadAnswer): void {
    if (this.editingAnswerId() === answer.id) return;

    if (
      this.isPostEditDirty() ||
      (this.isAnswerEditDirty() && this.editingAnswerId() !== answer.id)
    ) {
      this.showPageToast('info', this.i18n.t('community.thread.edit.unsavedWarning'));
      return;
    }

    this.answerEditTriggers.set(answer.id, (this.document.activeElement as HTMLElement) ?? null);
    this.cancelEditPost();
    this.editingAnswerId.set(answer.id);
    this.editAnswerContent.set(answer.contentMarkdown ?? '');
    this.editAnswerReason.set('');
    this.editAnswerSubmitted.set(false);

    afterNextRender(
      () => {
        const textarea =
          this.document.querySelector<HTMLElement>(
            `#edit-answer-content-input-${answer.id} textarea`,
          ) ??
          this.document.querySelector<HTMLElement>(`#edit-answer-content-input-${answer.id}`) ??
          this.document.querySelector<HTMLElement>(
            `#answer-${answer.id} .inline-edit-form textarea`,
          );
        textarea?.focus();
      },
      { injector: this.injector },
    );
  }

  cancelEditAnswer(): void {
    const id = this.editingAnswerId();
    this.editingAnswerId.set(null);
    if (id) {
      this.restoreAnswerFocus(id);
    }
  }

  private restoreAnswerFocus(answerId: string): void {
    afterNextRender(
      () => {
        const trigger =
          this.document.querySelector<HTMLElement>(`#answer-actions-dropdown-${answerId} button`) ??
          this.document.querySelector<HTMLElement>(`#answer-actions-dropdown-${answerId}`) ??
          this.answerEditTriggers.get(answerId);
        trigger?.focus();
      },
      { injector: this.injector },
    );
  }

  submitEditAnswer(): void {
    this.editAnswerSubmitted.set(true);
    const issues = this.editAnswerIssues();
    if (Object.keys(issues).length > 0) {
      return;
    }

    const answerId = this.editingAnswerId();
    if (!answerId) return;

    this.isUpdatingAnswer.set(true);
    const request: UpdateAnswerRequest = {
      contentMarkdown: this.editAnswerContent().trim(),
    };
    if (this.isAnswerReasonRequired()) {
      request.reason = this.editAnswerReason().trim();
    }

    this.communityService
      .updateAnswer(answerId, request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => {
          this.answers.update(list =>
            list.map(a => (a.id === answerId ? { ...a, ...updated } : a)),
          );
          this.editingAnswerId.set(null);
          this.isUpdatingAnswer.set(false);
          this.showPageToast('success', this.i18n.t('community.thread.edit.successAnswer'));
          this.restoreAnswerFocus(answerId);
        },
        error: err => {
          handleCommunityMutationError(err, this.store);
          this.isUpdatingAnswer.set(false);
          this.showPageToast('error', this.resolveEditError(err));
        },
      });
  }

  requestDeletePost(post: PostDetail): void {
    this.deleteTarget.set({ type: 'post', id: post.id });
    this.isDeleteConfirmOpen.set(true);
  }

  requestDeleteAnswer(answer: ThreadAnswer): void {
    this.deleteTarget.set({ type: 'answer', id: answer.id });
    this.isDeleteConfirmOpen.set(true);
  }

  /** Opens the inline confirmation of a comment, closing any other one. */
  requestDeleteComment(comment: PostComment): void {
    if (this.isDeleting()) return;
    this.commentDeleteFailure.set(null);
    this.confirmingCommentId.set(comment.id);
  }

  /** Closes the inline confirmation without deleting. */
  cancelDeleteComment(): void {
    if (this.isDeleting()) return;
    this.commentDeleteFailure.set(null);
    this.confirmingCommentId.set('');
  }

  /** Deletes the confirmed comment; a failure stays inline in that comment. */
  confirmDeleteComment(comment: PostComment): void {
    if (this.isDeleting()) return;

    const { target, next } = this.locateComment(comment.id);
    this.isDeleting.set(true);
    this.commentDeleteFailure.set(null);

    this.communityService
      .deleteComment(comment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isDeleting.set(false);
          this.confirmingCommentId.set('');
          this.markCommentDeleted(comment.id);
          this.toastService.success(this.i18n.t('community.thread.comments.deleteConfirm.success'));
          this.focusAfterCommentDeleted(comment.id, target, next);
        },
        error: err => {
          handleCommunityMutationError(err, this.store);
          this.isDeleting.set(false);
          this.commentDeleteFailure.set({
            commentId: comment.id,
            message: this.resolveDeleteError(err),
          });
        },
      });
  }

  cancelDelete(): void {
    this.isDeleteConfirmOpen.set(false);
    this.deleteTarget.set(null);
  }

  confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target || this.isDeleting()) return;

    this.isDeleting.set(true);

    if (target.type === 'post') {
      this.communityService
        .deletePost(target.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.isDeleting.set(false);
            this.isDeleteConfirmOpen.set(false);
            this.deleteTarget.set(null);
            this.post.update(p => (p ? { ...p, isDeleted: true, contentMarkdown: null } : null));
            this.showPageToast(
              'success',
              this.i18n.t('community.thread.deleteConfirm.successPost'),
            );
          },
          error: err => {
            handleCommunityMutationError(err, this.store);
            this.isDeleting.set(false);
            this.showPageToast('error', this.resolveDeleteError(err));
          },
        });
    } else {
      this.communityService
        .deleteAnswer(target.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.isDeleting.set(false);
            this.isDeleteConfirmOpen.set(false);
            this.deleteTarget.set(null);
            this.answers.update(list =>
              list.map(a =>
                a.id === target.id ? { ...a, isDeleted: true, contentMarkdown: null } : a,
              ),
            );
            this.showPageToast(
              'success',
              this.i18n.t('community.thread.deleteConfirm.successAnswer'),
            );
          },
          error: err => {
            handleCommunityMutationError(err, this.store);
            this.isDeleting.set(false);
            this.showPageToast('error', this.resolveDeleteError(err));
          },
        });
    }
  }

  /** Moderation action waiting for its reason, or `null` while the panel is closed. */
  readonly moderationAction = signal<PostModerationPanelAction | null>(null);

  /** Whether the moderation action is being sent. */
  readonly isModerating = signal(false);

  /** i18n key of the failure the last moderation action answered, or `null`. */
  readonly moderationErrorKey = signal<string | null>(null);

  /** Questions the last duplicate search found, without the post being marked. */
  readonly duplicateResults = signal<FeedItem[]>([]);

  /** Whether a duplicate search is running. */
  readonly isSearchingDuplicates = signal(false);

  /** Whether the last duplicate search failed. */
  readonly duplicateSearchFailed = signal(false);

  /** Search in flight; a newer query replaces it. */
  private duplicateSearch: Subscription | null = null;

  /** Opens the inline panel of an action, always from an empty state. */
  private openModerationPanel(action: PostModerationPanelAction): void {
    this.forgetDuplicateSearch();
    this.moderationErrorKey.set(null);
    this.moderationAction.set(action);
  }

  /** Closes the panel without running the action and gives the focus back to the ⋮ menu. */
  cancelModeration(): void {
    if (this.isModerating()) return;
    this.closeModerationPanel();
    this.restorePostFocus();
  }

  private closeModerationPanel(): void {
    this.forgetDuplicateSearch();
    this.moderationAction.set(null);
    this.moderationErrorKey.set(null);
  }

  private forgetDuplicateSearch(): void {
    this.duplicateSearch?.unsubscribe();
    this.duplicateResults.set([]);
    this.isSearchingDuplicates.set(false);
    this.duplicateSearchFailed.set(false);
  }

  /** Looks for the original question among the cohort's; `''` clears the results. */
  onDuplicateSearch(query: string): void {
    this.duplicateSearch?.unsubscribe();
    this.duplicateSearchFailed.set(false);
    if (!query) {
      this.duplicateResults.set([]);
      this.isSearchingDuplicates.set(false);
      return;
    }
    this.isSearchingDuplicates.set(true);
    this.duplicateSearch = this.communityService
      .searchPosts(this.cohortId(), query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: page => {
          const currentId = this.post()?.id;
          this.duplicateResults.set(
            page.items.filter(item => item.id !== currentId && item.status !== 'DUPLICATE'),
          );
          this.isSearchingDuplicates.set(false);
        },
        error: () => {
          this.duplicateResults.set([]);
          this.duplicateSearchFailed.set(true);
          this.isSearchingDuplicates.set(false);
        },
      });
  }

  /** Runs the pending action with what the moderator wrote in the panel. */
  confirmModeration(submission: ModerationSubmission): void {
    const action = this.moderationAction();
    const post = this.post();
    if (!action || !post || this.isModerating()) return;

    this.isModerating.set(true);
    this.moderationErrorKey.set(null);
    const isDuplicate = action === 'DUPLICATE';
    this.communityService
      .moderate('POST', post.id, {
        action: action === 'UNFEATURE' ? 'FEATURE' : action,
        reason: submission.reason,
        reportId: null,
        ...(isDuplicate && { canonicalPostId: submission.canonicalPostId }),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isModerating.set(false);
          this.closeModerationPanel();
          this.toastService.success(
            this.i18n.t(
              isDuplicate
                ? 'community.duplicate.toast'
                : `community.postModeration.toast.${action}`,
            ),
          );
          this.refreshPostState(post.id);
          this.focusPostHeading();
        },
        error: err => {
          handleCommunityMutationError(err, this.store);
          this.isModerating.set(false);
          const base = isDuplicate
            ? 'community.duplicate.errors.'
            : 'community.postModeration.errors.';
          this.moderationErrorKey.set(this.resolveModerationErrorKey(err, base));
          if (err instanceof ApiError && err.problem.status === 409) {
            this.refreshPostState(post.id);
          }
        },
      });
  }

  /** Moves the focus to the title of the question, where the result of the action shows. */
  private focusPostHeading(): void {
    afterNextRender(() => this.document.querySelector<HTMLElement>('#thread-title')?.focus(), {
      injector: this.injector,
    });
  }

  /** Re-reads the post and keeps only the fields a moderation action can change. */
  private refreshPostState(id: string): void {
    this.communityService
      .getPostThread(id, 0, 1)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: fresh =>
          this.post.update(current =>
            current
              ? {
                  ...current,
                  status: fresh.status,
                  isFeatured: fresh.isFeatured,
                  canonicalPostId: fresh.canonicalPostId,
                  canonicalPost: fresh.canonicalPost,
                  updatedAt: fresh.updatedAt,
                }
              : current,
          ),
        error: () => this.toastService.error(this.i18n.t('community.errorState.description')),
      });
  }

  /** Maps a failed moderation call to an i18n key under the `base` of the action. */
  private resolveModerationErrorKey(error: unknown, base: string): string {
    if (!(error instanceof ApiError)) return `${base}generic`;
    const slug = (error.problem.type ?? '').split('/').pop() ?? '';
    const status = error.problem.status;
    if (slug === 'community-read-only') return `${base}readOnly`;
    if (slug === 'conflict' || status === 409) return `${base}conflict`;
    if (slug === 'access-denied' || status === 403) return `${base}forbidden`;
    if (status === 404) return `${base}notFound`;
    if (slug === 'validation' || slug === 'validation-failed' || status === 422 || status === 400) {
      return `${base}invalid`;
    }
    return `${base}generic`;
  }

  /** Opens the comment composer of a target, or closes it when it is already open. */
  toggleCommentComposer(target: string): void {
    if (this.commentComposerTarget() === target) {
      this.cancelComment(target);
      return;
    }
    if (!this.canCommentTarget(target)) return;
    this.commentSubmitError.set('');
    this.commentComposerTarget.set(target);
  }

  /** Closes the composer of a target and gives the focus back to its comment button. */
  cancelComment(target: string): void {
    this.commentComposerTarget.set(null);
    this.commentSubmitError.set('');
    this.focusCommentButton(target);
  }

  /** Sends a comment on the question (`'post'`) or on the answer with that ID. */
  submitComment(target: string, text: string): void {
    if (this.isCommenting()) return;

    const request$ =
      target === 'post'
        ? this.communityService.commentPost(this.postId(), text)
        : this.communityService.commentAnswer(target, text);

    this.isCommenting.set(true);
    this.commentSubmitError.set('');

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: created => {
        this.appendComment(target, created);
        this.isCommenting.set(false);
        this.commentComposerTarget.set(null);
        this.toastService.success(this.i18n.t('community.thread.comments.success'));
        this.focusComment(created.id);
      },
      error: err => {
        handleCommunityMutationError(err, this.store);
        this.isCommenting.set(false);
        this.commentSubmitError.set(this.resolveCommentError(err));
      },
    });
  }

  private canCommentTarget(target: string): boolean {
    if (target === 'post') return this.canCommentPost();
    const answer = this.answers().find(a => a.id === target);
    return !!answer && this.canCommentAnswer(answer);
  }

  private appendComment(target: string, created: PostComment): void {
    if (target === 'post') {
      this.post.update(p => (p ? { ...p, comments: [...(p.comments ?? []), created] } : p));
      return;
    }
    this.answers.update(list =>
      list.map(a => (a.id === target ? { ...a, comments: [...(a.comments ?? []), created] } : a)),
    );
  }

  private markCommentDeleted(commentId: string): void {
    const mark = (comment: PostComment): PostComment =>
      comment.id === commentId ? { ...comment, isDeleted: true, contentText: null } : comment;
    this.post.update(p => (p ? { ...p, comments: (p.comments ?? []).map(mark) } : p));
    this.answers.update(list =>
      list.map(a => (a.comments ? { ...a, comments: a.comments.map(mark) } : a)),
    );
  }

  private focusCommentButton(target: string): void {
    const hostId = target === 'post' ? 'post-comment-button' : `answer-comment-button-${target}`;
    afterNextRender(
      () => {
        const host = this.document.getElementById(hostId);
        (host?.querySelector<HTMLElement>('button') ?? host)?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Finds the thread a comment belongs to and the comment that follows it there. */
  private locateComment(commentId: string): { target: string; next: PostComment | undefined } {
    const find = (
      comments: readonly PostComment[] | undefined,
      target: string,
    ): { target: string; next: PostComment | undefined } | null => {
      const index = (comments ?? []).findIndex(c => c.id === commentId);
      return index < 0 ? null : { target, next: comments?.[index + 1] };
    };
    const inPost = find(this.post()?.comments, 'post');
    if (inPost) return inPost;
    for (const answer of this.answers()) {
      const found = find(answer.comments, answer.id);
      if (found) return found;
    }
    return { target: 'post', next: undefined };
  }

  /** Moves the focus to the next comment, or to the comment button, or to the removed comment. */
  private focusAfterCommentDeleted(
    commentId: string,
    target: string,
    next: PostComment | undefined,
  ): void {
    if (next) {
      this.focusComment(next.id);
      return;
    }
    const hostId = target === 'post' ? 'post-comment-button' : `answer-comment-button-${target}`;
    afterNextRender(
      () => {
        const host = this.document.getElementById(hostId);
        const button = host?.querySelector<HTMLElement>('button') ?? host;
        (button ?? this.document.getElementById(`comment-${commentId}`))?.focus();
      },
      { injector: this.injector },
    );
  }

  private focusComment(commentId: string): void {
    afterNextRender(
      () => {
        this.document.getElementById(`comment-${commentId}`)?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Resolves the translation key of the message for a failed comment. */
  private resolveCommentError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = error.slug ?? type.split('/').pop() ?? '';
      const status = error.problem.status;
      if (slug === 'community-read-only') {
        return 'community.thread.comments.errors.readOnly';
      }
      if (slug === 'conflict' || status === 409) {
        return 'community.thread.comments.errors.locked';
      }
      if (slug === 'access-denied' || status === 403) {
        return 'community.thread.comments.errors.accessDenied';
      }
      if (status === 404) {
        return 'community.thread.comments.errors.notFound';
      }
      if (slug === 'validation' || slug === 'validation-failed' || status === 422) {
        return 'community.thread.comments.errors.validationFailed';
      }
    }
    return 'community.thread.comments.errors.submitFailed';
  }

  onPostMenuSelect(item: GenericMenuItem): void {
    const p = this.post();
    if (!p) return;
    if (item.id === 'edit') {
      this.startEditPost();
    } else if (item.id === 'delete') {
      this.requestDeletePost(p);
    } else if (item.id === DUPLICATE_ITEM_ID) {
      this.openModerationPanel('DUPLICATE');
    } else if (item.id.startsWith(MODERATION_ITEM_PREFIX)) {
      this.openModerationPanel(
        item.id.slice(MODERATION_ITEM_PREFIX.length) as PostModerationPanelAction,
      );
    }
  }

  onAnswerMenuSelect(answer: ThreadAnswer, item: GenericMenuItem): void {
    if (item.id === 'edit') {
      this.startEditAnswer(answer);
    } else if (item.id === 'delete') {
      this.requestDeleteAnswer(answer);
    }
  }

  /** Whether the current viewer is the author of this post. */
  readonly isAuthor = computed(() => {
    const p = this.post();
    return p?.authorUserId === this.currentUserId();
  });

  /** Upload is restricted to the post author while both community and post accept changes. */
  readonly canUploadAttachments = computed(() => {
    const post = this.post();
    return (
      !!post &&
      this.isAuthor() &&
      !post.isDeleted &&
      post.status !== 'LOCKED' &&
      post.status !== 'HIDDEN' &&
      !this.store.isReadOnly()
    );
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const id of this.pageToastIds) this.toastService.dismiss(id);
      this.pageToastIds.clear();
    });
    // The tick does nothing unless a note of the agent may still arrive.
    pollEvery(
      () => {
        if (this.waitingForAgent()) {
          this.refreshAgentNotes();
        }
      },
      { isBusy: () => this.refreshingAgent() },
    );
  }

  /** Whether the user can post answers to this thread. */
  readonly canReply = computed(() => {
    const p = this.post();
    if (!p || !acceptsAnswers(p.status) || this.store.isReadOnly()) return false;
    return this.store.me()?.permissions.canReply ?? false;
  });

  /** Whether the user can vote on posts and answers in this thread. */
  readonly canVote = computed(() => {
    const p = this.post();
    if (!p || p.status === 'LOCKED' || this.store.isReadOnly()) return false;
    return this.store.me()?.permissions.canVote ?? false;
  });

  /** Whether there are more answers to paginate. */
  readonly hasMoreAnswers = computed(() => {
    const p = this.post();
    return p ? this.answers().length < p.totalAnswers : false;
  });

  /** True while a note of the agent may still arrive; the timer only runs meanwhile. */
  private readonly waitingForAgent = computed(() => this.agentChecksLeft() > 0);

  /** Notes of the agent under one answer. */
  agentNotesOf(answerId: string): AgentNote[] {
    return this.agentNotes().filter(note => note.answerId === answerId);
  }

  /** Adds "@agente" to the new answer, so the agent answers it with the course material. */
  insertAgentMention(): void {
    this.answerText.update(appendAgentMention);
  }

  /**
   * Reads the thread again while a note of the agent is being written, keeping the answers the
   * person already paged in. It stops when no note is pending, or after {@link AGENT_MAX_CHECKS}
   * reads counted from the load or from the mention, so a note that never resolves stops too.
   */
  refreshAgentNotes(): void {
    const id = this.postId();
    if (!id || this.agentChecksLeft() === 0) {
      return;
    }
    this.agentChecksLeft.update(left => left - 1);
    this.refreshingAgent.set(true);
    this.communityService
      .getPostThread(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.refreshingAgent.set(false);
          const notes = data.agentNotes ?? [];
          this.announceResolvedNotes(notes);
          this.post.update(p => (p ? { ...p, agentNotes: notes } : p));
          const expected = this.expectedAgentTrigger;
          const noteCreated = !expected || notes.some(note => note.triggerId === expected);
          if (noteCreated && !notes.some(note => note.status === 'PENDING')) {
            this.agentChecksLeft.set(0);
            this.expectedAgentTrigger = null;
          }
        },
        error: (error: unknown) => {
          this.refreshingAgent.set(false);
          this.logger.warn('Could not read the notes of the agent again', error);
        },
      });
  }

  /** Starts waiting for a note of the agent and says so in the live region. */
  private waitForAgent(triggerId: string | null = null): void {
    this.expectedAgentTrigger = triggerId;
    this.agentChecksLeft.set(AGENT_MAX_CHECKS);
    this.agentAnnouncement.set(this.i18n.t('community.agentNote.status.PENDING'));
  }

  /** Announces the notes that were being written and are not anymore. */
  private announceResolvedNotes(notes: readonly AgentNote[]): void {
    const wasPending = new Set(
      this.agentNotes()
        .filter(note => note.status === 'PENDING')
        .map(note => note.id),
    );
    const expected = this.expectedAgentTrigger;
    const resolved = notes.find(
      note => note.status !== 'PENDING' && (wasPending.has(note.id) || note.triggerId === expected),
    );
    if (!resolved) {
      return;
    }
    const status = AGENT_NOTE_STATUSES.find(known => known === resolved.status) ?? 'FAILED';
    this.agentAnnouncement.set(
      this.i18n.t(
        status === 'READY' && resolved.contentMarkdown?.trim()
          ? 'community.agentNote.announce.ready'
          : `community.agentNote.status.${status}`,
      ),
    );
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = params.get('postId');
      if (id) {
        this.postId.set(id);
        this.loadThread(id);
      } else {
        this.hasError.set(true);
        this.isLoading.set(false);
      }
    });
  }

  /**
   * Loads the thread data and its answers from the backend.
   */
  loadThread(id = this.postId()): void {
    if (!id) {
      this.hasError.set(true);
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.hasError.set(false);
    this.loadFailureCause.set(null);

    this.communityService
      .getPostThread(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.post.set(data);
          this.answers.set(data.answers ?? []);
          this.isLoading.set(false);
          if ((data.agentNotes ?? []).some(note => note.status === 'PENDING')) {
            this.waitForAgent();
          }
          this.loadAttachmentPreviewUrls(data.attachments ?? []);
        },
        error: err => {
          const cause = communityFailureCause(err);
          this.loadFailureCause.set(cause === 'notFound' || cause === 'forbidden' ? cause : null);
          this.hasError.set(true);
          this.isLoading.set(false);
        },
      });
  }

  /**
   * Loads the next page of answers when pagination exists.
   */
  onLoadMoreAnswers(): void {
    const id = this.postId();
    if (!id || this.isLoadingMore() || !this.hasMoreAnswers()) {
      return;
    }

    this.isLoadingMore.set(true);
    const nextPage = Math.floor(this.answers().length / 50);

    this.communityService
      .getPostThread(id, nextPage, 50)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.answers.update(list => [...list, ...(data.answers ?? [])]);
          this.post.update(p => (p ? { ...p, page: data.page } : null));
          this.isLoadingMore.set(false);
        },
        error: () => {
          this.isLoadingMore.set(false);
          this.showPageToast('error', this.i18n.t('community.errorState.description'));
        },
      });
  }

  /**
   * Submits a new answer to the thread and focuses the created element.
   */
  onSubmitAnswer(): void {
    const content = this.answerText().trim();
    if (!content) {
      this.answerError.set('community.thread.answerRequired');
      return;
    }

    this.answerError.set('');
    this.isSubmitting.set(true);

    this.communityService
      .createAnswer(this.postId(), content)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.answers.update(list => [...list, created]);
          this.answerText.set('');
          if (this.canMentionAgent() && mentionsAgent(content)) {
            this.waitForAgent(created.id);
          }
          this.isSubmitting.set(false);
          this.post.update(p =>
            p
              ? {
                  ...p,
                  answersCount: p.answersCount + 1,
                  totalAnswers: p.totalAnswers + 1,
                }
              : null,
          );
          afterNextRender(
            () => {
              const el = this.document.getElementById(`answer-${created.id}`);
              el?.focus();
            },
            { injector: this.injector },
          );
        },
        error: err => {
          handleCommunityMutationError(err, this.store);
          this.isSubmitting.set(false);
          this.showPageToast('error', this.resolveAnswerError(err));
        },
      });
  }

  /**
   * Toggles the accepted state of an answer as solution with double-click guard.
   */
  onToggleAccept(answer: ThreadAnswer): void {
    if (this.isAcceptingAnswer()) {
      return;
    }

    this.isAcceptingAnswer.set(true);
    this.communityService
      .acceptAnswer(answer.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updatedThread => {
          this.isAcceptingAnswer.set(false);
          this.post.set(updatedThread);
          this.answers.set(updatedThread.answers ?? []);
        },
        error: err => {
          handleCommunityMutationError(err, this.store);
          this.isAcceptingAnswer.set(false);
          this.showPageToast('error', this.resolveAcceptError(err));
        },
      });
  }

  /**
   * Returns whether a vote request is currently in flight for a given answer ID.
   */
  isVotingAnswer(answerId: string): boolean {
    return this.votingAnswerIds().has(answerId);
  }

  /**
   * Orchestrates voting on the main post with optimistic update and rollback.
   */
  onVotePost(value: VoteValue): void {
    const post = this.post();
    if (!post || this.isVotingPost() || !this.canVote()) {
      return;
    }

    const previousScore = post.score;
    const previousVote = post.myVote;

    const newVote: UserVote = previousVote === value ? 0 : value;
    const delta = previousVote === value ? -value : previousVote === -value ? 2 * value : value;

    this.post.update(p => (p ? { ...p, score: previousScore + delta, myVote: newVote } : null));
    this.isVotingPost.set(true);

    this.communityService
      .votePost(post.id, value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.post.update(p => (p ? { ...p, score: res.score, myVote: res.myVote } : null));
          this.isVotingPost.set(false);
        },
        error: err => {
          handleCommunityMutationError(err, this.store);
          this.post.update(p => (p ? { ...p, score: previousScore, myVote: previousVote } : null));
          this.isVotingPost.set(false);
          this.showPageToast('error', this.resolveVoteError(err));
        },
      });
  }

  /**
   * Orchestrates voting on an answer with optimistic update and rollback.
   */
  onVoteAnswer(answerId: string, value: VoteValue): void {
    const answer = this.answers().find(a => a.id === answerId);
    if (!answer || this.isVotingAnswer(answerId) || !this.canVote()) {
      return;
    }

    const previousScore = answer.score;
    const previousVote = answer.myVote;

    const newVote: UserVote = previousVote === value ? 0 : value;
    const delta = previousVote === value ? -value : previousVote === -value ? 2 * value : value;

    this.answers.update(list =>
      list.map(a =>
        a.id === answerId ? { ...a, score: previousScore + delta, myVote: newVote } : a,
      ),
    );
    this.votingAnswerIds.update(ids => new Set(ids).add(answerId));

    this.communityService
      .voteAnswer(answerId, value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.answers.update(list =>
            list.map(a => (a.id === answerId ? { ...a, score: res.score, myVote: res.myVote } : a)),
          );
          this.votingAnswerIds.update(ids => {
            const next = new Set(ids);
            next.delete(answerId);
            return next;
          });
        },
        error: err => {
          handleCommunityMutationError(err, this.store);
          this.answers.update(list =>
            list.map(a =>
              a.id === answerId ? { ...a, score: previousScore, myVote: previousVote } : a,
            ),
          );
          this.votingAnswerIds.update(ids => {
            const next = new Set(ids);
            next.delete(answerId);
            return next;
          });
          this.showPageToast('error', this.resolveVoteError(err));
        },
      });
  }

  /**
   * Resolves a user-facing error message for failed vote operations.
   */
  private resolveVoteError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      if (slug === 'self-vote') {
        return this.i18n.t('community.votes.errors.selfVote');
      }
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.votes.errors.conflict');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.votes.errors.forbidden');
      }
      if (slug === 'community-read-only') {
        return this.i18n.t('community.votes.errors.readOnly');
      }
    }
    return this.i18n.t('community.votes.errors.generic');
  }

  /**
   * Resolves a user-facing error message for failed answer submissions.
   */
  private resolveAnswerError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      // The backend answers a read-only community with 409, so it must be told apart from a lock first.
      if (slug === 'community-read-only') {
        return this.i18n.t('community.thread.errors.readOnly');
      }
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.thread.errors.locked');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.thread.errors.accessDenied');
      }
    }
    return this.i18n.t('community.thread.errors.submitFailed');
  }

  /**
   * Returns whether a validation request is currently in flight for a given answer ID.
   */
  isValidatingAnswer(answerId: string): boolean {
    return this.validatingAnswerIds().has(answerId);
  }

  /**
   * Toggles the teacher validation state of the main post with double-click guard.
   */
  onToggleValidatePost(): void {
    const post = this.post();
    if (!post || this.isValidatingPost() || !this.canValidatePost()) {
      return;
    }

    const nextState = !post.isTeacherValidated;
    this.isValidatingPost.set(true);

    const call$ = nextState
      ? this.communityService.validatePost(post.id)
      : this.communityService.invalidatePost(post.id);

    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.isValidatingPost.set(false);
        this.post.update(p => (p ? { ...p, isTeacherValidated: nextState } : null));
      },
      error: err => {
        this.isValidatingPost.set(false);
        this.toastService.error(this.resolveValidateError(err));
      },
    });
  }

  /**
   * Toggles the teacher validation state of an answer with double-click guard.
   */
  onToggleValidateAnswer(answer: ThreadAnswer): void {
    if (this.isValidatingAnswer(answer.id) || !this.canValidateOfficially()) {
      return;
    }

    const nextState = !answer.isTeacherValidated;
    this.validatingAnswerIds.update(ids => new Set(ids).add(answer.id));

    const call$ = nextState
      ? this.communityService.validateAnswer(answer.id)
      : this.communityService.invalidateAnswer(answer.id);

    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.validatingAnswerIds.update(ids => {
          const next = new Set(ids);
          next.delete(answer.id);
          return next;
        });
        this.answers.update(list =>
          list.map(a => (a.id === answer.id ? { ...a, isTeacherValidated: nextState } : a)),
        );
      },
      error: err => {
        this.validatingAnswerIds.update(ids => {
          const next = new Set(ids);
          next.delete(answer.id);
          return next;
        });
        this.toastService.error(this.resolveValidateError(err));
      },
    });
  }

  /**
   * Resolves a user-facing error message for failed teacher validation operations.
   */
  private resolveValidateError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      // The backend answers a read-only community with 409, so it must be told apart from a lock first.
      if (slug === 'community-read-only') {
        return this.i18n.t('community.thread.errors.readOnly');
      }
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.thread.errors.locked');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.thread.errors.accessDenied');
      }
    }
    return this.i18n.t('community.thread.errors.validateFailed');
  }

  /**
   * Resolves a user-facing error message for failed solution acceptance.
   */
  private resolveAcceptError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.thread.errors.locked');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.thread.errors.notAuthor');
      }
      if (slug === 'community-read-only') {
        return this.i18n.t('community.thread.errors.readOnly');
      }
    }
    return this.i18n.t('community.thread.errors.acceptFailed');
  }

  /**
   * Resolves a user-facing error message for failed inline edit operations.
   */
  private resolveEditError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = error.slug ?? type.split('/').pop() ?? '';
      if (slug === 'validation' || slug === 'validation-failed' || error.problem.status === 422) {
        return this.i18n.t('community.thread.edit.errors.validationFailed');
      }
      // The backend answers a read-only community with 409, so it must be told apart from a lock first.
      if (slug === 'community-read-only') {
        return this.i18n.t('community.thread.errors.readOnly');
      }
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.thread.errors.locked');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.thread.errors.accessDenied');
      }
    }
    return this.i18n.t('community.thread.edit.error');
  }

  /**
   * Resolves a user-facing error message for failed delete operations.
   */
  private resolveDeleteError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      // The backend answers a read-only community with 409, so it must be told apart from a lock first.
      if (slug === 'community-read-only') {
        return this.i18n.t('community.thread.errors.readOnly');
      }
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.thread.errors.locked');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.thread.errors.accessDenied');
      }
    }
    return this.i18n.t('community.thread.deleteConfirm.error');
  }

  /**
   * Resolves the badge tone corresponding to the post status.
   */
  statusBadgeTone(status: PostStatus): 'success' | 'primary' | 'gold' | 'neutral' | 'danger' {
    switch (status) {
      case 'SOLVED':
        return 'success';
      case 'ANSWERED':
        return 'primary';
      case 'LOCKED':
      case 'HIDDEN':
      case 'DUPLICATE':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  /**
   * Pre-fetches download URLs for image attachments to render inline thumbnails.
   */
  private loadAttachmentPreviewUrls(attachments: PostAttachment[]): void {
    for (const att of attachments) {
      if (isImageAttachment(att) && !this.attachmentUrls().has(att.id)) {
        this.communityService
          .getAttachmentDownloadUrl(att.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: res => {
              this.attachmentUrls.update(map => new Map(map).set(att.id, res.url));
            },
            error: () => {
              // Silently ignore; PostAttachmentsComponent displays fallback icon
            },
          });
      }
    }
  }

  /**
   * Handles download request from the attachments component.
   */
  onDownloadAttachment(attachment: PostAttachment): void {
    const filename = getAttachmentDisplayName(attachment);
    const cachedUrl = this.attachmentUrls().get(attachment.id);
    if (cachedUrl) {
      this.triggerBrowserDownload(cachedUrl, filename);
      return;
    }

    this.communityService
      .getAttachmentDownloadUrl(attachment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.attachmentUrls.update(map => new Map(map).set(attachment.id, res.url));
          this.triggerBrowserDownload(res.url, filename);
        },
        error: () => {
          this.showPageToast('error', this.i18n.t('community.thread.attachments.downloadError'));
        },
      });
  }

  /**
   * Triggers browser download by dynamically creating and clicking an anchor element.
   */
  triggerBrowserDownload(url: string, filename: string): void {
    const anchor = this.document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    this.document.body.appendChild(anchor);
    anchor.click();
    this.document.body.removeChild(anchor);
  }

  /**
   * Handles attachment deletion confirmed by the author.
   */
  onDeleteAttachment(attachment: PostAttachment): void {
    this.communityService
      .deleteAttachment(attachment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.post.update(p => {
            if (!p) return null;
            return {
              ...p,
              attachments: p.attachments.filter(a => a.id !== attachment.id),
            };
          });
          this.attachmentUrls.update(map => {
            const next = new Map(map);
            next.delete(attachment.id);
            return next;
          });
          this.showPageToast('success', this.i18n.t('community.thread.attachments.deleteSuccess'));
        },
        error: (err: unknown) => {
          handleCommunityMutationError(err, this.store);
          this.showPageToast('error', this.i18n.t('community.thread.attachments.deleteError'));
        },
      });
  }

  /** Adds selected files to the thread queue after checking author, lock, and read-only rules. */
  onAttachmentFilesSelected(files: File[]): void {
    if (!this.canUploadAttachments()) return;
    const selected = files.map(file =>
      createAttachmentUploadItem(file, `thread-attachment-${++this.nextAttachmentUploadId}`),
    );
    this.attachmentUploads.update(items =>
      revalidateAttachmentQueue([...items, ...selected], this.post()?.attachments.length ?? 0),
    );
  }

  /** Removes a queued file and recalculates any capacity errors for the remaining files. */
  onAttachmentUploadRemoved(id: string): void {
    this.attachmentUploads.update(items =>
      revalidateAttachmentQueue(
        items.filter(item => item.id !== id),
        this.post()?.attachments.length ?? 0,
      ),
    );
  }

  /** Starts all valid queued files in order, leaving individual failures available for retry. */
  onUploadAttachments(): void {
    if (!this.canUploadAttachments() || this.isUploadingAttachments()) return;
    const queued = this.attachmentUploads().filter(item => item.status === 'queued');
    if (queued.length) this.uploadNextAttachment(queued, 0, 0);
  }

  /** Retries only the selected failed file. */
  onRetryAttachmentUpload(id: string): void {
    if (!this.canUploadAttachments() || this.isUploadingAttachments()) return;
    const item = this.attachmentUploads().find(entry => entry.id === id);
    if (item?.status !== 'failed' || item.retryable === false) return;
    this.updateAttachmentUpload(id, { status: 'queued', errorKey: null, progress: 0 });
    this.uploadNextAttachment([{ ...item, status: 'queued', errorKey: null, progress: 0 }], 0, 0);
  }

  /** Performs direct transfer and confirmation one file at a time to keep progress attributable. */
  private uploadNextAttachment(
    pending: AttachmentUploadItem[],
    index: number,
    completedCount: number,
  ): void {
    if (index === 0) this.isUploadingAttachments.set(true);
    if (index >= pending.length) {
      this.isUploadingAttachments.set(false);
      if (completedCount > 0) {
        this.showPageToast('success', this.i18n.t('community.attachments.success'));
      }
      return;
    }

    const item = pending[index];
    this.updateAttachmentUpload(item.id, {
      status: 'uploading',
      progress: 0,
      errorKey: null,
    });
    this.communityService
      .uploadAttachment(
        this.postId(),
        item.file,
        {
          filename: item.file.name,
          contentType: communityAttachmentContentType(item.file),
          size: item.file.size,
        },
        progress =>
          this.updateAttachmentUpload(item.id, {
            status: progress.phase,
            progress: progress.percent,
            errorKey: null,
          }),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: attachment => {
          this.post.update(post => {
            if (!post || post.attachments.some(existing => existing.id === attachment.id)) {
              return post;
            }
            return { ...post, attachments: [...post.attachments, attachment] };
          });
          this.attachmentUploads.update(items => items.filter(entry => entry.id !== item.id));
          this.loadAttachmentPreviewUrls([attachment]);
          this.uploadNextAttachment(pending, index + 1, completedCount + 1);
        },
        error: (err: unknown) => {
          handleCommunityMutationError(err, this.store);
          const failure = classifyAttachmentUploadError(err);
          this.updateAttachmentUpload(item.id, {
            status: 'failed',
            errorKey: failure.errorKey,
            retryable: failure.retryable,
          });
          this.uploadNextAttachment(pending, index + 1, completedCount);
        },
      });
  }

  /** Applies a typed state transition to one visible upload item. */
  private updateAttachmentUpload(
    id: string,
    patch: Partial<Pick<AttachmentUploadItem, 'status' | 'progress' | 'errorKey' | 'retryable'>>,
  ): void {
    this.attachmentUploads.update(items =>
      items.map(item => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  /** Tracks page-owned toasts so transient feedback is dismissed when the thread is left. */
  private showPageToast(kind: 'success' | 'info' | 'error', message: string): void {
    this.pageToastIds.add(this.toastService[kind](message));
  }
}
