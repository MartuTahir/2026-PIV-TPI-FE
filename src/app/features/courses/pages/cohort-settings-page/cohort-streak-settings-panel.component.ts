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

import { GenericCallout, GenericPageLoading } from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { cohortReadOnlyReasonKey } from '../../data-access/cohort-read-only';
import { CohortStreakSettings } from '../../data-access/course-streaks.models';
import { CourseStreaksService } from '../../data-access/course-streaks.service';
import { streakSettingsDraft, streakSettingsPayload } from '../../data-access/course-streaks.view';
import {
  courseErrorMessage,
  errorStatus,
  invalidFieldsOf,
} from '../../data-access/http-error.utils';
import { CohortStreakSettingsEditorComponent } from '../../ui/cohort-streak-settings-editor/cohort-streak-settings-editor.component';

/**
 * Goals and streaks of the current cohort, a section of the settings screen. It loads and saves
 * the streak settings as one complete, guarded configuration, apart from the settings form.
 */
@Component({
  selector: 'app-cohort-streak-settings-panel',
  standalone: true,
  imports: [
    CohortStreakSettingsEditorComponent,
    ErrorStateComponent,
    GenericCallout,
    GenericPageLoading,
    TPipe,
  ],
  template: `
    <div class="streak-settings">
      @if (readOnlyReason()) {
        <generic-callout tone="info" [title]="'courses.settings.readOnlyTitle' | t">
          <p>{{ readOnlyReason() }}</p>
        </generic-callout>
      }
      @if (resource.isLoading()) {
        <generic-page-loading [title]="'courses.streaks.settings.loading' | t" [level]="3" />
      } @else if (resource.error()) {
        <app-error-state
          [title]="'courses.streaks.settings.errorTitle' | t"
          [description]="loadError()"
          [retryLabel]="retryAllowed() ? ('common.actions.retry' | t) : null"
          (retry)="resource.reload()"
        />
      } @else if (settings(); as current) {
        <app-cohort-streak-settings-editor
          [settings]="current"
          [readOnly]="readOnly()"
          [saving]="saving()"
          [mutationError]="mutationError()"
          [serverFields]="serverFields()"
          (changed)="clearFeedback()"
          (save)="save($event)"
        />
      }
      <p role="status">{{ saved() ? ('courses.streaks.settings.saved' | t) : '' }}</p>
    </div>
  `,
  styleUrl: './cohort-streak-settings-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortStreakSettingsPanelComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly service = inject(CourseStreaksService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissions = inject(PermissionsService);
  private readonly editor = viewChild(CohortStreakSettingsEditorComponent);

  private readonly cohort = this.facade.cohort;
  private readonly canConfigure = computed(() => this.permissions.can('configureCohortParameters'));

  /** Why the streaks cannot be edited, or an empty string when they can. */
  readonly readOnlyReason = computed(() => {
    this.i18n.lang();
    const hasWriteRole = this.canConfigure() && this.facade.hasWriteRole();
    const key = cohortReadOnlyReasonKey(this.cohort()?.status, hasWriteRole);
    return key ? this.i18n.t(key) : '';
  });
  /** Whether the streaks are locked, also while the cohort reloads (which shows no reason). */
  readonly readOnly = computed(() => !(this.canConfigure() && this.facade.canWrite()));
  readonly resource = this.service.settingsResource(() =>
    this.canConfigure() ? this.cohort()?.id : undefined,
  );
  readonly settings = linkedSignal(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly mutationError = signal('');
  readonly serverFields = signal<ReadonlySet<string>>(new Set());
  readonly loadError = computed(() => this.errorMessage(this.resource.error()));
  readonly retryAllowed = computed(() => ![403, 404].includes(errorStatus(this.resource.error())));

  /** Unsaved streak changes that leaving the page would lose. */
  readonly dirty = computed(
    () => (this.editor()?.dirty() ?? false) && !this.readOnly() && !this.saving(),
  );

  save(payload: CohortStreakSettings): void {
    const id = this.cohort()?.id;
    if (
      !id ||
      !this.settings() ||
      this.readOnly() ||
      this.saving() ||
      !streakSettingsPayload(streakSettingsDraft(payload))
    )
      return;
    this.saving.set(true);
    this.clearFeedback();
    this.service
      .saveSettings(id, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: settings => {
          if (this.cohort()?.id !== id) return;
          this.settings.set(settings);
          this.saved.set(true);
        },
        error: (error: unknown) => {
          if (this.cohort()?.id !== id) return;
          this.mutationError.set(this.errorMessage(error));
          this.serverFields.set(invalidFieldsOf(error));
        },
      });
  }

  clearFeedback(): void {
    this.saved.set(false);
    this.mutationError.set('');
    this.serverFields.set(new Set());
  }

  private errorMessage(error: unknown): string {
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
}
