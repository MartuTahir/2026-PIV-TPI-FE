import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericTable, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { RosterStudent } from '../../data-access/roster.models';

import { TPipe } from '../../../../core/i18n';
/** Table columns required by the acceptance criteria (Legajo + Nombre y Apellido + Email Institucional). */
const ROSTER_COLUMNS: GenericTableColumn[] = [
  { key: 'studentNumber', header: 'Legajo' },
  { key: 'fullName', header: 'Nombre y Apellido' },
  { key: 'institutionalEmail', header: 'Email Institucional' },
];

/**
 * Presentational table for the official cohort roster.
 * Renders the current page of students through the institutional `generic-table`
 * component (keyboard operable, with proper column/header semantics).
 */
@Component({
  selector: 'app-roster-table',
  standalone: true,
  imports: [TPipe, GenericTable],
  template: `
    <div
      class="roster-table-wrap"
      role="region"
      [attr.aria-label]="'courses.rosterTable.padronOficialDeLaCohorte' | t"
    >
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="rows().length"
        emptyMessage="No hay alumnos para mostrar"
      />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .roster-table-wrap {
      overflow-x: auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RosterTableComponent {
  /** Students of the current roster page. */
  readonly students = input.required<RosterStudent[]>();

  readonly columns = ROSTER_COLUMNS;

  /** Rows mapped to the value-only contract expected by the GenericTable. */
  readonly rows = computed<GenericTableRow[]>(() => {
    return this.students().map(student => ({
      studentNumber: student.studentNumber,
      fullName: `${student.firstName} ${student.lastName}`.trim(),
      institutionalEmail: student.institutionalEmail,
    }));
  });
}
