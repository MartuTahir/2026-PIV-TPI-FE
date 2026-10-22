import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { catchError, finalize, forkJoin, of, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericIcon,
  GenericConfirmModal,
  GenericModal,
  GenericSpinner,
  GenericStatusIcon,
  GenericStatusTone,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  archiveErrorMessage,
  endsAfter,
  toLocalIsoDate,
} from '../../data-access/cohort-archive.models';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortFacade } from '../../data-access/cohort.facade';
import {
  UpdateCohortConfigurationRequest,
  cohortDisplayName,
  readCohortSettings,
} from '../../data-access/cohort-settings.models';
import {
  CohortParametersPatchRequest,
  CourseParameterKey,
} from '../../data-access/cohort-parameters.models';
import { CourseBaseResponse } from '../../data-access/course-base.models';
import { CloneCourseCohortRequest, CourseCohortItem } from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import { errorDetail, errorStatus, nameConflictOf } from '../../data-access/http-error.utils';
import { CohortArchiveCardComponent } from '../../ui/cohort-archive-card/cohort-archive-card.component';
import { LeaveConfirmable } from '../../../challenges/data-access/unsaved-changes.guard';
import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { CourseAlertRulesComponent } from '../../../notifications/ui/course-alert-rules/course-alert-rules.component';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import { CohortSettingsFormComponent } from '../../ui/cohort-settings-form/cohort-settings-form.component';
import { CohortParametersEditorComponent } from '../../ui/cohort-parameters-editor/cohort-parameters-editor.component';
import {
  CourseCohortFormModalComponent,
  ProfessorOption,
} from '../../ui/course-cohort-form-modal/course-cohort-form-modal.component';

const DEFAULT_INSTITUTION_NAME = 'Universidad Tecnológica Nacional';

type CohortSettingsTab = 'configuration' | 'parameters' | 'ai';

/** Whether an activation requirement is met, still being checked, or could not be checked. */
type RequirementState = 'met' | 'unmet' | 'checking' | 'unknown';

/** Icon tone of each requirement state. */
const REQUIREMENT_TONES: Readonly<Record<RequirementState, GenericStatusTone>> = {
  met: 'success',
  unmet: 'danger',
  checking: 'info',
  unknown: 'info',
};

/** Backend activation messages mapped to i18n keys. */
const ACTIVATION_ERROR_KEYS: Readonly<Record<string, string>> = {
  'Only a DRAFT Course Cohort can be activated': 'courses.settings.activationErrors.notDraft',
  'Course Cohort requires at least one active roster entry':
    'courses.settings.activationErrors.noRoster',
  'Course Cohort calibration must be APPROVED': 'courses.settings.activationErrors.calibration',
};

/** i18n key of the message for a failed activation. */
function activationErrorKey(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  let backendMessage = '';
  if (typeof body === 'object' && body !== null) {
    if ('message' in body && typeof body.message === 'string') {
      backendMessage = body.message;
    } else if ('detail' in body && typeof body.detail === 'string') {
      backendMessage = body.detail;
    }
  }

  if (backendMessage in ACTIVATION_ERROR_KEYS) {
    return ACTIVATION_ERROR_KEYS[backendMessage];
  }
  if (error.status === 403) {
    return 'courses.settings.activationErrors.forbidden';
  }
  if (error.status === 409) {
    return 'courses.settings.activationErrors.conflict';
  }
  return 'courses.settings.activationErrors.generic';
}

/** Maps a failed configuration update to the i18n key of a message the user can act on. */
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
        return 'courses.settings.configErrors.duplicateName';
      }
      return detail.includes('maxStudents')
        ? 'courses.settings.configErrors.maxStudents'
        : 'courses.settings.configErrors.archived';
    default:
      return 'courses.settings.configErrors.generic';
  }
}

/** Backend message for a failed removal, or a translated fallback. */
function deleteCohortErrorMessage(error: HttpErrorResponse, i18n: I18nPort): string {
  const body: unknown = error.error;
  if (
    typeof body === 'object' &&
    body !== null &&
    'message' in body &&
    typeof body.message === 'string'
  ) {
    return body.message;
  }
  if (error.status === 403) {
    return i18n.t('courses.settings.deleteErrors.forbidden');
  }
  if (error.status === 409) {
    return i18n.t('courses.settings.deleteErrors.conflict');
  }
  return i18n.t('courses.settings.deleteErrors.generic');
}

/** Settings container for lifecycle operations on the current Course Cohort. */
@Component({
  selector: 'app-cohort-settings-page',
  standalone: true,
  imports: [
    CohortArchiveCardComponent,
    CourseAlertRulesComponent,
    CourseCohortFormModalComponent,
    ExternalGroupsPanelComponent,
    OverlayFocusDirective,
    RouterLink,
    CohortSettingsFormComponent,
    CohortParametersEditorComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericIcon,
    GenericConfirmModal,
    GenericModal,
    GenericSpinner,
    GenericStatusIcon,
    GenericTabs,
    TPipe,
  ],
  template: `
    <section class="settings-page" aria-labelledby="settings-title">
      <header class="page-header">
        <div>
          <div class="title-row">
            <h2 id="settings-title">{{ 'courses.settings.title' | t }}</h2>
            <generic-badge [tone]="statusTone()" appearance="soft" size="sm">
              {{ statusLabel() | t }}
            </generic-badge>
          </div>
          <p class="intro">{{ 'courses.settings.intro' | t }}</p>
        </div>
        <div class="header-actions">
          <div class="header-buttons">
            <generic-button
              variant="ghost"
              size="sm"
              [disabled]="isCloning()"
              (click)="openCloneModal()"
            >
              {{ 'courses.settings.clone' | t }}
            </generic-button>
            @if (isDraft()) {
              <generic-button
                variant="success"
                size="sm"
                [disabled]="activationDisabled()"
                [attr.aria-label]="'courses.settings.activate' | t"
                (click)="openConfirmation()"
              >
                {{ 'courses.settings.activate' | t }}
              </generic-button>
            }
          </div>
          @if (isDraft()) {
            @if (!canActivate()) {
              <span class="action-hint">{{ 'courses.settings.activateNoPermission' | t }}</span>
            } @else if (hasUnsavedChanges()) {
              <span class="action-hint">{{ 'courses.settings.activateUnsaved' | t }}</span>
            }
          }
        </div>
      </header>

      @if (readOnlyReason()) {
        <generic-callout tone="info" [title]="'courses.settings.readOnlyTitle' | t">
          <p>{{ readOnlyReason() }}</p>
        </generic-callout>
      }

      @if (cloneSuccess()) {
        <generic-callout tone="green" [title]="'courses.settings.clonedTitle' | t">
          <p>{{ cloneSuccess() }}</p>
        </generic-callout>
      }

      @if (cloneError()) {
        <generic-callout tone="red" [title]="'courses.settings.cloneErrorTitle' | t">
          <p>{{ cloneError() }}</p>
        </generic-callout>
      }

      @if (successMessage()) {
        <generic-callout tone="green" [title]="'courses.settings.activatedTitle' | t">
          <p>{{ successMessage() }}</p>
        </generic-callout>
      }

      @if (errorMessage()) {
        <generic-callout tone="red" [title]="'courses.settings.activateErrorTitle' | t">
          <p>{{ errorMessage() }}</p>
          <p class="error-help">
            {{
              (aiEnabled() ? 'courses.settings.activateHelpAi' : 'courses.settings.activateHelp')
                | t
            }}
          </p>
        </generic-callout>
      }

      @if (archiveSuccess()) {
        <generic-callout tone="green" [title]="'courses.settings.archivedTitle' | t">
          <p>{{ 'courses.settings.archivedBody' | t }}</p>
        </generic-callout>
      }

      @if (archiveError()) {
        <generic-callout tone="red" [title]="'courses.settings.archiveErrorTitle' | t">
          <p>{{ archiveError() }}</p>
        </generic-callout>
      }

      @if (deleteError()) {
        <generic-callout tone="red" [title]="'courses.settings.deleteErrorTitle' | t">
          <p>{{ deleteError() }}</p>
        </generic-callout>
      }

      <nav class="settings-tabs" [attr.aria-label]="'courses.settings.tabsAria' | t">
        <generic-tabs
          #tabs
          idPrefix="cohort-settings"
          [tabs]="settingsTabs()"
          [activeId]="activeTab()"
          (activeIdChange)="setActiveTab($event)"
        />
      </nav>

      @if (cohort(); as current) {
        <!-- Both panels stay rendered: switching tabs must not drop the unsaved settings. -->
        <div
          role="tabpanel"
          class="tab-panel"
          [id]="tabs.panelId('parameters')"
          [attr.aria-labelledby]="tabs.tabId('parameters')"
          [hidden]="activeTab() !== 'parameters'"
        >
          <app-cohort-parameters-editor
            [configuration]="parametersConfiguration()"
            [loading]="parametersResource.isLoading()"
            [error]="parametersError()"
            [readOnly]="readOnlyReason() !== ''"
            [saving]="isSavingParameters()"
            (saveRequested)="saveParameters($event)"
            (restoreRequested)="restoreParameter($event)"
            (retryRequested)="parametersResource.reload()"
          />
        </div>
        <!-- The course AI has its own page; this tab says what is there and opens it. -->
        <div
          role="tabpanel"
          class="tab-panel"
          [id]="tabs.panelId('ai')"
          [attr.aria-labelledby]="tabs.tabId('ai')"
          [hidden]="activeTab() !== 'ai'"
        >
          <section class="ai-tab" aria-labelledby="cohort-settings-ai-title">
            <h3 id="cohort-settings-ai-title">{{ 'courses.settings.aiTab.title' | t }}</h3>
            <p class="ai-tab-body">{{ 'courses.settings.aiTab.body' | t }}</p>
            <a genericButton variant="primary" routerLink="ai">
              {{ 'courses.settings.aiTab.open' | t }}
            </a>
          </section>
        </div>
        <div
          role="tabpanel"
          class="tab-panel"
          [id]="tabs.panelId('configuration')"
          [attr.aria-labelledby]="tabs.tabId('configuration')"
          [hidden]="activeTab() !== 'configuration'"
        >
          <app-cohort-settings-form
            [settings]="settings()"
            [initialStartDate]="current.startDate"
            [initialEndDate]="current.endDate"
            [courseBaseName]="current.courseBaseName"
            [readOnly]="readOnlyReason() !== ''"
            [submitting]="isSaving()"
            [connectedGroups]="connectedGroups()"
            [aiEnabled]="aiEnabled()"
            [aiCalibrationHint]="aiCalibrationHint()"
            [aiTurnOnBlocked]="aiTurnOnBlocked()"
            [saveError]="saveError()"
            [saveSuccess]="saveSuccess()"
            (saved)="save($event)"
          >
            <app-external-groups-panel
              settingsIntegrations
              [courseId]="current.id"
              [canConfigure]="readOnlyReason() === ''"
            />
            <app-course-alert-rules
              settingsIntegrations
              [courseId]="current.id"
              [canConfigure]="readOnlyReason() === ''"
            />

            <div settingsAi class="slot-stack">
              <div class="links">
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
        </div>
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
          <strong>{{ cohort()?.courseBaseName }}</strong>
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
          [submitting]="isCloning()"
          [requestError]="cloneError()"
          (cloneSubmitted)="onCloneSubmitted($event)"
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
  private readonly cohortList = inject(CohortFacade);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly externalGroups = inject(ExternalGroupsService);

  readonly cohort = this.facade.cohort;
  /** External groups of the cohort, read to summarize the integrations while closed. */
  private readonly groupsResource = this.externalGroups.watch(
    computed(() => this.cohort()?.id ?? ''),
  );
  /** Telegram and Discord groups that are ready to join. */
  readonly connectedGroups = computed(() => {
    const view = this.groupsResource.value();
    if (!view) return 0;
    return (
      Number(view.telegram_ready && !!view.telegram_join_url) +
      Number(view.discord_ready && !!view.discord_join_url)
    );
  });
  readonly settings = computed(() => readCohortSettings(this.cohort()?.settings));
  readonly activeTab = signal<CohortSettingsTab>('configuration');
  readonly settingsTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'configuration', label: this.i18n.t('courses.settings.tabs.settings') },
      { id: 'parameters', label: this.i18n.t('courses.settings.tabs.parameters') },
      { id: 'ai', label: this.i18n.t('courses.settings.tabs.ai') },
    ];
  });

  readonly isSaving = signal(false);
  readonly saveSuccess = signal(false);
  readonly saveError = signal('');

  readonly parametersResource = this.service.getCohortParametersResource(() => this.cohort()?.id);
  readonly parametersConfiguration = linkedSignal(() => this.parametersResource.value());
  readonly isSavingParameters = signal(false);
  readonly parametersMutationError = signal<string | null>(null);
  readonly parametersError = computed(
    () =>
      this.parametersMutationError() ?? this.parameterErrorMessage(this.parametersResource.error()),
  );

  readonly isConfirmationOpen = signal(false);
  readonly isActivating = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  readonly aiEnabled = computed(() => this.cohort()?.aiEnabled ?? true);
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
  readonly calibrationRequirement = computed<RequirementState>(() =>
    this.cohort()?.calibrationStatus === 'APPROVED' ? 'met' : 'unmet',
  );
  /**
   * The confirmation waits for every requirement that is known to be missing. A roster
   * that could not be checked does not block it: the backend still decides.
   */
  readonly confirmActivationDisabled = computed(
    () =>
      this.isActivating() ||
      this.rosterRequirement() === 'unmet' ||
      this.rosterRequirement() === 'checking' ||
      (this.aiEnabled() && this.calibrationRequirement() === 'unmet'),
  );

  /** Whether the cohort has a calibration that is not approved yet. */
  private readonly calibrationPending = computed(() => {
    const status = this.cohort()?.calibrationStatus;
    return !!status && status !== 'APPROVED';
  });
  /**
   * An active cohort cannot turn AI on until its calibration is approved; a draft can,
   * since the calibration is checked again when it is activated.
   */
  readonly aiTurnOnBlocked = computed(
    () => this.cohort()?.status === 'ACTIVE' && this.calibrationPending(),
  );
  /** Why AI needs the calibration in the current state, or an empty string when it is approved. */
  readonly aiCalibrationHint = computed(() => {
    this.i18n.lang();
    if (!this.calibrationPending()) return '';
    return this.i18n.t(
      this.aiTurnOnBlocked() ? 'courses.settings.aiBlockedActive' : 'courses.settings.aiBlocked',
    );
  });

  readonly isArchiveConfirmationOpen = signal(false);
  readonly isArchiving = signal(false);
  readonly archiveError = signal('');
  readonly archiveSuccess = signal(false);

  // Clone modal state
  readonly isCloneModalOpen = signal(false);
  readonly isCloning = signal(false);
  readonly cloneError = signal('');
  readonly cloneSuccess = signal('');
  readonly availableCourseBases = signal<CourseBaseResponse[]>([]);
  readonly availableProfessors = signal<ProfessorOption[]>([]);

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
    };
  });

  readonly endsInFuture = computed(() =>
    endsAfter(this.cohort()?.endDate, toLocalIsoDate(new Date())),
  );

  readonly isDraft = computed(() => this.cohort()?.status === 'DRAFT');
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
  /** Configuration form, when the configuration tab is shown. */
  private readonly settingsForm = viewChild(CohortSettingsFormComponent);
  /**
   * Whether the form holds changes that were not saved. Activation waits for them: it
   * uses the saved configuration, so an unsaved AI switch would not apply.
   */
  readonly hasUnsavedChanges = computed(() => this.settingsForm()?.hasChanges() ?? false);
  readonly activationDisabled = computed(
    () => !this.isDraft() || !this.canActivate() || this.isActivating() || this.hasUnsavedChanges(),
  );

  /** Why the form cannot be edited, or an empty string when it can. */
  readonly readOnlyReason = computed(() => {
    this.i18n.lang();
    if (this.cohort()?.status === 'ARCHIVED') {
      return this.i18n.t('courses.settings.readOnlyArchived');
    }
    if (!this.facade.canWrite()) {
      return this.i18n.t('courses.settings.readOnlyAccess');
    }
    return '';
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

  setActiveTab(tab: string): void {
    if (tab === 'configuration' || tab === 'parameters' || tab === 'ai') {
      this.activeTab.set(tab);
    }
  }

  openConfirmation(): void {
    if (this.activationDisabled()) return;
    this.errorMessage.set('');
    this.successMessage.set('');
    this.isConfirmationOpen.set(true);
  }

  closeConfirmation(): void {
    if (!this.isActivating()) {
      this.isConfirmationOpen.set(false);
    }
  }

  activateCohort(): void {
    const currentCohort = this.cohort();
    if (!currentCohort || this.activationDisabled()) return;

    this.isActivating.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.service
      .activateCourseCohort(currentCohort.id, this.aiEnabled())
      .pipe(finalize(() => this.isActivating.set(false)))
      .subscribe({
        next: activatedCohort => {
          this.isConfirmationOpen.set(false);
          this.successMessage.set(this.i18n.t('courses.settings.activatedBody'));
          this.facade.setCohort({
            ...currentCohort,
            ...activatedCohort,
            courseBaseName: activatedCohort.courseBaseName ?? currentCohort.courseBaseName,
            professorRole: currentCohort.professorRole,
          });
          this.cohortList.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.isConfirmationOpen.set(false);
          this.errorMessage.set(this.i18n.t(activationErrorKey(error)));
        },
      });
  }

  archiveCohort(): void {
    const currentCohort = this.cohort();
    if (!currentCohort || this.isArchiving()) return;

    this.isArchiving.set(true);
    this.archiveError.set('');
    this.archiveSuccess.set(false);

    this.service
      .archiveCourseCohort(currentCohort.id)
      .pipe(finalize(() => this.isArchiving.set(false)))
      .subscribe({
        next: archivedCohort => {
          this.isArchiveConfirmationOpen.set(false);
          this.archiveSuccess.set(true);
          this.facade.setCohort({
            ...currentCohort,
            ...archivedCohort,
            courseBaseName: archivedCohort.courseBaseName ?? currentCohort.courseBaseName,
            professorRole: currentCohort.professorRole,
          });
          this.cohortList.reload();
        },
        error: (error: unknown) => {
          this.isArchiveConfirmationOpen.set(false);
          const message = archiveErrorMessage(error);
          this.archiveError.set(this.i18n.t(message.key, message.params));
        },
      });
  }

  openCloneModal(): void {
    const current = this.cohort();
    if (!current) return;
    this.cloneError.set('');

    const bases$ = this.service.getInstitutionByName(DEFAULT_INSTITUTION_NAME).pipe(
      switchMap((institution: { id: string }) =>
        this.service.getCourseBasesByInstitution(institution.id),
      ),
      catchError(() => of([] as CourseBaseResponse[])),
    );

    const profs$ = this.service.getProfessors().pipe(catchError(() => of([] as ProfessorOption[])));

    forkJoin({ bases: bases$, profs: profs$ }).subscribe(({ bases, profs }) => {
      this.availableCourseBases.set(bases);
      this.availableProfessors.set(profs);
      this.isCloneModalOpen.set(true);
    });
  }

  closeCloneModal(): void {
    if (!this.isCloning()) {
      this.isCloneModalOpen.set(false);
    }
  }

  onCloneSubmitted(event: { originCohortId: string; payload: CloneCourseCohortRequest }): void {
    this.isCloning.set(true);
    this.cloneError.set('');
    this.service
      .cloneCourseCohort(event.originCohortId, event.payload)
      .pipe(finalize(() => this.isCloning.set(false)))
      .subscribe({
        next: cloned => {
          this.isCloneModalOpen.set(false);
          this.cloneSuccess.set(this.i18n.t('courses.settings.clonedBody'));
          this.cohortList.reload();
          this.leaveAllowed = true;
          void this.router.navigate(['/courses', cloned.id, 'general']);
        },
        error: (error: unknown) => {
          this.cloneError.set(this.i18n.t(configurationErrorKey(error)));
        },
      });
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
          void this.router.navigate(['/courses']);
        },
        error: (error: HttpErrorResponse) => {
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
          this.saveError.set(this.i18n.t(configurationErrorKey(error)));
        },
      });
  }

  saveParameters(payload: CohortParametersPatchRequest): void {
    const cohortId = this.cohort()?.id;
    const revision = this.parametersConfiguration()?.revision;
    if (!cohortId || revision === undefined || this.readOnlyReason() || this.isSavingParameters())
      return;

    this.isSavingParameters.set(true);
    this.parametersMutationError.set(null);
    this.service
      .patchCohortParameters(cohortId, revision, payload)
      .pipe(finalize(() => this.isSavingParameters.set(false)))
      .subscribe({
        next: configuration => {
          this.parametersConfiguration.set(configuration);
          this.parametersResource.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.parametersMutationError.set(this.parameterMutationErrorMessage(error));
          if (error.status === 409 || error.status === 428) this.parametersResource.reload();
        },
      });
  }

  restoreParameter(key: CourseParameterKey): void {
    const cohortId = this.cohort()?.id;
    const revision = this.parametersConfiguration()?.revision;
    if (!cohortId || revision === undefined || this.readOnlyReason() || this.isSavingParameters())
      return;

    this.isSavingParameters.set(true);
    this.parametersMutationError.set(null);
    this.service
      .restoreCohortParameter(cohortId, key, revision)
      .pipe(finalize(() => this.isSavingParameters.set(false)))
      .subscribe({
        next: configuration => {
          this.parametersConfiguration.set(configuration);
          this.parametersResource.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.parametersMutationError.set(this.parameterMutationErrorMessage(error));
          if (error.status === 409 || error.status === 428) this.parametersResource.reload();
        },
      });
  }

  private parameterErrorMessage(error: unknown): string | null {
    if (!error) return null;
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    if (status === 503) return this.i18n.t('courses.parameters.errors.unavailable');
    if (status === 403) return this.i18n.t('courses.parameters.errors.forbidden');
    return this.i18n.t('courses.parameters.errors.generic');
  }

  private parameterMutationErrorMessage(error: HttpErrorResponse): string {
    if (error.status === 400) return this.i18n.t('courses.parameters.errors.invalid');
    if (error.status === 403) return this.i18n.t('courses.parameters.errors.forbidden');
    if (error.status === 409) return this.i18n.t('courses.parameters.errors.conflict');
    if (error.status === 428) return this.i18n.t('courses.parameters.errors.revisionRequired');
    if (error.status === 503) return this.i18n.t('courses.parameters.errors.unavailable');
    return this.i18n.t('courses.parameters.errors.generic');
  }
}
