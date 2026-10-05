import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';

import {
  humanizeEntryKey,
  ownValue,
  PARAMETER_VALUE_DISPLAY,
} from '../../../01-parameters-catalog/data-access/parameter-value-labels';
import { ParameterValueComponent } from '../../../01-parameters-catalog/ui/parameter-value/parameter-value.component';
import {
  ParameterToEdit,
  REASON_MIN_LENGTH,
  UpdateParameterPayload,
} from '../../data-access/parameter-mutation.models';
import {
  formatParameterValueInput,
  parseParameterValueInput,
  validateParameterValue,
} from '../../data-access/parameter-value.validator';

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
 * Shows the current parameter value formatted nicely with Spanish labels and units,
 * friendly form controls (select/number/grid inputs) for editing the new value,
 * and an expandable advanced JSON mode for direct raw input.
 */
@Component({
  selector: 'app-parameter-edit-modal',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericModal, GenericTextarea, ParameterValueComponent],
  template: `
    <generic-modal
      [open]="true"
      title="Modificar parámetro"
      [subtitle]="parameter().key"
      tone="cyan"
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
                      [value]="field.value"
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

        <!-- Advanced JSON editor (keeps textarea[0] for backward compat & direct JSON edits) -->
        <details class="advanced-json-details">
          <summary class="advanced-summary">Modo avanzado (JSON directo)</summary>
          <div class="json-editor-wrap">
            <generic-textarea
              label="Editor JSON"
              placeholder='Ej: 5, "mensual" o un objeto JSON'
              [rows]="4"
              [error]="valueError()"
              [disabled]="submitting()"
              [(value)]="rawValue"
            />
          </div>
        </details>

        <!-- Reason field (textarea[1]) -->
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
    </generic-modal>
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

    .advanced-json-details {
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: var(--radius-control, 4px);
      padding: 0.4rem 0.65rem;
      background: color-mix(in srgb, var(--bg-surface-alt, #18191b) 50%, transparent);
    }

    .advanced-summary {
      cursor: pointer;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--accent-secondary, #6a92a3);
      font-family: var(--font-arcade), sans-serif;
      user-select: none;
    }

    .advanced-summary:hover {
      color: var(--text-primary, #e4e2dc);
    }

    .json-editor-wrap {
      margin-top: 0.5rem;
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
  /** Raw JSON text of the new value, preloaded with the current one. */
  readonly rawValue = linkedSignal(() => formatParameterValueInput(this.parameter().value));
  /** Reason for the change. */
  readonly reason = linkedSignal({ source: this.parameter, computation: () => '' });
  /** Becomes true after the first submit attempt, so errors only show then. */
  readonly hasSubmitted = linkedSignal({ source: this.parameter, computation: () => false });

  private readonly parsedValue = computed(() => parseParameterValueInput(this.rawValue()));

  readonly parameterDisplay = computed(() => {
    const key = this.parameter().key;
    return ownValue(PARAMETER_VALUE_DISPLAY, key) ?? {};
  });

  readonly unitLabel = computed(() => this.parameterDisplay().unit ?? '');
  readonly prefixLabel = computed(() => this.parameterDisplay().prefix ?? '');

  readonly isPar15 = computed(() => this.parameter().key === 'PAR-15');
  readonly par15Options = PAR_15_OPTIONS;

  readonly isNumericScalar = computed(() => {
    const parsed = this.parsedValue();
    return !parsed.error && typeof parsed.value === 'number';
  });

  readonly numericScalarValue = computed(() => {
    const parsed = this.parsedValue();
    return !parsed.error && typeof parsed.value === 'number' ? parsed.value : '';
  });

  readonly isStringScalar = computed(() => {
    const parsed = this.parsedValue();
    return !parsed.error && typeof parsed.value === 'string';
  });

  readonly stringScalarValue = computed(() => {
    const parsed = this.parsedValue();
    return !parsed.error && typeof parsed.value === 'string' ? parsed.value : '';
  });

  readonly isObjectRecord = computed(() => {
    const parsed = this.parsedValue();
    return (
      !parsed.error &&
      typeof parsed.value === 'object' &&
      parsed.value !== null &&
      !Array.isArray(parsed.value)
    );
  });

  readonly objectFields = computed(() => {
    const parsed = this.parsedValue();
    if (
      parsed.error ||
      typeof parsed.value !== 'object' ||
      parsed.value === null ||
      Array.isArray(parsed.value)
    ) {
      return [];
    }
    const rec = parsed.value as Record<string, unknown>;
    const display = this.parameterDisplay();
    const entryLabels = display.entryLabels ?? {};
    return Object.keys(rec).map(key => ({
      key,
      label: ownValue(entryLabels, key) ?? humanizeEntryKey(key),
      value: rec[key],
    }));
  });

  onNumericChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const val = inputEl.value.trim();
    if (val === '') {
      this.rawValue.set('');
    } else {
      const num = Number(val);
      this.rawValue.set(Number.isNaN(num) ? val : String(num));
    }
  }

  onSelectChange(event: Event): void {
    const selectEl = event.target as HTMLSelectElement;
    this.rawValue.set(JSON.stringify(selectEl.value));
  }

  onStringChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    this.rawValue.set(JSON.stringify(inputEl.value));
  }

  onObjectPropertyChange(key: string, event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const rawVal = inputEl.value.trim();
    const parsed = this.parsedValue();
    if (!parsed.error && typeof parsed.value === 'object' && parsed.value !== null) {
      const currentObj = parsed.value as Record<string, unknown>;
      const numVal = Number(rawVal);
      const updatedValue = rawVal === '' ? '' : Number.isNaN(numVal) ? rawVal : numVal;
      const next = { ...currentObj, [key]: updatedValue };
      this.rawValue.set(JSON.stringify(next, null, 2));
    }
  }

  readonly valueError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const parsed = this.parsedValue();
    if (parsed.error) return parsed.error;
    return validateParameterValue(this.parameter().key, parsed.value);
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

    const parsed = this.parsedValue();
    this.confirmed.emit({
      value: parsed.value,
      reason: this.reason().trim(),
    });
  }
}
