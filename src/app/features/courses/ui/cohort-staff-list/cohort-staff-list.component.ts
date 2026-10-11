import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericCallout,
  GenericSpinner,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  CourseCohortProfessorItem,
  ProfessorAssignmentRole,
  ProfessorCandidate,
} from '../../data-access/professor-assignment.models';

const STAFF_COLUMNS: GenericTableColumn[] = [
  { key: 'nombre', header: 'Nombre', sortable: true },
  { key: 'permiso', header: 'Permiso', sortable: true, filterable: true },
  { key: 'incorporado', header: 'Incorporado', sortable: true },
];

const ROLE_LABELS: Record<ProfessorAssignmentRole, string> = {
  GESTOR: 'Gestor',
  PROFESSOR: 'Profesor con escritura',
  PROFESSOR_READ_ONLY: 'Profesor solo lectura',
};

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
  imports: [GenericCallout, GenericSpinner, GenericTable],
  template: `
    <section class="staff-list" aria-labelledby="staff-list-title">
      <h3 id="staff-list-title">
        Equipo docente
        @if (!loading() && !error()) {
          <span class="count">({{ rows().length }})</span>
        }
      </h3>

      @if (loading()) {
        <generic-spinner label="Cargando equipo docente..." />
      } @else if (error()) {
        <generic-callout tone="red" title="No se pudo cargar el equipo docente">
          <p>{{ error() }}</p>
        </generic-callout>
      } @else {
        <generic-table
          [columns]="columns"
          [rows]="rows()"
          [pageSize]="10"
          emptyMessage="Todavía no hay docentes asignados a esta cohorte."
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
  private readonly authService = inject(AuthService);

  readonly members = input.required<CourseCohortProfessorItem[]>();

  /** Known platform users, used to show names until the users catalog is integrated. */
  readonly candidates = input<ProfessorCandidate[]>([]);
  readonly loading = input(false);
  readonly error = input('');

  readonly columns = STAFF_COLUMNS;

  readonly rows = computed<GenericTableRow[]>(() => {
    const namesById = new Map(this.candidates().map(user => [user.id, user.fullName]));
    const currentUserId = this.authService.currentUser()?.id;
    return this.members().map(member => {
      const isYou = currentUserId && member.professorId === currentUserId;
      const baseName =
        namesById.get(member.professorId) ?? `Usuario …${member.professorId.slice(-8)}`;
      return {
        id: member.id,
        nombre: isYou ? `${baseName} (tú)` : baseName,
        permiso: ROLE_LABELS[member.rol] ?? member.rol,
        incorporado: formatDate(member.createdAt),
      };
    });
  });
}
