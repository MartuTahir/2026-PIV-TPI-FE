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

import { RegionalFormatService } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { toNumber } from '../../data-access/attempt-feedback.rules';
import { PublishRequest, Regrade, ReviewError } from '../../data-access/code-review.models';

/**
 * Review bar of the delivery: how many comments wait in the draft of the teacher, the
 * re-correction with the suggestions and its result, and the publication of the draft with its
 * optional summary. It only handles the comments of the code; the grade lives in the result card.
 */
@Component({
  selector: 'app-review-bar',
  imports: [GenericButton, GenericCallout, GenericModal, GenericTextarea, TPipe],
  templateUrl: './review-bar.component.html',
  styleUrl: './review-bar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewBarComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);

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
  /** Latest re-correction of the newest published round with suggestions, if any (teacher only). */
  readonly regrade = input<Regrade | null>(null);
  /** A published round has a suggestion to apply, so there is something to re-grade. */
  readonly regradeAvailable = input(false);
  /** The feature is off (the back answers 404): neither the action nor its hint is shown. */
  readonly regradeHidden = input(false);
  /** There is no suggestion to apply yet, which is what the hint asks the teacher for. */
  readonly regradeNeedsSuggestion = input(true);
  /** The re-corrections are being read; a second request waits for that read. */
  readonly regradeBusy = input(false);

  /** Publication of the draft with its optional summary. */
  readonly reviewPublish = output<PublishRequest>();
  /** The teacher asks to re-grade the delivery with the suggestions of the newest round that has some. */
  readonly regradeRequest = output<void>();

  readonly publishOpen = signal(false);
  readonly publishSummary = signal('');
  /** The publication is in flight, so the outcome closes its modal. */
  private publishing = false;

  /**
   * Comments are optional: a review can be published with only a summary or with nothing. It
   * still waits for the draft to be read, so the modal states what is really published.
   */
  readonly canPublish = computed(() => this.reviewReady() && !this.reviewBusy());
  readonly regradePending = computed(() => this.regrade()?.status === 'PENDING');
  readonly canRegrade = computed(
    () =>
      this.regradeAvailable() &&
      !this.reviewBusy() &&
      !this.regradeBusy() &&
      !this.regradePending(),
  );
  /** What the last re-correction says, in one line for the review bar. */
  readonly regradeResult = computed<string | null>(() => {
    const regrade = this.regrade();
    if (!regrade) return null;
    switch (regrade.status) {
      case 'PENDING':
        return this.i18n.t('practicalReview.code.review.regrade.pending');
      case 'COMPLETED':
        return this.regradeCompleted(regrade);
      case 'NO_COMPILE':
        return this.i18n.t('practicalReview.code.review.regrade.noCompile');
      default:
        return this.i18n.t('practicalReview.code.review.regrade.error');
    }
  });
  readonly publishNotice = computed<string | null>(() => {
    const error = this.reviewError();
    return error?.action === 'publish' ? this.errorKey(error) : null;
  });
  /** Callout of the bar: deletions, regrade failures, and a publication whose modal is closed. */
  readonly barNotice = computed<string | null>(() => {
    const error = this.reviewError();
    if (!error) return null;
    const publishClosed = error.action === 'publish' && !this.publishOpen();
    return error.action === 'delete' || error.action === 'regrade' || publishClosed
      ? this.errorKey(error)
      : null;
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

  pendingLabel(count: number): string {
    return this.i18n.t(
      count === 1
        ? 'practicalReview.code.review.pendingOne'
        : 'practicalReview.code.review.pendingMany',
      { count },
    );
  }

  /** "Grade with the suggestions: 72.5 / 100 · Not passed"; the verdict only when it is known. */
  private regradeCompleted(regrade: Regrade): string {
    const quality = toNumber(regrade.quality);
    const verdict =
      regrade.verdict === 'PASSED'
        ? 'passed'
        : regrade.verdict === 'NOT_PASSED' || regrade.verdict === 'FAILED'
          ? 'notPassed'
          : null;
    const base = this.i18n.t('practicalReview.code.review.regrade.completed', {
      quality: quality === null ? '—' : this.regional.number(quality, '1.0-2'),
    });
    return verdict === null
      ? base
      : `${base} · ${this.i18n.t(`practicalReview.code.review.regrade.verdict.${verdict}`)}`;
  }

  /** Translation of a failed review request, by its kind and, for a conflict, its action. */
  private errorKey(error: ReviewError): string {
    if (
      error.action === 'regrade' &&
      ['conflict', 'notFound', 'validation', 'serviceDown'].includes(error.kind)
    ) {
      return `practicalReview.code.review.errors.regrade.${error.kind}`;
    }
    if (error.kind === 'conflict') {
      return error.action === 'publish'
        ? 'practicalReview.code.review.errors.conflictPublish'
        : 'practicalReview.code.review.errors.conflictSave';
    }
    return `practicalReview.code.review.errors.${error.kind}`;
  }
}
