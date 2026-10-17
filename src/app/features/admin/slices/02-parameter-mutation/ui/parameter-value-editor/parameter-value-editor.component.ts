import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericButtonStyle, GenericIconButton } from '@2026-p4-fe/ui';

import { ParameterValueDraft } from '../../data-access/parameter-value-draft';
import { MIN_LEVEL_CURVE_COUNT } from '../../data-access/parameter-value.validator';

const PAR_15_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'mensual', label: 'Mensual' },
  { value: 'trimestral', label: 'Trimestral' },
  { value: 'semestral', label: 'Semestral' },
  { value: 'anual', label: 'Anual' },
  { value: 'ante_cambio_modelo', label: 'Ante cambio de modelo' },
];

/**
 * Friendly controls for a new parameter value (select, number and grid inputs), with Spanish
 * labels and units. It only draws: the state and its rules live in the `ParameterValueDraft`
 * its container creates, so the admin edit form and the course parameters editor share them.
 */
@Component({
  selector: 'app-parameter-value-editor',
  standalone: true,
  imports: [GenericButtonStyle, GenericIconButton],
  template: `
    @if (draft().isPar15()) {
      <div class="field-group">
        <label class="field-label" for="par15-select">Frecuencia de actualización</label>
        <select
          id="par15-select"
          class="field-select"
          [disabled]="locked()"
          [value]="draft().stringScalarValue()"
          (change)="onSelectChange($event)"
        >
          @for (opt of par15Options; track opt.value) {
            <option [value]="opt.value">{{ opt.label }}</option>
          }
        </select>
      </div>
    } @else if (draft().isObjectRecord()) {
      <div class="object-fields-grid">
        @for (field of draft().objectFields(); track field.key) {
          <div class="field-group">
            <div class="field-label-row">
              <label class="field-label" [htmlFor]="'field-' + field.key">
                {{ field.label }}
              </label>
              @if (draft().canDeleteField(field.key)) {
                <button
                  genericIconButton
                  size="sm"
                  type="button"
                  [attr.aria-label]="'Quitar ' + field.label"
                  [disabled]="locked() || draft().isDeleteDisabled(field.key)"
                  (click)="draft().removeExistingField(field.key)"
                >
                  <svg class="tpi-icon tpi-icon-sm" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              }
            </div>
            <div class="input-with-unit">
              @if (draft().prefixLabel()) {
                <span class="prefix-badge">{{ draft().prefixLabel() }}</span>
              }
              <input
                [id]="'field-' + field.key"
                type="number"
                class="field-input"
                [value]="field.value ?? ''"
                [disabled]="locked()"
                (input)="onObjectPropertyChange(field.key, $event)"
              />
              @if (draft().unitLabel()) {
                <span class="unit-badge">{{ draft().unitLabel() }}</span>
              }
            </div>
          </div>
        }
      </div>

      @if (draft().isLevelCurve()) {
        <div class="field-hint level-curve-hint">
          La curva debe tener exactamente {{ minLevelCount }} niveles.
        </div>
      }

      @if (draft().canAddOptions()) {
        @for (row of draft().extraRows(); track row.id) {
          <div class="extra-row">
            @if (draft().hasFixedNames()) {
              <span class="extra-name-fixed">{{ row.label }}</span>
            } @else {
              <div class="input-with-unit">
                <input
                  type="text"
                  class="field-input"
                  aria-label="Nombre de la opción nueva"
                  placeholder="Nombre, ej. Muy fácil"
                  maxlength="40"
                  [value]="row.name"
                  [disabled]="locked()"
                  (input)="onExtraName(row.id, $event)"
                />
              </div>
            }
            <div class="input-with-unit">
              @if (draft().prefixLabel()) {
                <span class="prefix-badge">{{ draft().prefixLabel() }}</span>
              }
              <input
                type="number"
                class="field-input"
                [attr.aria-label]="'Valor de ' + (row.label || 'la opción nueva')"
                [value]="row.value ?? ''"
                [disabled]="locked()"
                (input)="onExtraValue(row.id, $event)"
              />
              @if (draft().unitLabel()) {
                <span class="unit-badge">{{ draft().unitLabel() }}</span>
              }
            </div>
            <button
              genericIconButton
              size="sm"
              type="button"
              [attr.aria-label]="'Quitar ' + (row.label || 'la opción nueva')"
              [disabled]="locked() || (draft().isLevelCurve() && draft().isDeleteLevelsDisabled())"
              (click)="draft().removeOption(row.id)"
            >
              <svg class="tpi-icon tpi-icon-sm" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        }
        <button
          genericButton
          variant="ghost"
          size="sm"
          type="button"
          class="add-option"
          [disabled]="locked() || draft().isAddLevelsDisabled()"
          (click)="draft().addOption()"
        >
          <svg class="tpi-icon tpi-icon-sm" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Agregar opción
        </button>
      }
    } @else if (draft().isNumericScalar()) {
      <div class="field-group">
        <div class="input-with-unit">
          @if (draft().prefixLabel()) {
            <span class="prefix-badge">{{ draft().prefixLabel() }}</span>
          }
          <input
            type="number"
            class="field-input"
            aria-label="Nuevo valor numérico"
            [value]="draft().numericScalarValue()"
            [disabled]="locked()"
            (input)="onNumericChange($event)"
            placeholder="Ingrese el nuevo valor numérico"
          />
          @if (draft().unitLabel()) {
            <span class="unit-badge">{{ draft().unitLabel() }}</span>
          }
        </div>
      </div>
    } @else if (draft().isStringScalar()) {
      <div class="field-group">
        <input
          type="text"
          class="field-input text-field"
          aria-label="Nuevo valor de texto"
          [value]="draft().stringScalarValue()"
          [disabled]="locked()"
          (input)="onStringChange($event)"
        />
      </div>
    }

    @if (draft().valueError()) {
      <div class="field-error-msg">{{ draft().valueError() }}</div>
    }
    @if (draft().extrasError()) {
      <div class="field-error-msg">{{ draft().extrasError() }}</div>
    }
  `,
  styles: `
    /* The container lays its sections out in a column; the editor keeps that rhythm inside. */
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .field-label {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-primary);
      font-family: var(--font-arcade), sans-serif;
    }

    .field-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      min-height: 1.75rem;
    }

    .level-curve-hint {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
      font-family: var(--font-arcade), sans-serif;
      margin-top: 0.25rem;
    }

    .object-fields-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 0.75rem;
    }

    .input-with-unit {
      display: flex;
      align-items: center;
      min-height: 2.25rem;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control, 4px);
      overflow: hidden;
      transition: border-color 0.15s ease;
    }

    .input-with-unit:focus-within {
      border-color: var(--border-highlight);
      outline: 3px solid var(--focus-glow);
      outline-offset: 2px;
    }

    .extra-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
      gap: 0.5rem;
      align-items: center;
      margin-top: 0.25rem;
    }

    .extra-name-fixed {
      display: flex;
      align-items: center;
      min-height: 2.25rem;
      padding: 0 0.25rem;
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-primary);
    }

    .add-option {
      justify-self: start;
      margin-top: 0.25rem;
    }

    [genericIconButton]:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .field-input {
      flex: 1;
      background: transparent;
      border: none;
      outline: none;
      padding: 0.5rem 0.65rem;
      color: var(--text-primary);
      font-family: var(--font-arcade), sans-serif;
      font-size: 0.9rem;
      min-width: 0;
    }

    .field-input.text-field {
      min-height: 2.25rem;
      box-sizing: border-box;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control, 4px);
      transition: border-color 0.15s ease;
    }

    .field-input.text-field:focus-visible {
      border-color: var(--border-highlight);
      outline: 3px solid var(--focus-glow);
      outline-offset: 2px;
    }

    .unit-badge,
    .prefix-badge {
      padding: 0 0.6rem;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--accent-secondary);
      font-family: var(--font-arcade), monospace;
      user-select: text;
    }

    .field-select {
      min-height: 2.25rem;
      box-sizing: border-box;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control, 4px);
      color: var(--text-primary);
      font-family: var(--font-arcade), sans-serif;
      font-size: 0.9rem;
      padding: 0.5rem 0.75rem;
      cursor: pointer;
      transition: border-color 0.15s ease;
    }

    .field-select:focus {
      border-color: var(--border-highlight);
    }

    .field-select option {
      background: var(--bg-surface);
      color: var(--text-primary);
    }

    .field-error-msg {
      font-size: 0.8rem;
      color: var(--accent-danger);
      font-family: var(--font-arcade), sans-serif;
      margin-top: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterValueEditorComponent {
  /** Editing state to draw; the container owns it and reads the value from it. */
  readonly draft = input.required<ParameterValueDraft>();
  /** True while saving or while the container asks a question: the controls are disabled. */
  readonly locked = input(false);

  readonly par15Options = PAR_15_OPTIONS;
  readonly minLevelCount = MIN_LEVEL_CURVE_COUNT;

  onExtraName(id: number, event: Event): void {
    this.draft().setExtraName(id, (event.target as HTMLInputElement).value);
  }

  onExtraValue(id: number, event: Event): void {
    this.draft().setExtraValue(id, readNumber(event));
  }

  onNumericChange(event: Event): void {
    this.draft().setValue(readNumber(event));
  }

  onSelectChange(event: Event): void {
    this.draft().setValue((event.target as HTMLSelectElement).value);
  }

  onStringChange(event: Event): void {
    this.draft().setValue((event.target as HTMLInputElement).value);
  }

  onObjectPropertyChange(key: string, event: Event): void {
    this.draft().setObjectField(key, readNumber(event));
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
