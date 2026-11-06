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
  GenericSubtitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SystemSettingsService } from '../../../../../../core/config/system-settings';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { PermissionsService } from '../../../../../../core/services/permissions.service';

import { ChallengeLookupService } from '../../../../data-access/challenge-lookup.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { backofficeErrorStatus, backofficeErrorText } from '../../../08-resilience-error-api';
import {
  ReportConfig,
  ReportDimension,
  ReportRunRequest,
  ReportRunResponse,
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
import { ReportDownloadSectionComponent } from '../report-download-section/report-download-section.component';

/**
 * Message of each status the page words itself when the answer carries no Backoffice `code` with a
 * text of its own; any other failure uses the operation's fallback. A 400 or 422 without a code is
 * read as the backend rejecting the period (e.g. longer than it allows).
 */
const SAFE_STATUS_MESSAGE_KEYS: Readonly<Record<number, string>> = {
  0: 'admin.reportBuilder.page.connectionFailed',
  400: 'admin.reportBuilder.page.rangeRejected',
  403: 'admin.reportBuilder.page.permissionDenied',
  404: 'admin.reportBuilder.page.notFound',
  422: 'admin.reportBuilder.page.rangeRejected',
};

/**
 * Smart page of the dynamic report builder (US-15 phase 2, 15-T8). It loads
 * the metrics catalog and the caller's templates, turns the form's definition
 * into a run request, pages the result through the backend, loads a template
 * into the form and saves definitions as templates.
 */
@Component({
  selector: 'app-report-builder-page',
  imports: [
    GenericSubtitle,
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
    ReportDownloadSectionComponent,
    ReportExportSectionComponent,
    ReportResultsComponent,
    TPipe,
  ],
  templateUrl: './report-builder-page.component.html',
  styleUrl: './report-builder-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ChallengeLookupService, CourseLookupService],
})
export class ReportBuilderPageComponent {
  private readonly systemSettings = inject(SystemSettingsService);
  readonly reportLimits = computed(() => this.systemSettings.settings().reportLimits);
  private readonly reportBuilder = inject(ReportBuilderService);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly courses = inject(CourseLookupService);
  protected readonly challenges = inject(ChallengeLookupService);

  /** Only ADMIN may leave the course empty and read the whole platform. */
  readonly requiresCourse = !this.permissions.can('editGlobalConfig');

  /** Templates are written with `backoffice.reports.write`; the builder itself opens with the read. */
  readonly canSaveTemplates = this.permissions.can('saveReportTemplates');

  /** Report files are generated on the server for the whole platform, so only an ADMIN asks for them. */
  readonly canExportReports = !this.requiresCourse;

  /** Active sub-view tab: 'builder' for interactive report generation, 'export' for async exports. */
  readonly activeView = signal<'builder' | 'export'>('builder');

  protected readonly help = REPORT_BUILDER_HELP_TOPICS;

  readonly viewTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'builder', label: this.i18n.t('admin.reportBuilder.page.builderTab') },
      { id: 'export', label: this.i18n.t('admin.reportBuilder.page.exportTab') },
    ];
  });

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
   * Definition of the report on display: the one the last successful run was made with. Null while
   * nothing ran, while a run is going and after one failed, because then no report is on screen.
   * The export tab runs it again to build the file.
   */
  readonly displayedConfig = computed(() =>
    !this.running() && this.result() ? (this.runRequest()?.config ?? null) : null,
  );

  /**
   * Short status for screen readers (aria-live): the results appear below the
   * form without moving the focus, so the change is announced instead.
   */
  readonly runStatus = computed(() => {
    this.i18n.lang();
    if (this.running()) {
      return this.i18n.t('admin.reportBuilder.page.generatingStatus');
    }
    const result = this.result();
    if (result) {
      return this.i18n.t('admin.reportBuilder.page.generatedStatus', {
        rows: rowsLabel(result.totalElements, this.i18n),
      });
    }
    return '';
  });

  /** Safe localized message of the last failed run; never the server's own text. */
  readonly runError = computed(() => {
    const error = this.runResource.error();
    if (!error) {
      return null;
    }
    return this.failureMessage(error, 'admin.reportBuilder.page.runFailed');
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
  private readonly savedTemplateName = signal<string | null>(null);
  readonly saveMessage = computed(() => {
    this.i18n.lang();
    const name = this.savedTemplateName();
    return name === null ? null : this.i18n.t('admin.reportBuilder.page.savedTemplate', { name });
  });
  /** What the last save failed with, kept so its message follows the language. */
  private readonly saveFailure = signal<{ error: unknown } | null>(null);
  readonly saveError = computed(() => {
    const failure = this.saveFailure();
    return failure
      ? this.failureMessage(failure.error, 'admin.reportBuilder.page.saveFailed')
      : null;
  });

  constructor() {
    // The rows only carry the ids of courses and challenges; their names are looked up apart.
    // A challenge title comes from the T03 preview, which asks `engine-challenge.challenge.read`:
    // without it every lookup would answer 403, so the cells keep their placeholder instead.
    effect(() => {
      const res = this.result();
      const courseIds = dimensionIds(res, 'COURSE');
      const challengeIds = this.permissions.can('previewChallenges')
        ? dimensionIds(res, 'CHALLENGE')
        : new Set<string>();
      untracked(() => {
        if (courseIds.size > 0) {
          this.courses.request(courseIds);
        }
        if (challengeIds.size > 0) {
          this.challenges.request(challengeIds);
        }
      });
    });
  }

  onConfigSubmitted(config: ReportConfig): void {
    this.runRequest.set(configRunRequest(config));
  }

  onTemplateApplied(template: ReportTemplate): void {
    // A copy, so applying the same template twice still refills the form.
    this.formPreset.set({ ...template.config });
  }

  onTemplateSaveRequested(request: TemplateSaveRequest): void {
    if (!this.canSaveTemplates) {
      return;
    }
    this.saving.set(true);
    this.savedTemplateName.set(null);
    this.saveFailure.set(null);
    this.reportBuilder
      .saveTemplate(newTemplate(request))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.saving.set(false);
          this.savedTemplateName.set(saved.name);
          this.templatesResource.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.saveFailure.set({ error });
        },
      });
  }

  /**
   * Why a run or a save failed, read after the callout's prefix ("No se pudo generar el reporte:").
   * The text of the Backoffice `code` wins (`errors.byCode`, e.g. a period longer than allowed or
   * a missing metric); without one, the page's own text for the status, then the operation's.
   */
  private failureMessage(error: unknown, fallbackKey: string): string {
    // Keep the computed message reactive because `t()` itself returns a one-time translation.
    this.i18n.lang();
    const codeText = backofficeCodeText(error, this.i18n);
    if (codeText !== null) {
      return codeText;
    }
    const status = backofficeErrorStatus(error);
    const messageKey = status === null ? undefined : SAFE_STATUS_MESSAGE_KEYS[status];
    return this.i18n.t(messageKey ?? fallbackKey);
  }
}

/**
 * The distinct, trimmed values of a dimension in the rows of a run; empty when there is no run or
 * the run is not grouped by that dimension.
 */
function dimensionIds(
  res: ReportRunResponse | undefined,
  dimension: ReportDimension,
): ReadonlySet<string> {
  const ids = new Set<string>();
  if (!res?.groupBy.includes(dimension)) {
    return ids;
  }
  for (const row of res.rows) {
    const id = row.dimensions?.[dimension]?.trim();
    if (id) {
      ids.add(id);
    }
  }
  return ids;
}

/**
 * The text of the Backoffice `code` of a failure (or of its first invalid field); null when the
 * answer carries no code with a text of its own. `backofficeErrorText` falls back to the text of
 * the status, so a message that differs from the one of the bare status came from the code.
 */
function backofficeCodeText(error: unknown, i18n: I18nPort): string | null {
  const status = backofficeErrorStatus(error);
  if (status === null) {
    return null;
  }
  const message = backofficeErrorText(error, i18n).message;
  return message === backofficeErrorText({ status }, i18n).message ? null : message;
}
