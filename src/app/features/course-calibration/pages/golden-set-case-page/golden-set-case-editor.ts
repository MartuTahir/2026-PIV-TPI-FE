import {
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  Signal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';

import { GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  caseDimensionKeys,
  ChallengeContext,
  DimensionNotes,
  DimensionScores,
  failureAnswer,
  GoldenSetCase,
  GoldenSetCaseInput,
  GoldenSetDetail,
  isDimension,
  isNotFound,
  TranscriptRole,
} from '../../data-access/calibration.models';
import { CalibrationResource } from '../../data-access/course-calibration-api';

/** The route's `caseId` that creates a case instead of editing one. */
export const NEW_CASE = 'new';

/** One message while editing: an id keeps the row stable when it moves. */
interface DraftMessage {
  readonly key: number;
  role: TranscriptRole;
  content: string;
}

type Section = 'conversation' | 'context' | 'scores';

const GENERIC_ERROR = 'courses.calibration.caseEditor.errors.generic';
const CONFLICT_ERROR = 'courses.calibration.caseEditor.errors.conflict';
const GONE_ERROR = 'courses.calibration.caseEditor.errors.gone';

/**
 * The form of a Golden Set case, shared by the course editor and the institutional one: the
 * conversation, the challenge context and the reference score of every dimension, with a
 * justification; the dimensions are the institutional five, or the pack's keys when the version was
 * derived for a rubric pack. The PATCH replaces the whole case, so every field that came from the server
 * (including metadata the screen does not show) goes back as it was. Each page says where the
 * version comes from, who may edit it, where to go back and how a case is sent.
 */
@Directive()
export abstract class GoldenSetCaseEditor {
  protected readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly destroyRef = inject(DestroyRef);

  /** Route params. */
  readonly versionId = input.required<string>();
  readonly caseId = input.required<string>();

  /** The version that holds the case. */
  abstract readonly detail: CalibrationResource<GoldenSetDetail>;
  /** Whether the case can be changed now. */
  abstract readonly editable: Signal<boolean>;
  /** The version's editor, where a save goes back to. */
  abstract readonly goldenSetHref: Signal<string>;

  /** Labels of the pack's dimensions by key; a page that knows the pack fills them in. */
  readonly dimensionLabels: Signal<Readonly<Record<string, string>>> = signal({});

  readonly dimensions = computed(() => caseDimensionKeys(this.detail.value()));
  readonly isNew = computed(() => this.caseId() === NEW_CASE);
  readonly loaded = computed<GoldenSetCase | undefined>(() =>
    this.detail.value()?.cases.find(item => item.id === this.caseId()),
  );
  /**
   * The case is not in its version, or the version itself is unknown: llm-service answers 404 for a
   * version that is gone and for one of another organization alike.
   */
  readonly notFound = computed(
    () =>
      (!this.isNew() && !!this.detail.value() && !this.loaded()) ||
      (!this.detail.value() && isNotFound(this.detail.error())),
  );

  private nextKey = 0;
  readonly messages = signal<DraftMessage[]>([this.message('STUDENT', '')]);
  readonly externalChallengeId = signal('');
  readonly statement = signal('');
  readonly scores = signal<Readonly<Record<string, string>>>({});
  readonly notes = signal<Readonly<Record<string, string>>>({});
  /** Fields kept from the server as they were, so the PATCH does not drop them. */
  private kept: {
    metadata: Record<string, unknown> | null;
    context: ChallengeContext | null;
    scores: DimensionScores;
    notes: DimensionNotes;
  } = { metadata: null, context: null, scores: {}, notes: {} };
  readonly open = signal<Readonly<Record<Section, boolean>>>({
    conversation: true,
    context: false,
    scores: true,
  });
  readonly errors = signal<Readonly<Record<string, string>>>({});
  readonly saving = signal(false);
  readonly saveError = signal(false);
  /** The form as it was filled from the server (or saved), to tell whether it holds edits. */
  private readonly savedForm = signal<string | null>(null);
  /** The form holds edits not saved yet. */
  readonly dirty = computed(() => {
    const saved = this.savedForm();
    return this.editable() && saved !== null && this.formSnapshot() !== saved;
  });
  /** What the failed save means: a 409 is a version that no longer takes the case. */
  readonly saveErrorKey = signal(GENERIC_ERROR);

  readonly roleOptions = computed<GenericSelectOption[]>(() => [
    { value: 'STUDENT', label: this.i18n.t('courses.calibration.caseEditor.roles.STUDENT') },
    { value: 'TUTOR', label: this.i18n.t('courses.calibration.caseEditor.roles.TUTOR') },
  ]);

  constructor() {
    // Fill the form once the case arrives; later reloads do not overwrite what is being typed.
    // Moving to `new` from a case (same component, other param) starts from an empty form.
    let filledFor: string | null = null;
    effect(() => {
      const item = this.isNew() ? null : (this.loaded() ?? null);
      const target = this.isNew() ? NEW_CASE : (item?.id ?? null);
      if (!target || filledFor === target) {
        return;
      }
      filledFor = target;
      untracked(() => this.fill(item));
    });
  }

  /**
   * @param body the case to send
   * @returns the request that adds or replaces it, or null when it cannot be sent yet
   */
  protected abstract send(body: GoldenSetCaseInput): Observable<unknown> | null;

  isOpen(section: Section): boolean {
    return this.open()[section];
  }

  setOpen(section: Section, value: boolean): void {
    this.open.update(current => ({ ...current, [section]: value }));
  }

  errorOf(field: string): string {
    return this.errors()[field] ?? '';
  }

  /** @returns the pack's label of the dimension, else its institutional name, else its key */
  dimensionLabel(key: string): string {
    const label = this.dimensionLabels()[key]?.trim();
    if (label) {
      return label;
    }
    return isDimension(key)
      ? this.i18n.t(`courses.calibration.rubricEditor.dimensions.${key}`)
      : key;
  }

  scoreOf(key: string): string {
    return this.scores()[key] ?? '';
  }

  noteOf(key: string): string {
    return this.notes()[key] ?? '';
  }

  setScore(key: string, value: string): void {
    this.scores.update(current => ({ ...current, [key]: value }));
    this.clearError(`score.${key}`);
  }

  setNote(key: string, value: string): void {
    this.notes.update(current => ({ ...current, [key]: value }));
  }

  setRole(index: number, value: string): void {
    this.updateMessage(index, item => ({ ...item, role: value === 'TUTOR' ? 'TUTOR' : 'STUDENT' }));
  }

  setContent(index: number, value: string): void {
    this.updateMessage(index, item => ({ ...item, content: value }));
    this.clearError(`message.${index}`);
    this.clearError('messages');
  }

  addMessage(): void {
    const last = this.messages().at(-1);
    this.messages.update(list => [
      ...list,
      this.message(last?.role === 'STUDENT' ? 'TUTOR' : 'STUDENT', ''),
    ]);
  }

  removeMessage(index: number): void {
    if (this.messages().length <= 1) {
      return;
    }
    this.reorderMessages(list => list.filter((_, i) => i !== index));
  }

  /** @param offset -1 moves the message up, 1 down */
  moveMessage(index: number, offset: -1 | 1): void {
    const target = index + offset;
    this.reorderMessages(list => {
      if (target < 0 || target >= list.length) {
        return list;
      }
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  reload(): void {
    this.detail.reload();
  }

  save(): void {
    if (!this.editable() || !this.validate()) {
      return;
    }
    const body = this.payload();
    const request = this.send(body);
    if (!request) {
      return;
    }
    this.saving.set(true);
    this.saveError.set(false);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(
          this.i18n.t(
            this.isNew()
              ? 'courses.calibration.caseEditor.toast.created'
              : 'courses.calibration.caseEditor.toast.saved',
          ),
        );
        // Saved: going back to the version is not leaving unsaved edits.
        this.savedForm.set(this.formSnapshot());
        void this.router.navigateByUrl(this.goldenSetHref());
      },
      error: (failure: unknown) => {
        this.saving.set(false);
        const answer = failureAnswer(failure);
        const field = answer?.body?.['field'];
        // Only a dimension on screen points to a score input; any other field is a generic failure.
        if (
          answer?.status === 400 &&
          typeof field === 'string' &&
          this.dimensions().includes(field)
        ) {
          this.errors.set({
            [`score.${field}`]: this.i18n.t('courses.calibration.caseEditor.errors.score'),
          });
          this.reveal(`score.${field}`);
          return;
        }
        this.saveErrorKey.set(
          answer?.status === 409
            ? CONFLICT_ERROR
            : answer?.status === 404
              ? GONE_ERROR
              : GENERIC_ERROR,
        );
        this.saveError.set(true);
      },
    });
  }

  /**
   * The body of the case: positions follow the order on screen, and fields the screen does not
   * edit go back as the server sent them, scores of dimensions not on screen included.
   */
  payload(): GoldenSetCaseInput {
    const scores: DimensionScores = { ...this.kept.scores };
    const notes: DimensionNotes = { ...this.kept.notes };
    for (const key of this.dimensions()) {
      scores[key] = Number(this.scores()[key]);
      const note = this.notes()[key]?.trim();
      if (note) {
        notes[key] = note;
      }
    }
    const context: ChallengeContext = { ...(this.kept.context ?? {}) };
    const external = this.externalChallengeId().trim();
    const statement = this.statement().trim();
    if (external) {
      context.externalChallengeId = external;
    } else {
      delete context.externalChallengeId;
    }
    if (statement) {
      context.statement = statement;
    } else {
      delete context.statement;
    }
    return {
      transcript: this.messages().map((item, position) => ({
        role: item.role,
        content: item.content.trim(),
        position,
      })),
      challengeContext: Object.keys(context).length ? context : null,
      metadata: this.kept.metadata,
      reference_scores: scores,
      score_justifications: Object.keys(notes).length ? notes : null,
    };
  }

  /** @param item the case to edit, or null for an empty form (a new case) */
  private fill(item: GoldenSetCase | null): void {
    const ordered = [...(item?.transcript ?? [])].sort((a, b) => a.position - b.position);
    this.messages.set(
      ordered.length
        ? ordered.map(entry => this.message(entry.role, entry.content))
        : [this.message('STUDENT', '')],
    );
    const shown = this.dimensions();
    const hidden = <T>(values: Partial<Record<string, T>> | null | undefined): Record<string, T> =>
      Object.fromEntries(
        Object.entries(values ?? {}).filter(
          (entry): entry is [string, T] => !shown.includes(entry[0]) && entry[1] !== undefined,
        ),
      );
    this.kept = {
      metadata: item?.metadata ?? null,
      context: item?.challengeContext ?? null,
      scores: hidden(item?.reference_scores),
      notes: hidden(item?.score_justifications),
    };
    this.externalChallengeId.set(item?.challengeContext?.externalChallengeId ?? '');
    this.statement.set(item?.challengeContext?.statement ?? '');
    this.scores.set(
      Object.fromEntries(
        shown.map(key => {
          const value = item?.reference_scores[key];
          return [key, value === undefined ? '' : String(value)];
        }),
      ),
    );
    this.notes.set(
      Object.fromEntries(shown.map(key => [key, item?.score_justifications?.[key] ?? ''])),
    );
    this.errors.set({});
    this.saveError.set(false);
    this.savedForm.set(this.formSnapshot());
  }

  /** @returns what the teacher can edit in the form, as text */
  private formSnapshot(): string {
    return JSON.stringify({
      messages: this.messages().map(item => [item.role, item.content]),
      externalChallengeId: this.externalChallengeId(),
      statement: this.statement(),
      scores: this.scores(),
      notes: this.notes(),
    });
  }

  /**
   * Applies a remove or move to the messages and carries each `message.N` error to where its
   * message ended up, so an error never shows under another message.
   */
  private reorderMessages(change: (list: DraftMessage[]) => DraftMessage[]): void {
    const before = this.messages();
    const after = change(before);
    if (after === before) {
      return;
    }
    const kept: Record<string, string> = {};
    for (const [field, text] of Object.entries(this.errors())) {
      const match = /^message\.(\d+)$/.exec(field);
      if (!match) {
        kept[field] = text;
        continue;
      }
      const moved = after.indexOf(before[Number(match[1])]);
      if (moved >= 0) {
        kept[`message.${moved}`] = text;
      }
    }
    this.messages.set(after);
    this.errors.set(kept);
  }

  /**
   * At least one message with text, and an integer score from 0 to 100 for every dimension. The
   * first invalid field is revealed and focused.
   */
  private validate(): boolean {
    const errors: Record<string, string> = {};
    const messages = this.messages();
    if (!messages.some(item => item.content.trim())) {
      errors['messages'] = this.i18n.t('courses.calibration.caseEditor.errors.messages');
    }
    messages.forEach((item, index) => {
      if (!item.content.trim() && messages.length > 1) {
        errors[`message.${index}`] = this.i18n.t(
          'courses.calibration.caseEditor.errors.emptyMessage',
        );
      }
    });
    for (const key of this.dimensions()) {
      const raw = this.scores()[key]?.trim() ?? '';
      const value = Number(raw);
      if (raw === '' || !Number.isInteger(value) || value < 0 || value > 100) {
        errors[`score.${key}`] = this.i18n.t('courses.calibration.caseEditor.errors.score');
      }
    }
    this.errors.set(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      this.reveal(first);
      return false;
    }
    return true;
  }

  private reveal(field: string): void {
    this.setOpen(field.startsWith('score.') ? 'scores' : 'conversation', true);
    const selector = field === 'messages' ? '[data-field="message.0"]' : `[data-field="${field}"]`;
    setTimeout(() => {
      (this.host.nativeElement as HTMLElement)
        .querySelector<HTMLElement>(`${selector} input, ${selector} textarea`)
        ?.focus();
    });
  }

  private clearError(field: string): void {
    const current = this.errors();
    if (field in current) {
      this.errors.set(Object.fromEntries(Object.entries(current).filter(([key]) => key !== field)));
    }
  }

  private updateMessage(index: number, change: (item: DraftMessage) => DraftMessage): void {
    this.messages.update(list => list.map((item, i) => (i === index ? change(item) : item)));
  }

  private message(role: TranscriptRole, content: string): DraftMessage {
    this.nextKey += 1;
    return { key: this.nextKey, role, content };
  }
}
