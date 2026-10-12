import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { disabled, form, FormField, maxLength, validate } from '@angular/forms/signals';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericIconButton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { requiredText } from '../../../../utils/signal-form-rules';
import {
  humanizeEntryKey,
  ownValue,
  PARAMETER_VALUE_DISPLAY,
} from '../../../01-parameters-catalog/data-access/parameter-value-labels';
import { orderKeys } from '../../../01-parameters-catalog/data-access/parameter-value-view';
import { ParameterValueComponent } from '../../../01-parameters-catalog/ui/parameter-value/parameter-value.component';
import {
  findDifficultiesBelowBase,
  hasUnsavedChanges,
  LowXpDifficulty,
} from '../../data-access/parameter-change-review';
import {
  ParameterToEdit,
  REASON_MIN_LENGTH,
  UpdateParameterPayload,
} from '../../data-access/parameter-mutation.models';
import {
  BASE_DIFFICULTIES,
  MAX_LEVEL_CURVE_COUNT,
  MIN_LEVEL_CURVE_COUNT,
  validateParameterValue,
} from '../../data-access/parameter-value.validator';
import { ParameterConfirmDialogComponent } from '../parameter-confirm-dialog/parameter-confirm-dialog.component';

/** Parameters whose set of options the admin can grow with the + button. */
const ADDABLE_OPTION_KEYS: ReadonlySet<string> = new Set(['PAR-01', 'PAR-02', 'PAR-09']);

/**
 * Longest reason the panel accepts. It is a limit of this form only: the backend asks for at
 * least `REASON_MIN_LENGTH` characters and stores the reason as `TEXT`, with no maximum.
 */
const REASON_MAX_LENGTH = 500;

/** Values of the form: the reason is its only text field, so it is the only signal form. */
interface ReasonFormModel {
  reason: string;
}

/**
 * The question the panel is asking the admin; `null` when it is not asking anything.
 * `then` is what the admin wanted to do when the discard question came up (open another
 * parameter); without it, discarding just closes the panel.
 */
type PendingDialog =
  | { readonly kind: 'low-xp'; readonly items: readonly LowXpDifficulty[] }
  | { readonly kind: 'discard'; readonly then?: () => void };

/** Level curve: new options are the next levels, so their names are not typed. */
const LEVEL_CURVE_KEY = 'PAR-09';

/** An option the admin is adding on top of the existing ones, before saving. */
interface ExtraOption {
  readonly id: number;
  readonly name: string;
  readonly value: number | undefined;
}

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
    FormField,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericIconButton,
    GenericTextarea,
    ParameterConfirmDialogComponent,
    ParameterValueComponent,
  ],
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
  },
  template: `
    <div class="edit-panel" role="region" aria-label="Modificar parámetro">
      <header class="panel-header">
        <div class="title-group">
          <h3 class="panel-title">Modificar parámetro</h3>
          <span class="panel-subtitle">{{ parameter().key }}</span>
        </div>
        <button
          genericIconButton
          size="sm"
          type="button"
          aria-label="Cerrar panel de edición"
          [disabled]="isLocked()"
          (click)="requestClose()"
        >
          <svg class="tpi-icon tpi-icon-sm" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </header>

      <form class="form" (submit)="submit($event)" novalidate>
        <!-- While a question is open, the fields are inert: the admin answers it first. -->
        <div class="form-body" [attr.inert]="dialog() ? '' : null">
          @if (requestError()) {
            <generic-callout tone="danger" title="No se pudo modificar el parámetro">
              <p>{{ requestError() }}</p>
            </generic-callout>
          }

          <generic-callout tone="warning" title="Este cambio no es retroactivo">
            <p>
              La modificación entrará en vigencia a partir de su guardado y no afectará registros
              históricos.
            </p>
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
                  [disabled]="isLocked()"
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
                    <div class="field-label-row">
                      <label class="field-label" [htmlFor]="'field-' + field.key">
                        {{ field.label }}
                      </label>
                      @if (canDeleteField(field.key)) {
                        <button
                          genericIconButton
                          size="sm"
                          type="button"
                          [attr.aria-label]="'Quitar ' + field.label"
                          [disabled]="isLocked() || isDeleteDisabled(field.key)"
                          (click)="removeExistingField(field.key)"
                        >
                          <svg class="tpi-icon tpi-icon-sm" viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M18 6 6 18M6 6l12 12" />
                          </svg>
                        </button>
                      }
                    </div>
                    <div class="input-with-unit">
                      @if (prefixLabel()) {
                        <span class="prefix-badge">{{ prefixLabel() }}</span>
                      }
                      <input
                        [id]="'field-' + field.key"
                        type="number"
                        class="field-input"
                        [value]="field.value ?? ''"
                        [disabled]="isLocked()"
                        (input)="onObjectPropertyChange(field.key, $event)"
                      />
                      @if (unitLabel()) {
                        <span class="unit-badge">{{ unitLabel() }}</span>
                      }
                    </div>
                  </div>
                }
              </div>

              @if (isLevelCurve()) {
                <div class="field-hint level-curve-hint">
                  La curva debe tener exactamente {{ minLevelCount }} niveles.
                </div>
              }

              @if (canAddOptions()) {
                @for (row of extraRows(); track row.id) {
                  <div class="extra-row">
                    @if (hasFixedNames()) {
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
                          [disabled]="isLocked()"
                          (input)="onExtraName(row.id, $event)"
                        />
                      </div>
                    }
                    <div class="input-with-unit">
                      @if (prefixLabel()) {
                        <span class="prefix-badge">{{ prefixLabel() }}</span>
                      }
                      <input
                        type="number"
                        class="field-input"
                        [attr.aria-label]="'Valor de ' + (row.label || 'la opción nueva')"
                        [value]="row.value ?? ''"
                        [disabled]="isLocked()"
                        (input)="onExtraValue(row.id, $event)"
                      />
                      @if (unitLabel()) {
                        <span class="unit-badge">{{ unitLabel() }}</span>
                      }
                    </div>
                    <button
                      genericIconButton
                      size="sm"
                      type="button"
                      [attr.aria-label]="'Quitar ' + (row.label || 'la opción nueva')"
                      [disabled]="isLocked() || (isLevelCurve() && isDeleteLevelsDisabled())"
                      (click)="removeOption(row.id)"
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
                  [disabled]="isLocked() || isAddLevelsDisabled()"
                  (click)="addOption()"
                >
                  <svg class="tpi-icon tpi-icon-sm" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Agregar opción
                </button>
              }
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
                    [disabled]="isLocked()"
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
                  [disabled]="isLocked()"
                  (input)="onStringChange($event)"
                />
              </div>
            }

            @if (valueError()) {
              <div class="field-error-msg">{{ valueError() }}</div>
            }
            @if (extrasError()) {
              <div class="field-error-msg">{{ extrasError() }}</div>
            }

            @if (showPendingNotice()) {
              <generic-callout tone="info" title="Falta guardar el cambio">
                <p>
                  Escribí el motivo de la modificación y seleccioná «Guardar cambio» para aplicarla.
                </p>
              </generic-callout>
            }
          </div>

          <!-- Reason of the change -->
          <generic-textarea
            label="Motivo del cambio"
            [hint]="reasonHint"
            placeholder="Explicá por qué se modifica este parámetro"
            [rows]="2"
            [showCount]="true"
            [error]="reasonError()"
            [formField]="reasonForm.reason"
          />
        </div>

        @if (dialog(); as pending) {
          @if (pending.kind === 'low-xp') {
            <app-parameter-confirm-dialog
              title="¿Seguro de estos puntos?"
              confirmLabel="Sí, guardar así"
              cancelLabel="Revisar el número"
              (confirmed)="acceptLowXp()"
              (cancelled)="dismissDialog()"
            >
              @for (line of lowXpLines(); track line) {
                <p>{{ line }}</p>
              }
              <p>
                Esta dificultad otorga menos experiencia que los niveles base predeterminados.
                Verificá si el valor ingresado es correcto antes de continuar. ¿Querés guardarla de
                todos modos?
              </p>
            </app-parameter-confirm-dialog>
          } @else {
            <app-parameter-confirm-dialog
              title="Tus cambios todavía no están guardados"
              confirmLabel="Salir sin guardar"
              cancelLabel="Seguir editando"
              confirmVariant="danger"
              (confirmed)="discardChanges()"
              (cancelled)="dismissDialog()"
            >
              <p>{{ discardMessage() }}</p>
            </app-parameter-confirm-dialog>
          }
        }

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="isLocked()"
            (click)="requestClose()"
          >
            Cancelar
          </generic-button>
          <generic-button type="submit" variant="primary" [disabled]="!canSubmit()">
            {{ submitting() ? 'Guardando...' : 'Guardar cambio' }}
          </generic-button>
        </div>
      </form>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    /* Header and actions stay in place; only the form body scrolls when the panel is short. */
    .edit-panel {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
      /* Same frame as the table next to it, so both edges line up. */
      background: var(--bg-surface);
      border: var(--border-width, 1px) solid var(--border-subtle);
      border-radius: var(--radius-card, 8px);
      font-family: var(--font-arcade), sans-serif;
    }

    .panel-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      flex: none;
      padding: 1rem 1.25rem 0.625rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .panel-title {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--tpi-text);
      line-height: 1.25;
    }

    .panel-subtitle {
      display: inline-block;
      margin-top: 0.25rem;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--tpi-text-secondary);
    }

    .form {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      font-family: var(--font-arcade), sans-serif;
    }

    /* Locked while a question is open: it reads as paused, not as editable. */
    .form-body[inert] {
      opacity: 0.55;
    }

    .form-body {
      display: grid;
      flex: 1;
      gap: 0.9rem;
      min-height: 0;
      padding: 0.9rem 1.25rem;
      overflow-y: auto;
      align-content: start;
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
      color: var(--text-muted);
      font-family: var(--font-arcade), sans-serif;
      user-select: text;
    }

    .current-value-card {
      padding: 0.65rem 0.85rem;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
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
      color: var(--text-primary);
      font-family: var(--font-arcade), sans-serif;
    }

    .field-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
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
    }

    .extra-name-fixed {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-primary);
    }

    .add-option {
      justify-self: start;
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
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control, 4px);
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

    .actions {
      display: flex;
      justify-content: flex-end;
      flex: none;
      gap: 0.75rem;
      padding: 0.75rem 1.25rem;
      border-top: 1px solid var(--tpi-border);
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

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  // The form state is linked to the parameter: when the container reuses this
  // instance for another parameter, the value is preloaded again and the
  // reason and submit attempt start over instead of leaking from the last one.
  /**
   * New value being edited, preloaded with the current one. A blank number field
   * is `undefined`, so it is reported as missing instead of being sent as `""`.
   */
  readonly draftValue = linkedSignal<unknown>(() => this.parameter().value);
  /** Values of the signal form; they start over with each parameter. */
  private readonly reasonModel = linkedSignal<ParameterToEdit, ReasonFormModel>({
    source: this.parameter,
    computation: () => ({ reason: '' }),
  });
  /**
   * Signal form of the change. The reason is mandatory and trimmed before it is measured, so
   * "   " or a few spaces around a short text never count. `formField` carries the rules to the
   * textarea (required mark, length limit and disabled state), so the template does not repeat them.
   */
  readonly reasonForm = form(this.reasonModel, path => {
    disabled(path.reason, () => this.isLocked());
    requiredText(path.reason);
    validate(path.reason, ({ value }) => {
      const length = value().trim().length;
      return length > 0 && length < REASON_MIN_LENGTH ? { kind: 'minLength' } : null;
    });
    maxLength(path.reason, REASON_MAX_LENGTH);
  });
  /** Reason for the change, as typed. */
  readonly reason = computed(() => this.reasonModel().reason);
  /** Becomes true after the first submit attempt, so errors only show then. */
  readonly hasSubmitted = linkedSignal({ source: this.parameter, computation: () => false });
  /** Question the panel is asking the admin; it starts over with each parameter. */
  readonly dialog = linkedSignal<ParameterToEdit, PendingDialog | null>({
    source: this.parameter,
    computation: () => null,
  });

  /** Options added with the + button; they start over with each parameter. */
  readonly extras = linkedSignal<ParameterToEdit, ExtraOption[]>({
    source: this.parameter,
    computation: () => [],
  });
  private nextExtraId = 0;

  readonly canAddOptions = computed(
    () => ADDABLE_OPTION_KEYS.has(this.parameter().key) && isRecord(this.parameter().value),
  );
  /** The level curve names its new options itself ("Nivel 6", key `level_6`). */
  readonly hasFixedNames = computed(() => this.parameter().key === LEVEL_CURVE_KEY);

  /** The added options with the key they will be saved under and the label shown to the admin. */
  readonly extraRows = computed(() => {
    const draft = this.draftValue();
    const existing = isRecord(draft) ? Object.keys(draft) : [];
    const lastLevel = Math.max(0, ...existing.map(levelNumber));
    return this.extras().map((extra, index) => {
      if (this.hasFixedNames()) {
        const level = lastLevel + index + 1;
        return { ...extra, key: `level_${level}`, label: `Nivel ${level}` };
      }
      const name = extra.name.trim().replace(/\s+/g, ' ');
      return { ...extra, key: name.toLowerCase().replace(/ /g, '_'), label: name };
    });
  });

  /** Existing value plus the added options: what is validated and saved. */
  readonly finalValue = computed(() => {
    const draft = this.draftValue();
    if (!isRecord(draft) || this.extras().length === 0) {
      return draft;
    }
    return {
      ...draft,
      ...Object.fromEntries(this.extraRows().map(row => [row.key, row.value])),
    };
  });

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

  readonly isLevelCurve = computed(() => this.parameter().key === LEVEL_CURVE_KEY);
  readonly minLevelCount = MIN_LEVEL_CURVE_COUNT;

  readonly totalLevelsCount = computed(() => {
    const draft = this.draftValue();
    const existingCount = isRecord(draft) ? Object.keys(draft).length : 0;
    return existingCount + this.extras().length;
  });

  readonly isDeleteLevelsDisabled = computed(
    () => this.isLevelCurve() && this.totalLevelsCount() <= MIN_LEVEL_CURVE_COUNT,
  );

  /** The level curve has exactly 10 levels (RF-NIV-04): no level is added past the tenth. */
  readonly isAddLevelsDisabled = computed(
    () => this.isLevelCurve() && this.totalLevelsCount() >= MAX_LEVEL_CURVE_COUNT,
  );

  /** Fields of an object parameter, in the order of its label dictionary (jsonb reorders keys). */
  readonly objectFields = computed(() => {
    const draft = this.draftValue();
    if (!isRecord(draft)) {
      return [];
    }
    const display = this.parameterDisplay();
    const entryLabels = display.entryLabels ?? {};
    let keys = Object.keys(draft);
    if (this.isLevelCurve()) {
      keys = [...keys].sort((a, b) => levelNumber(a) - levelNumber(b));
    } else {
      keys = orderKeys(keys, display);
    }
    return keys.map(key => ({
      key,
      label: ownValue(entryLabels, key) ?? humanizeEntryKey(key),
      value: draft[key],
    }));
  });

  canDeleteField(key: string): boolean {
    if (!this.canAddOptions()) {
      return false;
    }
    if (this.isLevelCurve()) {
      return true;
    }
    const base = BASE_DIFFICULTIES.get(this.parameter().key);
    if (base?.some(b => b.toLowerCase() === key.toLowerCase())) {
      return false;
    }
    return true;
  }

  isDeleteDisabled(_key?: string): boolean {
    if (this.isLevelCurve()) {
      return this.isDeleteLevelsDisabled();
    }
    return false;
  }

  removeExistingField(key: string): void {
    const draft = this.draftValue();
    if (!isRecord(draft)) return;

    if (this.isLevelCurve()) {
      if (this.isDeleteLevelsDisabled()) return;

      const sortedEntries = Object.entries(draft)
        .map(([k, val]) => ({ key: k, num: levelNumber(k), val }))
        .sort((a, b) => a.num - b.num);

      const remaining = sortedEntries.filter(e => e.key !== key);

      const renumbered: Record<string, unknown> = {};
      remaining.forEach((e, idx) => {
        renumbered[`level_${idx + 1}`] = e.val;
      });

      this.draftValue.set(renumbered);
    } else {
      if (!this.canDeleteField(key)) return;
      const copy = { ...draft };
      delete copy[key];
      this.draftValue.set(copy);
    }
  }

  addOption(): void {
    if (this.isAddLevelsDisabled()) {
      return;
    }
    this.extras.update(list => [...list, { id: this.nextExtraId++, name: '', value: undefined }]);
  }

  removeOption(id: number): void {
    if (this.isLevelCurve() && this.isDeleteLevelsDisabled()) {
      return;
    }
    this.extras.update(list => list.filter(extra => extra.id !== id));
  }

  onExtraName(id: number, event: Event): void {
    const name = (event.target as HTMLInputElement).value;
    this.extras.update(list => list.map(extra => (extra.id === id ? { ...extra, name } : extra)));
  }

  onExtraValue(id: number, event: Event): void {
    const value = readNumber(event);
    this.extras.update(list => list.map(extra => (extra.id === id ? { ...extra, value } : extra)));
  }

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
    return validateParameterValue(this.parameter().key, this.finalValue());
  });

  /** Problems of the added options: missing or repeated names, missing values. */
  readonly extrasError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const draft = this.draftValue();
    const entryLabels = this.parameterDisplay().entryLabels ?? {};
    const taken = new Set<string>();
    if (isRecord(draft)) {
      for (const key of Object.keys(draft)) {
        taken.add(key.toLowerCase());
        taken.add((ownValue(entryLabels, key) ?? humanizeEntryKey(key)).toLowerCase());
      }
    }
    for (const row of this.extraRows()) {
      if (!row.key) return 'Poné un nombre a cada opción nueva.';
      if (taken.has(row.key) || taken.has(row.label.toLowerCase())) {
        return `Ya existe una opción llamada "${row.label}".`;
      }
      taken.add(row.key);
      if (!isFiniteNumber(row.value)) return 'Completá el valor de cada opción nueva.';
    }
    return '';
  });

  /** Shown under the reason field so the admin knows why saving is disabled. */
  readonly reasonHint = `Mínimo ${REASON_MIN_LENGTH} caracteres.`;

  /** Saving unlocks once the reason is long enough; the value is checked on submit. */
  /** Fields and buttons are locked while saving or while a question is open in the panel. */
  readonly isLocked = computed(() => this.submitting() || this.dialog() !== null);

  readonly canSubmit = computed(() => {
    if (this.isLocked()) return false;
    if (!this.isReasonValid()) return false;
    if (
      this.isLevelCurve() &&
      (this.totalLevelsCount() < MIN_LEVEL_CURVE_COUNT ||
        this.totalLevelsCount() > MAX_LEVEL_CURVE_COUNT)
    ) {
      return false;
    }
    return true;
  });

  readonly reasonError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const kinds = this.reasonForm
      .reason()
      .errors()
      .map(error => error.kind);
    if (kinds.includes('required') || kinds.includes('blank')) {
      return 'El motivo es obligatorio.';
    }
    return kinds.includes('minLength')
      ? `El motivo debe tener al menos ${REASON_MIN_LENGTH} caracteres.`
      : '';
  });

  /** Whether the reason is written and long enough, which is what unlocks Guardar cambio. */
  // Read from the text, not from the field's validity: a locked field is always valid, so the
  // answer would change as soon as a question opens.
  private readonly isReasonValid = computed(() => this.reason().trim().length >= REASON_MIN_LENGTH);

  /** The admin changed the value, whether by editing, adding or removing an option. */
  private readonly hasValueChanged = computed(() =>
    hasUnsavedChanges(this.parameter().value, this.finalValue(), ''),
  );

  /** Closing the panel now would lose a changed value or a reason already typed. */
  private readonly hasUnsavedWork = computed(() =>
    hasUnsavedChanges(this.parameter().value, this.finalValue(), this.reason()),
  );

  /**
   * Reminds the admin that a change is only applied with its reason and Guardar cambio. Removing
   * an option shows no result by itself, so without this the admin may think it was already saved.
   */
  readonly showPendingNotice = computed(() => this.hasValueChanged() && !this.isReasonValid());

  /** One sentence per added difficulty, naming every base difficulty that grants more XP. */
  readonly lowXpLines = computed(() => {
    const pending = this.dialog();
    if (pending?.kind !== 'low-xp') return [];
    const labels = this.parameterDisplay().entryLabels ?? {};
    const rowLabels = new Map(this.extraRows().map(row => [row.key, row.label]));
    const name = (key: string): string =>
      rowLabels.get(key) ?? ownValue(labels, key) ?? humanizeEntryKey(key);
    const amount = (xp: number): string => `${this.prefixLabel()}${xp} ${this.unitLabel()}`.trim();
    return pending.items.map(item => {
      const bases = item.lowerThan.map(base => `“${name(base.key)}” (${amount(base.xp)})`);
      return `“${name(item.key)}” da ${amount(item.xp)}, menos que ${joinNames(bases)}.`;
    });
  });

  /** What closing the panel would lose, and what the admin still has to do to keep it. */
  readonly discardMessage = computed(() =>
    this.isReasonValid()
      ? 'Modificaste valores que todavía no los guardaste. Si salís ahora, se perderán. Para conservarlos, seleccioná «Seguir editando» y luego «Guardar cambio».'
      : 'Modificaste valores que todavía no los guardaste. Si salís ahora, se perderán. Para conservarlos, seleccioná «Seguir editando», escribí el motivo y luego «Guardar cambio».',
  );

  submit(event: SubmitEvent): void {
    event.preventDefault();
    // Enter can submit again before the disabled button reaches the DOM.
    if (this.isLocked()) return;
    this.hasSubmitted.set(true);
    if (this.valueError() || this.extrasError() || this.reasonError()) return;

    // The backend accepts a custom difficulty below the lowest base one, so the admin decides.
    const belowBase = findDifficultiesBelowBase(
      this.parameter().key,
      this.parameter().value,
      this.finalValue(),
    );
    if (belowBase.length > 0) {
      this.dialog.set({ kind: 'low-xp', items: belowBase });
      return;
    }
    this.emitConfirmed();
  }

  /** Closes the panel, or asks first when that would lose changes that were not saved. */
  requestClose(): void {
    if (this.isLocked()) return;
    if (this.hasUnsavedWork()) {
      this.dialog.set({ kind: 'discard' });
      return;
    }
    this.cancelled.emit();
  }

  /** The admin accepted the XP below the lowest difficulty: the change goes ahead. */
  acceptLowXp(): void {
    this.dialog.set(null);
    this.emitConfirmed();
  }

  /**
   * Lets the parent leave this parameter (open another one, or the history) without losing
   * work silently: with changes that were not saved it asks first, and `next` only runs if
   * the admin agrees to discard them.
   *
   * @param next What the admin wanted to do.
   */
  requestLeave(next: () => void): void {
    // A change is being sent: nothing can be left until it ends.
    if (this.submitting()) return;
    // Another question is already open (the discard one, or the low-XP one), or there are
    // changes that were not saved. Either way leaving would lose them, so the click becomes
    // what the admin wants once they agree to discard; it is never ignored without a word.
    if (this.dialog() !== null || this.hasUnsavedWork()) {
      this.dialog.set({ kind: 'discard', then: next });
      return;
    }
    next();
  }

  /** The admin gave up the changes: it runs what they wanted to do, or closes the panel. */
  discardChanges(): void {
    const pending = this.dialog();
    this.dialog.set(null);
    if (pending?.kind === 'discard' && pending.then) {
      pending.then();
      return;
    }
    this.cancelled.emit();
  }

  /**
   * Back to editing: the form keeps everything the admin did. The focus goes to the value that
   * raised the question, or to the reason when the question was about leaving.
   */
  dismissDialog(): void {
    const pending = this.dialog();
    this.dialog.set(null);
    const flaggedKey = pending?.kind === 'low-xp' ? pending.items[0]?.key : undefined;
    afterNextRender(
      () =>
        (
          this.valueFieldOf(flaggedKey) ??
          this.host.nativeElement.querySelector<HTMLTextAreaElement>('textarea')
        )?.focus(),
      { injector: this.injector },
    );
  }

  /** The number field of an option, whether it was just added or was already saved. */
  private valueFieldOf(key: string | undefined): HTMLInputElement | null {
    if (!key) return null;
    const root = this.host.nativeElement;
    const added = this.extraRows().findIndex(row => row.key === key);
    if (added >= 0) {
      return (
        root.querySelectorAll<HTMLInputElement>('.extra-row input[type="number"]')[added] ?? null
      );
    }
    return (
      Array.from(root.querySelectorAll<HTMLInputElement>('.object-fields-grid input')).find(
        input => input.id === `field-${key}`,
      ) ?? null
    );
  }

  /**
   * Esc answers the open question as "go back", and only closes the panel when none is open.
   * An Esc that something else already used (a row menu, an overlay) is not for this panel.
   */
  protected onEscape(event: Event): void {
    if (event.defaultPrevented) {
      return;
    }
    if (this.dialog()) {
      this.dismissDialog();
      return;
    }
    this.requestClose();
  }

  private emitConfirmed(): void {
    this.confirmed.emit({
      value: this.finalValue(),
      reason: this.reason().trim(),
    });
  }
}

/** Joins names the Spanish way: "A", "A y B", "A, B y C". */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

/** Number of a level key such as "level_3"; 0 for any other key. */
function levelNumber(key: string): number {
  return Number(/^level_(\d+)$/.exec(key)?.[1] ?? 0);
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
