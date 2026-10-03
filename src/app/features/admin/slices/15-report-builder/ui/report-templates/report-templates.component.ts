import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericEmptyState, GenericTable } from '@2026-p4-fe/ui';

import { ReportTemplate } from '../../../../data-access/reports.models';
import {
  ReportTableColumn,
  ReportTableRow,
  sortTemplates,
} from '../../data-access/report-builder.models';

/** Identifier of each row action, as GenericTable emits it. */
export const APPLY_TEMPLATE_ACTION = 'apply';
export const RUN_TEMPLATE_ACTION = 'run';

/** Scope shown for a template without course (ADMIN, whole platform). */
export const PLATFORM_SCOPE_LABEL = 'Toda la plataforma';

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

  readonly columns: ReportTableColumn[] = [
    { key: 'name', header: 'Nombre' },
    { key: 'scope', header: 'Alcance' },
    { key: 'period', header: 'Período' },
    { key: 'favorite', header: 'Favorita' },
  ];

  readonly actions = [
    { id: APPLY_TEMPLATE_ACTION, label: 'Cargar en el formulario' },
    { id: RUN_TEMPLATE_ACTION, label: 'Generar' },
  ];

  readonly sorted = computed(() => sortTemplates(this.templates()));

  readonly rows = computed<ReportTableRow[]>(() =>
    this.sorted().map(template => ({
      id: template.id,
      name: template.name,
      scope: template.courseId ?? PLATFORM_SCOPE_LABEL,
      period: `${template.config.from} a ${template.config.to}`,
      favorite: template.favorite ? 'Sí' : 'No',
    })),
  );

  /**
   * Maps a row action back to its template.
   *
   * @param event row and action GenericTable emits
   */
  onAction(event: { row: ReportTableRow; action: { id: string } }): void {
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
