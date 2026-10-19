import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  ArcadeTone,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericModal,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError, hasAgreedMessage } from '../../../../core/models/problem-details.model';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  canResendInvitation,
  InvitationRosterEntry,
  InvitationStatus,
  INVITATION_KIND_LABEL_KEYS,
  INVITATION_STATUS_FILTER_VALUES,
  INVITATION_STATUS_LABEL_KEYS,
  INVITATION_STATUS_TONES,
  invitationEntryName,
  invitationSentLabel,
  statusCount,
} from '../../data-access/cohort-invitations.models';
import { CoursesService } from '../../data-access/courses.service';

/** Pause after the last keystroke before the roster is queried. */
const SEARCH_DEBOUNCE_MS = 300;

/** Statuses shown in the summary strip, in workflow order. */
const SUMMARY_STATUSES: InvitationStatus[] = [
  'NOT_INVITED',
  'PENDING_SEND',
  'QUEUED',
  'SENT',
  'REGISTERED',
  'ENROLLED',
  'FAILED',
  'BOUNCED',
  'LOCKED',
  'SKIPPED',
];

/** Presentational row of the panel table. */
interface InvitationRow {
  entry: InvitationRosterEntry;
  studentNumber: string;
  name: string;
  email: string;
  sentLabel: string;
  statusLabel: string;
  statusTone: ArcadeTone;
  kindLabel: string;
  reason: string;
  attempts: string;
  canResend: boolean;
}

/**
 * Professor panel of the cohort invitations: summary counters, status filter,
 * "sent X ago" with the unconfirmed queue rule, per-row resend, bulk send for
 * the not-invited yet and the CSV export of the mails that did not arrive.
 *
 * Courses is the source of truth of every status; the panel only mirrors it.
 */
@Component({
  selector: 'app-cohort-invitations-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericModal,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    TPipe,
    OverlayFocusDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cohort-invitations-page.component.html',
  styleUrl: './cohort-invitations-page.component.css',
})
export class CohortInvitationsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly persistBlob = inject(BLOB_SAVER);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  /** Cohort identifier taken from the `:cohortId` route parameter. */
  readonly cohortId = input<string>();

  readonly canWrite = this.facade.canWrite;

  readonly search = signal('');
  /** `search` once typing paused; only this one reaches the roster request. */
  private readonly appliedSearch = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  readonly page = signal(0);
  readonly pageSize = signal(20);
  readonly statusFilter = signal<InvitationStatus | 'ALL'>('ALL');

  readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('cohort.invitations.status.all') },
      ...INVITATION_STATUS_FILTER_VALUES.map(status => ({
        value: status,
        label: this.i18n.t(INVITATION_STATUS_LABEL_KEYS[status]),
      })),
    ];
  });

  private readonly effectiveCohortId = computed(
    () => this.cohortId() ?? this.facade.cohort()?.id ?? '',
  );

  private readonly rosterResource = this.service.getCohortInvitationRosterResource(
    () => this.effectiveCohortId(),
    () => this.appliedSearch(),
    () => this.page(),
    () => this.pageSize(),
    () => this.statusFilter(),
  );

  private readonly summaryResource = this.service.getInvitationSummaryResource(() =>
    this.effectiveCohortId(),
  );

  readonly entries = computed<InvitationRosterEntry[]>(
    () => this.rosterResource.value()?.content ?? [],
  );
  readonly totalElements = computed(() => this.rosterResource.value()?.totalElements ?? 0);
  readonly totalPages = computed(() => this.rosterResource.value()?.totalPages ?? 0);
  readonly isLoading = computed(
    () => this.rosterResource.isLoading() || this.summaryResource.isLoading(),
  );
  readonly error = computed(() => this.rosterResource.error() ?? this.summaryResource.error());
  readonly hasActiveSearch = computed(
    () => this.search().trim().length > 0 || this.statusFilter() !== 'ALL',
  );
  readonly isEmpty = computed(
    () => !this.isLoading() && !this.error() && this.entries().length === 0,
  );

  readonly summary = computed(() => this.summaryResource.value());

  readonly errorMessage = computed(() => {
    this.i18n.lang();
    return backendErrorMessage(this.error(), this.i18n.t('cohort.invitations.errors.loadFailed'));
  });

  readonly summaryItems = computed(() => {
    this.i18n.lang();
    const current = this.summary();
    return SUMMARY_STATUSES.map(status => ({
      status,
      label: this.i18n.t(INVITATION_STATUS_LABEL_KEYS[status]),
      tone: INVITATION_STATUS_TONES[status],
      count: statusCount(current, status),
    })).filter(item => item.count > 0);
  });

  /** Wall clock for the "sent X ago" labels, refreshed so they never freeze. */
  private readonly now = signal(Date.now());

  readonly rows = computed<InvitationRow[]>(() => {
    const now = this.now();
    const lang = this.i18n.lang();
    const locale = lang === 'es' ? 'es-AR' : 'en';
    return this.entries().map(entry => ({
      entry,
      studentNumber: entry.studentNumber ?? '—',
      name: invitationEntryName(entry),
      email: entry.institutionalEmail,
      sentLabel: invitationSentLabel(
        entry,
        now,
        locale,
        this.i18n.t('cohort.invitations.sent.unconfirmed'),
      ),
      statusLabel: entry.invitationStatus
        ? this.i18n.t(INVITATION_STATUS_LABEL_KEYS[entry.invitationStatus])
        : this.i18n.t(INVITATION_STATUS_LABEL_KEYS.NOT_INVITED),
      statusTone: entry.invitationStatus
        ? INVITATION_STATUS_TONES[entry.invitationStatus]
        : INVITATION_STATUS_TONES.NOT_INVITED,
      kindLabel: entry.invitationKind
        ? this.i18n.t(INVITATION_KIND_LABEL_KEYS[entry.invitationKind])
        : '—',
      reason: entry.bounceReason ?? entry.skipReason ?? '—',
      attempts:
        entry.sendAttempts === null || entry.sendAttempts === undefined
          ? '—'
          : String(entry.sendAttempts),
      canResend: canResendInvitation(entry),
    }));
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`cohort.invitations.columns.${key}`);
    return [
      { key: 'studentNumber', header: header('studentNumber') },
      { key: 'name', header: header('name') },
      { key: 'email', header: header('email') },
      { key: 'sent', header: header('sent') },
      { key: 'status', header: header('status') },
      { key: 'kind', header: header('kind') },
      { key: 'reason', header: header('reason') },
      { key: 'attempts', header: header('attempts'), align: 'right' },
      { key: 'actions', header: header('actions'), align: 'right' },
    ];
  });

  /** Flat rows for the table; the full row is looked up by `id` for tones and resend. */
  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.rows().map(row => ({
      id: row.entry.id,
      studentNumber: row.studentNumber,
      name: row.name,
      email: row.email,
      sent: row.sentLabel,
      status: row.statusLabel,
      kind: row.kindLabel,
      reason: row.reason,
      attempts: row.attempts,
      actions: '',
    })),
  );

  readonly isLoadingActions = signal(false);
  readonly isExporting = signal(false);
  readonly confirmSendOpen = signal(false);
  readonly actionMessage = signal<{
    tone: 'green' | 'red';
    title: string;
    text: string;
  } | null>(null);

  constructor() {
    const clock = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      clearTimeout(this.searchTimer);
    });
    // A different cohort means a different roster: restart at page zero.
    effect(() => {
      this.effectiveCohortId();
      this.page.set(0);
    });
  }

  onSearchChange(term: string): void {
    this.search.set(term);
    this.page.set(0);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.appliedSearch.set(term), SEARCH_DEBOUNCE_MS);
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value as InvitationStatus | 'ALL');
    this.page.set(0);
  }

  /** Tone of the status badge of the row with this entry id. */
  toneOf(entryId: unknown): ArcadeTone {
    return this.rowById(entryId)?.statusTone ?? INVITATION_STATUS_TONES.NOT_INVITED;
  }

  canResendRow(entryId: unknown): boolean {
    return this.rowById(entryId)?.canResend ?? false;
  }

  resendById(entryId: unknown): void {
    const row = this.rowById(entryId);
    if (row) this.resend(row);
  }

  private rowById(entryId: unknown): InvitationRow | undefined {
    return this.rows().find(row => row.entry.id === entryId);
  }

  reload(): void {
    this.rosterResource.reload();
    this.summaryResource.reload();
  }

  openSendConfirmation(): void {
    if (!this.canWrite() || this.isLoadingActions()) return;
    this.actionMessage.set(null);
    this.confirmSendOpen.set(true);
  }

  closeSendConfirmation(): void {
    this.confirmSendOpen.set(false);
  }

  /** Invites every roster entry nobody invited yet (backfill). */
  sendPending(): void {
    const cohortId = this.effectiveCohortId();
    if (!cohortId || !this.canWrite() || this.isLoadingActions()) return;

    this.confirmSendOpen.set(false);
    this.actionMessage.set(null);
    this.isLoadingActions.set(true);
    this.service
      .sendPendingInvitations(cohortId)
      .pipe(finalize(() => this.isLoadingActions.set(false)))
      .subscribe({
        next: response => {
          this.actionMessage.set({
            tone: 'green',
            title: this.i18n.t('cohort.invitations.actions.sendSuccessTitle'),
            text: this.i18n.t('cohort.invitations.actions.sendSuccess', {
              count: response.invited,
            }),
          });
          this.reload();
        },
        error: (error: unknown) => {
          this.actionMessage.set({
            tone: 'red',
            title: this.i18n.t('cohort.invitations.actions.sendFailedTitle'),
            text: backendErrorMessage(error, this.i18n.t('cohort.invitations.actions.sendFailed')),
          });
        },
      });
  }

  /** Replaces the link of one entry. */
  resend(row: InvitationRow): void {
    const cohortId = this.effectiveCohortId();
    if (!cohortId || !this.canWrite() || !row.canResend || this.isLoadingActions()) return;

    this.actionMessage.set(null);
    this.isLoadingActions.set(true);
    this.service
      .resendInvitations(cohortId, [row.entry.id])
      .pipe(finalize(() => this.isLoadingActions.set(false)))
      .subscribe({
        next: response => {
          if (response.resent > 0) {
            this.actionMessage.set({
              tone: 'green',
              title: this.i18n.t('cohort.invitations.actions.resendSuccessTitle'),
              text: this.i18n.t('cohort.invitations.actions.resendSuccess', { email: row.email }),
            });
          } else {
            const reason =
              response.rejected[0]?.reason ??
              this.i18n.t('cohort.invitations.actions.cannotResend');
            this.actionMessage.set({
              tone: 'red',
              title: this.i18n.t('cohort.invitations.actions.resendRejectedTitle'),
              text: reason,
            });
          }
          this.reload();
        },
        error: (error: unknown) => {
          this.actionMessage.set({
            tone: 'red',
            title: this.i18n.t('cohort.invitations.actions.resendFailedTitle'),
            text: backendErrorMessage(
              error,
              this.i18n.t('cohort.invitations.actions.resendFailed'),
            ),
          });
        },
      });
  }

  /** Downloads the CSV of the mails that did not arrive ("no entregadas"). */
  exportReport(): void {
    const cohortId = this.effectiveCohortId();
    if (!cohortId || this.isExporting()) return;

    this.actionMessage.set(null);
    this.isExporting.set(true);
    this.service
      .exportInvitationReportCsv(cohortId)
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: blob =>
          this.persistBlob(blob, this.i18n.t('cohort.invitations.exportFileName', { cohortId })),
        error: (error: unknown) => {
          this.actionMessage.set({
            tone: 'red',
            title: this.i18n.t('cohort.invitations.actions.exportFailedTitle'),
            text: backendErrorMessage(
              error,
              this.i18n.t('cohort.invitations.actions.exportFailed'),
            ),
          });
        },
      });
  }

  goToRoster(): void {
    const cohortId = this.effectiveCohortId();
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'roster']);
    }
  }
}

/**
 * Message of a failed action: the shared copy for its error type, already translated by the
 * interceptor, else the fallback.
 */
function backendErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && hasAgreedMessage(error.slug) ? error.message : fallback;
}
