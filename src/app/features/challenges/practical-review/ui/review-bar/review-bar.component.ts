import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PublishRequest, ReviewError } from '../../data-access/code-review.models';

/**
 * Publication of the inline code comments: a small button, shown while the teacher's draft holds
 * comments, that opens the confirmation with an optional summary. The grade lives in the result
 * card.
 */
@Component({
  selector: 'app-review-bar',
  imports: [
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './review-bar.component.html',
  styleUrl: './review-bar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewBarComponent {
  private readonly i18n = inject(I18nPort);

  readonly draftCount = input(0);
  /** A review request is in flight; the bar actions and modals wait for it. */
  readonly reviewBusy = input(false);
  /**
   * The draft of the teacher was read and is current. Until then the draft may hold comments the
   * bar does not know about yet, and publishing would send them out under an "empty review" notice.
   */
  readonly reviewReady = input(false);
  /** Failure of the last review request, if any; the page clears it when a request starts. */
  readonly reviewError = input<ReviewError | null>(null);
  /** Publication of the draft with its optional summary. */
  readonly reviewPublish = output<PublishRequest>();
  readonly publishOpen = signal(false);
  readonly publishSummary = signal('');
  /** The publication is in flight, so the outcome closes its modal. */
  private publishing = false;

  /**
   * Comments are optional: a review can be published with only a summary or with nothing. It
   * still waits for the draft to be read, so the modal states what is really published.
   */
  readonly canPublish = computed(() => this.reviewReady() && !this.reviewBusy());
  readonly publishNotice = computed<string | null>(() => {
    const error = this.reviewError();
    return error?.action === 'publish' ? this.errorKey(error) : null;
  });
  /** Callout of the bar: deletions and a publication whose modal is closed. */
  readonly barNotice = computed<string | null>(() => {
    const error = this.reviewError();
    if (!error) return null;
    const publishClosed = error.action === 'publish' && !this.publishOpen();
    return error.action === 'delete' || publishClosed ? this.errorKey(error) : null;
  });

  /** Settles the publication when its request ends: closes the modal, or keeps it on error. */
  private readonly settle = effect(() => {
    const busy = this.reviewBusy();
    const error = this.reviewError();
    untracked(() => {
      if (busy || !this.publishing) return;
      this.publishing = false;
      if (error === null) {
        this.publishOpen.set(false);
        this.publishSummary.set('');
      }
    });
  });

  openPublish(): void {
    if (!this.canPublish()) return;
    this.publishOpen.set(true);
  }

  /** Cancel of the modal: the summary typed so far is kept. */
  cancelPublish(): void {
    this.publishOpen.set(false);
  }

  confirmPublish(): void {
    if (!this.canPublish()) return;
    this.publishing = true;
    const summary = this.publishSummary().trim();
    this.reviewPublish.emit({ summary: summary === '' ? null : summary });
  }

  /** Label of the button: how many draft comments it publishes. */
  publishLabel(count: number): string {
    return this.i18n.t(
      count === 1
        ? 'practicalReview.code.review.publishCommentsOne'
        : 'practicalReview.code.review.publishCommentsMany',
      { count },
    );
  }

  /** Translation of a failed review request, by its kind and, for a conflict, its action. */
  private errorKey(error: ReviewError): string {
    if (error.kind === 'conflict') {
      return error.action === 'publish'
        ? 'practicalReview.code.review.errors.conflictPublish'
        : 'practicalReview.code.review.errors.conflictSave';
    }
    return `practicalReview.code.review.errors.${error.kind}`;
  }
}
