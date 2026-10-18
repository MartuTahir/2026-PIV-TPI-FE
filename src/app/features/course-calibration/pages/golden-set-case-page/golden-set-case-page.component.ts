import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';

import {
  GenericBackLink,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  ChallengeContext,
  Dimension,
  DimensionNotes,
  DimensionScores,
  DIMENSIONS,
  GoldenSetCase,
  GoldenSetCaseInput,
  isDimension,
  TranscriptRole,
} from '../../data-access/calibration.models';
import { CourseGoldenSetsService, IdempotencyKeys } from '../../data-access/course-calibration-api';

/** The route's `caseId` that creates a case instead of editing one. */
export const NEW_CASE = 'new';

/** One message while editing: an id keeps the row stable when it moves. */
interface DraftMessage {
  readonly key: number;
  role: TranscriptRole;
  content: string;
}

type Section = 'conversation' | 'context' | 'scores';

/**
 * A Golden Set case (`.../golden-sets/:versionId/cases/:caseId`, `new` creates one): the
 * conversation, the challenge context and the human reference score of every dimension, with a
 * justification. The PATCH replaces the whole case, so every editable field that came from the
 * server (including metadata the screen does not show) goes back as it was.
 */
@Component({
  selector: 'app-golden-set-case-page',
  imports: [
    GenericBackLink,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './golden-set-case-page.component.html',
  styleUrl: './golden-set-case-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetCasePageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly goldenSets = inject(CourseGoldenSetsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);

  /** Route params. */
  readonly versionId = input.required<string>();
  readonly caseId = input.required<string>();

  readonly dimensions = DIMENSIONS;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly detail = this.goldenSets.detailResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, versionId: this.versionId() } : undefined;
  });

  readonly isNew = computed(() => this.caseId() === NEW_CASE);
  readonly loaded = computed<GoldenSetCase | undefined>(() =>
    this.detail.value()?.cases.find(item => item.id === this.caseId()),
  );
  readonly notFound = computed(() => !this.isNew() && !!this.detail.value() && !this.loaded());
  readonly editable = computed(
    () => this.facade.canWrite() && (this.detail.value()?.state ?? 'DRAFT') === 'DRAFT',
  );

  private nextKey = 0;
  readonly messages = signal<DraftMessage[]>([this.message('STUDENT', '')]);
  readonly externalChallengeId = signal('');
  readonly statement = signal('');
  readonly scores = signal<Readonly<Record<string, string>>>({});
  readonly notes = signal<Readonly<Record<string, string>>>({});
  /** Fields kept from the server as they were, so the PATCH does not drop them. */
  private kept: { metadata: Record<string, unknown> | null; context: ChallengeContext | null } = {
    metadata: null,
    context: null,
  };
  readonly open = signal<Readonly<Record<Section, boolean>>>({
    conversation: true,
    context: false,
    scores: true,
  });
  readonly errors = signal<Readonly<Record<string, string>>>({});
  readonly saving = signal(false);
  readonly saveError = signal(false);
  /** A new case keeps its Idempotency-Key while a retry of the same body may repeat it. */
  private readonly addKeys = new IdempotencyKeys();

  readonly roleOptions = computed<GenericSelectOption[]>(() => [
    { value: 'STUDENT', label: this.i18n.t('courses.calibration.caseEditor.roles.STUDENT') },
    { value: 'TUTOR', label: this.i18n.t('courses.calibration.caseEditor.roles.TUTOR') },
  ]);
  readonly goldenSetHref = computed(
    () => `/courses/${this.courseId() ?? ''}/settings/calibration/golden-sets/${this.versionId()}`,
  );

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

  isOpen(section: Section): boolean {
    return this.open()[section];
  }

  setOpen(section: Section, value: boolean): void {
    this.open.update(current => ({ ...current, [section]: value }));
  }

  errorOf(field: string): string {
    return this.errors()[field] ?? '';
  }

  dimensionLabel(key: Dimension): string {
    return this.i18n.t(`courses.calibration.rubricEditor.dimensions.${key}`);
  }

  scoreOf(key: Dimension): string {
    return this.scores()[key] ?? '';
  }

  noteOf(key: Dimension): string {
    return this.notes()[key] ?? '';
  }

  setScore(key: Dimension, value: string): void {
    this.scores.update(current => ({ ...current, [key]: value }));
    this.clearError(`score.${key}`);
  }

  setNote(key: Dimension, value: string): void {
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
    const courseId = this.courseId();
    if (!courseId || !this.editable() || !this.validate()) {
      return;
    }
    const body = this.payload();
    this.saving.set(true);
    this.saveError.set(false);
    const request = this.isNew()
      ? this.addKeys.send(`${courseId}|${this.versionId()}|${JSON.stringify(body)}`, key =>
          this.goldenSets.addCase(courseId, this.versionId(), body, key),
        )
      : this.goldenSets.updateCase(courseId, this.versionId(), this.caseId(), body);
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
        void this.router.navigateByUrl(this.goldenSetHref());
      },
      error: (failure: unknown) => {
        this.saving.set(false);
        const field =
          failure instanceof HttpErrorResponse
            ? (failure.error as { field?: unknown } | null)?.field
            : null;
        // Only a dimension key points to a score input; any other field is a generic failure.
        if (failure instanceof HttpErrorResponse && failure.status === 400 && isDimension(field)) {
          this.errors.set({
            [`score.${field}`]: this.i18n.t('courses.calibration.caseEditor.errors.score'),
          });
          this.reveal(`score.${field}`);
          return;
        }
        this.saveError.set(true);
      },
    });
  }

  /**
   * The body of the case: positions follow the order on screen, and fields the screen does not
   * edit go back as the server sent them.
   */
  payload(): GoldenSetCaseInput {
    const scores: DimensionScores = {};
    const notes: DimensionNotes = {};
    for (const key of DIMENSIONS) {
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
    this.kept = { metadata: item?.metadata ?? null, context: item?.challengeContext ?? null };
    this.externalChallengeId.set(item?.challengeContext?.externalChallengeId ?? '');
    this.statement.set(item?.challengeContext?.statement ?? '');
    this.scores.set(
      Object.fromEntries(
        DIMENSIONS.map(key => {
          const value = item?.reference_scores[key];
          return [key, value === undefined ? '' : String(value)];
        }),
      ),
    );
    this.notes.set(
      Object.fromEntries(DIMENSIONS.map(key => [key, item?.score_justifications?.[key] ?? ''])),
    );
    this.errors.set({});
    this.saveError.set(false);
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
    for (const key of DIMENSIONS) {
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
