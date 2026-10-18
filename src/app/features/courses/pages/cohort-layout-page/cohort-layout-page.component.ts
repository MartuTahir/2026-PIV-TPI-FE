import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { catchError, finalize, forkJoin, map, of } from 'rxjs';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CoursesService } from '../../data-access/courses.service';
import {
  MultiInviteProfessorRequest,
  ProfessorCandidate,
  toCourseCohortProfessorsPaginatedResponse,
} from '../../data-access/professor-assignment.models';
import { CohortProfessorHeaderComponent } from '../../ui/cohort-professor-header/cohort-professor-header.component';
import { CohortProfessorNavComponent } from '../../ui/cohort-professor-nav/cohort-professor-nav.component';
import { InvitationCodeModalComponent } from '../../ui/invitation-code-modal/invitation-code-modal.component';
import { ProfessorAssignmentModalComponent } from '../../ui/professor-assignment-modal/professor-assignment-modal.component';

/** i18n key of the message for a failed professor assignment. */
function professorAssignmentErrorKey(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  const code =
    typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
      ? body.code
      : '';
  if (code === 'CONFLICT') return 'courses.layout.assignErrors.conflict';
  if (code === 'NOT_FOUND') return 'courses.layout.assignErrors.notFound';
  if (code === 'FORBIDDEN' || code === 'ACCESS_DENIED')
    return 'courses.layout.assignErrors.forbidden';
  return 'courses.layout.assignErrors.generic';
}

/**
 * Container layout page acting as the shell wrapper for a course cohort (professor view).
 * Integrates persistent header metadata, internal navigation, and the router outlet.
 */
@Component({
  selector: 'app-cohort-layout-page',
  standalone: true,
  imports: [
    RouterOutlet,
    CohortProfessorHeaderComponent,
    CohortProfessorNavComponent,
    InvitationCodeModalComponent,
    ProfessorAssignmentModalComponent,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <section class="cohort-layout-wrapper">
      @if (isLoading() && !cohort()) {
        <div
          class="state-container"
          aria-busy="true"
          [attr.aria-label]="'courses.layout.loadingAria' | t"
        >
          <generic-spinner [label]="'courses.layout.loading' | t" />
        </div>
      } @else if (error()) {
        <div class="state-container">
          <generic-callout tone="red" [title]="'courses.layout.errorTitle' | t">
            <p>{{ error() }}</p>
            <div class="error-actions">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                {{ 'courses.common.retry' | t }}
              </generic-button>
              <generic-button variant="ghost" size="sm" (click)="goBack()">
                {{ 'courses.layout.backToCourses' | t }}
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (cohort(); as currentCohort) {
        <app-cohort-professor-header
          [cohort]="currentCohort"
          [currentUser]="currentUser()"
          [studentStats]="studentStats()"
          [canWrite]="canWrite()"
          [isStudent]="isStudent()"
          [isGestor]="isGestor()"
          [isArchived]="isArchived()"
          [roleLabel]="roleLabel()"
          [regenerating]="isRegeneratingCode()"
          [savingCode]="isSavingCode()"
          [regenerateError]="regenerateCodeError()"
          (back)="goBack()"
          (regenerate)="regenerateInvitationCode()"
          (editCode)="openCodeModal()"
          (assignProfessors)="openAssignModal()"
          (manageVitrina)="openMarketplace(currentCohort.id)"
        />

        <app-cohort-professor-nav
          [cohortId]="currentCohort.id"
          [canWrite]="canWrite()"
          [isStudent]="isStudent()"
        />

        <main class="cohort-main-body" id="cohort-main-content" tabindex="-1">
          <div class="cohort-inner-content">
            @if (isArchived()) {
              <generic-callout tone="neutral" [title]="'courses.layout.archivedTitle' | t">
                <p>{{ 'courses.layout.archivedBody' | t }}</p>
              </generic-callout>
            } @else if (isReadOnly() && !isStudent()) {
              <generic-callout tone="neutral" [title]="'courses.layout.readOnlyTitle' | t">
                <p>{{ 'courses.layout.readOnlyBody' | t }}</p>
              </generic-callout>
            }
            <router-outlet />
          </div>
        </main>

        @if (isAssignModalOpen()) {
          <app-professor-assignment-modal
            [candidates]="candidates()"
            [assignedIds]="assignedIds()"
            [selectedIds]="selectedCandidateIds()"
            [submitting]="isSubmittingAssignment()"
            [requestError]="assignmentError()"
            (cancelled)="closeAssignModal()"
            (submitted)="assignProfessor($event)"
          />
        }

        @if (isCodeModalOpen()) {
          <app-invitation-code-modal
            [currentCode]="currentCohort.invitationCode ?? ''"
            [submitting]="isSavingCode()"
            [requestError]="saveCodeError()"
            (cancelled)="closeCodeModal()"
            (submitted)="saveInvitationCode($event)"
          />
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--tpi-bg);
      color: var(--tpi-text);
    }

    .cohort-layout-wrapper {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }

    .state-container {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 5rem 1.5rem;
      max-width: 40rem;
      margin: 0 auto;
      width: 100%;
    }

    .error-actions {
      display: flex;
      gap: 0.75rem;
      margin-top: 1rem;
    }

    .cohort-main-body {
      flex-grow: 1;
      padding: 1.5rem 2rem;
    }

    .cohort-inner-content {
      width: 100%;
      max-width: 100%;
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortLayoutPageComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly accounting = inject(AccountingService);
  private readonly coursesService = inject(CoursesService);
  readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);

  /** Cohort ID input bound from route parameter `:cohortId` or `:courseId`. */
  readonly cohortId = input<string>();
  readonly courseId = input<string>();

  readonly cohort = this.facade.cohort;
  readonly isLoading = this.facade.isLoading;
  readonly error = this.facade.error;
  readonly canWrite = this.facade.canWrite;
  readonly isStudent = this.facade.isStudent;
  readonly roleLabel = this.facade.roleLabel;
  readonly isReadOnly = this.facade.isReadOnly;
  readonly isArchived = this.facade.isArchived;
  readonly isRegeneratingCode = this.facade.isRegeneratingCode;
  readonly regenerateCodeError = this.facade.regenerateCodeError;
  readonly isSavingCode = this.facade.isSavingCode;
  readonly saveCodeError = this.facade.saveCodeError;
  readonly isCodeModalOpen = signal(false);

  readonly isGestor = computed(() => {
    const membershipRole = this.facade.membership()?.role;
    if (membershipRole === 'GESTOR') {
      return true;
    }
    return this.cohort()?.professorRole === 'GESTOR';
  });

  readonly rosterResource = this.coursesService.listCourseCohortProfessors(() =>
    this.isGestor() ? this.cohort()?.id : undefined,
  );

  readonly assignedIds = computed(() =>
    toCourseCohortProfessorsPaginatedResponse(this.rosterResource.value()).data.map(
      professor => professor.professorId,
    ),
  );

  readonly candidates = signal<ProfessorCandidate[]>([]);
  readonly selectedCandidateIds = signal<string[]>([]);
  readonly isAssignModalOpen = signal(false);
  readonly isSubmittingAssignment = signal(false);
  readonly assignmentError = signal('');

  readonly currentUser = computed(() => this.auth.currentUser());

  readonly studentStats = computed(() => {
    if (!this.isStudent()) return null;
    const id = this.cohort()?.id;
    if (!id) return null;
    const balance = this.accounting.userAccounting.value()?.courses.find(c => c.courseId === id);
    if (!balance) {
      return null;
    }
    return {
      lives: balance.lives,
      maxLives: balance.maxLives,
      coins: balance.coins,
      xp: null,
    };
  });

  constructor() {
    effect(() => {
      const id = this.cohortId() ?? this.courseId();
      // The code modal belongs to the cohort it was opened for.
      this.isCodeModalOpen.set(false);
      if (id) {
        this.facade.loadCohort(id);
      }
    });
  }

  reload(): void {
    this.facade.reload();
  }

  regenerateInvitationCode(): void {
    this.facade.regenerateInvitationCode();
  }

  openCodeModal(): void {
    this.facade.clearSaveCodeError();
    this.isCodeModalOpen.set(true);
  }

  closeCodeModal(): void {
    if (this.isSavingCode()) {
      return;
    }
    this.isCodeModalOpen.set(false);
  }

  saveInvitationCode(code: string): void {
    this.facade.setInvitationCode(code, () => this.isCodeModalOpen.set(false));
  }

  goBack(): void {
    void this.router.navigate(['/courses']);
  }

  openMarketplace(cohortId: string): void {
    if (cohortId && !this.isArchived()) {
      void this.router.navigate(['/marketplace/manage', cohortId]);
    }
  }

  openAssignModal(): void {
    if (!this.isGestor() || this.isArchived() || !this.cohort()?.id) return;
    this.assignmentError.set('');
    this.selectedCandidateIds.set([]);
    this.coursesService.getProfessors().subscribe({
      next: profs => {
        this.candidates.set(
          profs.map(p => ({
            id: p.id,
            fullName: p.name,
            role: p.role === 'student' ? 'student' : 'teacher',
          })),
        );
      },
      error: () => {
        this.candidates.set([]);
        this.assignmentError.set(this.i18n.t('courses.layout.professorsLoadError'));
      },
    });
    this.isAssignModalOpen.set(true);
  }

  closeAssignModal(): void {
    if (!this.isSubmittingAssignment()) {
      this.isAssignModalOpen.set(false);
      this.selectedCandidateIds.set([]);
    }
  }

  assignProfessor(payload: MultiInviteProfessorRequest): void {
    const cohortId = this.cohort()?.id;
    if (!this.isGestor() || this.isArchived() || !cohortId || payload.professorIds.length === 0)
      return;
    this.isSubmittingAssignment.set(true);
    this.assignmentError.set('');

    const requests = payload.professorIds.map(id =>
      this.coursesService
        .inviteProfessor(cohortId, {
          professorId: id,
          rol: payload.rol,
        })
        .pipe(
          map(() => ({ id, success: true, error: null as HttpErrorResponse | null })),
          catchError((error: HttpErrorResponse) => of({ id, success: false, error })),
        ),
    );

    forkJoin(requests)
      .pipe(finalize(() => this.isSubmittingAssignment.set(false)))
      .subscribe({
        next: results => {
          const successful = results.filter(r => r.success);
          const failed = results.filter(r => !r.success);

          // If at least one assignment succeeded, reload the roster so assignedIds updates immediately
          if (successful.length > 0) {
            this.rosterResource.reload();
          }

          if (failed.length === 0) {
            this.selectedCandidateIds.set([]);
            this.isAssignModalOpen.set(false);
            this.toast.success(this.i18n.t('courses.professorAssignment.successMultiple'));
          } else {
            // Retain only the failed IDs in the selection so the user can easily retry
            const failedIds = failed.map(f => f.id);
            this.selectedCandidateIds.set(failedIds);

            const failedNames = failed
              .map(f => this.candidates().find(c => c.id === f.id)?.fullName ?? f.id)
              .join(', ');

            if (successful.length > 0) {
              this.assignmentError.set(
                this.i18n.t('courses.layout.assignErrors.partialFailure', {
                  successCount: successful.length,
                  failedCount: failed.length,
                  names: failedNames,
                }),
              );
            } else {
              const firstError = failed[0]?.error;
              this.assignmentError.set(
                firstError
                  ? this.i18n.t(professorAssignmentErrorKey(firstError))
                  : this.i18n.t('courses.layout.assignErrors.generic'),
              );
            }
          }
        },
      });
  }
}
