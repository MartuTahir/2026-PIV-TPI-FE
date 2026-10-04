import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericEmptyState,
  GenericTable,
  GenericTableAction,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { ReportConfig, ReportTemplate } from '../../../../data-access/reports.models';
import { sortTemplates } from '../../data-access/report-builder.models';

/** Identifier of each row action, as GenericTable emits it. */
export const APPLY_TEMPLATE_ACTION = 'apply';
export const RUN_TEMPLATE_ACTION = 'run';

/** Scope shown for a template without course (ADMIN, whole platform). */
export const PLATFORM_SCOPE_LABEL = 'Toda la plataforma';

/** Period shown for a template saved without dates: the backend then reads its default period. */
export const DEFAULT_PERIOD_LABEL = 'Últimos 30 días';

/**
 * Presentational list of the caller's report templates (15-T8). Favorites go
 * first; each row can be loaded into the form or run as is.
 */
@Component({
  selector: 'app-report-templates',
  imports: [GenericEmptyState, GenericTable],
  templateUrl: './report-templates.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportTemplatesComponent {
  /** Templates owned by the caller. */
  readonly templates = input.required<ReportTemplate[]>();

  /** Emitted with the template whose definition should fill the form. */
  readonly templateApplied = output<ReportTemplate>();

  /** Emitted with the template the user wants to run without editing. */
  readonly templateRunRequested = output<ReportTemplate>();

  readonly columns: GenericTableColumn[] = [
    { key: 'name', header: 'Nombre' },
    { key: 'scope', header: 'Alcance' },
    { key: 'period', header: 'Período' },
    { key: 'favorite', header: 'Favorita' },
  ];

  readonly actions: GenericTableAction[] = [
    { id: APPLY_TEMPLATE_ACTION, label: 'Cargar en el formulario' },
    { id: RUN_TEMPLATE_ACTION, label: 'Generar' },
  ];

  readonly sorted = computed(() => sortTemplates(this.templates()));

  readonly rows = computed<GenericTableRow[]>(() =>
    this.sorted().map(template => ({
      id: template.id,
      name: template.name,
      scope: template.courseId ?? PLATFORM_SCOPE_LABEL,
      period: periodLabel(template.config),
      favorite: template.favorite ? 'Sí' : 'No',
    })),
  );

  /**
   * Maps a row action back to its template.
   *
   * @param event row and action GenericTable emits
   */
  onAction(event: { row: GenericTableRow; action: Pick<GenericTableAction, 'id'> }): void {
    const template = this.sorted().find(candidate => candidate.id === event.row['id']);
    if (!template) {
      return;
    }
    if (event.action.id === APPLY_TEMPLATE_ACTION) {
      this.templateApplied.emit(template);
    } else if (event.action.id === RUN_TEMPLATE_ACTION) {
      this.templateRunRequested.emit(template);
    }
  }
}

/**
 * Period of a template in words. The dates are optional in the backend, which
 * sends them as null: without a start it reads its default period, and without
 * an end the period closes today.
 *
 * @param config definition saved in the template
 */
function periodLabel(config: ReportConfig): string {
  if (config.from && config.to) {
    return `${config.from} a ${config.to}`;
  }
  if (config.from) {
    return `Desde ${config.from}`;
  }
  return config.to ? `${DEFAULT_PERIOD_LABEL} hasta ${config.to}` : DEFAULT_PERIOD_LABEL;
}
