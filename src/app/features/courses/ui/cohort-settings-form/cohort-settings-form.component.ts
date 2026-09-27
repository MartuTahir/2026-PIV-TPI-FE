import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  COHORT_COLOR_OPTIONS,
  CohortSettings,
  DESCRIPTION_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  UpdateCohortConfigurationRequest,
} from '../../data-access/cohort-settings.models';

/**
 * Presentational form to edit the configurable data of a Course Cohort. It only
 * emits the fields that changed, so untouched settings are never overwritten.
 */
@Component({
  selector: 'app-cohort-settings-form',
  standalone: true,
  imports: [GenericButton, GenericInput, GenericSelect, GenericTextarea],
  template: `
    <form class="settings-form" (submit)="submit($event)" novalidate>
      <generic-input
        label="Nombre visible"
        [placeholder]="courseBaseName() || 'Nombre de la cohorte'"
        [error]="displayNameError()"
        [disabled]="locked()"
        [(value)]="displayName"
      />
      <p class="hint">
        Si lo dejás vacío se muestra el nombre del curso base{{
          courseBaseName() ? ' (' + courseBaseName() + ')' : ''
        }}.
      </p>

      <generic-textarea
        label="Descripción"
        placeholder="Por ejemplo: días y horarios de cursada, modalidad o aula."
        [maxLength]="descriptionMaxLength"
        [showCount]="true"
        [rows]="4"
        [disabled]="locked()"
        [(value)]="description"
      />

      <div class="color-row">
        <generic-select
          label="Color"
          [options]="colorOptions()"
          [disabled]="locked()"
          [(value)]="color"
        />
        @if (color()) {
          <span class="swatch" [style.background]="color()" aria-hidden="true"></span>
        }
      </div>

      <div class="dates-row">
        <generic-input
          label="Fecha de inicio"
          type="date"
          [disabled]="locked()"
          [(value)]="startDate"
        />
        <generic-input
          label="Fecha de fin"
          type="date"
          [error]="datesError()"
          [disabled]="locked()"
          [(value)]="endDate"
        />
      </div>

      <div class="actions">
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="locked() || !hasChanges()"
          (click)="discard()"
        >
          Descartar cambios
        </generic-button>
        <generic-button type="submit" variant="cyan" [disabled]="locked()">
          {{ submitting() ? 'Guardando...' : 'Guardar cambios' }}
        </generic-button>
      </div>

      <p class="status" aria-live="polite">{{ submitHint() }}</p>
    </form>
  `,
  styles: `
    .settings-form {
      display: grid;
      gap: 1rem;
      max-width: 40rem;
    }

    .hint,
    .status {
      margin: -0.5rem 0 0;
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    .status:empty {
      display: none;
    }

    .color-row {
      display: flex;
      align-items: flex-end;
      gap: 0.75rem;
    }

    .swatch {
      width: 2rem;
      height: 2rem;
      flex-shrink: 0;
      border-radius: 50%;
      border: 1px solid var(--border-subtle);
    }

    .dates-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    @media (max-width: 36rem) {
      .dates-row {
        grid-template-columns: 1fr;
      }

      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSettingsFormComponent {
  readonly settings = input.required<CohortSettings>();
  readonly initialStartDate = input.required<string>();
  readonly initialEndDate = input.required<string>();
  readonly courseBaseName = input('');
  readonly readOnly = input(false);
  readonly submitting = input(false);

  readonly saved = output<UpdateCohortConfigurationRequest>();

  readonly descriptionMaxLength = DESCRIPTION_MAX_LENGTH;

  readonly displayName = linkedSignal(() => this.settings().displayName);
  readonly description = linkedSignal(() => this.settings().description);
  readonly color = linkedSignal(() => this.settings().color);
  readonly startDate = linkedSignal(() => this.initialStartDate());
  readonly endDate = linkedSignal(() => this.initialEndDate());

  readonly submitHint = signal('');

  readonly locked = computed(() => this.readOnly() || this.submitting());

  readonly colorOptions = computed<GenericSelectOption[]>(() => {
    const current = this.settings().color;
    const known = COHORT_COLOR_OPTIONS.some(option => option.value === current);
    return known || !current
      ? COHORT_COLOR_OPTIONS
      : [...COHORT_COLOR_OPTIONS, { value: current, label: `Personalizado (${current})` }];
  });

  readonly displayNameError = computed(() =>
    this.displayName().trim().length > DISPLAY_NAME_MAX_LENGTH
      ? `Usá como máximo ${DISPLAY_NAME_MAX_LENGTH} caracteres.`
      : '',
  );

  readonly datesError = computed(() => {
    const start = this.startDate();
    const end = this.endDate();
    if (!start || !end) return 'Completá la fecha de inicio y la de fin.';
    return end < start ? 'La fecha de fin no puede ser anterior a la de inicio.' : '';
  });

  /** Fields that differ from the saved configuration, ready to send to the backend. */
  readonly changes = computed<UpdateCohortConfigurationRequest>(() => {
    const saved = this.settings();
    const changes: UpdateCohortConfigurationRequest = {};
    if (this.displayName().trim() !== saved.displayName)
      changes.displayName = this.displayName().trim();
    if (this.description().trim() !== saved.description)
      changes.description = this.description().trim();
    if (this.color() !== saved.color) changes.color = this.color();
    if (this.startDate() !== this.initialStartDate()) changes.startDate = this.startDate();
    if (this.endDate() !== this.initialEndDate()) changes.endDate = this.endDate();
    return changes;
  });

  readonly hasChanges = computed(() => Object.keys(this.changes()).length > 0);

  submit(event: SubmitEvent): void {
    event.preventDefault();
    if (this.locked()) return;
    if (this.displayNameError() || this.datesError()) {
      this.submitHint.set('Revisá los campos marcados antes de guardar.');
      return;
    }
    if (!this.hasChanges()) {
      this.submitHint.set('No hay cambios para guardar.');
      return;
    }
    this.submitHint.set('');
    this.saved.emit(this.changes());
  }

  discard(): void {
    this.displayName.set(this.settings().displayName);
    this.description.set(this.settings().description);
    this.color.set(this.settings().color);
    this.startDate.set(this.initialStartDate());
    this.endDate.set(this.initialEndDate());
    this.submitHint.set('');
  }
}
