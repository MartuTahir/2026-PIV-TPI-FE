import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';

import { finalize } from 'rxjs';

import { GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortParametersPatchRequest } from '../../data-access/cohort-parameters.models';
import { cohortReadOnlyReasonKey } from '../../data-access/cohort-read-only';
import { CoursesService } from '../../data-access/courses.service';
import { CohortParametersEditorComponent } from '../../ui/cohort-parameters-editor/cohort-parameters-editor.component';

/** Status codes after which the revision is stale, so the configuration is read again. */
const STALE_REVISION_STATUSES = new Set([409, 428]);

/**
 * Course parameters of the current cohort, a tab of its own in the course navigation.
 * Each parameter is saved or restored on its own, so there is nothing pending on leave.
 */
@Component({
  selector: 'app-cohort-parameters-page',
  standalone: true,
  imports: [CohortParametersEditorComponent, GenericCallout, TPipe],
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
          [readOnly]="readOnlyReason() !== ''"
          [saving]="isSavingParameters()"
          [mutationSuccessVersion]="mutationSuccessVersion()"
          (saveRequested)="saveParameters($event)"
          (restoreRequested)="restoreParameter($event)"
          (retryRequested)="parametersResource.reload()"
        />
      }
    </section>
  `,
  styleUrl: './cohort-parameters-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParametersPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);

  readonly cohort = this.facade.cohort;

  readonly parametersResource = this.service.getCohortParametersResource(() => this.cohort()?.id);
  /** A failed load throws on value(), which would break the page instead of showing the error. */
  readonly parametersConfiguration = linkedSignal(() =>
    this.parametersResource.hasValue() ? this.parametersResource.value() : undefined,
  );
  readonly isSavingParameters = signal(false);
  /** Closes the child editor after a successful save or restore without remounting its table. */
  readonly mutationSuccessVersion = signal(0);
  readonly parametersMutationError = signal<string | null>(null);
  readonly parametersError = computed(
    () =>
      this.parametersMutationError() ?? this.parameterErrorMessage(this.parametersResource.error()),
  );

  /** Why the parameters cannot be edited, or an empty string when they can. */
  readonly readOnlyReason = computed(() => {
    this.i18n.lang();
    const key = cohortReadOnlyReasonKey(this.cohort()?.status, this.facade.canWrite());
    return key ? this.i18n.t(key) : '';
  });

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
          this.mutationSuccessVersion.update(version => version + 1);
          this.toast.success(this.i18n.t('courses.parameters.saveSuccessToast'));
        },
        error: (error: unknown) => this.onMutationError(error),
      });
  }

  restoreParameter(key: string): void {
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
          this.mutationSuccessVersion.update(version => version + 1);
          this.toast.success(this.i18n.t('courses.parameters.restoreSuccessToast'));
        },
        error: (error: unknown) => this.onMutationError(error),
      });
  }

  /** Problem+json failures arrive as an `ApiError`: its status is read with `httpStatusOf`. */
  private onMutationError(error: unknown): void {
    const status = httpStatusOf(error);
    this.parametersMutationError.set(this.parameterMutationErrorMessage(status));
    if (status !== null && STALE_REVISION_STATUSES.has(status)) this.parametersResource.reload();
  }

  private parameterErrorMessage(error: unknown): string | null {
    if (!error) return null;
    const status = httpStatusOf(error);
    if (status === 503) return this.i18n.t('courses.parameters.errors.unavailable');
    if (status === 403) return this.i18n.t('courses.parameters.errors.forbidden');
    return this.i18n.t('courses.parameters.errors.generic');
  }

  private parameterMutationErrorMessage(status: number | null): string {
    if (status === 400) return this.i18n.t('courses.parameters.errors.invalid');
    if (status === 403) return this.i18n.t('courses.parameters.errors.forbidden');
    if (status === 409) return this.i18n.t('courses.parameters.errors.conflict');
    if (status === 428) return this.i18n.t('courses.parameters.errors.revisionRequired');
    if (status === 503) return this.i18n.t('courses.parameters.errors.unavailable');
    return this.i18n.t('courses.parameters.errors.generic');
  }
}
