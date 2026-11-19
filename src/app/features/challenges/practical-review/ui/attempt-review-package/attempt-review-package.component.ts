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
  GenericIcon,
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
 * installed, so after this wait a tab that still has the focus is taken as "the app did not open".
 * The launch commands are always on screen; the grace period only adds the notice for a backend
 * that advertises no command yet. It matches the installer delay of the launch flow.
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
    GenericIcon,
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
  /** The desktop entry was asked for: open the details and start the one-time session. */
  protected readonly wantsDesktop = signal(false);
  /**
   * Whether the package was asked for. The delivery tab shows the desktop entry before the details
   * are open, so the top action and a manual open both trigger the read.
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

  /**
   * Whether the delivery tab shows the top “Ver en la app de escritorio” entry. It is visible before the package
   * is read, and hidden once it is known that the attempt has no delivery or cannot run in Desktop.
   */
  protected readonly desktopEntryVisible = computed(() => {
    if (this.open() || this.failed()) return false;
    const reviewPackage = this.reviewPackage();
    return reviewPackage === null || (this.showsDesktop() && reviewPackage.submittedSha !== null);
  });

  /** The entry is waiting for the package or asking for the code. */
  protected readonly desktopOpening = computed(
    () => this.wantsDesktop() || this.sessionState() === 'preparing',
  );

  /** Whether the review mode can run the frozen submission in the desktop app. */
  protected readonly showsDesktop = computed(() => {
    const mode = this.reviewPackage()?.reviewMode;
    return mode != null && PREVIEW_REVIEW_MODES.includes(mode);
  });

  /** One line for the closed disclosure: how the tests went. */
  protected readonly summary = computed(() => {
    this.i18n.lang();
    const parts: string[] = [];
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

  /** Test summary of the frozen package, as label/value pairs. */
  protected readonly items = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const tests = this.reviewPackage()?.tests;
    const passed = tests?.passed;
    const total = tests?.total;
    return [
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
   * adds the missing-launcher notice when the backend advertises no command yet.
   */
  protected readonly launchHelpVisible = signal(false);
  /** Timer of the deep-link grace period, cleared on every state change and on destroy. */
  private launchTimer: ReturnType<typeof setTimeout> | undefined;
  /**
   * Sequence of the code requests. A response that arrives after the details were closed or the
   * page moved to another attempt carries an older number and is dropped.
   */
  private sessionRequestSeq = 0;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearLaunchTimer());
    // A page reused for another attempt must not keep the code or the state of the previous one.
    effect(() => {
      this.attemptId();
      untracked(() => this.resetSession());
    });
    // The top entry opens the details and starts the session as soon as the package is known.
    effect(() => {
      if (!this.wantsDesktop()) return;
      const reviewPackage = this.reviewPackage();
      if (reviewPackage === null) return;
      this.wantsDesktop.set(false);
      if (!this.showsDesktop() || reviewPackage.submittedSha === null) return;
      untracked(() => this.prepareSession());
    });
  }

  /** The delivery tab entry: open the details and ask for the one-time code. */
  openDesktop(): void {
    if (this.desktopOpening()) return;
    this.requested.set(true);
    this.open.set(true);
    // A code already on screen (or one that expired or failed) keeps its own state and actions.
    if (this.sessionState() === 'idle') this.wantsDesktop.set(true);
  }

  /** Opens or closes the details; the first open asks for the package. */
  onOpenChange(open: boolean): void {
    this.open.set(open);
    if (open) {
      this.requested.set(true);
      return;
    }
    this.cancelDesktopIntent();
  }

  /**
   * Asks for a one-time code that opens the frozen submission in the desktop assessment app and
   * hands its deep link to the operating system. The action keeps the code and the explicit link on
   * screen, because a browser cannot know whether the app opened.
   */
  prepareSession(): void {
    const attemptId = this.attemptId();
    if (!attemptId || this.sessionState() === 'preparing') return;

    const requestSeq = ++this.sessionRequestSeq;
    this.sessionState.set('preparing');
    this.sessionError.set(null);
    this.clearLaunchHelp();
    this.packages
      .createReviewSession(attemptId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: session => {
          if (requestSeq !== this.sessionRequestSeq) return;
          // The page may have moved to another attempt while the code was being issued.
          if (this.attemptId() !== attemptId) return;
          this.session.set(session);
          this.sessionState.set('ready');
          this.deepLink.open(session.launchUri);
          this.armLaunchHelp();
        },
        error: (error: unknown) => {
          if (requestSeq !== this.sessionRequestSeq) return;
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

  /**
   * Closing the details drops whatever the desktop entry was waiting for: a package that arrives
   * later must not start a session, and a code still on its way must not open the app.
   */
  private cancelDesktopIntent(): void {
    this.wantsDesktop.set(false);
    if (this.sessionState() !== 'preparing') return;
    this.sessionRequestSeq++;
    this.clearLaunchHelp();
    this.sessionState.set('idle');
  }

  /** Forgets the code and the package state, so a new attempt starts from a closed section. */
  private resetSession(): void {
    this.sessionRequestSeq++;
    this.clearLaunchHelp();
    this.session.set(null);
    this.sessionError.set(null);
    this.sessionState.set('idle');
    this.wantsDesktop.set(false);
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
