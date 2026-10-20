import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TimeoutError, timeout } from 'rxjs';

import { type ButtonVariant, GenericButton, GenericCallout, GenericTextarea } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem, AppealResolutionResult } from '../../data-access/appeals.models';

/** Length the backend requires for the teaching rationale (BR-01). */
export const MIN_COMMENT_LENGTH = 5;
export const MAX_COMMENT_LENGTH = 500;

/**
 * How long the form waits for the answer of the backend. The verdict can be stored and the answer
 * still not come back, so the teacher is never left on "sending" without an end.
 */
export const RESOLVE_TIMEOUT_MS = 15_000;

/** Verdict the teacher is writing: let the message through or keep it blocked. */
export type AppealVerdict = 'ACCEPTED' | 'REJECTED';

/**
 * Verdict form shown inside the appeal card (HU 4/7 - T06). It asks for the mandatory teaching
 * rationale and sends the resolution. It lives in the page instead of a modal, so the blocked
 * message and the student's reason stay in sight while the teacher writes.
 */
@Component({
  selector: 'app-appeal-resolution-form',
  imports: [GenericButton, GenericCallout, GenericTextarea, TPipe],
  template: `
    <form
      class="resolution-form"
      novalidate
      [attr.aria-labelledby]="titleId()"
      (submit)="onSubmit($event)"
      (keydown.escape)="onEscape($event)"
    >
      <div class="resolution-form__heading">
        <h4 class="resolution-form__title" [id]="titleId()">{{ titleKey() | t }}</h4>
        <p class="resolution-form__consequence">{{ consequenceKey() | t }}</p>
      </div>

      @if (errorMessage(); as message) {
        <generic-callout tone="danger" [title]="'chat.appealResolution.errorTitle' | t">
          <p>{{ message }}</p>
        </generic-callout>
      }

      <generic-textarea
        [label]="'chat.appealResolution.commentLabel' | t"
        [hint]="'chat.appealResolution.commentHint' | t"
        [placeholder]="'chat.appealResolution.commentPlaceholder' | t"
        [required]="true"
        [rows]="4"
        [showCount]="true"
        [maxLength]="maxLength"
        [error]="validationError()"
        [disabled]="isSubmitting()"
        [value]="comment()"
        (valueChange)="onCommentChange($event)"
      />

      <div class="resolution-form__actions">
        <generic-button
          variant="ghost"
          type="button"
          [disabled]="isSubmitting()"
          (click)="onCancel()"
        >
          {{ 'chat.appealResolution.cancel' | t }}
        </generic-button>
        <generic-button
          type="submit"
          [variant]="confirmVariant()"
          [disabled]="!isFormValid() || isSubmitting()"
        >
          {{ (isSubmitting() ? 'chat.appealResolution.submitting' : confirmKey()) | t }}
        </generic-button>
      </div>
    </form>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .resolution-form {
      display: grid;
      gap: 1rem;
      margin-top: 1rem;
      padding: 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: color-mix(in srgb, var(--tpi-text) 4%, transparent);
    }

    .resolution-form__heading {
      display: grid;
      gap: 0.25rem;
    }

    .resolution-form__title {
      margin: 0;
      font-size: var(--fs-ui);
      color: var(--tpi-text);
    }

    .resolution-form__consequence {
      margin: 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }

    .resolution-form__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppealResolutionFormComponent {
  private readonly appealsService = inject(AppealsService);
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The appeal being resolved. */
  readonly appeal = input.required<AppealQueueItem>();

  /** Verdict to apply: ACCEPTED enables the message, REJECTED keeps it blocked. */
  readonly action = input.required<AppealVerdict>();

  /** Emits once the backend stored the verdict. */
  readonly resolved = output<AppealResolutionResult>();

  /** Emits when the backend says the appeal was already resolved, so the page can read the list again. */
  readonly alreadyResolved = output<void>();

  /** Emits when the request got no answer in time: the verdict may or may not have been stored. */
  readonly noAnswer = output<void>();

  /** Emits when the teacher closes the form without sending it. */
  readonly cancelled = output<void>();

  /** Emits whether the rationale has text, so the page can ask before discarding it. */
  readonly dirtyChange = output<boolean>();

  protected readonly maxLength = MAX_COMMENT_LENGTH;

  readonly comment = signal('');
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly titleId = computed(() => `appeal-resolution-title-${this.appeal().appealId}`);

  readonly trimmedLength = computed(() => this.comment().trim().length);

  readonly isCommentLengthValid = computed(() => {
    const length = this.trimmedLength();
    return length >= MIN_COMMENT_LENGTH && length <= MAX_COMMENT_LENGTH;
  });

  readonly isFormValid = computed(() => this.isCommentLengthValid());

  /** Shown once the teacher started typing and the text is still too short or too long. */
  readonly validationError = computed(() => {
    const length = this.trimmedLength();
    if (length > 0 && length < MIN_COMMENT_LENGTH) {
      return this.i18n.t('chat.appealResolution.errorTooShort');
    }
    if (length > MAX_COMMENT_LENGTH) {
      return this.i18n.t('chat.appealResolution.errorTooLong');
    }
    return '';
  });

  readonly titleKey = computed(() =>
    this.action() === 'ACCEPTED'
      ? 'chat.appealResolution.acceptTitle'
      : 'chat.appealResolution.rejectTitle',
  );

  readonly consequenceKey = computed(() =>
    this.action() === 'ACCEPTED'
      ? 'chat.appealResolution.acceptConsequence'
      : 'chat.appealResolution.rejectConsequence',
  );

  readonly confirmKey = computed(() =>
    this.action() === 'ACCEPTED'
      ? 'chat.appealResolution.acceptConfirm'
      : 'chat.appealResolution.rejectConfirm',
  );

  readonly confirmVariant = computed<ButtonVariant>(() =>
    this.action() === 'ACCEPTED' ? 'success' : 'danger',
  );

  constructor() {
    // The form opens from the card buttons: the focus follows it to the rationale.
    afterNextRender(() => {
      this.host.nativeElement.querySelector<HTMLTextAreaElement>('textarea')?.focus();
    });
  }

  onCommentChange(value: string): void {
    const wasDirty = this.comment().trim().length > 0;
    this.comment.set(value);
    this.errorMessage.set(null);
    const isDirty = value.trim().length > 0;
    if (isDirty !== wasDirty) {
      this.dirtyChange.emit(isDirty);
    }
  }

  onCancel(): void {
    if (this.isSubmitting()) return;
    this.cancelled.emit();
  }

  onEscape(event: Event): void {
    event.stopPropagation();
    this.onCancel();
  }

  onSubmit(event?: Event): void {
    event?.preventDefault();
    if (!this.isFormValid() || this.isSubmitting()) return;

    const action = this.action();
    const comment = this.comment().trim();
    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.appealsService
      .resolveAppeal(this.appeal().appealId, {
        resolutionStatus: action,
        resolutionComment: comment,
      })
      .pipe(timeout(RESOLVE_TIMEOUT_MS))
      .subscribe({
        next: (result: AppealResolutionResult) => {
          this.isSubmitting.set(false);
          // An empty comment from the server keeps the one the teacher wrote.
          let resolutionComment = comment;
          const fromServer = result?.resolutionComment?.trim();
          if (fromServer) resolutionComment = fromServer;
          this.resolved.emit({
            ...result,
            status: result?.status ?? action,
            resolutionComment,
          });
        },
        error: (err: { status?: number; message?: string; error?: { message?: string } }) => {
          this.isSubmitting.set(false);
          if (err instanceof TimeoutError) {
            this.errorMessage.set(this.i18n.t('chat.appealResolution.errorTimeout'));
            this.noAnswer.emit();
            return;
          }
          const detail = err.error?.message ?? err.message ?? '';
          this.errorMessage.set(this.readableError(detail));
          if (err.status === 409 || ALREADY_RESOLVED.test(detail)) {
            this.alreadyResolved.emit();
          }
        },
      });
  }

  /**
   * Turns the backend errors that are not meant for people into a sentence. Any other
   * message, such as a permission error, reaches the teacher as the backend wrote it.
   */
  private readableError(detail: string): string {
    if (ALREADY_RESOLVED.test(detail)) {
      return this.i18n.t('chat.appealResolution.errorAlreadyResolved');
    }
    if (!detail.trim() || RAW_EXCEPTION.test(detail)) {
      return this.i18n.t('chat.appealResolution.errorGeneric');
    }
    return detail;
  }
}

/** The backend refuses a verdict on an appeal that already has one (BR-01). */
const ALREADY_RESOLVED = /cannot resolve an appeal that is not in pending/i;

/** A Java exception name or package that leaked into the message, not a sentence for people. */
const RAW_EXCEPTION = /\b(?:java|javax|org|com)\.[a-z]+\.[\w.]*|\w+Exception\b/;
