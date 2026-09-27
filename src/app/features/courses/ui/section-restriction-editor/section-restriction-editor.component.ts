import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import {
  RestrictionCondition,
  RestrictionConditionType,
  RestrictionOnUnmet,
  RestrictionOperator,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';

interface EditableRestrictionCondition extends RestrictionCondition {
  clientId: number;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Reusable, presentational editor for a section restriction set. */
@Component({
  selector: 'app-section-restriction-editor',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCallout, GenericInput, GenericModal, GenericSelect],
  template: `
    <generic-modal
      [open]="true"
      title="Restricciones de acceso"
      [subtitle]="sectionTitle()"
      tone="cyan"
      size="xl"
      [dismissable]="!saving()"
      (closed)="cancelled.emit()"
    >
      <div class="restriction-editor">
        @if (requestError()) {
          <generic-callout tone="red" title="No se pudieron guardar los cambios">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <div class="configuration-grid">
          <generic-select
            label="Cómo combinar las condiciones"
            [options]="operatorOptions"
            [value]="operator()"
            [disabled]="readOnly() || saving()"
            (valueChange)="setOperator($event)"
          />
          <generic-select
            label="Si el estudiante no cumple"
            [options]="onUnmetOptions"
            [value]="onUnmet()"
            [disabled]="readOnly() || saving()"
            (valueChange)="setOnUnmet($event)"
          />
        </div>

        <section class="conditions" aria-labelledby="conditions-title">
          <div class="conditions-header">
            <div>
              <h3 id="conditions-title">Condiciones</h3>
              <p>{{ conditions().length }} de 10 configuradas</p>
            </div>
            @if (!readOnly()) {
              <div class="add-actions">
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="conditions().length >= 10 || saving()"
                  (click)="addCondition('DATE')"
                >
                  + Fecha
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="conditions().length >= 10 || saving()"
                  (click)="addCondition('GROUP')"
                >
                  + Comisión
                </generic-button>
              </div>
            }
          </div>

          @if (conditions().length === 0) {
            <div class="empty-conditions">
              <strong>Sin restricciones propias</strong>
              <span>La sección estará disponible según su visibilidad general.</span>
            </div>
          }

          @for (condition of conditions(); track condition.clientId; let index = $index) {
            <article class="condition-card">
              <div class="condition-title">
                <generic-badge [tone]="condition.type === 'DATE' ? 'cyan' : 'magenta'" size="sm">
                  {{ condition.type === 'DATE' ? 'FECHA' : 'COMISIÓN' }}
                </generic-badge>
                <span>Condición {{ index + 1 }}</span>
                @if (!readOnly()) {
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="saving()"
                    (click)="removeCondition(condition.clientId)"
                  >
                    Quitar
                  </generic-button>
                }
              </div>

              @if (condition.type === 'DATE') {
                <div class="date-grid">
                  <generic-input
                    label="Disponible desde (opcional)"
                    type="datetime-local"
                    [value]="toLocalValue(condition.from)"
                    [disabled]="readOnly() || saving()"
                    (valueChange)="updateDate(condition.clientId, 'from', $event)"
                  />
                  <generic-input
                    label="Disponible hasta (opcional)"
                    type="datetime-local"
                    [value]="toLocalValue(condition.until)"
                    [disabled]="readOnly() || saving()"
                    (valueChange)="updateDate(condition.clientId, 'until', $event)"
                  />
                </div>
              } @else {
                <generic-input
                  label="UUID de la comisión"
                  placeholder="11111111-1111-4111-8111-111111111111"
                  [value]="condition.cohortGroupId ?? ''"
                  [disabled]="readOnly() || saving()"
                  (valueChange)="updateGroup(condition.clientId, $event)"
                />
                <p class="field-help">
                  Debe ser una comisión activa de esta misma cohorte. El backend valida la
                  pertenencia.
                </p>
              }
            </article>
          }
        </section>

        <section class="summary" aria-live="polite">
          <h3>Resumen</h3>
          <p>{{ summary() }}</p>
        </section>

        @if (validationError()) {
          <generic-callout tone="red" title="Revisá la configuración">
            <p>{{ validationError() }}</p>
          </generic-callout>
        }
      </div>

      <div footer class="modal-actions">
        <generic-button variant="ghost" [disabled]="saving()" (click)="cancelled.emit()">
          Cancelar
        </generic-button>
        @if (!readOnly()) {
          <generic-button variant="cyan" [disabled]="saving()" (click)="submit()">
            {{ saving() ? 'Guardando…' : 'Guardar restricciones' }}
          </generic-button>
        }
      </div>
    </generic-modal>
  `,
  styles: `
    .restriction-editor {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .configuration-grid,
    .date-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }
    .conditions {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .conditions-header,
    .condition-title,
    .modal-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .conditions-header h3,
    .summary h3 {
      margin: 0;
      color: var(--text-primary);
      font-size: 1rem;
    }
    .conditions-header p,
    .field-help {
      margin: 0.25rem 0 0;
      color: var(--text-muted);
      font-size: 0.78rem;
    }
    .add-actions {
      display: flex;
      gap: 0.5rem;
    }
    .condition-card,
    .empty-conditions,
    .summary {
      padding: 1rem;
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      background: var(--bg-surface-alt);
    }
    .condition-title {
      justify-content: flex-start;
      margin-bottom: 1rem;
    }
    .condition-title generic-button {
      margin-left: auto;
    }
    .empty-conditions {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      text-align: center;
      color: var(--text-muted);
    }
    .summary p {
      margin: 0.5rem 0 0;
      color: var(--text-muted);
      line-height: 1.5;
    }
    .modal-actions {
      justify-content: flex-end;
    }
    @media (max-width: 680px) {
      .configuration-grid,
      .date-grid {
        grid-template-columns: 1fr;
      }
      .conditions-header {
        align-items: flex-start;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionRestrictionEditorComponent {
  readonly sectionTitle = input.required<string>();
  readonly configuration = input.required<SectionRestrictionConfiguration>();
  readonly readOnly = input(false);
  readonly saving = input(false);
  readonly requestError = input('');
  readonly saved = output<SectionRestrictionConfiguration>();
  readonly cancelled = output<void>();

  readonly operator = signal<RestrictionOperator>('ALL');
  readonly onUnmet = signal<RestrictionOnUnmet>('LOCKED');
  readonly conditions = signal<EditableRestrictionCondition[]>([]);
  readonly validationError = signal('');
  private nextClientId = 0;

  readonly operatorOptions: GenericSelectOption[] = [
    { value: 'ALL', label: 'Todas' },
    { value: 'ANY', label: 'Alguna' },
  ];
  readonly onUnmetOptions: GenericSelectOption[] = [
    { value: 'LOCKED', label: 'Mostrar bloqueada' },
    { value: 'HIDDEN', label: 'Ocultar por completo' },
  ];

  readonly summary = computed(() => {
    const count = this.conditions().length;
    if (count === 0) return 'No hay condiciones propias para esta sección.';
    const combination = this.operator() === 'ALL' ? 'todas' : 'al menos una';
    const result = this.onUnmet() === 'LOCKED' ? 'se mostrará bloqueada' : 'se ocultará';
    return `El estudiante debe cumplir ${combination} de las ${count} condiciones. Si no cumple, la sección ${result}.`;
  });

  constructor() {
    effect(() => {
      const configuration = this.configuration();
      this.operator.set(configuration.operator);
      this.onUnmet.set(configuration.onUnmet);
      this.conditions.set(
        configuration.conditions.map(condition => ({
          ...condition,
          clientId: this.nextClientId++,
        })),
      );
      this.validationError.set('');
    });
  }

  setOperator(value: string): void {
    if (value === 'ALL' || value === 'ANY') this.operator.set(value);
  }

  setOnUnmet(value: string): void {
    if (value === 'LOCKED' || value === 'HIDDEN') this.onUnmet.set(value);
  }

  addCondition(type: RestrictionConditionType): void {
    if (this.conditions().length >= 10) return;
    this.conditions.update(items => [...items, { type, clientId: this.nextClientId++ }]);
  }

  removeCondition(clientId: number): void {
    this.conditions.update(items => items.filter(item => item.clientId !== clientId));
  }

  updateDate(clientId: number, field: 'from' | 'until', value: string): void {
    this.conditions.update(items =>
      items.map(item =>
        item.clientId === clientId
          ? { ...item, [field]: value ? this.toOffsetDateTime(value) : undefined }
          : item,
      ),
    );
  }

  updateGroup(clientId: number, cohortGroupId: string): void {
    this.conditions.update(items =>
      items.map(item => (item.clientId === clientId ? { ...item, cohortGroupId } : item)),
    );
  }

  toLocalValue(value?: string): string {
    return value ? value.slice(0, 16) : '';
  }

  submit(): void {
    const error = this.validate();
    this.validationError.set(error);
    if (error) return;
    this.saved.emit({
      operator: this.operator(),
      onUnmet: this.onUnmet(),
      conditions: this.conditions().map(({ clientId: _clientId, ...condition }) => condition),
    });
  }

  private validate(): string {
    for (const condition of this.conditions()) {
      if (condition.type === 'DATE') {
        if (!condition.from && !condition.until)
          return 'Cada condición de fecha necesita apertura, cierre o ambos.';
        if (
          condition.from &&
          condition.until &&
          Date.parse(condition.from) >= Date.parse(condition.until)
        ) {
          return 'La fecha de apertura debe ser anterior a la fecha de cierre.';
        }
      } else if (!condition.cohortGroupId || !UUID_PATTERN.test(condition.cohortGroupId)) {
        return 'Cada condición de comisión necesita un UUID válido.';
      }
    }
    return '';
  }

  private toOffsetDateTime(localValue: string): string {
    const localDate = new Date(localValue);
    const offsetMinutes = -localDate.getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absoluteMinutes = Math.abs(offsetMinutes);
    const hours = Math.floor(absoluteMinutes / 60)
      .toString()
      .padStart(2, '0');
    const minutes = (absoluteMinutes % 60).toString().padStart(2, '0');
    return `${localValue}:00${sign}${hours}:${minutes}`;
  }
}
