import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericRadioGroup,
  GenericRadioOption,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { LoggerService } from '../../../../core/logger/logger.service';

import {
  AssignableProfessorRole,
  InviteProfessorRequest,
  ProfessorCandidate,
} from '../../data-access/professor-assignment.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

import { TPipe } from '../../../../core/i18n';
const ROLE_OPTIONS: GenericRadioOption[] = [
  {
    value: 'PROFESSOR',
    label: 'Profesor de escritura',
    description: 'Puede editar el contenido y gestionar la cohorte.',
  },
  {
    value: 'PROFESSOR_READ_ONLY',
    label: 'Profesor de lectura',
    description: 'Solo puede visualizar el contenido de la cohorte.',
  },
];

const CANDIDATE_COLUMNS: GenericTableColumn[] = [
  { key: 'nombre', header: 'Nombre', sortable: true },
  { key: 'rol', header: 'Rol', sortable: true, filterable: true },
  { key: 'estado', header: 'Estado', sortable: true },
];

function roleLabel(role: 'teacher' | 'student'): string {
  return role === 'teacher' ? 'Docente' : 'Estudiante';
}

/**
 * Presentational modal to assign a user (teacher or student) as professor
 * of a course cohort, either with write or read-only privileges.
 *
 * Candidates already assigned to the cohort are listed first, shown with
 * an "Asignado" estado and cannot be selected again.
 */
@Component({
  selector: 'app-professor-assignment-modal',
  standalone: true,
  imports: [
    TPipe,
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericRadioGroup,
    GenericTable,
  ],
  template: `
    <generic-drawer
      [open]="true"
      [title]="'courses.profAssignment.asignarProfesor' | t"
      [subtitle]="'courses.profAssignment.elegiUnUsuarioYEl' | t"
      size="lg"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="red" [title]="'courses.profAssignment.noSePudoAsignarEl' | t">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-table
          [columns]="candidateColumns"
          [rows]="candidateRows()"
          [searchable]="true"
          searchPlaceholder="Buscar por nombre..."
          [pageSize]="6"
          emptyMessage="No hay usuarios que coincidan con la búsqueda."
          (rowClick)="onCandidateRowClick($event)"
        />

        @if (assignedNotice()) {
          <p class="selected error">{{ assignedNotice() }}</p>
        } @else if (selectedUserName()) {
          <p class="selected">
            {{
              'courses.profAssignment.usuarioSeleccionadoSelectedusername'
                | t: { selectedUserName: selectedUserName() }
            }}
          </p>
        } @else if (selectionError()) {
          <p class="selected error">{{ selectionError() }}</p>
        }

        <generic-radio-group
          name="professor-rol"
          [label]="'courses.profAssignment.rolAAsignar' | t"
          [options]="roleOptions"
          [value]="selectedRol()"
          (valueChange)="onRolChange($event)"
        />

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            {{ 'courses.profAssignment.cancelar' | t }}
          </generic-button>
          <generic-button type="submit" variant="cyan" [disabled]="submitting()">
            {{ submitting() ? 'Asignando...' : 'Asignar profesor' }}
          </generic-button>
        </div>
      </form>
    </generic-drawer>
  `,
  styles: `
    .form {
      display: grid;
      gap: 1rem;
    }

    .form p {
      margin: 0;
    }

    .selected {
      font-size: 0.9rem;
      color: var(--text-muted);
    }

    .selected.error {
      font-size: 0.9rem;
      color: var(--accent-danger);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.5rem;
    }

    @media (max-width: 32rem) {
      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorAssignmentModalComponent {
  private readonly logger = inject(LoggerService);

  readonly candidates = input.required<ProfessorCandidate[]>();
  readonly submitting = input(false);
  readonly requestError = input('');

  /**
   * Ids of users already assigned as professors of the course cohort.
   * These candidates are listed first, marked as assigned and cannot be selected.
   */
  readonly assignedIds = input<readonly string[]>([]);

  readonly submitted = output<InviteProfessorRequest>();
  readonly cancelled = output<void>();

  readonly roleOptions = ROLE_OPTIONS;
  readonly candidateColumns = CANDIDATE_COLUMNS;
  readonly selectedUserId = signal('');
  readonly selectedRol = signal<AssignableProfessorRole>('PROFESSOR');
  readonly hasSubmitted = signal(false);
  readonly assignedNotice = signal('');

  readonly candidateRows = computed<GenericTableRow[]>(() => {
    const assigned = new Set(this.assignedIds());
    return this.candidates()
      .map(candidate => ({
        id: candidate.id,
        nombre: candidate.fullName,
        rol: roleLabel(candidate.role),
        estado: assigned.has(candidate.id) ? 'Asignado' : 'Disponible',
      }))
      .sort((a, b) => {
        const aAssigned = assigned.has(a.id);
        const bAssigned = assigned.has(b.id);
        if (aAssigned !== bAssigned) {
          return aAssigned ? -1 : 1;
        }
        return a.nombre.localeCompare(b.nombre, 'es');
      });
  });

  readonly selectedUserName = computed(() => {
    const id = this.selectedUserId();
    const candidate = this.candidates().find(c => c.id === id);
    return candidate ? candidate.fullName : '';
  });

  readonly selectionError = computed(() => {
    if (!this.hasSubmitted() || this.selectedUserId()) {
      return '';
    }
    return 'Debés seleccionar un usuario.';
  });

  onCandidateRowClick(row: GenericTableRow): void {
    const id = String(row['id'] ?? '');
    if (this.assignedIds().includes(id)) {
      const candidate = this.candidates().find(c => c.id === id);
      this.assignedNotice.set(
        candidate
          ? `${candidate.fullName} ya es profesor de esta cohorte.`
          : 'El usuario ya es profesor de esta cohorte.',
      );
      return;
    }
    this.selectedUserId.set(id);
    this.assignedNotice.set('');
  }

  onRolChange(value: string | undefined): void {
    if (value === 'PROFESSOR' || value === 'PROFESSOR_READ_ONLY') {
      this.selectedRol.set(value);
    }
  }

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);
    if (!this.selectedUserId()) {
      return;
    }

    this.submitted.emit({
      professorId: this.selectedUserId(),
      rol: this.selectedRol(),
    });
    this.logger.info('Professor assignment submitted for cohort');
  }
}
