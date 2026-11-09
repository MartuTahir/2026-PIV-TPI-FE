import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { finalize } from 'rxjs';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericDisclosure,
  GenericPageLoading,
  GenericStatusIcon,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortParametersPatchRequest } from '../../data-access/cohort-parameters.models';
import { cohortReadOnlyReasonKey } from '../../data-access/cohort-read-only';
import { CoursesService } from '../../data-access/courses.service';
import { CohortStreakSettings } from '../../data-access/course-streaks.models';
import { CourseStreaksService } from '../../data-access/course-streaks.service';
import { streakSettingsDraft, streakSettingsPayload } from '../../data-access/course-streaks.view';
import { CohortStreakSettingsEditorComponent } from '../../ui/cohort-streak-settings-editor/cohort-streak-settings-editor.component';
import {
  courseCodeMessage,
  courseErrorMessage,
  errorStatus,
  invalidFieldsOf,
} from '../../data-access/http-error.utils';
import { CohortParametersEditorComponent } from '../../ui/cohort-parameters-editor/cohort-parameters-editor.component';

/** Status codes after which the revision is stale, so the configuration is read again. */
const STALE_REVISION_STATUSES = new Set([409, 428]);

/**
 * Course parameters of the current cohort, a tab of its own in the course navigation.
<<<<<<< HEAD
 * Parameters save individually; streak settings save as one complete, guarded configuration.
=======
 * Parameters save individually. The goals and streaks live among the course settings.
>>>>>>> origin/develop
 */
@Component({
  selector: 'app-cohort-parameters-page',
  standalone: true,
  imports: [
    CohortParametersEditorComponent,
    CohortStreakSettingsEditorComponent,
    ErrorStateComponent,
    GenericButtonStyle,
    GenericCallout,
    GenericDisclosure,
    GenericPageLoading,
    GenericStatusIcon,
    GenericTooltip,
    TPipe,
  ],
  template: `
    <section class="parameters-page">
      @if (readOnlyReason()) {
        <generic-callout tone="info" [title]="'courses.settings.readOnlyTitle' | t">
          <p>{{ readOnlyReason() }}</p>
        </generic-callout>
      }

      @if (cohort()) {
        <app-cohort-parameters-editor
          [configuration]="parametersConfiguration()"
          [loading]="parametersResource.isLoading()"
          [error]="parametersError()"
          [mutationError]="parametersMutationError()"
          [readOnly]="readOnly()"
          [saving]="isSavingParameters()"
          [mutationSuccessVersion]="mutationSuccessVersion()"
          (saveRequested)="saveParameters($event)"
          (restoreRequested)="restoreParameter($event)"
          (retryRequested)="parametersResource.reload()"
        />
        @if (canConfigureStreaks()) {
          <div class="streak-settings">
            <generic-disclosure
              [title]="'courses.streaks.settings.title' | t"
              [summary]="'courses.streaks.settings.disclosureSummary' | t"
              [open]="streakSettingsOpen()"
              (openChange)="streakSettingsOpen.set($event)"
            >
              <generic-tooltip
                disclosureActions
                [text]="'courses.streaks.progress.description' | t"
                position="right"
              >
                <button
                  type="button"
                  genericButton
                  variant="quiet"
                  size="sm"
                  iconOnly
                  [attr.aria-label]="'courses.streaks.settings.helpAria' | t"
                >
                  <generic-status-icon tone="info" [size]="18" />
                </button>
              </generic-tooltip>
              @if (streakReadOnlyReason()) {
                <generic-callout tone="info" [title]="'courses.settings.readOnlyTitle' | t">
                  <p>{{ streakReadOnlyReason() }}</p>
                </generic-callout>
              }
              @if (streakResource.isLoading()) {
                <generic-page-loading
                  [title]="'courses.streaks.settings.loading' | t"
                  [level]="3"
                />
              } @else if (streakResource.error()) {
                <app-error-state
                  [title]="'courses.streaks.settings.errorTitle' | t"
                  [description]="streakLoadError()"
                  [retryLabel]="streakRetryAllowed() ? ('common.actions.retry' | t) : null"
                  (retry)="streakResource.reload()"
                />
              } @else if (streakSettings(); as settings) {
                <app-cohort-streak-settings-editor
                  [settings]="settings"
                  [readOnly]="!!streakReadOnlyReason()"
                  [saving]="streakSaving()"
                  [mutationError]="streakMutationError()"
                  [serverFields]="streakServerFields()"
                  (changed)="clearStreakFeedback()"
                  (invalidSubmitted)="streakSettingsOpen.set(true)"
                  (save)="saveStreakSettings($event)"
                />
              }
              <p role="status">{{ streakSaved() ? ('courses.streaks.settings.saved' | t) : '' }}</p>
            </generic-disclosure>
          </div>
        }
      }
    </section>
  `,
  styleUrl: './cohort-parameters-page.component.css',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParametersPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);

  private readonly streakService = inject(CourseStreaksService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissions = inject(PermissionsService);
  private readonly streakEditor = viewChild(CohortStreakSettingsEditorComponent);

  readonly cohort = this.facade.cohort;
<<<<<<< HEAD
  readonly canConfigureStreaks = computed(() => this.permissions.can('configureCohortStreaks'));
  readonly streakSettingsOpen = signal(false);
  readonly streakReadOnlyReason = computed(() => {
    this.i18n.lang();
    const canWrite =
      this.canConfigureStreaks() &&
      (this.permissions.can('administerCohortStreaks') || this.facade.canWrite());
    const key = cohortReadOnlyReasonKey(this.cohort()?.status, canWrite);
    return key ? this.i18n.t(key) : '';
  });
  readonly streakResource = this.streakService.settingsResource(() =>
    this.canConfigureStreaks() ? this.cohort()?.id : undefined,
  );
  readonly streakSettings = linkedSignal(() =>
    this.streakResource.hasValue() ? this.streakResource.value() : undefined,
  );
  readonly streakSaving = signal(false);
  readonly streakSaved = signal(false);
  readonly streakMutationError = signal('');
  readonly streakServerFields = signal<ReadonlySet<string>>(new Set());
  readonly streakLoadError = computed(() => this.streakErrorMessage(this.streakResource.error()));
  readonly streakRetryAllowed = computed(
    () => ![403, 404].includes(errorStatus(this.streakResource.error())),
  );

  saveStreakSettings(payload: CohortStreakSettings): void {
    const id = this.cohort()?.id;
    if (
      !id ||
      !this.streakSettings() ||
      this.streakReadOnlyReason() ||
      this.streakSaving() ||
      !streakSettingsPayload(streakSettingsDraft(payload))
    )
      return;
    this.streakSaving.set(true);
    this.clearStreakFeedback();
    this.streakService
      .saveSettings(id, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.streakSaving.set(false)),
      )
      .subscribe({
        next: settings => {
          if (this.cohort()?.id !== id) return;
          this.streakSettings.set(settings);
          this.streakSaved.set(true);
        },
        error: (error: unknown) => {
          if (this.cohort()?.id !== id) return;
          this.streakMutationError.set(this.streakErrorMessage(error));
          this.streakServerFields.set(invalidFieldsOf(error));
        },
      });
  }

  clearStreakFeedback(): void {
    this.streakSaved.set(false);
    this.streakMutationError.set('');
    this.streakServerFields.set(new Set());
  }

  canLeave(): boolean | Promise<boolean> {
    if (this.streakSaving()) return false;
    return this.streakEditor()?.canLeave() ?? true;
  }

  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.streakEditor()?.dirty() && !this.streakReadOnlyReason()) event.preventDefault();
  }

  private streakErrorMessage(error: unknown): string {
    if (!error) return '';
    this.i18n.lang();
    return courseErrorMessage(error, this.i18n, {
      fallbackKey: 'courses.streaks.errors.generic',
      byStatus: {
        400: 'courses.streaks.errors.invalid',
        403: 'courses.streaks.errors.forbidden',
        404: 'courses.streaks.errors.notFound',
      },
    });
  }

=======
>>>>>>> origin/develop
  readonly parametersResource = this.service.getCohortParametersResource(() => this.cohort()?.id);
  /** A failed load throws on value(), which would break the page instead of showing the error. */
  readonly parametersConfiguration = linkedSignal(() =>
    this.parametersResource.hasValue() ? this.parametersResource.value() : undefined,
  );
  readonly isSavingParameters = signal(false);
  /** Closes the child editor after a successful save or restore without remounting its table. */
  readonly mutationSuccessVersion = signal(0);
  /** A failed save or restore: shown in the editor's drawer, never in place of the table. */
  readonly parametersMutationError = signal<string | null>(null);
  /** A failed load: replaces the table. */
  readonly parametersError = computed(() =>
    this.parameterErrorMessage(this.parametersResource.error()),
  );

  /** Why the parameters cannot be edited, or an empty string when they can. */
  readonly readOnlyReason = computed(() => {
    this.i18n.lang();
    const key = cohortReadOnlyReasonKey(this.cohort()?.status, this.facade.hasWriteRole());
    return key ? this.i18n.t(key) : '';
  });
  /** Whether the parameters are locked, also while the cohort reloads (which shows no reason). */
  readonly readOnly = computed(() => !this.facade.canWrite());

  saveParameters(payload: CohortParametersPatchRequest): void {
    const cohortId = this.cohort()?.id;
    const revision = this.parametersConfiguration()?.revision;
    if (!cohortId || revision === undefined || this.readOnly() || this.isSavingParameters()) return;

    this.isSavingParameters.set(true);
    this.parametersMutationError.set(null);
    this.service
      .patchCohortParameters(cohortId, revision, payload)
      .pipe(finalize(() => this.isSavingParameters.set(false)))
      .subscribe({
        next: configuration => {
          this.parametersConfiguration.set(configuration);
          this.mutationSuccessVersion.update(version => version + 1);
          this.toast.success(this.i18n.t('courses.parameters.saveSuccessToast'));
        },
        error: (error: unknown) => this.onMutationError(error),
      });
  }

  restoreParameter(key: string): void {
    const cohortId = this.cohort()?.id;
    const revision = this.parametersConfiguration()?.revision;
    if (!cohortId || revision === undefined || this.readOnly() || this.isSavingParameters()) return;

    this.isSavingParameters.set(true);
    this.parametersMutationError.set(null);
    this.service
      .restoreCohortParameter(cohortId, key, revision)
      .pipe(finalize(() => this.isSavingParameters.set(false)))
      .subscribe({
        next: configuration => {
          this.parametersConfiguration.set(configuration);
          this.mutationSuccessVersion.update(version => version + 1);
          this.toast.success(this.i18n.t('courses.parameters.restoreSuccessToast'));
        },
        error: (error: unknown) => this.onMutationError(error),
      });
  }

  // The interceptor rethrows the answer as an `ApiError`: the status is read with `errorStatus`,
  // which also covers a raw `HttpErrorResponse`.
  private onMutationError(error: unknown): void {
    this.parametersMutationError.set(this.parameterMutationErrorMessage(error));
    if (STALE_REVISION_STATUSES.has(errorStatus(error))) this.parametersResource.reload();
  }

  private parameterErrorMessage(error: unknown): string | null {
    if (!error) return null;
    const status = errorStatus(error);
    if (status === 503) return this.i18n.t('courses.parameters.errors.unavailable');
    if (status === 403) return this.i18n.t('courses.parameters.errors.forbidden');
    return this.i18n.t('courses.parameters.errors.loadGeneric');
  }

  private parameterMutationErrorMessage(error: unknown): string {
    const specific = courseCodeMessage(error, this.i18n);
    if (specific) return specific;
    const status = errorStatus(error);
    if (status === 400) return this.i18n.t('courses.parameters.errors.invalid');
    if (status === 403) return this.i18n.t('courses.parameters.errors.forbidden');
    if (status === 409) return this.i18n.t('courses.parameters.errors.conflict');
    if (status === 428) return this.i18n.t('courses.parameters.errors.revisionRequired');
    if (status === 503) return this.i18n.t('courses.parameters.errors.unavailable');
    return this.i18n.t('courses.parameters.errors.generic');
  }
}
