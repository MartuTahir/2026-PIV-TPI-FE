import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericCallout,
  GenericDataItem,
  GenericDataList,
  GenericDisclosure,
  GenericEmptyState,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  AttemptReviewPackage,
  AttemptReviewSession,
  PREVIEW_REVIEW_MODES,
} from '../../../practical-challenges/data-access/attempt-review-package.models';
import { AttemptReviewPackageService } from '../../../practical-challenges/data-access/attempt-review-package.service';
import { AssessmentDeepLinkService } from '../../../practical-challenges/data-access/assessment-deep-link.service';
import {
  describeWriteHttpError,
  describeWriteHttpResponseError,
} from '../../../practical-challenges/data-access/write-http-error';
import {
  AttemptReviewDesktopActionComponent,
  ReviewSessionState,
} from '../../../ui/attempt-review-desktop-action/attempt-review-desktop-action.component';

/**
 * Grace period of the desktop deep link. A browser cannot ask whether the protocol handler is
 * installed, so after this wait a tab that still has the focus is taken as "the app did not open"
 * and the action offers the launch command. It matches the installer delay of the launch flow.
 */
export const DESKTOP_LAUNCH_GRACE_MS = 2500;

/**
 * Review package of a practical attempt, shown in the delivery tab of the teacher review.
 *
 * The package is the frozen submission the backend archived: its commit and the summary of the
 * tests it ran. The files, diff and correction already live in the page, so this section does not
 * repeat them; it adds the one thing the page cannot read on its own, the desktop run of the frozen
 * submission.
 *
 * The read is quiet and the section tells its own failure with a retry, so the global toast stays
 * out of the way. Every state is local: the section owns the package resource and the one-time
 * session, and the desktop action is presentational.
 */
@Component({
  selector: 'app-attempt-review-package',
  imports: [
    AttemptReviewDesktopActionComponent,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericDisclosure,
    GenericEmptyState,
    GenericSkeleton,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './attempt-review-package.component.html',
  styleUrl: './attempt-review-package.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptReviewPackageComponent {
  private readonly packages = inject(AttemptReviewPackageService);
  private readonly deepLink = inject(AssessmentDeepLinkService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(I18nPort);

  /** Attempt whose frozen package is shown. */
  readonly attemptId = input.required<string>();

  /** Whether the teacher opened the package details. Closed on arrival so the code stays visible. */
  protected readonly open = signal(false);
  /**
   * Whether the package was asked for. The read starts when the disclosure opens: a teacher who
   * only looks at the code never pays for a request the backend may not serve yet.
   */
  private readonly requested = signal(false);

  /** Package of the attempt. The read is quiet: the section tells its failure in place. */
  protected readonly reviewResource = this.packages.getReviewPackageResource(() =>
    this.requested() ? this.attemptId() : undefined,
  );

  /** Parsed package, or null while it is loading, failed or absent. */
  protected readonly reviewPackage = computed<AttemptReviewPackage | null>(() => {
    if (this.reviewResource.status() === 'error') return null;
    return this.reviewResource.value() ?? null;
  });

  /** First read in flight, including the idle tick before the request starts. */
  protected readonly loading = computed(() => {
    const status = this.reviewResource.status();
    return (status === 'idle' || status === 'loading') && !this.reviewPackage();
  });

  /** The read failed: the section offers a retry instead of an empty package. */
  protected readonly failed = computed(() => this.reviewResource.status() === 'error');

  /** Short hash of the frozen submission, as the page shows it in the delivery block. */
  protected readonly shortSha = computed(
    () => this.reviewPackage()?.submittedSha?.slice(0, 7) ?? null,
  );

  /** Whether the review mode can run the frozen submission in the desktop app. */
  protected readonly showsDesktop = computed(() => {
    const mode = this.reviewPackage()?.reviewMode;
    return mode != null && PREVIEW_REVIEW_MODES.includes(mode);
  });

  /** One line for the closed disclosure: the commit and how the tests went. */
  protected readonly summary = computed(() => {
    this.i18n.lang();
    const parts: string[] = [];
    const sha = this.shortSha();
    if (sha) {
      parts.push(this.i18n.t('practicalReview.package.commitSummary', { sha }));
    }
    const tests = this.reviewPackage()?.tests;
    if (tests?.total != null) {
      parts.push(
        this.i18n.t('practicalReview.package.testsSummary', {
          passed: tests.passed ?? 0,
          total: tests.total,
        }),
      );
    }
    if (this.showsDesktop()) {
      parts.push(this.i18n.t('practicalReview.package.desktopSummary'));
    }
    return parts.length
      ? parts.join(' · ')
      : this.i18n.t('practicalReview.package.summaryFallback');
  });

  /** Commit and test summary of the frozen package, as label/value pairs. */
  protected readonly items = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const tests = this.reviewPackage()?.tests;
    const passed = tests?.passed;
    const total = tests?.total;
    return [
      {
        label: this.i18n.t('practicalReview.package.commit'),
        value: this.shortSha() ?? '',
      },
      {
        label: this.i18n.t('practicalReview.package.tests'),
        value: passed != null && total != null ? `${passed} / ${total}` : '',
      },
      {
        label: this.i18n.t('practicalReview.package.failed'),
        value: tests?.failed ?? '',
      },
      {
        label: this.i18n.t('practicalReview.package.skipped'),
        value: tests?.skipped ?? '',
      },
    ];
  });

  /** One-time code requested for the desktop app, or null before the teacher asks. */
  protected readonly session = signal<AttemptReviewSession | null>(null);
  /** Moment of the desktop action. `expired` comes from the countdown of the current code. */
  protected readonly sessionState = signal<ReviewSessionState>('idle');
  /** Localized failure of the session request, or null. The action tells it in its own callout. */
  protected readonly sessionError = signal<string | null>(null);
  /**
   * Set when the deep link did not take the browser focus after a short grace period. A browser
   * cannot ask whether a protocol handler is installed, so this is the best-effort signal that
   * shows the launch command instead of leaving the teacher with a link that did nothing.
   */
  protected readonly launchHelpVisible = signal(false);
  /** Timer of the deep-link grace period, cleared on every state change and on destroy. */
  private launchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearLaunchTimer());
    // A page reused for another attempt must not keep the code or the state of the previous one.
    effect(() => {
      this.attemptId();
      untracked(() => this.resetSession());
    });
  }

  /** Opens or closes the details; the first open asks for the package. */
  onOpenChange(open: boolean): void {
    this.open.set(open);
    if (open) this.requested.set(true);
  }

  /**
   * Asks for a one-time code that opens the frozen submission in the desktop assessment app and
   * hands its deep link to the operating system. The action keeps the code and the explicit link on
   * screen, because a browser cannot know whether the app opened.
   */
  prepareSession(): void {
    const attemptId = this.attemptId();
    if (!attemptId || this.sessionState() === 'preparing') return;

    this.sessionState.set('preparing');
    this.sessionError.set(null);
    this.clearLaunchHelp();
    this.packages
      .createReviewSession(attemptId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: session => {
          // The page may have moved to another attempt while the code was being issued.
          if (this.attemptId() !== attemptId) return;
          this.session.set(session);
          this.sessionState.set('ready');
          this.deepLink.open(session.launchUri);
          this.armLaunchHelp();
        },
        error: (error: unknown) => {
          if (this.attemptId() !== attemptId) return;
          this.clearLaunchHelp();
          const action = this.i18n.t('practicalReview.package.desktop.actionInSentence');
          this.session.set(null);
          this.sessionError.set(
            describeWriteHttpError(this.i18n, error, action) ??
              describeWriteHttpResponseError(this.i18n, error, action) ??
              this.i18n.t('practicalReview.package.errors.generic'),
          );
          this.sessionState.set('error');
        },
      });
  }

  /** The countdown of the current desktop code reached zero: the action offers a new one. */
  onSessionExpired(): void {
    this.clearLaunchHelp();
    this.sessionState.set('expired');
  }

  /** Forgets the code and the package state, so a new attempt starts from a closed section. */
  private resetSession(): void {
    this.clearLaunchHelp();
    this.session.set(null);
    this.sessionError.set(null);
    this.sessionState.set('idle');
    this.open.set(false);
    this.requested.set(false);
  }

  /**
   * The deep link has no callback: after a short grace period, if the tab still has the focus, the
   * app probably did not open, so the action shows the install command advertised by the backend.
   */
  private armLaunchHelp(): void {
    this.clearLaunchTimer();
    this.launchTimer = setTimeout(() => {
      this.launchTimer = undefined;
      if (this.document.visibilityState === 'visible' && this.document.hasFocus()) {
        this.launchHelpVisible.set(true);
      }
    }, DESKTOP_LAUNCH_GRACE_MS);
  }

  private clearLaunchHelp(): void {
    this.clearLaunchTimer();
    this.launchHelpVisible.set(false);
  }

  private clearLaunchTimer(): void {
    if (this.launchTimer === undefined) return;
    clearTimeout(this.launchTimer);
    this.launchTimer = undefined;
  }
}
