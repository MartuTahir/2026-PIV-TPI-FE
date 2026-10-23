import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { PermissionsService } from '../../../../../../core/services/permissions.service';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { redactTechnicalIds } from '../../../../utils/redact-technical-ids.util';
import { userErrorMessage } from '../../../../utils/user-error-message.util';
import {
  ReportConfig,
  ReportRunRequest,
  ReportTemplate,
} from '../../../../data-access/reports.models';
import {
  TemplateSaveRequest,
  configRunRequest,
  newTemplate,
  rowsLabel,
} from '../../data-access/report-builder.models';
import { ReportExportSectionComponent } from '../../../07-admin-dashboard-shell/pages/report-export-section/report-export-section.component';
import { ReportBuilderService } from '../../data-access/report-builder.service';
import { REPORT_BUILDER_HELP_TOPICS } from '../../help-topics';
import { ReportConfigFormComponent } from '../../ui/report-config-form/report-config-form.component';
import { ReportResultsComponent } from '../../ui/report-results/report-results.component';

/** Shown when the run fails and the backend sent no ErrorApi message. */
export const RUN_FAILED_MESSAGE = 'No se pudo generar el reporte.';

/** Shown when saving a template fails and the backend sent no ErrorApi message. */
export const SAVE_FAILED_MESSAGE = 'No se pudo guardar la plantilla.';

/**
 * Smart page of the dynamic report builder (US-15 phase 2, 15-T8). It loads
 * the metrics catalog and the caller's templates, turns the form's definition
 * into a run request, pages the result through the backend, loads a template
 * into the form and saves definitions as templates.
 */
@Component({
  selector: 'app-report-builder-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericTabs,
    GenericTitle,
    GenericEmptyState,
    GenericSpinner,
    GenericSkeleton,
    HelpHintComponent,
    ReportConfigFormComponent,
    ReportExportSectionComponent,
    ReportResultsComponent,
    TPipe,
  ],
  templateUrl: './report-builder-page.component.html',
  styleUrl: './report-builder-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CourseLookupService],
})
export class ReportBuilderPageComponent {
  private readonly reportBuilder = inject(ReportBuilderService);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly courses = inject(CourseLookupService);

  /** Only ADMIN may leave the course empty and read the whole platform. */
  readonly requiresCourse = !this.permissions.can('editGlobalConfig');

  /** Report files are generated on the server for the whole platform, so only an ADMIN asks for them. */
  readonly canExportReports = !this.requiresCourse;

  /** Active sub-view tab: 'builder' for interactive report generation, 'export' for async exports. */
  readonly activeView = signal<'builder' | 'export'>('builder');

  protected readonly help = REPORT_BUILDER_HELP_TOPICS;

  readonly viewTabs = computed<GenericTabItem[]>(() => [
    { id: 'builder', label: 'Constructor dinámico' },
    { id: 'export', label: 'Exportar archivos' },
  ]);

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

  /**
   * Short status for screen readers (aria-live): the results appear below the
   * form without moving the focus, so the change is announced instead.
   */
  readonly runStatus = computed(() => {
    if (this.running()) {
      return 'Generando el reporte.';
    }
    const result = this.result();
    if (result) {
      return `Reporte generado: ${rowsLabel(result.totalElements)} en total.`;
    }
    return '';
  });

  /** Message of the last failed run: the backend ErrorApi message when there is one. */
  readonly runError = computed(() => {
    const error = this.runResource.error();
    return error ? errorMessage(error, RUN_FAILED_MESSAGE) : null;
  });

  readonly templatesResource = this.reportBuilder.templatesResource();

  readonly templates = computed(() =>
    this.templatesResource.hasValue() ? this.templatesResource.value() : [],
  );

  /** True when the templates could not be loaded; the form offers a retry. */
  readonly templatesUnavailable = computed(() => Boolean(this.templatesResource.error()));

  /** Definition loaded from a template into the form; a new object refills it. */
  readonly formPreset = signal<ReportConfig | null>(null);

  readonly saving = signal(false);
  readonly saveMessage = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const res = this.result();
      if (!res?.groupBy.includes('COURSE')) {
        return;
      }
      const ids = new Set<string>();
      for (const row of res.rows) {
        const courseId = row.dimensions?.COURSE?.trim();
        if (courseId) {
          ids.add(courseId);
        }
      }
      if (ids.size > 0) {
        untracked(() => this.courses.request(ids));
      }
    });
  }

  onConfigSubmitted(config: ReportConfig): void {
    this.runRequest.set(configRunRequest(config));
  }

  onPageRequested(page: number): void {
    this.runRequest.update(request => (request ? { ...request, page } : request));
  }

  onTemplateApplied(template: ReportTemplate): void {
    // A copy, so applying the same template twice still refills the form.
    this.formPreset.set({ ...template.config });
  }

  onTemplateSaveRequested(request: TemplateSaveRequest): void {
    this.saving.set(true);
    this.saveMessage.set(null);
    this.saveError.set(null);
    this.reportBuilder
      .saveTemplate(newTemplate(request))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.saving.set(false);
          this.saveMessage.set(`Plantilla «${saved.name}» guardada.`);
          this.templatesResource.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.saveError.set(errorMessage(error, SAVE_FAILED_MESSAGE));
        },
      });
  }
}

/**
 * Message for a failed request. Only the reason of a rejected request (400 or 422, e.g. a period longer
 * than the backend allows) comes from the backend, and without the ids it may name; any other
 * failure says what its status means, falling back to the given generic message.
 */
function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse && (error.status === 400 || error.status === 422)) {
    const body: unknown = error.error;
    if (typeof body === 'object' && body !== null && 'message' in body) {
      const message = body.message;
      if (typeof message === 'string') {
        const reason = redactTechnicalIds(message);
        if (reason !== '') {
          return reason;
        }
      }
    }
  }
  return userErrorMessage(error, fallback);
}
