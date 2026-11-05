import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTabItem,
  GenericTabs,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { appendAgentMention } from '../../../../shared/agent/agent.models';
import {
  AttachmentUploadItem,
  CreatePostRequest,
  Forum,
  PostDetail,
  PostType,
  UpdatePostRequest,
} from '../../data-access/community.models';
import {
  QuestionDraft,
  QuestionErrors,
  QuestionField,
  QuestionTag,
} from '../../data-access/question-editor.models';
import {
  QUESTION_CONTENT_MAX_LENGTH,
  QUESTION_TITLE_MAX_LENGTH,
  normalizeQuestionTag,
  parseQuestionTags,
  validateQuestion,
} from '../../data-access/question-editor.validation';
import { CommunityMarkdownComponent } from '../community-markdown/community-markdown.component';
import { MarkdownToolbarComponent } from '../markdown-toolbar/markdown-toolbar.component';
import { CommunityTagInputComponent } from '../community-tag-input/community-tag-input.component';
import { PostAttachmentUploadComponent } from '../post-attachment-upload/post-attachment-upload.component';
import { tagTone } from '../community-post-card/community-post-card.component';

const REASON_MAX_LENGTH = 500;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Selectable challenge option for resolution posts. */
export interface ChallengeOption {
  id: string;
  title: string;
}

/** Payload emitted when the user submits a valid post. */
export interface SubmitPostEvent extends CreatePostRequest {
  forumId: string;
}

/**
 * Presentational dumb component for authoring and editing community posts, supporting
 * standard questions and challenge resolutions with validation and dynamic error recovery.
 */
@Component({
  selector: 'app-post-editor',
  standalone: true,
  imports: [
    GenericCard,
    GenericEmptyState,
    GenericTitle,
    GenericSegmented,
    GenericSelect,
    GenericSpinner,
    GenericInput,
    GenericTextarea,
    GenericTabs,
    GenericCallout,
    GenericButtonStyle,
    CommunityMarkdownComponent,
    MarkdownToolbarComponent,
    CommunityTagInputComponent,
    PostAttachmentUploadComponent,
    TPipe,
  ],
  templateUrl: './post-editor.component.html',
  styleUrl: './post-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditorComponent {
  /** Kit tone of a tag, the same one the feed cards give it. */
  readonly tagTone = tagTone;

  readonly titleMaxLength = QUESTION_TITLE_MAX_LENGTH;
  readonly contentMaxLength = QUESTION_CONTENT_MAX_LENGTH;

  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly titleInput = viewChild<GenericInput>('titleInput');
  private readonly bodyInput = viewChild(GenericTextarea);
  private readonly tagsField = viewChild<CommunityTagInputComponent>('tagsField');

  readonly errorSummary = viewChild<ElementRef<HTMLElement>>('errorSummaryRef');

  /** Active forums available for post submission in this cohort. */
  readonly forums = input.required<Forum[]>();

  /** Off when the host already shows the heading, as the feed drawer does. */
  readonly showHeader = input(true);

  /** Whether the course @agente can be mentioned: off when the teacher turned it off. */
  readonly agentAvailable = input(true);

  /** Preferred forum preselected on entry, if any. */
  readonly selectedForumId = input<string>('');

  /** Initial post type ('QUESTION' or 'CHALLENGE_RESOLUTION'). */
  readonly initialType = input<PostType>('QUESTION');

  /** List of available challenges for selection in resolution posts. */
  readonly challenges = input<ChallengeOption[]>([]);
  readonly challengesLoading = input(false);
  readonly challengesFailed = input(false);
  readonly retryChallenges = output<void>();

  /** Initial challenge identifier if pre-selected via navigation. */
  readonly initialChallengeId = input<string>('');

  /** Existing post to edit; `null` creates a new one. */
  readonly post = input<PostDetail | null>(null);
  /** Edit mode only: the person may change the Markdown body (author or staff). */
  readonly canEditBody = input(true);
  /** Edit mode only: the person edits a post of someone else, so an edit reason is required. */
  readonly reasonRequired = input(false);

  /** Whether the creation request is currently in-flight. */
  readonly loading = input(false);

  /** Upload queue owned by the smart editor page, including per-file status and errors. */
  readonly attachmentUploads = input<readonly AttachmentUploadItem[]>([]);

  /** Whether a post has already been persisted, so the primary action only retries attachments. */
  readonly postAlreadyCreated = input(false);
  readonly isFormDisabled = computed(() => this.loading() || this.postAlreadyCreated());

  /** Server error message returned by backend, if any. */
  readonly serverError = input<string | null>(null);

  /** Field rejection codes from the container, translated without exposing backend text. */
  readonly fieldErrors = input<QuestionErrors>({});
  readonly tagSuggestions = input<readonly QuestionTag[]>([]);
  readonly suggestionsLoading = input(false);
  readonly suggestionsFailed = input(false);

  readonly tagsQueryChanged = output<string>();
  readonly dirtyChanged = output<boolean>();
  readonly fieldChanged = output<QuestionField>();
  readonly retrySuggestions = output<void>();

  /** Emitted with validated post payload upon submission. */
  readonly submitted = output<SubmitPostEvent>();

  /** Edit mode: emitted with the PATCH payload once the form is valid. */
  readonly updated = output<UpdatePostRequest>();

  /** Emitted when the user chooses to cancel editing. */
  readonly cancelled = output<void>();

  /** Files selected by the author for upload after this post has been created. */
  readonly attachmentFilesSelected = output<File[]>();

  /** Removes a queued file or dismisses its corrected validation state. */
  readonly attachmentUploadRemoved = output<string>();

  // Internal reactive form state
  readonly selectedType = signal<PostType>('QUESTION');
  readonly challengeId = signal<string>('');
  readonly forumId = signal<string>('');
  readonly title = signal<string>('');
  readonly content = signal<string>('');
  readonly activeTab = signal<string>('write');
  readonly tags = signal<string[]>([]);
  readonly tagsInput = signal<string>('');

  /** Tracks whether submit was triggered at least once. */
  readonly hasAttemptedSubmit = signal(false);

  readonly typeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'QUESTION',
        label: this.i18n.t('community.postEditor.typeQuestion'),
        disabled: this.isFormDisabled() || this.isEditMode(),
      },
      {
        value: 'CHALLENGE_RESOLUTION',
        label: this.i18n.t('community.postEditor.typeResolution'),
        disabled: this.isFormDisabled() || this.isEditMode(),
      },
    ];
  });

  readonly forumOptions = computed<GenericSelectOption[]>(() =>
    // An archived forum is read only (the backend answers 409), so it is never offered, except
    // as the fixed forum of a post that is being edited.
    this.forums()
      .filter(f => !f.isArchived || f.id === this.post()?.forumId)
      .map(f => ({ value: f.id, label: f.title })),
  );

  readonly challengeOptions = computed<GenericSelectOption[]>(() =>
    this.challenges().map(c => ({ value: c.id, label: c.title })),
  );

  readonly hasChallengeOptions = computed(() => this.challengeOptions().length > 0);

  readonly editorTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'write', label: this.i18n.t('community.postEditor.tabWrite') },
      { id: 'preview', label: this.i18n.t('community.postEditor.tabPreview') },
    ];
  });

  /** Id of the body textarea, which the formatting toolbar edits. */
  readonly bodyTextareaId = computed(() => this.bodyInput()?.textareaId ?? '');

  /** Editing an existing post: forum, type and challenge are fixed and nothing is attached. */
  readonly isEditMode = computed(() => this.post() !== null);

  /** Why the post is edited; required when it belongs to someone else. */
  readonly reason = signal('');
  readonly reasonMaxLength = REASON_MAX_LENGTH;

  /** The body cannot be typed in: edit mode of a person who may not change it. */
  readonly bodyLocked = computed(() => this.isEditMode() && !this.canEditBody());
  readonly isBodyDisabled = computed(() => this.isFormDisabled() || this.bodyLocked());

  readonly isResolution = computed(() => this.selectedType() === 'CHALLENGE_RESOLUTION');

  /** Adds "@agente" to the post, so the course agent answers it with the course material. */
  insertAgentMention(): void {
    if (this.isFormDisabled()) return;
    this.edit('contentMarkdown', appendAgentMention(this.content()));
  }

  readonly parsedTags = computed<string[]>(() => {
    const list = this.tags();
    if (list.length > 0) {
      return Array.from(new Set(list.map(tag => tag.toLowerCase()).filter(Boolean)));
    }
    return Array.from(new Set(parseQuestionTags(this.tagsInput()).map(tag => tag.toLowerCase())));
  });

  private readonly completedTags = computed(() => {
    const list = this.tags();
    if (list.length > 0) return list;
    return parseQuestionTags(this.tagsInput().split(',').slice(0, -1).join(','));
  });
  readonly canSuggest = computed(() => this.completedTags().length < 5);

  private readonly draft = computed<QuestionDraft>(() => ({
    title: this.title().trim(),
    contentMarkdown: this.content().trim(),
    tags: this.parsedTags(),
  }));
  private readonly validationErrors = computed(() => {
    const errors = validateQuestion(this.draft());
    // A body that may not be edited is not sent, so it is not validated either.
    if (this.bodyLocked()) delete errors.contentMarkdown;
    return errors;
  });

  readonly challengeError = computed<string | null>(() => {
    if (!this.isResolution()) return null;
    const value = this.challengeId().trim();
    if (!value) {
      return this.i18n.t('community.errors.field.challengeId');
    }
    if (!UUID_REGEX.test(value)) {
      return this.i18n.t('community.errors.field.challengeId');
    }
    return null;
  });

  readonly forumError = computed<string | null>(() => {
    if (!this.forumId()) {
      return this.i18n.t('community.errors.field.forumId');
    }
    return null;
  });

  readonly reasonError = computed<string | null>(() => {
    if (!this.isEditMode() || !this.reasonRequired() || !this.hasAttemptedSubmit()) return null;
    this.i18n.lang();
    const length = this.reason().trim().length;
    if (length === 0) return this.i18n.t('community.thread.edit.errors.reasonRequired');
    if (length > REASON_MAX_LENGTH) return this.i18n.t('community.thread.edit.errors.reasonLength');
    return null;
  });

  readonly titleError = computed<string | null>(() =>
    this.validationErrors().title ? this.i18n.t('community.questionEditor.validation.title') : null,
  );

  readonly contentError = computed<string | null>(() =>
    this.validationErrors().contentMarkdown
      ? this.i18n.t('community.questionEditor.validation.body')
      : null,
  );

  readonly tagsError = computed<string | null>(() =>
    this.validationErrors().tags ? this.i18n.t('community.questionEditor.validation.tags') : null,
  );

  /** Errors stay next to their field and in the summary until corrected. */
  readonly errorsList = computed<string[]>(() => {
    const errors: string[] = [];
    if (this.hasAttemptedSubmit()) {
      if (this.isResolution() && this.challengeError()) errors.push(this.challengeError()!);
      if (this.forumError()) errors.push(this.forumError()!);
    }
    for (const field of ['title', 'contentMarkdown', 'tags'] as const) {
      const message = this.fieldError(field);
      if (message) errors.push(message);
    }
    if (this.reasonError()) errors.push(this.reasonError()!);
    return [...new Set(errors)];
  });

  /** Edit mode: whether the form differs from the post as it was loaded. */
  readonly editDirty = computed(() => {
    const post = this.post();
    if (!post) return false;
    const original = post.tags
      .map(tag => tag.name.toLowerCase())
      .sort()
      .join(',');
    return (
      this.title() !== post.title ||
      this.content() !== (post.contentMarkdown ?? '') ||
      [...this.parsedTags()].sort().join(',') !== original ||
      this.reason().trim() !== ''
    );
  });

  fieldError(field: QuestionField): string {
    this.i18n.lang();
    const serverError = this.fieldErrors()[field];
    if (serverError) {
      const key =
        serverError === 'serverField'
          ? 'community.questionEditor.errors.serverField'
          : `community.questionEditor.validation.${serverError}`;
      return this.i18n.t(key);
    }
    if (!this.hasAttemptedSubmit()) return '';
    // Text still typed in the tags field would be lost on publish, so it blocks the submit.
    if (field === 'tags' && this.tagsField()?.pendingText().trim()) {
      return this.i18n.t('community.postEditor.tagPending');
    }
    const error = this.validationErrors()[field];
    return error ? this.i18n.t(`community.questionEditor.validation.${error}`) : '';
  }

  edit(field: QuestionField, value: string): void {
    if (this.isFormDisabled()) return;
    if (field === 'title') this.title.set(value);
    if (field === 'contentMarkdown') this.content.set(value);
    if (field === 'tags') {
      this.tagsInput.set(value);
      const parsed = Array.from(new Set(parseQuestionTags(value).map(t => t.toLowerCase())));
      this.tags.set(parsed);
    }
    this.fieldChanged.emit(field);
  }

  onTagsChange(newTags: string[]): void {
    if (this.isFormDisabled()) return;
    const normalized = Array.from(new Set(newTags.map(t => t.toLowerCase()).filter(Boolean)));
    this.tags.set(normalized);
    this.tagsInput.set(normalized.join(', '));
    this.fieldChanged.emit('tags');
  }

  onTagQueryChange(query: string): void {
    this.tagsQueryChanged.emit(query);
  }

  chooseTag(tag: QuestionTag): void {
    if (this.isFormDisabled() || !this.canSuggest()) return;
    const current = [...this.tags()];
    const normalized = normalizeQuestionTag(tag.normalizedName || tag.name);
    if (!current.some(value => normalizeQuestionTag(value) === normalized) && current.length < 5) {
      current.push(normalized);
      this.onTagsChange(current);
    }
    this.document.getElementById(this.tagsField()?.inputId ?? '')?.focus();
  }

  onForumChange(value: string): void {
    if (!this.isFormDisabled()) this.forumId.set(value);
  }

  onChallengeChange(value: string): void {
    if (!this.isFormDisabled()) this.challengeId.set(value);
  }

  /** Return to the write tab before focusing a body error hidden by preview. */
  focusErrors(): void {
    afterNextRender(
      () => {
        const focus = (): void => {
          const id = this.fieldError('title')
            ? this.titleInput()?.inputId
            : this.fieldError('contentMarkdown')
              ? this.bodyInput()?.textareaId
              : this.fieldError('tags')
                ? this.tagsField()?.inputId
                : undefined;
          if (id) this.document.getElementById(id)?.focus();
          else this.errorSummary()?.nativeElement.focus();
        };
        if (
          !this.fieldError('title') &&
          this.fieldError('contentMarkdown') &&
          this.activeTab() !== 'write'
        ) {
          this.activeTab.set('write');
          afterNextRender(focus, { injector: this.injector });
        } else focus();
      },
      { injector: this.injector },
    );
  }

  constructor() {
    effect(() => {
      const input = this.tagsInput();
      const current = this.tags();
      const parsed = Array.from(new Set(parseQuestionTags(input).map(t => t.toLowerCase())));
      if (parsed.join(',') !== current.join(',')) {
        this.tags.set(parsed);
      }
    });

    effect(() => {
      const initial = this.initialType();
      if (initial && !this.isEditMode()) {
        this.selectedType.set(initial);
      }
    });

    effect(() => {
      const initialChal = this.initialChallengeId();
      if (initialChal && !this.isEditMode()) {
        this.challengeId.set(initialChal);
      }
    });

    effect(() => {
      const preferred = this.selectedForumId();
      const available = this.forums();
      if (this.isEditMode()) return;
      if (preferred && available.some(f => f.id === preferred)) {
        this.forumId.set(preferred);
      } else if (
        available.length > 0 &&
        (!this.forumId() || !available.some(f => f.id === this.forumId()))
      ) {
        this.forumId.set(available[0].id);
      }
    });

    effect(() => {
      // The values of the post being edited are the baseline of its changes.
      const post = this.post();
      if (post) {
        untracked(() => this.loadPost(post));
      }
    });

    effect(() => {
      if (this.isEditMode()) {
        this.dirtyChanged.emit(this.editDirty());
        return;
      }
      const available = this.forums();
      const preferred = this.selectedForumId();
      const initialForumId = available.some(forum => forum.id === preferred)
        ? preferred
        : (available[0]?.id ?? '');
      const dirty = Boolean(
        this.title() ||
        this.content() ||
        this.tagsInput() ||
        this.selectedType() !== this.initialType() ||
        this.challengeId() !== this.initialChallengeId() ||
        this.forumId() !== initialForumId,
      );
      this.dirtyChanged.emit(dirty);
    });

    effect(() => {
      if (Object.keys(this.fieldErrors()).length > 0 && this.hasAttemptedSubmit())
        this.focusErrors();
    });
  }

  onTypeChange(val: string): void {
    if (this.isFormDisabled()) return;
    this.selectedType.set(val === 'CHALLENGE_RESOLUTION' ? 'CHALLENGE_RESOLUTION' : 'QUESTION');
  }

  onSubmit(): void {
    this.hasAttemptedSubmit.set(true);
    if (
      this.errorsList().length > 0 ||
      this.loading() ||
      this.attachmentUploads().some(item => item.status === 'invalid')
    ) {
      this.focusErrors();
      return;
    }

    if (this.isEditMode()) {
      this.updated.emit(this.updatePayload());
      return;
    }

    const payload: SubmitPostEvent = {
      forumId: this.forumId(),
      postType: this.selectedType(),
      challengeId: this.isResolution() ? this.challengeId().trim() : null,
      title: this.title().trim(),
      contentMarkdown: this.content().trim(),
      tags: this.parsedTags(),
    };

    this.submitted.emit(payload);
  }

  /** PATCH body: the body only when it may be edited and changed, the reason only when given. */
  private updatePayload(): UpdatePostRequest {
    const post = this.post()!;
    const request: UpdatePostRequest = { title: this.title().trim(), tags: this.parsedTags() };
    const content = this.content().trim();
    if (this.canEditBody() && content !== (post.contentMarkdown ?? '').trim()) {
      request.contentMarkdown = content;
    }
    const reason = this.reason().trim();
    if (this.reasonRequired() && reason) request.reason = reason;
    return request;
  }

  private loadPost(post: PostDetail): void {
    const tags = post.tags.map(tag => tag.name.toLowerCase());
    this.selectedType.set(post.postType);
    this.challengeId.set(post.challengeId ?? '');
    this.forumId.set(post.forumId);
    this.title.set(post.title);
    this.content.set(post.contentMarkdown ?? '');
    this.tags.set(tags);
    this.tagsInput.set(tags.join(', '));
    this.reason.set('');
  }

  onCancel(): void {
    this.cancelled.emit();
  }
}
