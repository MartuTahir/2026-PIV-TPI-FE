import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericCallout,
  GenericSpinner,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CourseCohortProfessorItem,
  ProfessorAssignmentRole,
  ProfessorCandidate,
} from '../../data-access/professor-assignment.models';

const KNOWN_ROLES: readonly ProfessorAssignmentRole[] = [
  'GESTOR',
  'PROFESSOR',
  'PROFESSOR_READ_ONLY',
];

function formatDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '—';
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${parsed.getFullYear()}`;
}

/**
 * Presentational list of the teaching staff of a course cohort, showing each
 * member with the permission granted by the gestor.
 */
@Component({
  selector: 'app-cohort-staff-list',
  standalone: true,
  imports: [GenericCallout, GenericSpinner, GenericTable, TPipe],
  template: `
    <section class="staff-list" aria-labelledby="staff-list-title">
      <h3 id="staff-list-title">
        {{ 'courses.staffList.title' | t }}
        @if (!loading() && !error()) {
          <span class="count">({{ rows().length }})</span>
        }
      </h3>

      @if (loading()) {
        <generic-spinner [label]="'courses.staffList.loading' | t" />
      } @else if (error()) {
        <generic-callout tone="red" [title]="'courses.staffList.errorTitle' | t">
          <p>{{ error() }}</p>
        </generic-callout>
      } @else {
        <generic-table
          [columns]="columns()"
          [rows]="rows()"
          [pageSize]="10"
          [emptyMessage]="'courses.staffList.empty' | t"
        />
      }
    </section>
  `,
  styles: `
    .staff-list {
      display: grid;
      gap: 0.75rem;
    }

    h3 {
      margin: 0;
      font-size: 1rem;
      color: var(--text-primary);
    }

    .count {
      color: var(--text-muted);
      font-weight: 400;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortStaffListComponent {
  readonly members = input.required<CourseCohortProfessorItem[]>();

  /** Known platform users, used to show names until the users catalog is integrated. */
  readonly candidates = input<ProfessorCandidate[]>([]);
  readonly loading = input(false);
  readonly error = input('');
  readonly currentUserId = input<string | null>(null);

  private readonly i18n = inject(I18nPort);

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.staffList.columns.${key}`);
    return [
      { key: 'nombre', header: header('nombre'), sortable: true },
      { key: 'permiso', header: header('permiso'), sortable: true, filterable: true },
      { key: 'incorporado', header: header('incorporado'), sortable: true },
    ];
  });

  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const namesById = new Map(this.candidates().map(user => [user.id, user.fullName]));
    const currentUserId = this.currentUserId();
    return this.members().map(member => {
      const isYou = currentUserId && member.professorId === currentUserId;
      const baseName =
        namesById.get(member.professorId) ??
        this.i18n.t('courses.staffList.unknownUser', { id: member.professorId.slice(-8) });
      return {
        id: member.id,
        nombre: isYou ? this.i18n.t('courses.staffList.you', { name: baseName }) : baseName,
        permiso: KNOWN_ROLES.includes(member.rol)
          ? this.i18n.t(`courses.staffList.roles.${member.rol}`)
          : member.rol,
        incorporado: formatDate(member.createdAt),
      };
    });
  });
}
