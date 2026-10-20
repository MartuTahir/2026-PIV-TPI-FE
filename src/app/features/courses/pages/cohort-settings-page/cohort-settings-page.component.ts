import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { catchError, finalize, forkJoin, of, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericModal,
  GenericSpinner,
  GenericSwitch,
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
import { CourseAlertRulesComponent } from '../../../notifications/ui/course-alert-rules/course-alert-rules.component';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import { CohortSettingsFormComponent } from '../../ui/cohort-settings-form/cohort-settings-form.component';
import { CohortParametersEditorComponent } from '../../ui/cohort-parameters-editor/cohort-parameters-editor.component';
import {
  CourseCohortFormModalComponent,
  ProfessorOption,
} from '../../ui/course-cohort-form-modal/course-cohort-form-modal.component';

const DEFAULT_INSTITUTION_NAME = 'Universidad Tecnológica Nacional';

type CohortSettingsTab = 'configuration' | 'parameters';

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
    GenericCallout,
    GenericIcon,
    GenericModal,
    GenericSpinner,
    GenericSwitch,
    GenericTabs,
    TPipe,
  ],
  template: `
    <section class="settings-page" aria-labelledby="settings-title">
      <header class="page-header">
        <div>
          <h2 id="settings-title">{{ 'courses.settings.title' | t }}</h2>
          <p class="intro">{{ 'courses.settings.intro' | t }}</p>
        </div>
        <generic-badge [tone]="statusTone()" appearance="solid" size="sm">
          {{ statusLabel() | t }}
        </generic-badge>
      </header>

      @if (readOnlyReason()) {
        <generic-callout tone="neutral" [title]="'courses.settings.readOnlyTitle' | t">
          <p>{{ readOnlyReason() }}</p>
        </generic-callout>
      }

      @if (saveSuccess()) {
        <generic-callout tone="green" [title]="'courses.settings.savedTitle' | t">
          <p>{{ 'courses.settings.savedBody' | t }}</p>
        </generic-callout>
      }

      @if (saveError()) {
        <generic-callout tone="red" [title]="'courses.settings.saveErrorTitle' | t">
          <p>{{ saveError() }}</p>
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

      @if (aiMessage()) {
        <generic-callout tone="green" [title]="aiMessage() | t">
          <p>{{ 'courses.settings.aiSavedBody' | t }}</p>
        </generic-callout>
      }

      @if (aiError()) {
        <generic-callout tone="red" [title]="'courses.settings.aiErrorTitle' | t">
          <p>{{ aiError() }}</p>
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
          [tabs]="settingsTabs()"
          [activeId]="activeTab()"
          (activeIdChange)="setActiveTab($event)"
        />
      </nav>

      @if (cohort(); as current) {
        @if (activeTab() === 'parameters') {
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
        } @else {
          <div class="settings-content-grid">
            <!-- Columna principal (izquierda): Formulario de ajustes + Grupos Externos -->
            <div class="settings-form-column">
              <app-cohort-settings-form
                [settings]="settings()"
                [initialStartDate]="current.startDate"
                [initialEndDate]="current.endDate"
                [courseBaseName]="current.courseBaseName"
                [readOnly]="readOnlyReason() !== ''"
                [submitting]="isSaving()"
                (saved)="save($event)"
              />
              <app-external-groups-panel
                [courseId]="current.id"
                [canConfigure]="readOnlyReason() === ''"
              />
              <app-course-alert-rules
                [courseId]="current.id"
                [canConfigure]="readOnlyReason() === ''"
              />
            </div>

            <!-- Columna lateral (derecha): Acciones, IA, Activación, Archivo -->
            <div class="settings-side-column">
              <!-- Acciones rápidas (Clonar curso y Dar de baja borrador) -->
              <article class="side-card actions-card">
                <div class="card-title">
                  <generic-icon name="sliders" [size]="20" />
                  <h3>{{ 'courses.settings.actionsTitle' | t }}</h3>
                </div>
                <p class="card-desc">{{ 'courses.settings.actionsDesc' | t }}</p>

                <div class="actions-group">
                  <generic-button
                    variant="secondary"
                    size="sm"
                    [disabled]="isCloning()"
                    (click)="openCloneModal()"
                  >
                    {{ 'courses.settings.clone' | t }}
                  </generic-button>

                  @if (cohort()?.status !== 'ARCHIVED' && facade.canWrite()) {
                    <generic-button
                      variant="danger"
                      size="sm"
                      [disabled]="isDeleting()"
                      (click)="openDeleteModal()"
                    >
                      {{ 'courses.settings.delete' | t }}
                    </generic-button>
                  }
                </div>
              </article>

              <!-- Tarjeta Activación -->
              <article class="side-card activation-card">
                <div class="card-title">
                  <generic-icon name="check" [size]="20" />
                  <h3>{{ 'courses.settings.activationTitle' | t }}</h3>
                </div>
                <p class="card-desc activation-copy">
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
                  class="requirements"
                  [attr.aria-label]="'courses.settings.requirementsAria' | t"
                >
                  <li>{{ 'courses.settings.requirements.draft' | t }}</li>
                  <li>{{ 'courses.settings.requirements.roster' | t }}</li>
                  @if (aiEnabled()) {
                    <li>
                      {{ 'courses.settings.requirements.calibration' | t }}
                      <a class="ai-link" routerLink="calibration">
                        {{ 'courses.calibration.settingsLink' | t }}
                      </a>
                    </li>
                  }
                </ul>

                <div class="card-footer-action">
                  <generic-button
                    variant="success"
                    size="sm"
                    [disabled]="activationDisabled()"
                    [attr.aria-label]="'courses.settings.activate' | t"
                    (click)="openConfirmation()"
                  >
                    {{ 'courses.settings.activate' | t }}
                  </generic-button>

                  @if (!canActivate()) {
                    <span class="action-hint">
                      {{ 'courses.settings.activateNoPermission' | t }}
                    </span>
                  } @else if (!isDraft()) {
                    <span class="action-hint">{{ 'courses.settings.notDraft' | t }}</span>
                  }
                </div>
              </article>

              <!-- Tarjeta Inteligencia Artificial -->
              <article class="side-card ai-card">
                <div class="card-title">
                  <generic-icon name="star" [size]="20" [label]="'courses.settings.aiTitle' | t" />
                  <h3>{{ 'courses.settings.aiTitle' | t }}</h3>
                </div>
                <p class="card-desc">{{ 'courses.settings.aiDesc' | t }}</p>

                <div class="card-footer-action">
                  <generic-switch
                    [label]="'courses.settings.aiSwitch' | t"
                    [(checked)]="aiSwitch"
                    [disabled]="
                      readOnlyReason() !== '' ||
                      isSavingAi() ||
                      (aiBlockedReason() !== '' && !aiSwitch())
                    "
                    (checkedChange)="toggleAi($event)"
                  />

                  @if (aiBlockedReason()) {
                    <span class="action-hint ai-blocked-hint">{{ aiBlockedReason() }}</span>
                  }
                </div>
                <a class="ai-link" routerLink="ai">{{ 'courses.settings.aiKeysLink' | t }} →</a>
                <a class="ai-link" routerLink="calibration">
                  {{ 'courses.calibration.settingsLink' | t }} →
                </a>
              </article>

              <!-- Tarjeta Archivo -->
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
            </div>
          </div>
        }
      }

      <generic-modal
        [(open)]="isConfirmationOpen"
        [title]="'courses.settings.activateModalTitle' | t"
        [subtitle]="'courses.settings.activateModalSubtitle' | t"
        size="md"
        [dismissable]="!isActivating()"
        [closeLabel]="'courses.archive.closeConfirmation' | t"
      >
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
          <generic-button variant="green" [disabled]="isActivating()" (click)="activateCohort()">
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
      <generic-modal
        [(open)]="isDeleteModalOpen"
        [title]="'courses.settings.deleteModalTitle' | t"
        [subtitle]="'courses.settings.deleteModalSubtitle' | t"
        size="sm"
        [dismissable]="!isDeleting()"
      >
        <p class="modal-message">
          {{ 'courses.settings.deleteQuestion' | t }}
          <strong>{{ cohortName() }}</strong>
          ?
        </p>
        <div footer class="modal-actions">
          <generic-button variant="ghost" [disabled]="isDeleting()" (click)="closeDeleteModal()">
            {{ 'courses.common.cancel' | t }}
          </generic-button>
          <generic-button
            variant="danger"
            [disabled]="isDeleting()"
            (click)="confirmDeactivateDraft()"
          >
            {{
              (isDeleting() ? 'courses.settings.deleting' : 'courses.settings.deleteModalTitle') | t
            }}
          </generic-button>
        </div>
      </generic-modal>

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
  styles: `
    .ai-link {
      align-self: flex-start;
      font-size: var(--fs-small);
      color: var(--tpi-primary);
    }

    .ai-link:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    :host {
      display: block;
    }

    .settings-page {
      display: grid;
      gap: 1.25rem;
      width: 100%;
      max-width: 100%;
    }

    h2,
    h3,
    p {
      margin: 0;
    }

    h2 {
      margin-bottom: 0.25rem;
      font-size: var(--fs-h2);
      font-weight: 700;
      color: var(--tpi-text);
      letter-spacing: -0.01em;
    }

    .intro {
      color: var(--tpi-text-secondary);
      font-size: 0.9rem;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
    }

    .settings-content-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 350px;
      gap: 1.5rem;
      align-items: start;
    }

    @media (max-width: 960px) {
      .settings-content-grid {
        grid-template-columns: 1fr;
      }
    }

    .settings-form-column {
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
      padding: 1.25rem 1.5rem;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
      box-sizing: border-box;
    }

    .settings-side-column {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .side-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
      background: var(--tpi-surface);
    }

    .card-title {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .card-title h3 {
      font-size: 1.05rem;
      color: var(--tpi-text);
      margin: 0;
    }

    .card-desc {
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
      margin: 0;
    }

    .actions-group {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
      margin-top: 0.25rem;
    }

    .card-footer-action {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }

    .requirements {
      display: grid;
      gap: 0.35rem;
      margin: 0.5rem 0 0;
      padding-left: 1.25rem;
      font-size: 0.85rem;
      color: var(--tpi-text);
    }

    .action-hint {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
    }

    .ai-blocked-hint {
      color: var(--tpi-danger);
    }

    .modal-message {
      line-height: 1.5;
      margin: 0;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .loading-label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .error-help {
      margin-top: 0.4rem;
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
    }

    @media (max-width: 64rem) {
      .settings-content-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSettingsPageComponent {
  protected readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly cohortList = inject(CohortFacade);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  readonly cohort = this.facade.cohort;
  readonly settings = computed(() => readCohortSettings(this.cohort()?.settings));
  readonly activeTab = signal<CohortSettingsTab>('configuration');
  readonly settingsTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'configuration', label: this.i18n.t('courses.settings.tabs.configuration') },
      { id: 'parameters', label: this.i18n.t('courses.settings.tabs.parameters') },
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
  /** Why AI cannot be turned on, or an empty string when it can. */
  readonly aiBlockedReason = computed(() => {
    this.i18n.lang();
    const current = this.cohort();
    if (!current || this.aiEnabled()) return '';
    if (current.calibrationStatus && current.calibrationStatus !== 'APPROVED') {
      return this.i18n.t('courses.settings.aiBlocked');
    }
    return '';
  });
  /** Value shown by the AI switch; follows the cohort and is reset when a change fails. */
  readonly aiSwitch = linkedSignal(() => this.aiEnabled());
  readonly isSavingAi = signal(false);
  readonly aiMessage = signal('');
  readonly aiError = signal('');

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
  readonly activationDisabled = computed(
    () => !this.isDraft() || !this.canActivate() || this.isActivating(),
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

  setActiveTab(tab: string): void {
    if (tab === 'configuration' || tab === 'parameters') {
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

  /** Turns the AI usage of the cohort on or off. */
  toggleAi(enabled: boolean): void {
    const cohortId = this.cohort()?.id;
    if (!cohortId || this.readOnlyReason() || enabled === this.aiEnabled()) return;
    if (enabled && this.aiBlockedReason()) {
      this.aiSwitch.set(false);
      return;
    }

    this.isSavingAi.set(true);
    this.aiMessage.set('');
    this.aiError.set('');
    this.service
      .updateCohortConfiguration(cohortId, { aiEnabled: enabled })
      .pipe(finalize(() => this.isSavingAi.set(false)))
      .subscribe({
        next: updated => {
          this.facade.applyConfiguration(updated);
          this.aiMessage.set(
            updated.aiEnabled ? 'courses.settings.aiEnabled' : 'courses.settings.aiDisabled',
          );
        },
        error: (error: unknown) => {
          this.aiSwitch.set(this.aiEnabled());
          this.aiError.set(this.i18n.t(configurationErrorKey(error)));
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

  closeDeleteModal(): void {
    if (!this.isDeleting()) {
      this.isDeleteModalOpen.set(false);
    }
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
