import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericBadge,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  Tone,
} from '@2026-p4-fe/ui';

import { RosterStudent } from '../../data-access/roster.models';

import { TPipe } from '../../../../core/i18n';
/** Columns of the official padron: email, legajo, channel and status. */
const ROSTER_COLUMNS: GenericTableColumn[] = [
  { key: 'institutionalEmail', header: 'Email Institucional' },
  { key: 'studentNumber', header: 'Legajo' },
  { key: 'originChannel', header: 'Canal' },
  { key: 'status', header: 'Estado' },
];

/** Human labels for the padron student status (fallback keeps unknown values visible). */
const STATUS_LABELS: Record<string, string> = {
  REQUESTED: 'Solicitado',
  APPROVED: 'Aprobado',
  ENROLLED: 'Matriculado',
  EXPIRED: 'Vencido',
};

const STATUS_TONES: Record<string, Tone> = {
  REQUESTED: 'gold',
  APPROVED: 'primary',
  ENROLLED: 'success',
  EXPIRED: 'neutral',
};

/** Human labels for the channel a student entered through. */
const CHANNEL_LABELS: Record<string, string> = {
  MANUAL_PROFESOR: 'Manual',
  CSV_PROFESOR: 'CSV',
  AUTO_ENROLLMENT_STUDENT: 'Autoinscripción',
};

const CHANNEL_TONES: Record<string, Tone> = {
  MANUAL_PROFESOR: 'secondary',
  CSV_PROFESOR: 'primary',
  AUTO_ENROLLMENT_STUDENT: 'success',
};

/** Placeholder shown while the system has not generated the legajo yet. */
const PENDING_STUDENT_NUMBER = 'Sin legajo';

/**
 * Presentational table for the official cohort roster following the unified
 * padron structure: institutional email as the primary identifier, with badges
 * for the entry channel and the lifecycle status.
 *
 * Built on the institutional `GenericTable`, using its projected cell templates
 * for the badge cells, so accessibility (keyboard, semantics) and styling stay
 * owned by the library instead of being reimplemented per feature.
 */
@Component({
  selector: 'app-roster-table',
  standalone: true,
  imports: [TPipe, GenericBadge, GenericTable, GenericTableCell],
  template: `
    <div
      class="roster-table"
      role="region"
      [attr.aria-label]="'courses.rosterTable.padronOficialDeLaCohorte' | t"
    >
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="rows().length"
        emptyMessage="No hay alumnos para mostrar"
      >
        <ng-template genericTableCell="institutionalEmail" let-row>
          <span class="email-cell">{{ row.institutionalEmail }}</span>
        </ng-template>
        <ng-template genericTableCell="studentNumber" let-row>
          <span [class.pending-value]="!row.studentNumber">
            {{ row.studentNumber || pendingStudentNumber }}
          </span>
        </ng-template>
        <ng-template genericTableCell="originChannel" let-row>
          <generic-badge [tone]="channelTone(row.originChannel)" appearance="outline" size="sm">
            {{ channelLabel(row.originChannel) }}
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="status" let-row>
          <generic-badge [tone]="statusTone(row.status)" appearance="outline" size="sm">
            {{ statusLabel(row.status) }}
          </generic-badge>
        </ng-template>
      </generic-table>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .email-cell {
      font-weight: 700;
    }

    .pending-value {
      color: var(--tpi-text-secondary);
      font-style: italic;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RosterTableComponent {
  /** Students of the current roster page. */
  readonly students = input.required<RosterStudent[]>();

  readonly pendingStudentNumber = PENDING_STUDENT_NUMBER;

  readonly columns = ROSTER_COLUMNS;

  /** Rows mapped to the value-only contract expected by the GenericTable. */
  readonly rows = computed<GenericTableRow[]>(() =>
    this.students().map(student => ({
      institutionalEmail: student.institutionalEmail,
      studentNumber: student.studentNumber ?? null,
      originChannel: student.originChannel ?? null,
      status: student.status,
    })),
  );

  readonly statusLabel = (status: unknown): string =>
    typeof status === 'string' ? (STATUS_LABELS[status] ?? status) : '';
  readonly statusTone = (status: unknown): Tone =>
    typeof status === 'string' ? (STATUS_TONES[status] ?? 'neutral') : 'neutral';
  readonly channelLabel = (channel: unknown): string =>
    typeof channel === 'string' ? (CHANNEL_LABELS[channel] ?? 'Desconocido') : 'Desconocido';
  readonly channelTone = (channel: unknown): Tone =>
    typeof channel === 'string' ? (CHANNEL_TONES[channel] ?? 'neutral') : 'neutral';
}
