import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericDrawer, GenericTextarea } from '@2026-p4-fe/ui';

import {
  humanizeEntryKey,
  ownValue,
  PARAMETER_VALUE_DISPLAY,
} from '../../../01-parameters-catalog/data-access/parameter-value-labels';
import { orderKeys } from '../../../01-parameters-catalog/data-access/parameter-value-view';
import { ParameterValueComponent } from '../../../01-parameters-catalog/ui/parameter-value/parameter-value.component';
import {
  ParameterToEdit,
  REASON_MIN_LENGTH,
  UpdateParameterPayload,
} from '../../data-access/parameter-mutation.models';
import { validateParameterValue } from '../../data-access/parameter-value.validator';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

const PAR_15_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'mensual', label: 'Mensual' },
  { value: 'trimestral', label: 'Trimestral' },
  { value: 'semestral', label: 'Semestral' },
  { value: 'anual', label: 'Anual' },
  { value: 'ante_cambio_modelo', label: 'Ante cambio de modelo' },
];

/**
 * Edit form for a single global parameter (HU01 CA1/CA2/CA4, Slice 2).
 *
 * Shows the current parameter value formatted nicely with Spanish labels and units
 * and friendly form controls (select/number/grid inputs) for editing the new value.
 * The admin never sees or types JSON: the draft is kept as a typed value (number,
 * text or flat object of numbers) and goes to the backend exactly as such.
 */
@Component({
  selector: 'app-parameter-edit-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericTextarea,
    ParameterValueComponent,
  ],
  template: `
    <generic-drawer
      [open]="true"
      title="Modificar parámetro"
      [subtitle]="parameter().key"
      size="md"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="red" title="No se pudo modificar el parámetro">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-callout tone="gold" title="Este cambio no es retroactivo">
          <p>Este cambio entra en vigencia de ahora en adelante y no recalcula históricos.</p>
        </generic-callout>

        <!-- Current parameter value presentation -->
        <div class="current-value-section">
          <span class="section-label">Valor vigente actual (v{{ parameter().version }})</span>
          <div class="current-value-card">
            <app-parameter-value [value]="parameter().value" [parameterKey]="parameter().key" />
          </div>
        </div>

        <!-- Visual editor for new value -->
        <div class="visual-editor-section">
          <span class="section-label">Nuevo valor a aplicar</span>

          @if (isPar15()) {
            <div class="field-group">
              <label class="field-label" for="par15-select">Frecuencia de actualización</label>
              <select
                id="par15-select"
                class="field-select"
                [disabled]="submitting()"
                [value]="stringScalarValue()"
                (change)="onSelectChange($event)"
              >
                @for (opt of par15Options; track opt.value) {
                  <option [value]="opt.value">{{ opt.label }}</option>
                }
              </select>
            </div>
          } @else if (isObjectRecord()) {
            <div class="object-fields-grid">
              @for (field of objectFields(); track field.key) {
                <div class="field-group">
                  <label class="field-label" [htmlFor]="'field-' + field.key">
                    {{ field.label }}
                  </label>
                  <div class="input-with-unit">
                    @if (prefixLabel()) {
                      <span class="prefix-badge">{{ prefixLabel() }}</span>
                    }
                    <input
                      [id]="'field-' + field.key"
                      type="number"
                      class="field-input"
                      [value]="field.value ?? ''"
                      [disabled]="submitting()"
                      (input)="onObjectPropertyChange(field.key, $event)"
                    />
                    @if (unitLabel()) {
                      <span class="unit-badge">{{ unitLabel() }}</span>
                    }
                  </div>
                </div>
              }
            </div>
          } @else if (isNumericScalar()) {
            <div class="field-group">
              <div class="input-with-unit">
                @if (prefixLabel()) {
                  <span class="prefix-badge">{{ prefixLabel() }}</span>
                }
                <input
                  type="number"
                  class="field-input"
                  aria-label="Nuevo valor numérico"
                  [value]="numericScalarValue()"
                  [disabled]="submitting()"
                  (input)="onNumericChange($event)"
                  placeholder="Ingrese el nuevo valor numérico"
                />
                @if (unitLabel()) {
                  <span class="unit-badge">{{ unitLabel() }}</span>
                }
              </div>
            </div>
          } @else if (isStringScalar()) {
            <div class="field-group">
              <input
                type="text"
                class="field-input text-field"
                aria-label="Nuevo valor de texto"
                [value]="stringScalarValue()"
                [disabled]="submitting()"
                (input)="onStringChange($event)"
              />
            </div>
          }

          @if (valueError()) {
            <div class="field-error-msg">{{ valueError() }}</div>
          }
        </div>

        <!-- Reason of the change -->
        <generic-textarea
          label="Motivo del cambio"
          placeholder="Explicá por qué se modifica este parámetro"
          [rows]="3"
          [showCount]="true"
          [maxLength]="500"
          [error]="reasonError()"
          [disabled]="submitting()"
          [(value)]="reason"
        />

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            Cancelar
          </generic-button>
          <generic-button type="submit" variant="cyan" [disabled]="submitting()">
            {{ submitting() ? 'Guardando...' : 'Guardar cambio' }}
          </generic-button>
        </div>
      </form>
    </generic-drawer>
  `,
  styles: `
    .form {
      display: grid;
      gap: 1.15rem;
      font-family: var(--font-arcade), sans-serif;
    }

    .form p {
      margin: 0;
    }

    .current-value-section,
    .visual-editor-section {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .section-label {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted, #8f918e);
      font-family: var(--font-arcade), sans-serif;
      user-select: text;
    }

    .current-value-card {
      padding: 0.65rem 0.85rem;
      background: var(--bg-surface-alt, #18191b);
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: var(--radius-control, 4px);
      user-select: text;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .field-label {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-primary, #e4e2dc);
      font-family: var(--font-arcade), sans-serif;
    }

    .object-fields-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 0.75rem;
    }

    .input-with-unit {
      display: flex;
      align-items: center;
      background: var(--bg-surface-alt, #18191b);
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: var(--radius-control, 4px);
      overflow: hidden;
      transition: border-color 0.15s ease;
    }

    .input-with-unit:focus-within {
      border-color: var(--border-highlight, #b8a87a);
    }

    .field-input {
      flex: 1;
      background: transparent;
      border: none;
      outline: none;
      padding: 0.5rem 0.65rem;
      color: var(--text-primary, #e4e2dc);
      font-family: var(--font-arcade), sans-serif;
      font-size: 0.9rem;
      min-width: 0;
    }

    .field-input.text-field {
      background: var(--bg-surface-alt, #18191b);
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: var(--radius-control, 4px);
    }

    .unit-badge,
    .prefix-badge {
      padding: 0 0.6rem;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--accent-secondary, #6a92a3);
      font-family: var(--font-arcade), monospace;
      user-select: text;
    }

    .field-select {
      background: var(--bg-surface-alt, #18191b);
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: var(--radius-control, 4px);
      color: var(--text-primary, #e4e2dc);
      font-family: var(--font-arcade), sans-serif;
      font-size: 0.9rem;
      padding: 0.5rem 0.75rem;
      outline: none;
      cursor: pointer;
      transition: border-color 0.15s ease;
    }

    .field-select:focus {
      border-color: var(--border-highlight, #b8a87a);
    }

    .field-select option {
      background: var(--bg-surface, #1e1f21);
      color: var(--text-primary, #e4e2dc);
    }

    .field-error-msg {
      font-size: 0.8rem;
      color: var(--accent-danger, #c45c52);
      font-family: var(--font-arcade), sans-serif;
      margin-top: 0.25rem;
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
export class ParameterEditModalComponent {
  /** Parameter currently shown for editing. */
  readonly parameter = input.required<ParameterToEdit>();
  /** True while the (future) PUT request is in flight. */
  readonly submitting = input(false);
  /** Error message from the last failed submit attempt, if any. */
  readonly requestError = input('');

  /** Emits the new value and reason once both pass client-side validation. */
  readonly confirmed = output<UpdateParameterPayload>();
  /** Emits when the admin cancels or dismisses the modal. */
  readonly cancelled = output<void>();

  // The form state is linked to the parameter: when the container reuses this
  // instance for another parameter, the value is preloaded again and the
  // reason and submit attempt start over instead of leaking from the last one.
  /**
   * New value being edited, preloaded with the current one. A blank number field
   * is `undefined`, so it is reported as missing instead of being sent as `""`.
   */
  readonly draftValue = linkedSignal<unknown>(() => this.parameter().value);
  /** Reason for the change. */
  readonly reason = linkedSignal({ source: this.parameter, computation: () => '' });
  /** Becomes true after the first submit attempt, so errors only show then. */
  readonly hasSubmitted = linkedSignal({ source: this.parameter, computation: () => false });

  readonly parameterDisplay = computed(() => {
    const key = this.parameter().key;
    return ownValue(PARAMETER_VALUE_DISPLAY, key) ?? {};
  });

  readonly unitLabel = computed(() => this.parameterDisplay().unit ?? '');
  readonly prefixLabel = computed(() => this.parameterDisplay().prefix ?? '');

  readonly isPar15 = computed(() => this.parameter().key === 'PAR-15');
  readonly par15Options = PAR_15_OPTIONS;

  // The kind of control follows the type of the current value, not of the draft,
  // so clearing a field never swaps the control under the admin's cursor.
  readonly isNumericScalar = computed(() => typeof this.parameter().value === 'number');
  readonly isStringScalar = computed(() => typeof this.parameter().value === 'string');
  readonly isObjectRecord = computed(() => isRecord(this.parameter().value));

  readonly numericScalarValue = computed(() => {
    const draft = this.draftValue();
    return typeof draft === 'number' ? draft : '';
  });

  readonly stringScalarValue = computed(() => {
    const draft = this.draftValue();
    return typeof draft === 'string' ? draft : '';
  });

  /** Fields of an object parameter, in the order of its label dictionary (jsonb reorders keys). */
  readonly objectFields = computed(() => {
    const draft = this.draftValue();
    if (!isRecord(draft)) {
      return [];
    }
    const display = this.parameterDisplay();
    const entryLabels = display.entryLabels ?? {};
    return orderKeys(Object.keys(draft), display).map(key => ({
      key,
      label: ownValue(entryLabels, key) ?? humanizeEntryKey(key),
      value: draft[key],
    }));
  });

  onNumericChange(event: Event): void {
    this.draftValue.set(readNumber(event));
  }

  onSelectChange(event: Event): void {
    this.draftValue.set((event.target as HTMLSelectElement).value);
  }

  onStringChange(event: Event): void {
    this.draftValue.set((event.target as HTMLInputElement).value);
  }

  onObjectPropertyChange(key: string, event: Event): void {
    const draft = this.draftValue();
    if (isRecord(draft)) {
      this.draftValue.set({ ...draft, [key]: readNumber(event) });
    }
  }

  readonly valueError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const draft = this.draftValue();
    if (draft === undefined || draft === null || draft === '') {
      return 'El valor es obligatorio.';
    }
    if (isRecord(draft) && Object.values(draft).some(entry => !isFiniteNumber(entry))) {
      return 'Completá todos los campos con un número.';
    }
    return validateParameterValue(this.parameter().key, draft);
  });

  readonly reasonError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const reason = this.reason().trim();
    if (!reason) return 'El motivo es obligatorio.';
    return reason.length >= REASON_MIN_LENGTH
      ? ''
      : `El motivo debe tener al menos ${REASON_MIN_LENGTH} caracteres.`;
  });

  submit(event: SubmitEvent): void {
    event.preventDefault();
    // Enter can submit again before the disabled button reaches the DOM.
    if (this.submitting()) return;
    this.hasSubmitted.set(true);
    if (this.valueError() || this.reasonError()) return;

    this.confirmed.emit({
      value: this.draftValue(),
      reason: this.reason().trim(),
    });
  }
}

/** Reads a number input: a blank or unreadable field is `undefined`, never `""`. */
function readNumber(event: Event): number | undefined {
  const text = (event.target as HTMLInputElement).value.trim();
  if (text === '') {
    return undefined;
  }
  const parsed = Number(text);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
