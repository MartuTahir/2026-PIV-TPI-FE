import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../../../core/services/permissions.service';

import { ReportConfig, ReportRunRequest } from '../../../../data-access/reports.models';
import { configRunRequest } from '../../data-access/report-builder.models';
import { ReportBuilderService } from '../../data-access/report-builder.service';
import { ReportConfigFormComponent } from '../../ui/report-config-form/report-config-form.component';
import { ReportResultsComponent } from '../../ui/report-results/report-results.component';

/** Shown when the run fails and the backend sent no ErrorApi message. */
export const RUN_FAILED_MESSAGE = 'No se pudo generar el reporte.';

/**
 * Smart page of the dynamic report builder (US-15 phase 2, 15-T8). It loads
 * the metrics catalog, turns the form's definition into a run request and
 * pages the result through the backend.
 */
@Component({
  selector: 'app-report-builder-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    ReportConfigFormComponent,
    ReportResultsComponent,
  ],
  templateUrl: './report-builder-page.component.html',
  styleUrl: './report-builder-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportBuilderPageComponent {
  private readonly reportBuilder = inject(ReportBuilderService);
  private readonly permissions = inject(PermissionsService);

  /** Only ADMIN may leave the course empty and read the whole platform. */
  readonly requiresCourse = !this.permissions.can('editGlobalConfig');

  readonly metricsResource = this.reportBuilder.metricsResource();

  // value() throws while a resource is in error, so it is only read once hasValue() says so.
  readonly metrics = computed(() =>
    this.metricsResource.hasValue() ? this.metricsResource.value() : [],
  );

  /** Current request; undefined until the first run, so nothing is sent on load. */
  readonly runRequest = signal<ReportRunRequest | undefined>(undefined);

  readonly runResource = this.reportBuilder.runResource(this.runRequest);

  readonly running = computed(() => this.runResource.isLoading());

  /** Last successful page; undefined while nothing ran or the last run failed. */
  readonly result = computed(() =>
    this.runResource.hasValue() ? this.runResource.value() : undefined,
  );

  /** Message of the last failed run: the backend ErrorApi message when there is one. */
  readonly runError = computed(() => {
    const error = this.runResource.error();
    return error ? errorMessage(error) : null;
  });

  onConfigSubmitted(config: ReportConfig): void {
    this.runRequest.set(configRunRequest(config));
  }

  onPageRequested(page: number): void {
    this.runRequest.update(request => (request ? { ...request, page } : request));
  }
}

/**
 * Reads the ErrorApi message of a failed run (e.g. a period longer than the
 * backend allows), falling back to a generic message.
 */
function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    if (typeof body === 'object' && body !== null && 'message' in body) {
      const message = body.message;
      if (typeof message === 'string' && message.trim() !== '') {
        return message;
      }
    }
  }
  return RUN_FAILED_MESSAGE;
}
