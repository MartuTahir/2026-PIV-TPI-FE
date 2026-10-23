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
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericInput,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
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
  PostType,
} from '../../data-access/community.models';
import { CommunityMarkdownComponent } from '../community-markdown/community-markdown.component';
import { PostAttachmentUploadComponent } from '../post-attachment-upload/post-attachment-upload.component';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAG_REGEX = /^[\p{L}0-9_-]+$/u;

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
    GenericTitle,
    GenericSegmented,
    GenericSelect,
    GenericInput,
    GenericTextarea,
    GenericTabs,
    GenericBadge,
    GenericCallout,
    GenericButtonStyle,
    CommunityMarkdownComponent,
    PostAttachmentUploadComponent,
    TPipe,
  ],
  templateUrl: './post-editor.component.html',
  styleUrl: './post-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditorComponent {
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);

  readonly errorSummary = viewChild<ElementRef<HTMLElement>>('errorSummaryRef');

  /** Active forums available for post submission in this cohort. */
  readonly forums = input.required<Forum[]>();

  /** Preferred forum preselected on entry, if any. */
  readonly selectedForumId = input<string>('');

  /** Initial post type ('QUESTION' or 'CHALLENGE_RESOLUTION'). */
  readonly initialType = input<PostType>('QUESTION');

  /** List of available challenges for selection in resolution posts. */
  readonly challenges = input<ChallengeOption[]>([]);

  /** Initial challenge identifier if pre-selected via navigation. */
  readonly initialChallengeId = input<string>('');

  /** Whether the creation request is currently in-flight. */
  readonly loading = input(false);

  /** Upload queue owned by the smart editor page, including per-file status and errors. */
  readonly attachmentUploads = input<readonly AttachmentUploadItem[]>([]);

  /** Whether a post has already been persisted, so the primary action only retries attachments. */
  readonly postAlreadyCreated = input(false);
  readonly isFormDisabled = computed(() => this.loading() || this.postAlreadyCreated());

  /** Server error message returned by backend, if any. */
  readonly serverError = input<string | null>(null);

  /** Emitted with validated post payload upon submission. */
  readonly submitted = output<SubmitPostEvent>();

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
  readonly tagsInput = signal<string>('');
  readonly manualChallengeInput = signal(false);

  /** Tracks whether submit was triggered at least once. */
  readonly hasAttemptedSubmit = signal(false);

  readonly typeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'QUESTION', label: this.i18n.t('community.postEditor.typeQuestion') },
      { value: 'CHALLENGE_RESOLUTION', label: this.i18n.t('community.postEditor.typeResolution') },
    ];
  });

  readonly forumOptions = computed<GenericSelectOption[]>(() =>
    this.forums().map(f => ({ value: f.id, label: f.title })),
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

  readonly isResolution = computed(() => this.selectedType() === 'CHALLENGE_RESOLUTION');

  /** Adds "@agente" to the post, so the course agent answers it with the course material. */
  insertAgentMention(): void {
    this.content.update(appendAgentMention);
  }

  readonly parsedTags = computed<string[]>(() => {
    const raw = this.tagsInput();
    if (!raw.trim()) return [];
    const parts = raw
      .split(',')
      .map(t => t.trim().toLowerCase())
      .filter(t => t.length > 0);
    return Array.from(new Set(parts));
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

  readonly titleError = computed<string | null>(() => {
    const trimmed = this.title().trim();
    if (trimmed.length < 10 || this.title().length > 255) {
      return this.i18n.t('community.errors.field.postTitle');
    }
    return null;
  });

  readonly contentError = computed<string | null>(() => {
    const trimmed = this.content().trim();
    if (trimmed.length === 0 || this.content().length > 30000) {
      return this.i18n.t('community.errors.field.content');
    }
    return null;
  });

  readonly tagsError = computed<string | null>(() => {
    const tags = this.parsedTags();
    if (tags.length === 0 || tags.length > 5) {
      return this.i18n.t('community.errors.field.tags');
    }
    if (tags.some(t => !TAG_REGEX.test(t))) {
      return this.i18n.t('community.errors.field.tags');
    }
    return null;
  });

  /**
   * Computed list of all active validation error messages, automatically empty
   * when all fields are valid or before the first submit attempt.
   */
  readonly errorsList = computed<string[]>(() => {
    if (!this.hasAttemptedSubmit()) return [];
    const errors: string[] = [];
    if (this.isResolution() && this.challengeError()) {
      errors.push(this.challengeError()!);
    }
    if (this.forumError()) errors.push(this.forumError()!);
    if (this.titleError()) errors.push(this.titleError()!);
    if (this.contentError()) errors.push(this.contentError()!);
    if (this.tagsError()) errors.push(this.tagsError()!);
    return errors;
  });

  constructor() {
    effect(() => {
      const initial = this.initialType();
      if (initial) {
        this.selectedType.set(initial);
      }
    });

    effect(() => {
      const initialChal = this.initialChallengeId();
      if (initialChal) {
        this.challengeId.set(initialChal);
      }
    });

    effect(() => {
      const preferred = this.selectedForumId();
      const available = this.forums();
      if (preferred && available.some(f => f.id === preferred)) {
        this.forumId.set(preferred);
      } else if (
        available.length > 0 &&
        (!this.forumId() || !available.some(f => f.id === this.forumId()))
      ) {
        this.forumId.set(available[0].id);
      }
    });
  }

  onTypeChange(val: string): void {
    if (this.postAlreadyCreated()) return;
    this.selectedType.set(val === 'CHALLENGE_RESOLUTION' ? 'CHALLENGE_RESOLUTION' : 'QUESTION');
  }

  onSubmit(): void {
    this.hasAttemptedSubmit.set(true);
    if (
      this.errorsList().length > 0 ||
      this.loading() ||
      this.attachmentUploads().some(item => item.status === 'invalid')
    ) {
      afterNextRender(
        () => {
          this.errorSummary()?.nativeElement.focus();
        },
        { injector: this.injector },
      );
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

  onCancel(): void {
    this.cancelled.emit();
  }
}
