import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDrawer,
  GenericEmptyState,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTabs,
  GenericTabItem,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { EnrichedCourseAttempt } from '../../data-access/student-attempts.models';
import { challengeErrorStatus } from '../../data-access/challenge-error-message';
import {
  AttemptReviewPackage,
  AttemptReviewSession,
  MAX_REVIEW_FILES,
  PREVIEW_REVIEW_MODES,
} from '../../practical-challenges/data-access/attempt-review-package.models';
import {
  AttemptReviewDesktopActionComponent,
  ReviewSessionState,
} from '../attempt-review-desktop-action/attempt-review-desktop-action.component';

/** Characters of the submission commit the drawer shows, as a short git hash. */
const SHA_SHORT_LENGTH = 7;

/** Changed files listed per page of the files table. */
const FILES_PAGE_SIZE = 10;

/**
 * Drawer that shows the teacher review package of one attempt: who submitted, the frozen commit,
 * the changed files, the test summary, the correction and the SQL answer.
 *
 * Every section but the metadata is optional: the tabs only exist for the sections the backend
 * sent, so a peer that does not report them shows no empty tab. The desktop action opens the frozen
 * submission in the desktop app and only appears for the preview review modes.
 *
 * It is presentational: the page owns the resource and the session request, so the drawer receives
 * the package, the loading flag, the failure and the session state, and asks for a retry or a code
 * through its outputs. `OverlayFocusDirective` brings focus in, traps it, closes with Esc and
 * returns it to the row action.
 */
@Component({
  selector: 'app-attempt-review-drawer',
  imports: [
    AttemptReviewDesktopActionComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericDataList,
    GenericDataValue,
    GenericDrawer,
    GenericEmptyState,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTabs,
    GenericTitle,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './attempt-review-drawer.component.html',
  styleUrl: './attempt-review-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptReviewDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  /** Open state of the drawer, two-way with the page. */
  readonly open = model(false);
  /** Attempt the drawer belongs to, used as identity while the package loads or fails. */
  readonly attempt = input<EnrichedCourseAttempt | null>(null);
  /** Challenge title of the page, used when the package does not repeat it. */
  readonly challengeTitle = input<string>('');
  /** Review package read from the backend, or null while it has not arrived. */
  readonly reviewPackage = input<AttemptReviewPackage | null>(null);
  /** The package request is in flight. */
  readonly loading = input(false);
  /** Failure of the package request, or null. Never shown raw: it is mapped to safe copy. */
  readonly error = input<unknown>(null);
  /** Desktop session of the reviewed attempt, or null before the teacher asks for one. */
  readonly reviewSession = input<AttemptReviewSession | null>(null);
  /** Moment of the desktop session request. */
  readonly reviewSessionState = input<ReviewSessionState>('idle');
  /** Localized failure of the desktop session request, or null. */
  readonly reviewSessionError = input<string | null>(null);
  /** Whether the page's deep-link heuristic says the desktop app probably did not open. */
  readonly desktopLaunchHelp = input(false);

  /** The person asked to read the package again. */
  readonly retry = output<void>();
  /** The person asked for a code that opens the submission in the desktop app. */
  readonly prepareSession = output<void>();
  /** The countdown of the current desktop code reached zero. */
  readonly sessionExpired = output<void>();

  /** Drawer subtitle with the attempt number and the student name. */
  readonly subtitle = computed(() => {
    this.i18n.lang();
    const pkg = this.reviewPackage();
    const attempt = this.attempt();
    const number = pkg?.attemptNumber ?? attempt?.attemptNumber ?? null;
    const student =
      pkg?.studentName ?? attempt?.studentName ?? this.i18n.t('studentAttempts.unknownStudent');
    if (number === null) return student;
    return this.i18n.t('studentAttempts.review.subtitle', { number, student });
  });

  /** Safe copy of the request failure: no backend detail and no raw status code reaches the person. */
  readonly errorMessage = computed(() => {
    this.i18n.lang();
    const error = this.error();
    if (!error) return null;
    const status = challengeErrorStatus(error);
    if (status === 401) return this.i18n.t('studentAttempts.review.errors.sessionExpired');
    if (status === 403) return this.i18n.t('studentAttempts.review.errors.forbidden');
    if (status === 404) return this.i18n.t('studentAttempts.review.errors.notFound');
    if (status >= 500) return this.i18n.t('studentAttempts.review.errors.unavailable');
    if (status === 0) return this.i18n.t('studentAttempts.review.errors.network');
    return this.i18n.t('studentAttempts.review.errors.generic');
  });

  /** No package, no failure and nothing in flight: the attempt has no submission to review. */
  readonly isEmpty = computed(() => !this.loading() && !this.error() && !this.reviewPackage());

  /** Only the preview modes run the frozen submission in the desktop app. */
  readonly canPreview = computed(() => {
    const mode = this.reviewPackage()?.reviewMode ?? null;
    return mode !== null && PREVIEW_REVIEW_MODES.includes(mode);
  });

  /** ISO instant of the submission, or null when the backend did not report a valid one. */
  readonly submittedAtIso = computed(() => {
    const value = this.reviewPackage()?.submittedAt;
    if (!value) return null;
    return Number.isNaN(new Date(value).getTime()) ? null : value;
  });

  readonly items = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const pkg = this.reviewPackage();
    if (!pkg) return [];
    const attempt = this.attempt();
    return [
      {
        label: this.i18n.t('studentAttempts.review.student'),
        value: pkg.studentName ?? attempt?.studentName ?? null,
      },
      {
        label: this.i18n.t('studentAttempts.review.attemptNumber'),
        value: pkg.attemptNumber ?? attempt?.attemptNumber ?? null,
      },
      {
        label: this.i18n.t('studentAttempts.review.challenge'),
        value: pkg.challengeTitle ?? this.challengeTitle() ?? null,
      },
      {
        label: this.i18n.t('studentAttempts.review.submittedAt'),
        value: this.formattedSubmittedAt(),
        key: 'submittedAt',
      },
      {
        label: this.i18n.t('studentAttempts.review.submittedSha'),
        value: this.shortSha(pkg.submittedSha),
        key: 'sha',
      },
      {
        label: this.i18n.t('studentAttempts.review.correction'),
        value: pkg.correctionAvailable
          ? this.i18n.t('studentAttempts.review.available')
          : this.i18n.t('studentAttempts.review.notAvailable'),
      },
    ];
  });

  /** Tabs of the sections the package carries, in a fixed order. */
  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    const pkg = this.reviewPackage();
    if (!pkg) return [];
    const tabs: GenericTabItem[] = [];
    if (pkg.files)
      tabs.push({ id: 'files', label: this.i18n.t('studentAttempts.review.tabs.files') });
    if (pkg.tests) {
      tabs.push({ id: 'tests', label: this.i18n.t('studentAttempts.review.tabs.tests') });
    }
    if (pkg.correction) {
      tabs.push({ id: 'correction', label: this.i18n.t('studentAttempts.review.tabs.correction') });
    }
    if (pkg.sql) tabs.push({ id: 'sql', label: this.i18n.t('studentAttempts.review.tabs.sql') });
    return tabs;
  });

  /** Active tab, kept while it still exists when the package or the language changes. */
  protected readonly activeTab = linkedSignal<string[], string>({
    source: () => this.tabs().map(tab => tab.id),
    computation: (ids, previous) =>
      previous && ids.includes(previous.value) ? previous.value : (ids[0] ?? ''),
  });

  protected readonly filesColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'path', header: this.i18n.t('studentAttempts.review.files.path') },
      { key: 'status', header: this.i18n.t('studentAttempts.review.files.status') },
      {
        key: 'additions',
        header: this.i18n.t('studentAttempts.review.files.additions'),
        align: 'right',
      },
      {
        key: 'deletions',
        header: this.i18n.t('studentAttempts.review.files.deletions'),
        align: 'right',
      },
    ];
  });

  protected readonly filesRows = computed<GenericTableRow[]>(() =>
    (this.reviewPackage()?.files ?? []).map((file, index) => ({
      id: String(index),
      path: file.path,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
    })),
  );

  protected readonly filesPageSize = FILES_PAGE_SIZE;

  /** Files the backend may send before the drawer reports the list as truncated. */
  protected readonly maxFiles = MAX_REVIEW_FILES;

  protected readonly testItems = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const tests = this.reviewPackage()?.tests;
    if (!tests) return [];
    return [
      { label: this.i18n.t('studentAttempts.review.tests.total'), value: tests.total },
      { label: this.i18n.t('studentAttempts.review.tests.passed'), value: tests.passed },
      { label: this.i18n.t('studentAttempts.review.tests.failed'), value: tests.failed },
      { label: this.i18n.t('studentAttempts.review.tests.skipped'), value: tests.skipped },
    ];
  });

  protected readonly correctionItems = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const correction = this.reviewPackage()?.correction;
    if (!correction) return [];
    return [
      {
        label: this.i18n.t('studentAttempts.review.correctionSection.status'),
        value: correction.status
          ? this.i18n.t(`studentAttempts.review.correctionSection.statuses.${correction.status}`)
          : null,
      },
      {
        label: this.i18n.t('studentAttempts.review.correctionSection.verdict'),
        value: correction.verdict
          ? this.i18n.t(`studentAttempts.review.correctionSection.verdicts.${correction.verdict}`)
          : null,
      },
      {
        label: this.i18n.t('studentAttempts.review.correctionSection.quality'),
        value: this.qualityLabel(),
      },
    ];
  });

  protected readonly correctionFeedback = computed<readonly string[]>(
    () => this.reviewPackage()?.correction?.feedback ?? [],
  );

  protected readonly sqlTables = computed(() => this.reviewPackage()?.sql?.visibleTables ?? []);

  /**
   * Polite status of the body. The danger callout is its own live region, so the error copy is not
   * announced twice.
   */
  readonly statusAnnouncement = computed(() => {
    this.i18n.lang();
    if (this.loading()) return this.i18n.t('studentAttempts.review.loading');
    if (this.error()) return '';
    if (this.reviewPackage()) return this.i18n.t('studentAttempts.review.loaded');
    return this.i18n.t('studentAttempts.review.emptyTitle');
  });

  /** Label of a changed file status, translated. */
  protected fileStatusLabel(status: GenericTableRow[string]): string {
    this.i18n.lang();
    return this.i18n.t(`studentAttempts.review.files.statuses.${String(status)}`);
  }

  /** Tone of a changed file status badge, paired with the translated label. */
  protected fileStatusTone(
    status: GenericTableRow[string],
  ): 'success' | 'danger' | 'gold' | 'primary' | 'neutral' {
    switch (status) {
      case 'ADDED':
        return 'success';
      case 'REMOVED':
        return 'danger';
      case 'MODIFIED':
        return 'gold';
      case 'RENAMED':
        return 'primary';
      default:
        return 'neutral';
    }
  }

  /** Line count of a changed file, prefixed with its sign, or a dash when not reported. */
  protected lineCount(value: GenericTableRow[string], sign: '+' | '-'): string {
    if (typeof value !== 'number') return '—';
    return `${sign}${this.regionalFormat.number(value)}`;
  }

  private formattedSubmittedAt(): string | null {
    const iso = this.submittedAtIso();
    return iso ? this.regionalFormat.dateTime(iso) : null;
  }

  private shortSha(sha: string | null): string | null {
    if (!sha) return null;
    return sha.length > SHA_SHORT_LENGTH ? sha.slice(0, SHA_SHORT_LENGTH) : sha;
  }

  private qualityLabel(): string | null {
    const quality = this.reviewPackage()?.correction?.quality;
    if (quality === null || quality === undefined) return null;
    return this.i18n.t('studentAttempts.review.correctionSection.qualityValue', {
      value: this.regionalFormat.number(quality),
    });
  }
}
