import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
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
import { CreatePostRequest, Forum, PostType } from '../../data-access/community.models';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAG_REGEX = /^[a-z0-9_-]+$/i;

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
    TPipe,
  ],
  templateUrl: './post-editor.component.html',
  styleUrl: './post-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditorComponent {
  private readonly i18n = inject(I18nPort);

  /** Active forums available for post submission in this cohort. */
  readonly forums = input.required<Forum[]>();

  /** Preferred forum preselected on entry, if any. */
  readonly selectedForumId = input<string>('');

  /** Initial post type ('QUESTION' or 'CHALLENGE_RESOLUTION'). */
  readonly initialType = input<PostType>('QUESTION');

  /** Whether the creation request is currently in-flight. */
  readonly loading = input(false);

  /** Server error message returned by backend, if any. */
  readonly serverError = input<string | null>(null);

  /** Emitted with validated post payload upon submission. */
  readonly submitted = output<SubmitPostEvent>();

  /** Emitted when the user chooses to cancel editing. */
  readonly cancelled = output<void>();

  // Two-way bound form fields
  readonly selectedType = model<string>('QUESTION');
  readonly challengeId = model<string>('');
  readonly forumId = model<string>('');
  readonly title = model<string>('');
  readonly content = model<string>('');
  readonly activeTab = model<string>('write');
  readonly tagsInput = model<string>('');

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

  readonly editorTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'write', label: this.i18n.t('community.postEditor.tabWrite') },
      { id: 'preview', label: this.i18n.t('community.postEditor.tabPreview') },
    ];
  });

  readonly isResolution = computed(() => this.selectedType() === 'CHALLENGE_RESOLUTION');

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
      const preferred = this.selectedForumId();
      if (preferred) {
        this.forumId.set(preferred);
      } else if (!this.forumId() && this.forums().length > 0) {
        this.forumId.set(this.forums()[0].id);
      }
    });
  }

  onSubmit(): void {
    this.hasAttemptedSubmit.set(true);
    if (this.errorsList().length > 0 || this.loading()) {
      return;
    }

    const payload: SubmitPostEvent = {
      forumId: this.forumId(),
      postType: this.selectedType() as PostType,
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
