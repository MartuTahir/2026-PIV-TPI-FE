import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { catchError, finalize, forkJoin, map, of, throwError } from 'rxjs';

import { GenericButton, GenericCallout, GenericPageLoading } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { stickyInsetOf } from '../../../../core/layout/page/sticky-inset';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { UserCapabilitiesService } from '../../../../core/services/user-capabilities.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { isCohortGitConfigured } from '../../data-access/cohort-git.models';
import { CohortParticipantsService } from '../../data-access/cohort-participants.service';
import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import { CoursesService } from '../../data-access/courses.service';
import { courseCodeMessage, errorCode, errorStatus } from '../../data-access/http-error.utils';
import {
  MultiInviteProfessorRequest,
  ProfessorCandidate,
  toCourseCohortProfessorsPaginatedResponse,
} from '../../data-access/professor-assignment.models';
import { CohortProfessorHeaderComponent } from '../../ui/cohort-professor-header/cohort-professor-header.component';
import { CohortProfessorNavComponent } from '../../ui/cohort-professor-nav/cohort-professor-nav.component';
import { ProfessorAssignmentModalComponent } from '../../ui/professor-assignment-modal/professor-assignment-modal.component';

/** Candidate role of a directory user; the backend sends it in upper case (`GESTOR`). */
function candidateRole(role: string | undefined): ProfessorCandidate['role'] {
  const normalized = role?.toLowerCase();
  if (normalized === 'student') return 'student';
  if (normalized === 'gestor' || normalized === 'manager') return 'manager';
  return 'teacher';
}

/**
 * Message for a failed professor assignment: the text of the backend `code` when it has one,
 * else a text per status. The interceptor rethrows the answer as an `ApiError`, so the code and
 * status are read with the shared helpers, never from `error.error`.
 */
function professorAssignmentErrorMessage(error: unknown, i18n: I18nPort): string {
  const specific = courseCodeMessage(error, i18n);
  if (specific) return specific;
  const code = errorCode(error);
  const status = errorStatus(error);
  if (code === 'CONFLICT' || status === 409) return i18n.t('courses.layout.assignErrors.conflict');
  if (code === 'NOT_FOUND' || status === 404) return i18n.t('courses.layout.assignErrors.notFound');
  if (code === 'FORBIDDEN' || code === 'ACCESS_DENIED' || status === 403)
    return i18n.t('courses.layout.assignErrors.forbidden');
  return i18n.t('courses.layout.assignErrors.generic');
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
    ProfessorAssignmentModalComponent,
    GenericButton,
    GenericCallout,
    GenericPageLoading,
    ErrorStateComponent,
    TPipe,
  ],
  template: `
    <section class="cohort-layout-wrapper">
      @let initialLoading = isLoading() && !cohort();
      <generic-page-loading [title]="'courses.layout.loading' | t" [loading]="initialLoading" />
      @if (initialLoading) {
        <!-- The page loading above keeps its live region mounted and shows the state. -->
      } @else if (error()) {
        <div class="state-container">
          <app-error-state
            [title]="'courses.layout.errorTitle' | t"
            [description]="error() ?? ''"
            [retryLabel]="'common.actions.retry' | t"
            (retry)="reload()"
          >
            <generic-button stateAction variant="ghost" size="sm" (click)="goBack()">
              {{ 'courses.layout.backToCourses' | t }}
            </generic-button>
          </app-error-state>
        </div>
      } @else if (cohort(); as currentCohort) {
        <app-cohort-professor-header
          [cohort]="currentCohort"
          [currentUser]="currentUser()"
          [studentStats]="studentStats()"
          [canWrite]="canWrite()"
          [isStudent]="isStudent()"
          [isGestor]="canAssignProfessors()"
          [isArchived]="isArchived()"
          [hasGitOrganization]="hasGitOrganization()"
          (assignProfessors)="openAssignModal()"
          (openSettings)="goToCourseSection(currentCohort.id, 'settings')"
          (openGroups)="goToCourseSection(currentCohort.id, 'groups')"
          (openParameters)="goToCourseSection(currentCohort.id, 'parameters')"
          (openQuestionBank)="goToCourseSection(currentCohort.id, 'question-bank')"
          (openRoadmap)="openRoadmap(currentCohort.id)"
        />

        <div #navSentinel class="sticky-nav-sentinel" aria-hidden="true"></div>
        <app-cohort-professor-nav
          [cohortId]="currentCohort.id"
          [courseName]="courseDisplayName()"
          [isSticky]="isNavSticky()"
          [canWrite]="canWrite()"
          [isStudent]="isStudent()"
          [aiEnabled]="currentCohort.aiEnabled === true"
          [hiddenTabs]="hiddenTabs()"
          [isArchived]="isArchived()"
          [canViewDashboard]="canViewDashboard()"
          [canViewIntegrity]="canViewIntegrity()"
        />

        <main class="cohort-main-body" id="cohort-main-content" tabindex="-1">
          <div class="cohort-inner-content">
            @if (isArchived()) {
              <generic-callout
                class="cohort-banner"
                tone="info"
                [title]="'courses.layout.archivedTitle' | t"
              >
                <p>{{ 'courses.layout.archivedBody' | t }}</p>
              </generic-callout>
            } @else if (isReadOnly() && !isStudent()) {
              <generic-callout
                class="cohort-banner"
                tone="info"
                [title]="'courses.layout.readOnlyTitle' | t"
              >
                <p>{{ 'courses.layout.readOnlyBody' | t }}</p>
              </generic-callout>
            }
            <router-outlet />
          </div>
        </main>

        @if (isAssignModalOpen()) {
          <app-professor-assignment-modal
            [candidates]="candidates()"
            [canGrantManager]="canAssignProfessors()"
            [assignedIds]="assignedIds()"
            [selectedIds]="selectedCandidateIds()"
            [submitting]="isSubmittingAssignment()"
            [requestError]="assignmentError()"
            [loadError]="professorsLoadError()"
            (cancelled)="closeAssignModal()"
            (submitted)="assignProfessor($event)"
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

    /* A tab that fits itself to the window (the question editor) needs no extra height below. */
    :host:has([data-fit-viewport]),
    :host:has([data-fit-viewport]) .cohort-layout-wrapper {
      min-height: 0;
    }

    /* A tab can ask for the whole window to work on one task (grading one challenge, HU123):
       the course header steps aside and only the tabs stay. */
    :host:has([data-hide-course-header]) app-cohort-professor-header {
      display: none;
    }

    /* Creating a rubric takes the whole window (focused mode): the course header and its tabs
       step aside, and the page keeps its own way back. */
    :host:has([data-focus-task]) app-cohort-professor-header,
    :host:has([data-focus-task]) app-cohort-professor-nav,
    :host:has([data-focus-task]) .sticky-nav-sentinel {
      display: none;
    }

    /* A task page that leaves the course (adding a challenge to a section) hides the tabs too: the
       breadcrumb and its back link already say where it belongs and how to go back. */
    :host:has([data-hide-course-nav]) app-cohort-professor-nav,
    :host:has([data-hide-course-nav]) .sticky-nav-sentinel {
      display: none;
    }

    .sticky-nav-sentinel {
      height: 1px;
      width: 100%;
      margin-bottom: -1px;
      opacity: 0;
      pointer-events: none;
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

    /* The app shell already pads the page, as on the ranking: only the gap under the cohort nav. */
    .cohort-main-body {
      flex-grow: 1;
      padding-block-start: 1.25rem;
    }

    /* Room between the notice and the title/controls of the tab below it. */
    .cohort-banner {
      display: block;
      margin-bottom: 1.5rem;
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
  private readonly participantsService = inject(CohortParticipantsService);
  readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(PermissionsService);
  private readonly capabilities = inject(UserCapabilitiesService);

  /** Cohort ID input bound from route parameter `:cohortId` or `:courseId`. */
  readonly cohortId = input<string>();
  readonly courseId = input<string>();

  readonly cohort = this.facade.cohort;
  readonly isLoading = this.facade.isLoading;
  readonly error = this.facade.error;
  readonly canWrite = this.facade.canWrite;
  readonly canViewDashboard = this.facade.canViewDashboard;
  /** The integrity board is the evidence of the attempts of the course: teachers only. */
  readonly canViewIntegrity = computed(
    () => !this.facade.isStudent() && this.permissions.can('viewAttemptEvidence'),
  );
  readonly isStudent = this.facade.isStudent;
  readonly isReadOnly = this.facade.isReadOnly;
  readonly isArchived = this.facade.isArchived;

  /**
   * Whether the course works with GitHub. Without an organization no practical challenge can
   * create its repository, so only these courses offer the download of the practical environment.
   * The call stays quiet and a response that is not available falls back to the settings key.
   *
   * A course with practical authoring enabled also counts: students cannot read the Git
   * configuration yet (that endpoint answers 403 to them), so without this a student of a course
   * with practical work would never see the download. Drop it once that read is open to members.
   */
  private readonly gitConfig = this.coursesService.getCohortGitConfigResource(() =>
    // A student's session is answered 403 by that endpoint: their visibility comes from the
    // settings and the authoring flags, so there is no point in a request that always fails.
    this.isStudent() ? undefined : this.cohort()?.id,
  );
  readonly hasGitOrganization = computed(
    () =>
      isCohortGitConfigured(this.gitConfig.hasValue() ? this.gitConfig.value() : undefined) ||
      readCohortSettings(this.cohort()?.settings).gitOrganization !== '' ||
      this.facade.authoringAvailable(),
  );

  /** The same permissions the tab routes check (cohortCapabilityGuard), so no tab opens on a 403. */
  readonly hiddenTabs = computed(() => {
    const hidden: string[] = [];
    if (!this.permissions.can('readCourseContent')) hidden.push('general');
    if (!this.permissions.can('readCourseAttendance')) hidden.push('attendance');
    if (!this.permissions.can('configureCohortParameters')) hidden.push('parameters');
    return hidden;
  });

  readonly courseDisplayName = computed(() => {
    const current = this.cohort();
    return current ? cohortDisplayName(current) : '';
  });

  readonly isGestor = computed(() => {
    const membershipRole = this.facade.membership()?.role;
    if (membershipRole === 'GESTOR') {
      return true;
    }
    return this.cohort()?.professorRole === 'GESTOR';
  });

  /**
   * Assigning staff and listing who is assigned are decided by the permission the backend asks for
   * (`course.professor-invitation.write`, `course.cohort-professors.read`), not by the role. Until
   * the snapshot arrives the manager of the course keeps both, as before.
   */
  readonly canAssignProfessors = computed(() =>
    this.capabilities.state() === 'ready'
      ? this.capabilities.has('course.professor-invitation.write')
      : this.isGestor(),
  );
  readonly canReadProfessors = computed(() =>
    this.capabilities.state() === 'ready'
      ? this.capabilities.has('course.cohort-professors.read')
      : this.isGestor(),
  );

  readonly rosterResource = this.coursesService.listCourseCohortProfessors(() => {
    this.facade.participantsRefreshTrigger();
    return this.canReadProfessors() ? this.cohort()?.id : undefined;
  });

  // `value()` throws while the resource is in error: no assigned ids are known then.
  readonly assignedIds = computed(() =>
    toCourseCohortProfessorsPaginatedResponse(
      this.rosterResource.hasValue() ? this.rosterResource.value() : undefined,
    )
      .data.filter(professor => professor.activo !== false)
      .map(professor => professor.professorId),
  );

  readonly candidates = signal<ProfessorCandidate[]>([]);
  readonly selectedCandidateIds = signal<string[]>([]);
  readonly isAssignModalOpen = signal(false);
  readonly isSubmittingAssignment = signal(false);
  readonly assignmentError = signal('');
  readonly professorsLoadError = signal('');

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

  private readonly navSentinel = viewChild<ElementRef<HTMLElement>>('navSentinel');
  private readonly nav = viewChild(CohortProfessorNavComponent, { read: ElementRef });
  readonly isNavSticky = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const cohort = this.cohort();
      return cohort
        ? [{ label: cohortDisplayName(cohort), path: `/courses/${cohort.id}/general` }]
        : [];
    }, 'before');
    effect(() => {
      const id = this.cohortId() ?? this.courseId();
      if (id) {
        this.facade.loadCohort(id);
      }
    });

    // The tabs stick under the shell header, so an `app-page` header inside a tab has to stick
    // below them: publish where they end (`PageComponent` reads `--page-sticky-top`).
    effect(onCleanup => {
      const navHost = this.nav()?.nativeElement as HTMLElement | undefined;
      if (!navHost || typeof ResizeObserver === 'undefined') return;
      const style = this.host.nativeElement.style;
      const publish = (): void => {
        const inset = stickyInsetOf(navHost);
        if (inset > 0) style.setProperty('--page-sticky-top', `${inset}px`);
        else style.removeProperty('--page-sticky-top');
      };
      const observer = new ResizeObserver(publish);
      observer.observe(navHost);
      publish();
      onCleanup(() => {
        observer.disconnect();
        style.removeProperty('--page-sticky-top');
      });
    });

    effect(onCleanup => {
      const sentinel = this.navSentinel()?.nativeElement;
      if (!sentinel || typeof IntersectionObserver === 'undefined') return;

      // The nav sticks below the shell topbar, so it is stuck once the sentinel passes that line.
      const navHost = this.nav()?.nativeElement as HTMLElement | undefined;
      const stickyTop = navHost ? parseFloat(getComputedStyle(navHost).top) || 0 : 0;
      const observer = new IntersectionObserver(
        entries => {
          for (const entry of entries) {
            this.isNavSticky.set(
              !entry.isIntersecting && entry.boundingClientRect.bottom <= stickyTop,
            );
          }
        },
        { threshold: [0, 1], rootMargin: `-${stickyTop}px 0px 0px 0px` },
      );

      observer.observe(sentinel);
      onCleanup(() => observer.disconnect());
    });
  }

  reload(): void {
    this.facade.reload();
  }

  goBack(): void {
    void this.router.navigate(['/courses']);
  }

  goToCourseSection(
    cohortId: string,
    section: 'settings' | 'groups' | 'parameters' | 'question-bank',
  ): void {
    if (!cohortId) return;
    void this.router.navigate(['/courses', cohortId, section]);
  }

  /** Opens the course in Adventure Mode (the 3D roadmap) without going back to the list. */
  openRoadmap(cohortId: string): void {
    if (!cohortId) return;
    const rawRoadmap: unknown = this.router.parseUrl(this.router.url).queryParams['roadmap'];
    const roadmapId = typeof rawRoadmap === 'string' && rawRoadmap ? rawRoadmap : undefined;
    const rawGroup: unknown = this.router.parseUrl(this.router.url).queryParams['group'];
    const groupId = typeof rawGroup === 'string' && rawGroup ? rawGroup : undefined;
    const queryParams = {
      ...(roadmapId ? { roadmap: roadmapId } : {}),
      ...(groupId ? { group: groupId } : {}),
    };
    void this.router.navigate(['/roadmap/play', cohortId], { queryParams });
  }

  openAssignModal(): void {
    if (!this.canAssignProfessors() || this.isArchived() || !this.cohort()?.id) return;
    this.assignmentError.set('');
    this.professorsLoadError.set('');
    this.selectedCandidateIds.set([]);
    this.coursesService.getProfessors().subscribe({
      next: profs => {
        this.candidates.set(
          profs.map(p => ({
            id: p.id,
            fullName: p.name,
            role: candidateRole(p.role),
          })),
        );
      },
      error: () => {
        this.candidates.set([]);
        this.professorsLoadError.set(this.i18n.t('courses.layout.professorsLoadError'));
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
    if (
      !this.canAssignProfessors() ||
      this.isArchived() ||
      !cohortId ||
      payload.professorIds.length === 0
    )
      return;
    this.isSubmittingAssignment.set(true);
    this.assignmentError.set('');

    const existingProfessors = toCourseCohortProfessorsPaginatedResponse(
      this.rosterResource.hasValue() ? this.rosterResource.value() : undefined,
    ).data;

    const requests = payload.professorIds.map(id => {
      const existing = existingProfessors.find(p => p.professorId === id || p.id === id);
      if (existing?.activo === false) {
        const targetId = existing.id;
        return this.participantsService
          .updateProfessorStatus(cohortId, targetId, { active: true })
          .pipe(
            map((): { id: string; success: boolean; error: unknown } => ({
              id,
              success: true,
              error: null,
            })),
            catchError((error: unknown) => of({ id, success: false, error })),
          );
      }
      return this.coursesService
        .inviteProfessor(cohortId, {
          professorId: id,
          rol: payload.rol,
        })
        .pipe(
          catchError((error: unknown) => {
            if (errorStatus(error) === 409) {
              const targetId = existing?.id ?? id;
              return this.participantsService.updateProfessorStatus(cohortId, targetId, {
                active: true,
              });
            }
            return throwError(() => error);
          }),
          map((): { id: string; success: boolean; error: unknown } => ({
            id,
            success: true,
            error: null,
          })),
          catchError((error: unknown) => of({ id, success: false, error })),
        );
    });

    forkJoin(requests)
      .pipe(finalize(() => this.isSubmittingAssignment.set(false)))
      .subscribe({
        next: results => {
          const successful = results.filter(r => r.success);
          const failed = results.filter(r => !r.success);

          // If at least one assignment succeeded, reload the roster so assignedIds updates immediately,
          // and the participants table of the child route, which loads its own list.
          if (successful.length > 0) {
            this.rosterResource.reload();
            this.facade.loadCohort(cohortId);
            this.facade.notifyParticipantsChanged();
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
                  ? professorAssignmentErrorMessage(firstError, this.i18n)
                  : this.i18n.t('courses.layout.assignErrors.generic'),
              );
            }
          }
        },
      });
  }
}
