import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Observable, finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CoursesService } from '../../data-access/courses.service';
import { EnrollmentResponse, EnrollmentStatus } from '../../data-access/enrollment.models';
import {
  EnrollmentDecisionMode,
  EnrollmentDecisionModalComponent,
} from '../../ui/enrollment-decision-modal/enrollment-decision-modal.component';

function backendErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.problem.detail ?? fallback;
  }
  return fallback;
}

/**
 * "Solicitudes Pendientes" submodule: lists enrollment requests waiting for a
 * professor decision (students who joined with an invitation code but are not
 * listed in the cohort roster) and lets an authorized user approve them by
 * exception or reject them, both with a mandatory reason.
 */
@Component({
  selector: 'app-pending-requests-page',
  standalone: true,
  imports: [
    DatePipe,
    EnrollmentDecisionModalComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <section class="requests-container" [attr.aria-label]="'courses.enrollments.aria' | t">
      <header class="page-header">
        <h2>{{ 'courses.enrollments.title' | t }}</h2>
        <p class="subtitle">{{ 'courses.enrollments.subtitle' | t }}</p>
      </header>

      <div
        class="status-filter"
        role="group"
        [attr.aria-label]="'courses.enrollments.filterAria' | t"
      >
        @for (option of statusOptions; track option.value) {
          <generic-button
            [variant]="statusFilter() === option.value ? 'primary' : 'ghost'"
            size="sm"
            (click)="changeStatus(option.value)"
          >
            {{ option.label | t }}
          </generic-button>
        }
      </div>

      @if (decisionSuccessMessage()) {
        <generic-callout tone="success" [title]="'courses.enrollments.decisionTitle' | t">
          <p>{{ decisionSuccessMessage() }}</p>
        </generic-callout>
      }

      @if (isLoading()) {
        <div
          class="state-container"
          aria-busy="true"
          [attr.aria-label]="'courses.enrollments.loadingAria' | t"
        >
          <generic-spinner [label]="'courses.enrollments.loading' | t" />
        </div>
      } @else if (loadError()) {
        <generic-callout tone="danger" [title]="'courses.enrollments.loadErrorTitle' | t">
          <p>{{ 'courses.enrollments.loadErrorBody' | t }}</p>
          <div class="retry-action">
            <generic-button variant="ghost" size="sm" (click)="reload()">
              {{ 'courses.common.retry' | t }}
            </generic-button>
          </div>
        </generic-callout>
      } @else if (requests().length === 0) {
        <generic-empty-state [title]="emptyTitle() | t" [description]="emptyDescription() | t" />
      } @else {
        <div class="requests-list">
          @for (request of requests(); track request.id) {
            <generic-card padding="md">
              <div class="request-row">
                <div class="request-info">
                  <div class="request-title-row">
                    <span class="student-id">
                      {{
                        request.studentNumber
                          ? ('courses.enrollments.studentNumber'
                            | t: { value: request.studentNumber })
                          : ('courses.enrollments.noStudentNumber' | t)
                      }}
                    </span>
                    <generic-badge
                      [tone]="badgeTone(request.status)"
                      appearance="outline"
                      size="sm"
                    >
                      {{ statusLabel(request.status) | t }}
                    </generic-badge>
                  </div>
                  <span class="request-meta">
                    {{
                      'courses.enrollments.requestedAt'
                        | t
                          : {
                              date:
                                (request.createdAt | date: 'short' : undefined : locale()) ?? '',
                              id: request.studentId,
                            }
                    }}
                  </span>
                </div>

                @if (canWrite() && request.status === 'PENDING') {
                  <div class="request-actions">
                    <generic-button
                      variant="danger"
                      size="sm"
                      (click)="openDecision(request, 'reject')"
                    >
                      {{ 'courses.enrollments.reject' | t }}
                    </generic-button>
                    <generic-button
                      variant="success"
                      size="sm"
                      (click)="openDecision(request, 'approve')"
                    >
                      {{ 'courses.enrollments.approve' | t }}
                    </generic-button>
                  </div>
                }
                @if (canWrite() && request.status === 'VALIDATED' && request.active) {
                  <div class="request-actions">
                    <generic-button
                      variant="magenta"
                      size="sm"
                      (click)="openDecision(request, 'withdraw')"
                    >
                      {{ 'courses.enrollments.withdraw' | t }}
                    </generic-button>
                  </div>
                }
              </div>
            </generic-card>
          }
        </div>
      }
    </section>

    @if (activeRequest(); as request) {
      <app-enrollment-decision-modal
        [mode]="decisionMode()!"
        [submitting]="isSubmittingDecision()"
        [requestError]="decisionRequestError()"
        (confirmed)="confirmDecision(request, $event)"
        (cancelled)="closeDecision()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1rem 0;
    }

    .requests-container {
      display: grid;
      gap: 1.25rem;
    }

    .status-filter {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .page-header h2 {
      margin: 0 0 0.35rem;
    }

    .subtitle {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.9rem;
    }

    .state-container {
      display: flex;
      justify-content: center;
      padding: 3rem 1rem;
    }

    .retry-action {
      margin-top: 0.75rem;
    }

    .requests-list {
      display: grid;
      gap: 0.75rem;
    }

    .request-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .request-info {
      display: grid;
      gap: 0.25rem;
    }

    .request-title-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .student-id {
      font-weight: 600;
    }

    .student-legajo {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
    }

    .request-meta {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
    }

    .request-actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PendingRequestsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly i18n = inject(I18nPort);

  /** Locale of the active language, for date formatting. */
  readonly locale = this.i18n.locale;

  private readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly canWrite = this.facade.canWrite;

  /** Status filter options; labels are i18n keys. */
  readonly statusOptions: readonly { value: EnrollmentStatus; label: string }[] = (
    ['PENDING', 'VALIDATED', 'REJECTED'] as const
  ).map(value => ({ value, label: `courses.enrollments.filters.${value}` }));

  readonly statusFilter = signal<EnrollmentStatus>('PENDING');

  private readonly resource = this.service.getCohortEnrollmentsResource(
    () => this.cohortId(),
    this.statusFilter,
  );

  /** i18n key of the empty state title. */
  readonly emptyTitle = computed(() => `courses.enrollments.emptyTitle.${this.statusFilter()}`);

  /** i18n key of the empty state description. */
  readonly emptyDescription = computed(() =>
    this.statusFilter() === 'PENDING'
      ? 'courses.enrollments.emptyPending'
      : 'courses.enrollments.emptyOther',
  );

  /** Switches the listed status; the resource reloads on its own. */
  changeStatus(status: EnrollmentStatus): void {
    this.statusFilter.set(status);
    this.closeDecision();
    this.decisionSuccessMessage.set('');
  }

  /** i18n key of the label for an enrollment status. */
  statusLabel(status: EnrollmentStatus): string {
    switch (status) {
      case 'VALIDATED':
      case 'REJECTED':
        return `courses.enrollments.statuses.${status}`;
      default:
        return 'courses.enrollments.statuses.PENDING';
    }
  }

  /** Badge colour that matches the meaning of each status. */
  badgeTone(status: EnrollmentStatus): 'gold' | 'success' | 'danger' {
    switch (status) {
      case 'VALIDATED':
        return 'success';
      case 'REJECTED':
        return 'danger';
      default:
        return 'gold';
    }
  }

  readonly requests = computed<EnrollmentResponse[]>(() => this.resource.value()?.content ?? []);
  readonly isLoading = this.resource.isLoading;
  readonly loadError = this.resource.error;

  readonly activeRequest = signal<EnrollmentResponse | null>(null);
  readonly decisionMode = signal<EnrollmentDecisionMode | null>(null);
  readonly isSubmittingDecision = signal(false);
  readonly decisionRequestError = signal('');
  readonly decisionSuccessMessage = signal('');

  reload(): void {
    this.resource.reload();
  }

  openDecision(request: EnrollmentResponse, mode: EnrollmentDecisionMode): void {
    if (!this.canWrite()) return;
    this.decisionSuccessMessage.set('');
    this.decisionRequestError.set('');
    this.activeRequest.set(request);
    this.decisionMode.set(mode);
  }

  closeDecision(): void {
    if (this.isSubmittingDecision()) return;
    this.activeRequest.set(null);
    this.decisionMode.set(null);
  }

  confirmDecision(request: EnrollmentResponse, reason: string): void {
    const mode = this.decisionMode();
    if (!mode) return;

    this.isSubmittingDecision.set(true);
    this.decisionRequestError.set('');
    const decision$ = this.decisionRequest(mode, request.id, reason);

    decision$.pipe(finalize(() => this.isSubmittingDecision.set(false))).subscribe({
      next: () => {
        this.decisionSuccessMessage.set(this.i18n.t(`courses.enrollments.success.${mode}`));
        this.activeRequest.set(null);
        this.decisionMode.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.decisionRequestError.set(
          backendErrorMessage(error, this.i18n.t('courses.enrollments.decisionError')),
        );
      },
    });
  }

  private decisionRequest(
    mode: EnrollmentDecisionMode,
    enrollmentId: string,
    reason: string,
  ): Observable<EnrollmentResponse> {
    switch (mode) {
      case 'approve':
        return this.service.approveEnrollmentException(enrollmentId, reason);
      case 'withdraw':
        return this.service.withdrawEnrollment(enrollmentId, reason);
      default:
        return this.service.rejectEnrollment(enrollmentId, reason);
    }
  }
}
