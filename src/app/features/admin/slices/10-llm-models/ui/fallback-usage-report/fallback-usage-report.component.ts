import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericCallout,
  GenericDateField,
  GenericEmptyState,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { AppNumberPipe } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import {
  FallbackUsageEntry,
  FallbackUsageQuery,
  FUNCTIONS,
  LlmFunction,
} from '../../data-access/function-models.models';
import { FunctionModelsService } from '../../data-access/function-models.service';

/**
 * "Uso del respaldo de la organización" (ADR-032, phase 5): how much the organization answered as
 * a backup when a teacher key could not, one row per course, function and cap period. Read-only,
 * only for whoever has `manageAiModels`; filters by function and date range.
 */
@Component({
  selector: 'app-fallback-usage-report',
  imports: [
    AppNumberPipe,
    GenericCallout,
    GenericDateField,
    GenericEmptyState,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  templateUrl: './fallback-usage-report.component.html',
  styleUrl: './fallback-usage-report.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FallbackUsageReportComponent {
  private readonly models = inject(FunctionModelsService);
  private readonly permissions = inject(PermissionsService);
  protected readonly i18n = inject(I18nPort);

  protected readonly canManage = computed(() => this.permissions.can('manageAiModels'));

  /** Selected function; empty means every function. */
  protected readonly selectedFunction = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');

  /** Only the filters that are set go to the backend. */
  readonly query = computed<FallbackUsageQuery>(() => {
    const fn = this.selectedFunction();
    const from = this.from();
    const to = this.to();
    return {
      ...(fn && { function: fn as LlmFunction }),
      ...(from && { from }),
      ...(to && { to }),
    };
  });

  protected readonly usage = this.models.fallbackUsageResource(this.query, this.canManage);

  protected readonly entries = computed<readonly FallbackUsageEntry[]>(() =>
    this.usage.error() ? [] : this.usage.value(),
  );
  protected readonly failed = computed(() => !!this.usage.error());
  protected readonly loading = computed(() => this.usage.isLoading());

  protected readonly functionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('admin.llm.policy.fallbackUsage.allFunctions') },
      ...FUNCTIONS.map(spec => ({
        value: spec.key,
        label: this.functionName(spec.key),
      })),
    ];
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const column = (
      key: string,
      label: string,
      align: GenericTableColumn['align'] = 'left',
    ): GenericTableColumn => ({
      key,
      header: this.i18n.t(`admin.llm.policy.fallbackUsage.${label}`),
      align,
    });
    return [
      column('function', 'columnFunction'),
      column('course', 'columnCourse'),
      column('period', 'columnPeriod'),
      column('calls', 'columnCalls', 'right'),
      column('spent', 'columnSpent', 'right'),
      column('cap', 'columnCap', 'right'),
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.entries().map(entry => ({
      id: `${entry.courseId}|${entry.function}|${entry.period}`,
      function: this.functionName(entry.function),
      course: entry.courseId,
      period: entry.period,
      calls: entry.callsFallback,
      spent: entry.spentUsd,
      cap: entry.capUsd ?? '',
    }));
  });

  protected capOf(row: GenericTableRow): number | null {
    const cap = row['cap'];
    return typeof cap === 'number' ? cap : null;
  }

  private functionName(fn: LlmFunction): string {
    return this.i18n.t(`admin.llm.functions.${fn}.name`);
  }
}
