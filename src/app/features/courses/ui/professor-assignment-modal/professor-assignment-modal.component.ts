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

import { I18nPort, TPipe } from '../../../../core/i18n';
import { LoggerService } from '../../../../core/logger/logger.service';

import {
  AssignableProfessorRole,
  InviteProfessorRequest,
  ProfessorCandidate,
} from '../../data-access/professor-assignment.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

const ROLE_VALUES = ['PROFESSOR', 'PROFESSOR_READ_ONLY'] as const;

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
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericRadioGroup,
    GenericTable,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="true"
      [title]="'courses.professorAssignment.title' | t"
      [subtitle]="'courses.professorAssignment.subtitle' | t"
      size="lg"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="red" [title]="'courses.professorAssignment.errorTitle' | t">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-table
          [columns]="candidateColumns()"
          [rows]="candidateRows()"
          [searchable]="true"
          [searchPlaceholder]="'courses.professorAssignment.searchPlaceholder' | t"
          [pageSize]="6"
          [emptyMessage]="'courses.professorAssignment.empty' | t"
          (rowClick)="onCandidateRowClick($event)"
        />

        @if (assignedNotice()) {
          <p class="selected error">{{ assignedNotice() }}</p>
        } @else if (selectedUserName()) {
          <p class="selected">
            {{ 'courses.professorAssignment.selectedUser' | t: { name: selectedUserName() } }}
          </p>
        } @else if (selectionError()) {
          <p class="selected error">{{ selectionError() }}</p>
        }

        <generic-radio-group
          name="professor-rol"
          [label]="'courses.professorAssignment.role' | t"
          [options]="roleOptions()"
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
            {{ 'courses.common.cancel' | t }}
          </generic-button>
          <generic-button type="submit" variant="cyan" [disabled]="submitting()">
            {{
              (submitting()
                ? 'courses.professorAssignment.assigning'
                : 'courses.professorAssignment.title'
              ) | t
            }}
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
  private readonly i18n = inject(I18nPort);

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

  readonly roleOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return ROLE_VALUES.map(value => ({
      value,
      label: this.i18n.t(`courses.professorAssignment.roles.${value}`),
      description: this.i18n.t(`courses.professorAssignment.roles.${value}_DESC`),
    }));
  });
  readonly candidateColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t(`courses.professorAssignment.columns.${key}`);
    return [
      { key: 'nombre', header: header('nombre'), sortable: true },
      { key: 'rol', header: header('rol'), sortable: true, filterable: true },
      { key: 'estado', header: header('estado'), sortable: true },
    ];
  });
  readonly selectedUserId = signal('');
  readonly selectedRol = signal<AssignableProfessorRole>('PROFESSOR');
  readonly hasSubmitted = signal(false);
  readonly assignedNotice = signal('');

  readonly candidateRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const assigned = new Set(this.assignedIds());
    return this.candidates()
      .map(candidate => ({
        id: candidate.id,
        nombre: candidate.fullName,
        rol: this.i18n.t(`courses.professorAssignment.candidateRoles.${candidate.role}`),
        estado: this.i18n.t(
          assigned.has(candidate.id)
            ? 'courses.professorAssignment.assigned'
            : 'courses.professorAssignment.available',
        ),
      }))
      .sort((a, b) => {
        const aAssigned = assigned.has(a.id);
        const bAssigned = assigned.has(b.id);
        if (aAssigned !== bAssigned) {
          return aAssigned ? -1 : 1;
        }
        return a.nombre.localeCompare(b.nombre, this.i18n.locale());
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
    return this.i18n.t('courses.professorAssignment.selectUser');
  });

  onCandidateRowClick(row: GenericTableRow): void {
    const id = String(row['id'] ?? '');
    if (this.assignedIds().includes(id)) {
      const candidate = this.candidates().find(c => c.id === id);
      this.assignedNotice.set(
        candidate
          ? this.i18n.t('courses.professorAssignment.alreadyAssignedNamed', {
              name: candidate.fullName,
            })
          : this.i18n.t('courses.professorAssignment.alreadyAssigned'),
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
