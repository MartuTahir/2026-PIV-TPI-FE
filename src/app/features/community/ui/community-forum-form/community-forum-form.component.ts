import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericIcon,
  GenericInput,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nParams, TPipe } from '../../../../core/i18n';
import {
  FORUM_DESCRIPTION_MAX_LENGTH,
  FORUM_TITLE_MAX_LENGTH,
  ForumFieldErrors,
  ForumFieldKey,
  ForumFormValue,
} from '../../data-access/community-forum-form.models';
import { Forum } from '../../data-access/community.models';
import { previewForumOrder } from '../../data-access/forum-order';

/** A validation problem of one field: an i18n key plus the values its text interpolates. */
interface FieldIssue {
  key: string;
  params?: I18nParams;
}

type FieldIssues = Partial<Record<ForumFieldKey, FieldIssue>>;

/** One line of the error summary: where the problem is and what to tell the user. */
interface SummaryItem {
  field: ForumFieldKey;
  labelKey: string;
  issue: FieldIssue;
}

/** Fields in the order they appear on screen, which is also the order focus goes to the first error. */
const FIELD_ORDER: readonly ForumFieldKey[] = ['title', 'description', 'displayOrder'];

const FIELD_LABEL_KEYS: Record<ForumFieldKey, string> = {
  title: 'community.forums.form.fields.title.label',
  description: 'community.forums.form.fields.description.label',
  displayOrder: 'community.forums.form.fields.displayOrder.label',
};

const ERROR_PREFIX = 'community.forums.form.errors';

/** The backend rejects NUL characters in text fields (they cannot be stored in PostgreSQL text). */
const NUL = '\u0000';

/**
 * Display order as the backend understands it: blank means 0, otherwise a non-negative integer.
 * Returns `null` for anything else (negative, decimal, exponent, too large to be exact).
 */
function parseDisplayOrder(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') {
    return 0;
  }
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

/** Forums shown before and after the draft in the order preview. */
const PREVIEW_NEIGHBOURS = 2;

/** Best-effort number for the stepper and the preview while the text may still be invalid. */
function lenientDisplayOrder(text: string): number {
  const value = Number(text.trim());
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Mirrors the backend rules (FORUMS.md) so the user learns about a problem before sending. */
function validateForum(title: string, description: string, orderText: string): FieldIssues {
  const issues: FieldIssues = {};

  if (title.trim() === '') {
    issues.title = { key: `${ERROR_PREFIX}.title.required` };
  } else if (title.length > FORUM_TITLE_MAX_LENGTH) {
    issues.title = {
      key: `${ERROR_PREFIX}.title.tooLong`,
      params: { max: FORUM_TITLE_MAX_LENGTH },
    };
  } else if (title.includes(NUL)) {
    issues.title = { key: `${ERROR_PREFIX}.title.invalidCharacter` };
  }

  if (description.length > FORUM_DESCRIPTION_MAX_LENGTH) {
    issues.description = {
      key: `${ERROR_PREFIX}.description.tooLong`,
      params: { max: FORUM_DESCRIPTION_MAX_LENGTH },
    };
  } else if (description.includes(NUL)) {
    issues.description = { key: `${ERROR_PREFIX}.description.invalidCharacter` };
  }

  if (parseDisplayOrder(orderText) === null) {
    issues.displayOrder = { key: `${ERROR_PREFIX}.displayOrder.invalid` };
  }

  return issues;
}

let nextInstanceId = 0;

/**
 * Presentational create/edit form of an official forum (HU-C2.1-T2), meant to live inside a
 * `GenericDrawer` hosted by the page. It validates on submit and keeps re-validating afterwards,
 * shows the server's field errors on the matching field, and previews where the forum will land in
 * the selector so the teacher sees what the "display order" number does.
 *
 * It never talks to the backend: it emits {@link submitted} with trimmed values and the page maps
 * the result (and any failure) back through `isSubmitting`, `fieldErrors` and `formError`.
 */
@Component({
  selector: 'app-community-forum-form',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericIcon,
    GenericInput,
    GenericTextarea,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './community-forum-form.component.html',
  styleUrl: './community-forum-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityForumFormComponent {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  /** Forum being edited, or `null` to create a new one. */
  readonly forum = input<Forum | null>(null);
  /** Current forums of the cohort, used only to preview the resulting order. */
  readonly forums = input.required<Forum[]>();
  /** True while the page is sending the request: fields and buttons are disabled. */
  readonly isSubmitting = input(false);
  /** Per-field errors from the server, as i18n keys. A field's error clears when its value changes. */
  readonly fieldErrors = input<ForumFieldErrors>({});
  /** i18n key of a server error that belongs to no field (shown in a danger callout). */
  readonly formError = input<string | null>(null);

  /** The user submitted a valid form. */
  readonly submitted = output<ForumFormValue>();
  /** The user gave up. */
  readonly cancelled = output<void>();

  protected readonly titleMaxLength = FORUM_TITLE_MAX_LENGTH;
  protected readonly descriptionMaxLength = FORUM_DESCRIPTION_MAX_LENGTH;
  protected readonly previewHeadingId = `forum-form-preview-${nextInstanceId++}`;

  // Each draft value restarts from the forum (or empty) whenever the `forum` input changes.
  protected readonly title = linkedSignal(() => this.forum()?.title ?? '');
  protected readonly description = linkedSignal(() => this.forum()?.description ?? '');
  /** Kept as text because the kit input is text based; parsed on submit. */
  protected readonly orderText = linkedSignal(() => String(this.forum()?.displayOrder ?? 0));
  protected readonly submitAttempted = linkedSignal<Forum | null, boolean>({
    source: this.forum,
    computation: () => false,
  });

  /**
   * Whether the draft differs from the forum being edited (or from the empty form), so the host can
   * ask before closing and losing it.
   */
  readonly dirty = computed(() => {
    const forum = this.forum();
    return (
      this.title() !== (forum?.title ?? '') ||
      this.description() !== (forum?.description ?? '') ||
      this.orderText() !== String(forum?.displayOrder ?? 0)
    );
  });

  /** Server errors still on screen: a new `fieldErrors` replaces them, editing a field drops its own. */
  private readonly activeServerErrors = linkedSignal(() => this.fieldErrors());

  private readonly titleField = viewChild<GenericInput>('titleField');
  private readonly descriptionField = viewChild<GenericTextarea>('descriptionField');
  private readonly orderField = viewChild<GenericInput>('orderField');
  private readonly submitButton = viewChild<GenericButton>('submitButton');

  /** Problems of the current values, whether or not they are shown yet. */
  private readonly clientIssues = computed(() =>
    validateForum(this.title(), this.description(), this.orderText()),
  );

  /** What each field shows: the server's error if it has one, else the client's after a first submit. */
  protected readonly visibleIssues = computed<FieldIssues>(() => {
    const server = this.activeServerErrors();
    const client = this.submitAttempted() ? this.clientIssues() : {};
    const issues: FieldIssues = {};
    for (const field of FIELD_ORDER) {
      const serverKey = server[field];
      const issue = serverKey ? { key: serverKey } : client[field];
      if (issue) {
        issues[field] = issue;
      }
    }
    return issues;
  });

  /** Lines of the banner; empty (banner hidden) as soon as no field has an error. */
  protected readonly summaryItems = computed<SummaryItem[]>(() => {
    const issues = this.visibleIssues();
    return FIELD_ORDER.flatMap(field => {
      const issue = issues[field];
      return issue ? [{ field, labelKey: FIELD_LABEL_KEYS[field], issue }] : [];
    });
  });

  /** Submit label: create or save, swapped while sending because the kit button has no loading input. */
  protected readonly submitLabelKey = computed(() => {
    const action = this.forum() === null ? ['create', 'creating'] : ['save', 'saving'];
    return `community.forums.form.actions.${action[this.isSubmitting() ? 1 : 0]}`;
  });

  /** Where the forum would land in the selector with the values typed so far. */
  protected readonly preview = computed(() =>
    previewForumOrder(this.forums(), {
      id: this.forum()?.id ?? null,
      title: this.title().trim(),
      displayOrder: lenientDisplayOrder(this.orderText()),
    }),
  );

  protected readonly draftPosition = computed(
    () => this.preview().find(entry => entry.isDraft)?.position ?? 1,
  );

  /**
   * The preview shows only the draft and its closest neighbours, so the form fits a drawer without
   * scrolling however many forums the cohort has. The rest is counted, not listed.
   */
  protected readonly previewWindow = computed(() => {
    const all = this.preview();
    const index = Math.max(0, this.draftPosition() - 1);
    let from = Math.max(0, index - PREVIEW_NEIGHBOURS);
    let to = Math.min(all.length, index + PREVIEW_NEIGHBOURS + 1);
    // A "1 more" row would take as much room as the forum it hides: show that forum instead.
    if (from === 1) from = 0;
    if (all.length - to === 1) to = all.length;
    return { before: from, after: all.length - to, entries: all.slice(from, to) };
  });

  constructor() {
    // After a server rejection the page re-enables the form; send the user to the first field to fix.
    effect(() => {
      const errors = this.fieldErrors();
      const first = FIELD_ORDER.find(field => errors[field]);
      if (first && !this.isSubmitting()) {
        afterNextRender(() => this.focusField(first), { injector: this.injector });
      }
    });
    // A non-field error has no field to point at; keep the user at the action they just tried.
    effect(() => {
      if (this.formError() && !this.isSubmitting()) {
        afterNextRender(() => this.submitButton()?.focus(), { injector: this.injector });
      }
    });
  }

  protected onTitleChange(value: string): void {
    this.title.set(value);
    this.dropServerError('title');
  }

  protected onDescriptionChange(value: string): void {
    this.description.set(value);
    this.dropServerError('description');
  }

  protected onOrderChange(value: string): void {
    this.orderText.set(value);
    this.dropServerError('displayOrder');
  }

  /** The stepper never goes below 0 and treats unreadable text as 0. */
  protected stepOrder(delta: 1 | -1): void {
    const next = Math.max(0, lenientDisplayOrder(this.orderText()) + delta);
    this.onOrderChange(String(next));
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (this.isSubmitting()) {
      return;
    }
    this.submitAttempted.set(true);
    const issues = this.clientIssues();
    const firstInvalid = FIELD_ORDER.find(field => issues[field]);
    if (firstInvalid) {
      // Wait for the errors to render so the screen reader reads them with the field.
      afterNextRender(() => this.focusField(firstInvalid), { injector: this.injector });
      return;
    }
    this.submitted.emit({
      title: this.title().trim(),
      description: this.description().trim(),
      displayOrder: parseDisplayOrder(this.orderText()) ?? 0,
    });
  }

  /** Moves focus to the native control of a field (used by the summary links and after errors). */
  protected focusField(field: ForumFieldKey): void {
    const id = this.controlId(field);
    if (id) {
      this.document.getElementById(id)?.focus();
    }
  }

  private controlId(field: ForumFieldKey): string | undefined {
    switch (field) {
      case 'title':
        return this.titleField()?.inputId;
      case 'description':
        return this.descriptionField()?.textareaId;
      case 'displayOrder':
        return this.orderField()?.inputId;
    }
  }

  private dropServerError(field: ForumFieldKey): void {
    const current = this.activeServerErrors();
    if (current[field]) {
      const next = { ...current };
      delete next[field];
      this.activeServerErrors.set(next);
    }
  }
}
