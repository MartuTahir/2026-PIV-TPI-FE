import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';

import { Observable, catchError, finalize, forkJoin, map, of, switchMap, throwError } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericConfirmModal,
  GenericDropdown,
  type GenericMenuItem,
  GenericModal,
  GenericSpinner,
  GenericStatusIcon,
  GenericStatusTone,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/interceptors/auth.interceptor';
import { ToastService } from '../../../../core/services/toast.service';
import {
  archiveErrorMessage,
  endsAfter,
  toLocalIsoDate,
} from '../../data-access/cohort-archive.models';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import { CohortFacade } from '../../data-access/cohort.facade';
import {
  UpdateCohortConfigurationRequest,
  cohortDisplayName,
  readCohortSettings,
} from '../../data-access/cohort-settings.models';
import { cohortReadOnlyReasonKey } from '../../data-access/cohort-read-only';
import { CourseBaseResponse } from '../../data-access/course-base.models';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import {
  CloneCourseCohortRequest,
  CourseCohortItem,
  CourseCohortResponse,
} from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import { CourseContentService } from '../../data-access/course-content.service';
import { SectionsService } from '../../data-access/sections.service';
import {
  cloneCourseRoadmap,
  clonedRoadmapSectionIds,
  prepareClonedRoadmap,
  selectedCourseSectionIds,
  type CourseRoadmapClonePort,
} from '../../data-access/course-roadmap-clone.orchestrator';
import { errorCodeMessageKey } from '../../../../core/models/problem-details.model';
import {
  courseCodeMessage,
  errorDetail,
  errorStatus,
  nameConflictOf,
} from '../../data-access/http-error.utils';
import { CohortArchiveCardComponent } from '../../ui/cohort-archive-card/cohort-archive-card.component';
import {
  CohortGitIntegrationComponent,
  GitLinkResult,
} from '../../ui/cohort-git-integration/cohort-git-integration.component';
import { LeaveConfirmable } from '../../../challenges/data-access/unsaved-changes.guard';
import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { CohortSettingsFormComponent } from '../../ui/cohort-settings-form/cohort-settings-form.component';
import {
  CourseCohortFormModalComponent,
  ProfessorOption,
} from '../../ui/course-cohort-form-modal/course-cohort-form-modal.component';
import { RoadmapDataPort } from '../../../roadmap/data-access/roadmap/roadmap-data.port';
import { CourseRoadmapsService } from '../../../roadmap/data-access/course-roadmaps/course-roadmaps.service';
import type { Roadmap } from '../../../roadmap/data-access/roadmap/roadmap.models';
import type { CloneCourseContentSelection } from '../../ui/course-cohort-form-modal/course-cohort-form-modal.component';

const DEFAULT_INSTITUTION_NAME = 'Universidad Tecnológica Nacional';

/** Whether an activation requirement is met, still being checked, or could not be checked. */
type RequirementState = 'met' | 'unmet' | 'checking' | 'unknown';

/** Icon tone of each requirement state. */
const REQUIREMENT_TONES: Readonly<Record<RequirementState, GenericStatusTone>> = {
  met: 'success',
  unmet: 'danger',
  checking: 'info',
  unknown: 'info',
};

/** i18n key of a failure to start the GitHub App installation. */
function gitStartErrorKey(status: number): string {
  if (status === 403) return 'courses.settingsForm.gitStartErrors.forbidden';
  if (status === 409) return 'courses.settingsForm.gitStartErrors.conflict';
  return 'courses.settingsForm.gitStartErrors.generic';
}

/** Reads the Git link result from the callback query; unknown values are ignored. */
function gitLinkResultFrom(query: ParamMap): GitLinkResult | null {
  const status = query.get('git');
  if (status === 'error') {
    return { status, code: query.get('code') ?? undefined };
  }
  return status === 'linked' || status === 'cancelled' ? { status } : null;
}

/** The cohort id belongs to the layout route, which is an ancestor of settings. */
function cohortIdFromRoute(route: ActivatedRoute): string | null {
  for (const current of route.pathFromRoot) {
    const id = current.snapshot.paramMap.get('cohortId');
    if (id) return id;
  }
  return null;
}

/**
 * Message for a failed activation: the text of the backend `code` when it has one, otherwise the
 * screen text for its status. The backend text is never matched nor shown: it is English and may
 * change wording. The agreed type is skipped on purpose: tpi-course sends the generic `conflict` and
 * `access-denied` types on every 409 and 403, and their texts say less than the screen's.
 */
function activationErrorMessage(error: unknown, i18n: I18nPort): string {
  return courseCodeMessage(error, i18n) ?? i18n.t(activationErrorKey(errorStatus(error)));
}

/** Screen text for an activation failure without a known code. */
function activationErrorKey(status: number): string {
  if (status === 403) return 'courses.settings.activationErrors.forbidden';
  if (status === 409) return 'courses.settings.activationErrors.conflict';
  return 'courses.settings.activationErrors.generic';
}

/**
 * Statuses after which an activation may still have finished: the Gateway gave up waiting (503,
 * 504) or the answer never arrived (0). The cohort is read again to know.
 */
const UNCERTAIN_ACTIVATION_STATUSES: ReadonlySet<number> = new Set([0, 503, 504]);

/**
 * Message for a failed configuration update. The backend `code` decides, through the shared
 * dictionary (`errors.byCode`); for deployments that do not send the code yet, the detail is only
 * matched (never shown) to pick a key.
 */
function configurationErrorMessage(error: unknown, i18n: I18nPort): string {
  return courseCodeMessage(error, i18n) ?? i18n.t(configurationErrorKey(error));
}

/** Message for a failed clone operation, distinct from saving configuration. */
function cloneErrorMessage(error: unknown, i18n: I18nPort): string {
  return courseCodeMessage(error, i18n) ?? i18n.t('courses.settings.cloneError');
}

/** Key for a configuration failure without a known code, by status and legacy detail wording. */
function configurationErrorKey(error: unknown): string {
  const detail = errorDetail(error, '');
  switch (errorStatus(error)) {
    case 400:
      return detail.includes('enrollmentDeadline')
        ? 'courses.settings.configErrors.enrollmentPeriod'
        : 'courses.settings.configErrors.invalidFormat';
    case 403:
      return 'courses.settings.configErrors.forbidden';
    case 409:
      if (detail.includes('calibration')) {
        return 'courses.settings.configErrors.calibration';
      }
      if (nameConflictOf(error) === 'COURSE_COHORT_NAME_TAKEN') {
        return errorCodeMessageKey('COURSE_COHORT_NAME_TAKEN');
      }
      return detail.includes('maxStudents')
        ? 'courses.settings.configErrors.maxStudents'
        : 'courses.settings.configErrors.archived';
    default:
      return 'courses.settings.configErrors.generic';
  }
}

/**
 * Message for a failed removal: the text of the backend `code` when it has one, otherwise the
 * screen text for its status. Never the backend `message`/`detail`, and not the generic text of the
 * agreed type, for the same reason as {@link activationErrorMessage}.
 */
function deleteCohortErrorMessage(error: unknown, i18n: I18nPort): string {
  return courseCodeMessage(error, i18n) ?? i18n.t(deleteCohortErrorKey(errorStatus(error)));
}

/** Screen text for a removal failure without a known code. */
function deleteCohortErrorKey(status: number): string {
  if (status === 403) return 'courses.settings.deleteErrors.forbidden';
  if (status === 409) return 'courses.settings.deleteErrors.conflict';
  return 'courses.settings.deleteErrors.generic';
}

/** Settings container for lifecycle operations on the current Course Cohort. */
@Component({
  selector: 'app-cohort-settings-page',
  standalone: true,
  imports: [
    CohortArchiveCardComponent,
    CohortGitIntegrationComponent,
    CourseCohortFormModalComponent,
    OverlayFocusDirective,
    RouterLink,
    CohortSettingsFormComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericConfirmModal,
    GenericDropdown,
    CourseTabHeaderComponent,
    GenericModal,
    GenericSpinner,
    GenericStatusIcon,
    TPipe,
  ],
  template: `
    <section class="settings-page" aria-labelledby="settings-title">
      <app-course-tab-header
        headingId="settings-title"
        [heading]="'courses.settings.title' | t"
        [description]="'courses.settings.intro' | t"
      >
        <!-- An active course is the normal case: the status only shows when it is a draft or
             archived, which changes what can be done here. -->
        @if (!isActive()) {
          <generic-badge titleExtra [tone]="statusTone()" appearance="soft" size="sm">
            {{ statusLabel() | t }}
          </generic-badge>
        }
        <ng-container ngProjectAs="[actions]">
          @if (isDraft()) {
            <generic-button
              variant="success"
              size="sm"
              [disabled]="activationDisabled()"
              (click)="openConfirmation()"
            >
              {{ 'courses.settings.activate' | t }}
            </generic-button>
          }
          <!-- Rare actions, such as cloning, wait in "Más acciones". -->
          <generic-dropdown
            [label]="'courses.general.moreActions' | t"
            align="right"
            [items]="headerMenuItems()"
            (itemSelect)="onHeaderAction($event)"
          />
        </ng-container>
        @if (isDraft()) {
          @if (!canActivate()) {
            <p class="action-hint">{{ 'courses.settings.activateNoPermission' | t }}</p>
          } @else if (hasUnsavedChanges()) {
            <p class="action-hint">{{ 'courses.settings.activateUnsaved' | t }}</p>
          }
        }
      </app-course-tab-header>

      @if (readOnlyReason()) {
        <generic-callout tone="info" [title]="'courses.settings.readOnlyTitle' | t">
          <p>{{ readOnlyReason() }}</p>
        </generic-callout>
      }

      @if (errorMessage()) {
        <generic-callout tone="danger" [title]="'courses.settings.activateErrorTitle' | t">
          <p>{{ errorMessage() }}</p>
          <p class="error-help">
            {{
              (aiEnabled() ? 'courses.settings.activateHelpAi' : 'courses.settings.activateHelp')
                | t
            }}
          </p>
        </generic-callout>
      }

      @if (deleteError()) {
        <generic-callout tone="danger" [title]="'courses.settings.deleteErrorTitle' | t">
          <p>{{ deleteError() }}</p>
        </generic-callout>
      }

      @if (isDraft() && canActivate()) {
        <generic-callout tone="info" [title]="'courses.settings.activationReadiness.title' | t">
          <p class="activation-readiness-desc">
            {{ 'courses.settings.activationReadiness.description' | t }}
          </p>
          <ul
            class="activation-readiness-list"
            [attr.aria-label]="'courses.settings.activationReadiness.title' | t"
          >
            <li class="readiness-item" [class.is-valid]="datesValid()">
              <generic-status-icon [tone]="datesValid() ? 'success' : 'warning'" [size]="16" />
              <span>
                {{
                  (datesValid()
                    ? 'courses.settings.activationReadiness.datesValid'
                    : 'courses.settings.activationReadiness.datesInvalid'
                  ) | t
                }}
              </span>
            </li>
            @if (aiEnabled()) {
              <li class="readiness-item" [class.is-valid]="calibrationRequirement() === 'met'">
                <generic-status-icon
                  [tone]="calibrationRequirement() === 'met' ? 'success' : 'warning'"
                  [size]="16"
                />
                <span>
                  {{
                    (calibrationRequirement() === 'met'
                      ? 'courses.settings.activationReadiness.calibrationApproved'
                      : 'courses.settings.activationReadiness.calibrationPending'
                    ) | t
                  }}
                </span>
              </li>
            } @else {
              <li class="readiness-item is-valid">
                <generic-status-icon tone="success" [size]="16" />
                <span>{{ 'courses.settings.activationReadiness.calibrationNotRequired' | t }}</span>
              </li>
            }
            <li class="readiness-item is-info">
              <generic-status-icon tone="info" [size]="16" />
              <span>{{ 'courses.settings.activationReadiness.rosterInfo' | t }}</span>
            </li>
          </ul>
        </generic-callout>
      }

      @if (cohort(); as current) {
        <app-cohort-settings-form
          [settings]="settings()"
          (dirtyChange)="formDirty.set($event)"
          [initialStartDate]="current.startDate"
          [initialEndDate]="current.endDate"
          [courseBaseName]="current.courseBaseName"
          [readOnly]="readOnlyReason() !== ''"
          [submitting]="isSaving()"
          [connectedGroups]="connectedGroups()"
          [gitConnected]="gitConnected()"
          [aiEnabled]="aiSwitchOn()"
          [aiRequested]="aiRequested()"
          [authoringEnabled]="authoringEnabled()"
          [aiCalibrationHint]="aiCalibrationHint()"
          [saveError]="saveError()"
          [saveSuccess]="saveSuccess()"
          (saved)="save($event)"
        >
          <app-cohort-git-integration
            settingsIntegrations
            [cohortId]="current.id"
            [readOnly]="readOnlyReason() !== ''"
            [unsavedChanges]="hasUnsavedChanges()"
            [result]="gitLinkResult()"
            [linking]="gitLinking()"
            [linkError]="gitLinkError()"
            (linkedChange)="gitConnected.set($event)"
            (linkRequested)="startGitLink(current.id)"
          />

          <div settingsAi class="slot-stack">
            <div class="links">
              <a class="ai-link" routerLink="ai">{{ 'courses.settings.aiKeysLink' | t }} →</a>
              <a class="ai-link" routerLink="calibration">
                {{ 'courses.calibration.settingsLink' | t }} →
              </a>
            </div>
          </div>

          <div settingsDanger class="slot-stack">
            <app-cohort-archive-card
              [status]="current.status"
              [cohortName]="cohortName()"
              [endDate]="current.endDate"
              [endsInFuture]="endsInFuture()"
              [canWrite]="facade.canWrite()"
              [archiving]="isArchiving()"
              [archiveError]="archiveError()"
              [(confirmationOpen)]="isArchiveConfirmationOpen"
              (archive)="archiveCohort()"
            />

            @if (current.status !== 'ARCHIVED' && facade.canWrite()) {
              <article class="danger-item delete-card">
                <div class="card-title">
                  <generic-icon name="trash" [size]="20" />
                  <h3>{{ 'courses.settings.deleteModalTitle' | t }}</h3>
                </div>
                <p class="card-desc">{{ 'courses.settings.deleteModalSubtitle' | t }}</p>
                <div>
                  <generic-button
                    variant="danger"
                    size="sm"
                    [disabled]="isDeleting()"
                    (click)="openDeleteModal()"
                  >
                    {{
                      (isDeleting() ? 'courses.settings.deleting' : 'courses.settings.delete') | t
                    }}
                  </generic-button>
                </div>
              </article>
            }
          </div>
        </app-cohort-settings-form>
      }

      <generic-modal
        [(open)]="isConfirmationOpen"
        [title]="'courses.settings.activateModalTitle' | t"
        [subtitle]="'courses.settings.activateModalSubtitle' | t"
        size="md"
        [dismissable]="!isActivating()"
        [closeLabel]="'courses.archive.closeConfirmation' | t"
      >
        <p class="activation-copy">
          {{
            'courses.settings.activationCopy'
              | t
                : {
                    ai:
                      (aiEnabled()
                        ? 'courses.settings.activationWithAi'
                        : 'courses.settings.activationWithoutAi'
                      ) | t,
                  }
          }}
        </p>
        <ul
          class="requirements activation-requirements"
          [attr.aria-label]="'courses.settings.requirementsAria' | t"
        >
          <li class="requirement" [attr.data-state]="rosterRequirement()">
            <span class="requirement-icon" aria-hidden="true">
              <generic-status-icon [tone]="requirementTone(rosterRequirement())" [size]="16" />
            </span>
            <span>
              {{ 'courses.settings.requirements.roster' | t }}
              <span class="tpi-sr-only">
                ({{ 'courses.settings.requirementState.' + rosterRequirement() | t }})
              </span>
              @if (rosterRequirement() === 'checking' || rosterRequirement() === 'unknown') {
                <span class="requirement-note">
                  {{ 'courses.settings.requirementState.' + rosterRequirement() | t }}
                </span>
              }
            </span>
          </li>
          @if (aiEnabled()) {
            <li class="requirement" [attr.data-state]="calibrationRequirement()">
              <span class="requirement-icon" aria-hidden="true">
                <generic-status-icon
                  [tone]="requirementTone(calibrationRequirement())"
                  [size]="16"
                />
              </span>
              <span>
                {{ 'courses.settings.requirements.calibration' | t }}
                <span class="tpi-sr-only">
                  ({{ 'courses.settings.requirementState.' + calibrationRequirement() | t }})
                </span>
                @if (calibrationRequirement() === 'checking') {
                  <span class="requirement-note">
                    {{ 'courses.settings.requirementState.' + calibrationRequirement() | t }}
                  </span>
                }
                <a class="ai-link" routerLink="calibration">
                  {{ 'courses.calibration.settingsLink' | t }}
                </a>
              </span>
            </li>
          }
        </ul>
        <p class="modal-message">
          {{
            (aiEnabled()
              ? 'courses.settings.activateQuestionAi'
              : 'courses.settings.activateQuestion'
            ) | t
          }}
          <strong>{{ cohortName() }}</strong>
          ?
        </p>

        <div footer class="modal-actions">
          <generic-button variant="ghost" [disabled]="isActivating()" (click)="closeConfirmation()">
            {{ 'courses.common.cancel' | t }}
          </generic-button>
          <generic-button
            variant="success"
            [disabled]="confirmActivationDisabled()"
            (click)="activateCohort()"
          >
            @if (isActivating()) {
              <span class="loading-label">
                <generic-spinner size="sm" [label]="'courses.settings.activatingAria' | t" />
                {{ 'courses.settings.activating' | t }}
              </span>
            } @else {
              {{ 'courses.settings.confirmActivation' | t }}
            }
          </generic-button>
        </div>
      </generic-modal>

      <!-- Modal de Confirmación para Dar de Baja Curso -->
      <generic-confirm-modal
        [(open)]="isDeleteModalOpen"
        [title]="'courses.settings.deleteModalTitle' | t"
        [message]="'courses.settings.deleteModalSubtitle' | t"
        [confirmLabel]="'courses.settings.deleteModalTitle' | t"
        [cancelLabel]="'courses.common.cancel' | t"
        destructive
        (confirmed)="confirmDeactivateDraft()"
      >
        <p class="modal-message">
          {{ 'courses.settings.deleteQuestion' | t }}
          <strong>{{ cohortName() }}</strong>
          ?
        </p>
      </generic-confirm-modal>

      <generic-confirm-modal
        class="leave-confirmation"
        [(open)]="isLeaveConfirmationOpen"
        [title]="'courses.settings.leave.title' | t"
        [message]="'courses.settings.leave.message' | t"
        [confirmLabel]="'courses.settings.leave.confirm' | t"
        [cancelLabel]="'courses.settings.leave.cancel' | t"
        destructive
        (confirmed)="confirmLeave()"
        (cancelled)="cancelLeave()"
      />

      <!-- Modal de Clonación -->
      @if (isCloneModalOpen()) {
        <app-course-cohort-form-modal
          [courseBases]="availableCourseBases()"
          [professors]="availableProfessors()"
          [existingCohorts]="cohortAsItem() ? [cohortAsItem()!] : []"
          [cloneOriginCohort]="cohortAsItem()"
          [originRoadmap]="cloneOriginRoadmap()"
          [originMaterials]="cloneOriginContents.value() ?? []"
          [originRoadmapLoading]="cloneOriginRoadmapLoading() || cloneOriginContents.isLoading()"
          [originRoadmapError]="cloneOriginRoadmapError() || cloneOriginContentError()"
          [submitting]="isCloning()"
          [requestError]="cloneError()"
          [loadError]="cloneOptionsError()"
          (loadRetried)="retryCloneOriginLoad()"
          (cloneSubmitted)="onCloneSubmitted($event)"
          (originCohortSelected)="loadCloneOriginRoadmap($event)"
          (cancelled)="closeCloneModal()"
        />
      }
    </section>
  `,
  styleUrl: './cohort-settings-page.component.css',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSettingsPageComponent implements LeaveConfirmable {
  protected readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly roadmap = inject(RoadmapDataPort) as CourseRoadmapClonePort &
    Pick<RoadmapDataPort, 'syncSections'>;
  private readonly courseRoadmaps = inject(CourseRoadmapsService);
  private readonly sectionsService = inject(SectionsService);
  private readonly courseContentService = inject(CourseContentService);
  private readonly cohortList = inject(CohortFacade);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly externalGroups = inject(ExternalGroupsService);

  readonly cohort = this.facade.cohort;
  /** External groups of the cohort, read to summarize the integrations while closed. */
  private readonly groupsResource = this.externalGroups.watch(
    computed(() => this.cohort()?.id ?? ''),
  );
  /** Telegram and Discord groups that are ready to join. */
  readonly connectedGroups = computed(() => {
    // A failed read (the user may not manage this course) counts as no groups, and never throws.
    const view = this.groupsResource.hasValue() ? this.groupsResource.value() : undefined;
    if (!view) return 0;
    return (
      Number(view.telegram_ready && !!view.telegram_join_url) +
      Number(view.discord_ready && !!view.discord_join_url)
    );
  });
  readonly settings = computed(() => readCohortSettings(this.cohort()?.settings));
  /** Git link outcome from the callback redirect, shown once and then removed from the URL. */
  readonly gitLinkResult = signal<GitLinkResult | null>(null);
  /** Canonical linked state published by the Git panel, counted in the integrations summary. */
  readonly gitConnected = signal(false);
  readonly gitLinking = signal(false);
  readonly gitLinkError = signal('');
  readonly isSaving = signal(false);
  readonly saveSuccess = signal(false);
  readonly saveError = signal('');

  readonly isConfirmationOpen = signal(false);
  readonly isActivating = signal(false);
  readonly errorMessage = signal('');

  readonly aiEnabled = computed(() => this.cohort()?.aiEnabled ?? true);
  /** A saved request waits for calibration while effective AI remains off. */
  readonly aiRequested = computed(() => !this.aiEnabled() && !!this.cohort()?.aiRequestedAt);
  /** The switch represents the saved preference, including a request that is still pending. */
  readonly aiSwitchOn = computed(() => this.aiEnabled() || this.aiRequested());
  /** Persisted authoring preference; a missing value means off, never a default true. */
  readonly authoringEnabled = computed(() => this.cohort()?.authoringEnabled === true);
  /**
   * One page of a single active roster entry, read only while the activation
   * confirmation is open: it tells whether the roster requirement is met.
   */
  private readonly rosterCheck = this.service.getCohortRosterResource(
    () => (this.isConfirmationOpen() ? this.cohort()?.id : null),
    () => '',
    () => 0,
    () => 1,
  );
  /** At least one active student in the roster, as the backend requires to activate. */
  readonly rosterRequirement = computed<RequirementState>(() => {
    if (this.rosterCheck.isLoading()) return 'checking';
    if (this.rosterCheck.error()) return 'unknown';
    const page = this.rosterCheck.value();
    if (!page) return 'checking';
    return page.totalElements > 0 ? 'met' : 'unmet';
  });
  /** Approved calibration; only required when the cohort uses AI. */
  readonly calibrationRequirement = computed<RequirementState>(() => {
    // The cached status may be stale until the course has been reread.
    if (this.facade.isLoading()) return 'checking';
    return this.cohort()?.calibrationStatus === 'APPROVED' ? 'met' : 'unmet';
  });
  /**
   * The confirmation waits for every requirement that is known to be missing. A roster
   * that could not be checked does not block it: the backend still decides.
   */
  readonly confirmActivationDisabled = computed(
    () =>
      this.isActivating() ||
      this.rosterRequirement() === 'unmet' ||
      this.rosterRequirement() === 'checking' ||
      (this.aiEnabled() && this.calibrationRequirement() !== 'met'),
  );

  /** Whether the cohort has a calibration that is not approved yet. */
  private readonly calibrationPending = computed(() => {
    const status = this.cohort()?.calibrationStatus;
    return !!status && status !== 'APPROVED';
  });
  /** Explains the saved AI request and the calibration it needs before becoming effective. */
  readonly aiCalibrationHint = computed(() => {
    this.i18n.lang();
    if (this.facade.isLoading()) return '';
    if (this.aiRequested()) return this.i18n.t('courses.settings.aiRequested');
    if (!this.calibrationPending()) return '';
    return this.i18n.t('courses.settings.aiRequestOnSave');
  });

  readonly isArchiveConfirmationOpen = signal(false);
  readonly isArchiving = signal(false);
  readonly archiveError = signal('');

  // Clone modal state
  readonly isCloneModalOpen = signal(false);
  readonly cloneOriginRoadmap = signal<Roadmap | null>(null);
  readonly cloneOriginRoadmapLoading = signal(false);
  readonly cloneOriginRoadmapError = signal('');
  readonly cloneOriginContents = this.courseContentService?.listContents(
    () => (this.isCloneModalOpen() ? this.cohort()?.id : undefined),
    () => undefined,
    () => true,
    { quiet: true },
  );
  readonly cloneOriginContentError = computed(() =>
    this.cloneOriginContents.error() ? this.i18n.t('courses.cohortForm.cloneContentError') : '',
  );
  readonly isCloning = signal(false);
  readonly cloneError = signal('');
  readonly availableCourseBases = signal<CourseBaseResponse[]>([]);
  readonly availableProfessors = signal<ProfessorOption[]>([]);
  /** Shown in the clone form when its subject or professor list failed to load. */
  readonly cloneOptionsError = signal('');

  // Deactivate Draft state
  readonly isDeleteModalOpen = signal(false);
  readonly isDeleting = signal(false);
  readonly deleteError = signal('');

  readonly cohortName = computed(() => {
    const current = this.cohort();
    return current ? cohortDisplayName(current) : '';
  });

  readonly cohortAsItem = computed<CourseCohortItem | null>(() => {
    const c = this.cohort();
    if (!c) return null;
    return {
      id: c.id,
      courseBaseName: c.courseBaseName,
      status: c.status,
      startDate: c.startDate,
      endDate: c.endDate,
      professorRole: c.professorRole ?? 'PROFESSOR',
      invitationCode: c.invitationCode,
      settings: c.settings,
      shortDescription: c.shortDescription,
      longDescription: c.longDescription,
      calibrationStatus: c.calibrationStatus,
      aiEnabled: c.aiEnabled,
      authoringEnabled: c.authoringEnabled,
    };
  });

  readonly endsInFuture = computed(() =>
    endsAfter(this.cohort()?.endDate, toLocalIsoDate(new Date())),
  );

  readonly isDraft = computed(() => this.cohort()?.status === 'DRAFT');
  readonly isActive = computed(() => this.cohort()?.status === 'ACTIVE');

  readonly datesValid = computed(() => {
    const c = this.cohort();
    return !!c?.startDate && !!c?.endDate && endsAfter(c.endDate, c.startDate);
  });

  /** Entries of the header's "Más acciones" menu. */
  readonly headerMenuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'clone', label: this.i18n.t('courses.settings.clone'), disabled: this.isCloning() },
    ];
  });

  onHeaderAction(item: GenericMenuItem): void {
    if (item.id === 'clone') this.openCloneModal();
  }
  /** i18n key of the status badge label. */
  readonly statusLabel = computed(() => {
    const status = this.cohort()?.status;
    if (status === 'ACTIVE') return 'courses.settings.status.ACTIVE';
    if (status === 'ARCHIVED') return 'courses.settings.status.ARCHIVED';
    return 'courses.settings.status.DRAFT';
  });
  readonly statusTone = computed<'gold' | 'green' | 'neutral'>(() => {
    const status = this.cohort()?.status;
    if (status === 'ACTIVE') return 'green';
    if (status === 'ARCHIVED') return 'neutral';
    return 'gold';
  });
  /** The Gestor and professors with write access on the cohort can activate it. */
  readonly canActivate = computed(() => this.facade.canWrite());
  /** Unsaved changes reported by the configuration form, rendered once the cohort is loaded. */
  protected readonly formDirty = signal(false);
  /**
   * Whether the form holds changes that were not saved. Activation waits for them: it
   * uses the saved configuration, so an unsaved AI switch would not apply.
   */
  readonly hasUnsavedChanges = computed(() => this.cohort() !== null && this.formDirty());
  readonly activationDisabled = computed(
    () => !this.isDraft() || !this.canActivate() || this.isActivating() || this.hasUnsavedChanges(),
  );

  /** Why the form cannot be edited, or an empty string when it can. */
  readonly readOnlyReason = computed(() => {
    this.i18n.lang();
    const key = cohortReadOnlyReasonKey(this.cohort()?.status, this.facade.canWrite());
    return key ? this.i18n.t(key) : '';
  });

  readonly isLeaveConfirmationOpen = signal(false);
  /** URL the router was heading to when the leave confirmation opened. */
  private pendingLeaveUrl: string | null = null;
  /** Set once the user accepted to leave, or after an action that already moves away. */
  private leaveAllowed = false;

  /** Whether a navigation away would lose edits: only an editable form can hold them. */
  private readonly losesChangesOnLeave = computed(
    () => this.hasUnsavedChanges() && this.readOnlyReason() === '',
  );

  constructor() {
    // Settings needs a current calibration status even when the layout has cached the course.
    // On a deep link or a different cohort, the layout owns the initial request instead.
    const cohortId = cohortIdFromRoute(this.route);
    if (cohortId && this.facade.cohort()?.id === cohortId) {
      this.facade.reload();
    }
    const query = this.route.snapshot.queryParamMap;
    this.gitLinkResult.set(gitLinkResultFrom(query));
    if (this.gitLinkResult()) {
      const queryParams: Record<string, string | string[]> = {};
      for (const key of query.keys) {
        const values = query.getAll(key);
        if (key !== 'git' && key !== 'code') {
          queryParams[key] = values.length === 1 ? values[0] : values;
        }
      }
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams,
        preserveFragment: true,
        replaceUrl: true,
      });
    }
  }

  /** Holds a navigation back while the form has unsaved changes and asks first. */
  canLeave(targetUrl: string): boolean {
    if (this.leaveAllowed || !this.losesChangesOnLeave()) return true;
    this.pendingLeaveUrl = targetUrl;
    this.isLeaveConfirmationOpen.set(true);
    return false;
  }

  confirmLeave(): void {
    const target = this.pendingLeaveUrl;
    this.pendingLeaveUrl = null;
    this.isLeaveConfirmationOpen.set(false);
    if (target === null) return;
    this.leaveAllowed = true;
    void this.router.navigateByUrl(target).then(navigated => {
      // A later guard or a redirect may cancel it; the page stays protected then.
      if (!navigated) this.leaveAllowed = false;
    });
  }

  cancelLeave(): void {
    this.pendingLeaveUrl = null;
    this.isLeaveConfirmationOpen.set(false);
  }

  /** Asks the browser to confirm closing or reloading the tab with unsaved changes. */
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.leaveAllowed && this.losesChangesOnLeave()) event.preventDefault();
  }

  requirementTone(state: RequirementState): GenericStatusTone {
    return REQUIREMENT_TONES[state];
  }

  openConfirmation(): void {
    if (this.activationDisabled()) return;
    this.errorMessage.set('');
    this.isConfirmationOpen.set(true);
  }

  closeConfirmation(): void {
    if (!this.isActivating()) {
      this.isConfirmationOpen.set(false);
    }
  }

  /**
   * Starts the GitHub App installation and navigates in the same tab; the backend callback
   * returns to this screen with `?git=...`. Linking stays on until the browser leaves.
   */
  startGitLink(cohortId: string): void {
    if (this.gitLinking()) return;
    this.gitLinking.set(true);
    this.gitLinkError.set('');
    this.service.startCohortGithubInstallation(cohortId).subscribe({
      next: response => this.redirect(response.redirectUrl),
      error: (error: unknown) => {
        this.gitLinking.set(false);
        this.gitLinkError.set(gitStartErrorKey(errorStatus(error)));
      },
    });
  }

  /** Navigates in the same tab; kept apart so tests can replace the navigation. */
  redirect(url: string): void {
    window.location.assign(url);
  }

  activateCohort(): void {
    const currentCohort = this.cohort();
    if (!currentCohort || this.activationDisabled()) return;

    this.isActivating.set(true);
    this.errorMessage.set('');

    this.service
      // Preserve the saved AI request when activating without an active calibration.
      .activateCourseCohort(currentCohort.id, this.aiRequested() ? undefined : this.aiEnabled())
      .pipe(
        catchError((error: unknown) =>
          UNCERTAIN_ACTIVATION_STATUSES.has(httpStatusOf(error) ?? -1)
            ? this.activatedAfterTimeout(currentCohort.id, error)
            : throwError(() => error),
        ),
        finalize(() => this.isActivating.set(false)),
      )
      .subscribe({
        next: activatedCohort => this.showActivated(currentCohort, activatedCohort),
        error: (error: unknown) => {
          this.isConfirmationOpen.set(false);
          this.errorMessage.set(activationErrorMessage(error, this.i18n));
        },
      });
  }

  /**
   * The activation is not idempotent, so it is never sent twice: after a timeout the cohort is
   * read again, and if it is already active the activation did finish. Otherwise, or when the
   * read fails too, the original error stands.
   */
  private activatedAfterTimeout(cohortId: string, error: unknown): Observable<CourseCohortDetail> {
    return this.service.getCohortById(cohortId, { quiet: true }).pipe(
      catchError(() => throwError(() => error)),
      switchMap(cohort => (cohort.status === 'ACTIVE' ? of(cohort) : throwError(() => error))),
    );
  }

  private showActivated(
    currentCohort: CourseCohortDetail,
    activatedCohort: CourseCohortResponse | CourseCohortDetail,
  ): void {
    this.isConfirmationOpen.set(false);
    this.toast.success(
      this.i18n.t('courses.settings.activatedTitle'),
      this.i18n.t('courses.settings.activatedBody'),
    );
    this.facade.setCohort({
      ...currentCohort,
      ...activatedCohort,
      courseBaseName: activatedCohort.courseBaseName ?? currentCohort.courseBaseName,
      professorRole: currentCohort.professorRole,
    });
    this.cohortList.reload();
  }

  archiveCohort(): void {
    const currentCohort = this.cohort();
    if (!currentCohort || this.isArchiving()) return;

    this.isArchiving.set(true);
    this.archiveError.set('');

    this.service
      .archiveCourseCohort(currentCohort.id)
      .pipe(finalize(() => this.isArchiving.set(false)))
      .subscribe({
        next: archivedCohort => {
          this.isArchiveConfirmationOpen.set(false);
          this.toast.success(
            this.i18n.t('courses.settings.archivedTitle'),
            this.i18n.t('courses.settings.archivedBody'),
          );
          this.facade.setCohort({
            ...currentCohort,
            ...archivedCohort,
            courseBaseName: archivedCohort.courseBaseName ?? currentCohort.courseBaseName,
            professorRole: currentCohort.professorRole,
          });
          this.cohortList.reload();
        },
        error: (error: unknown) => {
          this.isArchiveConfirmationOpen.set(true);
          const message = archiveErrorMessage(error, this.i18n.locale());
          this.archiveError.set(this.i18n.t(message.key, message.params));
        },
      });
  }

  openCloneModal(): void {
    const current = this.cohort();
    if (!current) return;
    this.cloneError.set('');
    this.loadCloneOptions().subscribe(() => this.isCloneModalOpen.set(true));
  }

  loadCloneOriginRoadmap(originCohortId: string): void {
    this.cloneOriginRoadmap.set(null);
    this.cloneOriginRoadmapError.set('');
    if (!originCohortId) {
      this.cloneOriginRoadmapLoading.set(false);
      return;
    }
    this.cloneOriginRoadmapLoading.set(true);
    this.roadmap
      .getRoadmap(originCohortId)
      .pipe(finalize(() => this.cloneOriginRoadmapLoading.set(false)))
      .subscribe({
        next: roadmap => this.cloneOriginRoadmap.set(roadmap),
        error: () =>
          this.cloneOriginRoadmapError.set(this.i18n.t('courses.cohortForm.cloneContentError')),
      });
  }

  retryCloneOriginLoad(): void {
    this.reloadCloneOptions();
    this.cloneOriginContents.reload();
    const originId = this.cohort()?.id;
    if (originId) this.loadCloneOriginRoadmap(originId);
  }

  /** Asks for the clone form options again; the form stays open. */
  reloadCloneOptions(): void {
    this.loadCloneOptions().subscribe();
  }

  /**
   * Subjects and professors for the clone form. A failure does not block the clone, which does
   * not need them: the lists stay empty and `cloneOptionsError` says why.
   */
  private loadCloneOptions(): Observable<void> {
    this.cloneOptionsError.set('');
    const failed = (): Observable<never[]> => {
      this.cloneOptionsError.set(this.i18n.t('courses.cohortForm.optionsLoadError'));
      return of([]);
    };

    // Quiet: the clone form already explains a failure in its own callout.
    const bases$ = this.service
      .getInstitutionByName(DEFAULT_INSTITUTION_NAME, { quiet: true })
      .pipe(
        switchMap((institution: { id: string }) =>
          this.service.getCourseBasesByInstitution(institution.id, { quiet: true }),
        ),
        catchError(failed),
      );
    const profs$ = this.service.getAssignableProfessors().pipe(catchError(failed));

    return forkJoin({ bases: bases$, profs: profs$ }).pipe(
      map(({ bases, profs }) => {
        this.availableCourseBases.set(bases);
        this.availableProfessors.set(profs);
      }),
    );
  }

  closeCloneModal(): void {
    if (!this.isCloning()) {
      this.isCloneModalOpen.set(false);
    }
  }

  onCloneSubmitted(event: {
    originCohortId: string;
    payload: CloneCourseCohortRequest;
    selection?: CloneCourseContentSelection;
  }): void {
    this.isCloning.set(true);
    this.cloneError.set('');
    const payload = event.selection
      ? {
          ...event.payload,
          inheritSections: event.selection.sectionIds.length > 0,
          inheritMaterials: event.selection.materialIds.length > 0,
        }
      : event.payload;
    const originRoadmap$: Observable<Roadmap | null> = payload.inheritSections
      ? this.roadmap.getRoadmap(event.originCohortId)
      : of(null);
    originRoadmap$
      .pipe(
        switchMap(originRoadmap =>
          this.service.cloneCourseCohort(event.originCohortId, payload).pipe(
            switchMap(cloned => {
              const selection =
                event.selection && originRoadmap
                  ? {
                      ...event.selection,
                      sectionIds: [
                        ...selectedCourseSectionIds(
                          originRoadmap,
                          new Set(event.selection.sectionIds),
                        ),
                      ],
                    }
                  : event.selection;
              return this.removeUnselectedCloneElements(cloned, selection).pipe(
                switchMap(() => {
                  if (!originRoadmap || !payload.inheritSections) return of(cloned);
                  return prepareClonedRoadmap(
                    this.roadmap,
                    this.courseRoadmaps,
                    cloned.id,
                    originRoadmap.name,
                  ).pipe(
                    switchMap(destinationRoadmap =>
                      cloneCourseRoadmap(
                        this.roadmap,
                        {
                          originCohortId: event.originCohortId,
                          destinationCohortId: cloned.id,
                          sectionIds: clonedRoadmapSectionIds(
                            cloned.sectionIdMap,
                            destinationRoadmap,
                          ),
                          materialIds: new Map(Object.entries(cloned.materialIdMap)),
                          ...(selection
                            ? {
                                selectedSectionIds: new Set(selection.sectionIds),
                                selectedMaterialIds: new Set(selection.materialIds),
                                selectedActivityIds: new Set(selection.activityIds),
                              }
                            : {}),
                        },
                        originRoadmap,
                      ).pipe(map(() => cloned)),
                    ),
                  );
                }),
              );
            }),
          ),
        ),
      )
      .pipe(finalize(() => this.isCloning.set(false)))
      .subscribe({
        next: cloned => {
          this.isCloneModalOpen.set(false);
          // A toast, because the page is left right away: a callout here would never be seen.
          this.toast.success(
            this.i18n.t('courses.settings.clonedTitle'),
            this.i18n.t('courses.settings.clonedBody'),
          );
          this.cohortList.reload();
          this.leaveAllowed = true;
          void this.router.navigate(['/courses', cloned.id, 'general']);
        },
        error: (error: unknown) => {
          this.cloneError.set(cloneErrorMessage(error, this.i18n));
        },
      });
  }

  private removeUnselectedCloneElements(
    cloned: {
      id: string;
      sectionIdMap: Readonly<Record<string, string>>;
      materialIdMap: Readonly<Record<string, string>>;
    },
    selection: CloneCourseContentSelection | undefined,
  ): Observable<void> {
    if (!selection) return of(undefined);
    const selectedSections = new Set(selection.sectionIds);
    const selectedMaterials = new Set(selection.materialIds);
    const removals: Observable<void>[] = [
      ...Object.entries(cloned.materialIdMap)
        .filter(([sourceId]) => !selectedMaterials.has(sourceId))
        .map(([, destinationId]) =>
          this.courseContentService.deleteContent(destinationId, { quiet: true }),
        ),
      ...Object.entries(cloned.sectionIdMap)
        .filter(([sourceId]) => !selectedSections.has(sourceId))
        .map(([, destinationId]) => this.sectionsService.deleteSection(destinationId)),
    ];
    return removals.length > 0 ? forkJoin(removals).pipe(map(() => undefined)) : of(undefined);
  }

  openDeleteModal(): void {
    if (this.cohort()?.status === 'ARCHIVED' || !this.facade.canWrite()) return;
    this.deleteError.set('');
    this.isDeleteModalOpen.set(true);
  }

  confirmDeactivateDraft(): void {
    const current = this.cohort();
    if (!current || current.status === 'ARCHIVED' || !this.facade.canWrite()) return;
    this.isDeleting.set(true);
    this.deleteError.set('');
    this.service
      .deactivateCourseCohort(current.id)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => {
          this.isDeleteModalOpen.set(false);
          this.cohortList.reload();
          this.leaveAllowed = true;
          // A toast, because the page is left right away: a callout here would never be seen.
          this.toast.success(
            this.i18n.t('courses.list.courseDeletedTitle'),
            this.i18n.t('courses.list.draftDeactivated', { name: current.courseBaseName }),
          );
          void this.router.navigate(['/courses']);
        },
        error: (error: unknown) => {
          this.deleteError.set(deleteCohortErrorMessage(error, this.i18n));
        },
      });
  }

  save(changes: UpdateCohortConfigurationRequest): void {
    const cohortId = this.cohort()?.id;
    if (!cohortId || this.readOnlyReason()) return;

    this.isSaving.set(true);
    this.saveSuccess.set(false);
    this.saveError.set('');
    this.service
      .updateCohortConfiguration(cohortId, changes)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: updated => {
          this.facade.applyConfiguration(updated);
          // The "Mis Cursos" list is cached app-wide; refresh it so the card shows the new data.
          this.cohortList.reload();
          this.saveSuccess.set(true);
        },
        error: (error: unknown) => {
          this.saveError.set(configurationErrorMessage(error, this.i18n));
        },
      });
  }
}
