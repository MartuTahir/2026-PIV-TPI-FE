import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { ApiError, ERROR_MESSAGES } from '../../../../core/models/problem-details.model';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  canResendInvitation,
  InvitationRosterEntry,
  InvitationStatus,
  INVITATION_KIND_LABELS,
  INVITATION_STATUS_FILTER_OPTIONS,
  INVITATION_STATUS_LABELS,
  INVITATION_STATUS_TONES,
  invitationEntryName,
  invitationSentLabel,
  statusCount,
} from '../../data-access/cohort-invitations.models';
import { CoursesService } from '../../data-access/courses.service';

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
    GenericInput,
    GenericModal,
    GenericSelect,
    GenericSpinner,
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

  /** Cohort identifier taken from the `:cohortId` route parameter. */
  readonly cohortId = input<string>();

  readonly canWrite = this.facade.canWrite;

  readonly search = signal('');
  readonly page = signal(0);
  readonly pageSize = signal(20);
  readonly statusFilter = signal<InvitationStatus | 'ALL'>('ALL');

  readonly statusOptions = INVITATION_STATUS_FILTER_OPTIONS;

  private readonly effectiveCohortId = computed(
    () => this.cohortId() ?? this.facade.cohort()?.id ?? '',
  );

  private readonly rosterResource = this.service.getCohortInvitationRosterResource(
    () => this.effectiveCohortId(),
    () => this.search(),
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

  readonly errorMessage = computed(() =>
    backendErrorMessage(this.error(), 'No se pudieron obtener las invitaciones de la cohorte.'),
  );

  readonly summaryItems = computed(() => {
    const current = this.summary();
    return SUMMARY_STATUSES.map(status => ({
      status,
      label: INVITATION_STATUS_LABELS[status],
      tone: INVITATION_STATUS_TONES[status],
      count: statusCount(current, status),
    })).filter(item => item.count > 0);
  });

  readonly rows = computed<InvitationRow[]>(() =>
    this.entries().map(entry => ({
      entry,
      studentNumber: entry.studentNumber ?? '—',
      name: invitationEntryName(entry),
      email: entry.institutionalEmail,
      sentLabel: invitationSentLabel(entry),
      statusLabel: entry.invitationStatus
        ? INVITATION_STATUS_LABELS[entry.invitationStatus]
        : INVITATION_STATUS_LABELS.NOT_INVITED,
      statusTone: entry.invitationStatus
        ? INVITATION_STATUS_TONES[entry.invitationStatus]
        : INVITATION_STATUS_TONES.NOT_INVITED,
      kindLabel: entry.invitationKind ? INVITATION_KIND_LABELS[entry.invitationKind] : '—',
      reason: entry.bounceReason ?? entry.skipReason ?? '—',
      attempts:
        entry.sendAttempts === null || entry.sendAttempts === undefined
          ? '—'
          : String(entry.sendAttempts),
      canResend: canResendInvitation(entry),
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
    // A different cohort means a different roster: restart at page zero.
    effect(() => {
      this.effectiveCohortId();
      this.page.set(0);
    });
  }

  onSearchChange(term: string): void {
    this.search.set(term);
    this.page.set(0);
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value as InvitationStatus | 'ALL');
    this.page.set(0);
  }

  prevPage(): void {
    if (this.page() > 0) this.page.update(page => page - 1);
  }

  nextPage(): void {
    if (this.page() < this.totalPages() - 1) this.page.update(page => page + 1);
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
            title: 'Invitaciones enviadas',
            text: `Se pidieron ${response.invited} invitaciones para las personas que todavía no tenían ninguna.`,
          });
          this.reload();
        },
        error: (error: unknown) => {
          this.actionMessage.set({
            tone: 'red',
            title: 'No se pudieron enviar',
            text: backendErrorMessage(error, 'No pudimos enviar las invitaciones. Probá de nuevo.'),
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
              title: 'Invitación reenviada',
              text: `Se generó y envió un link nuevo a ${row.email}.`,
            });
          } else {
            const reason = response.rejected[0]?.reason ?? 'La invitación no se puede reenviar.';
            this.actionMessage.set({
              tone: 'red',
              title: 'No se reenvió',
              text: reason,
            });
          }
          this.reload();
        },
        error: (error: unknown) => {
          this.actionMessage.set({
            tone: 'red',
            title: 'No se pudo reenviar',
            text: backendErrorMessage(error, 'No pudimos reenviar la invitación. Probá de nuevo.'),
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
        next: blob => this.persistBlob(blob, `invitaciones-no-entregadas-${cohortId}.csv`),
        error: (error: unknown) => {
          this.actionMessage.set({
            tone: 'red',
            title: 'No se pudo exportar',
            text: backendErrorMessage(error, 'No pudimos generar el CSV de no entregadas.'),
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

/** Message of a failed action: the shared copy for its error type, else the fallback. */
function backendErrorMessage(error: unknown, fallback: string): string {
  const slug = error instanceof ApiError ? error.slug : null;
  return (slug ? ERROR_MESSAGES[slug] : undefined) ?? fallback;
}
