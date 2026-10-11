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
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import {
  ALERT_INDICATORS,
  ALERT_INDICATOR_LABELS,
  ALERT_INDICATOR_UNITS,
  AlertIndicator,
  AlertThreshold,
  AlertThresholdRequest,
} from '../../data-access/alerts.models';
import { SidePanelComponent } from '../../../../../../core/ui/side-panel/side-panel.component';

/**
 * Presentational form to create or edit an alert threshold, shown in the side panel next to
 * the thresholds table (the page lays them out side by side).
 */
@Component({
  selector: 'app-alert-threshold-modal',
  standalone: true,
  imports: [
    SidePanelComponent,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSelect,
    GenericSwitch,
  ],
  templateUrl: './alert-threshold-modal.component.html',
  styleUrl: './alert-threshold-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertThresholdModalComponent {
  /** Whether the modal is open. */
  readonly isOpen = input<boolean>(false);

  /** Whether a mutation is currently in progress. */
  readonly isSaving = input<boolean>(false);

  /** Threshold being edited, or null if creating a new one. */
  readonly initialThreshold = input<AlertThreshold | null>(null);

  /** Existing thresholds used to detect duplicate rules in creation mode. */
  readonly existingThresholds = input<AlertThreshold[]>([]);

  /** Emitted with the payload when saving. */
  readonly save = output<AlertThresholdRequest>();

  /** Emitted when closing or canceling the modal. */
  readonly modalClosed = output<void>();

  readonly indicators = ALERT_INDICATORS;
  readonly indicatorLabels = ALERT_INDICATOR_LABELS;

  /** Indicators as options of the indicator select. */
  readonly indicatorOptions: GenericSelectOption[] = ALERT_INDICATORS.map(item => ({
    value: item,
    label: ALERT_INDICATOR_LABELS[item],
  }));

  readonly isEditing = computed(() => this.initialThreshold() !== null);

  readonly indicator = signal<AlertIndicator>('FAILURE_RATE');
  readonly courseId = signal<string>('');
  readonly minValue = signal<number | null>(null);
  readonly maxValue = signal<number | null>(null);
  readonly enabled = signal<boolean>(true);

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const threshold = this.initialThreshold();

      if (open) {
        if (threshold) {
          this.indicator.set(threshold.indicator);
          this.courseId.set(threshold.courseId ?? '');
          this.minValue.set(threshold.minValue);
          this.maxValue.set(threshold.maxValue);
          this.enabled.set(threshold.enabled);
        } else {
          this.resetForm();
        }
      }
    });
  }

  resetForm(): void {
    this.indicator.set('FAILURE_RATE');
    this.courseId.set('');
    this.minValue.set(null);
    this.maxValue.set(null);
    this.enabled.set(true);
  }

  /** Minimum limit as the text of its field. */
  readonly minText = computed(() => (this.minValue() === null ? '' : String(this.minValue())));

  /** Maximum limit as the text of its field. */
  readonly maxText = computed(() => (this.maxValue() === null ? '' : String(this.maxValue())));

  /**
   * Keeps the indicator when the select reports a known one.
   *
   * @param value value reported by the select.
   */
  onIndicatorChange(value: string): void {
    const known = this.indicators.find(item => item === value);
    if (known) {
      this.indicator.set(known);
    }
  }

  /**
   * Reads the minimum limit from its field; an empty field means no limit.
   *
   * @param value text typed in the field.
   */
  onMinChange(value: string): void {
    const trimmed = value.trim();
    if (trimmed === '') {
      this.minValue.set(null);
      return;
    }
    this.minValue.set(Number(trimmed));
  }

  /**
   * Reads the maximum limit from its field; an empty field means no limit.
   *
   * @param value text typed in the field.
   */
  onMaxChange(value: string): void {
    const trimmed = value.trim();
    if (trimmed === '') {
      this.maxValue.set(null);
      return;
    }
    this.maxValue.set(Number(trimmed));
  }

  readonly currentUnit = computed(() => ALERT_INDICATOR_UNITS[this.indicator()] ?? '');

  /** Error text for the course identifier input. */
  readonly courseIdError = computed<string>(() => {
    const trimmed = this.courseId().trim();
    if (trimmed.toUpperCase() === 'ALL') {
      return 'El ID de curso no puede ser "ALL" (palabra reservada).';
    }
    if (trimmed.length > 64) {
      return 'El ID de curso no puede superar los 64 caracteres.';
    }
    return '';
  });

  /** Error text when a duplicate threshold exists for the indicator and scope. */
  readonly duplicateError = computed<string>(() => {
    if (this.isEditing()) {
      return '';
    }
    const targetCourse = this.courseId().trim() || null;
    const exists = this.existingThresholds().some(
      th => th.indicator === this.indicator() && (th.courseId ?? null) === targetCourse,
    );
    if (exists) {
      return targetCourse
        ? `Ya existe un umbral para el indicador "${this.indicatorLabels[this.indicator()]}" en el curso "${targetCourse}".`
        : `Ya existe un umbral global para el indicador "${this.indicatorLabels[this.indicator()]}".`;
    }
    return '';
  });

  /** Error text for the minimum boundary input. */
  readonly minError = computed<string>(() => {
    const min = this.minValue();
    if (min !== null && Number.isNaN(min)) {
      return 'Ingresá un número válido.';
    }
    if (min !== null && min < 0) {
      return 'El valor mínimo no puede ser negativo.';
    }
    if (this.currentUnit() === '%' && min !== null && min > 100) {
      return 'El porcentaje mínimo no puede superar el 100%.';
    }
    const max = this.maxValue();
    if (min !== null && max !== null && !Number.isNaN(max) && max >= 0 && min > max) {
      return 'El valor mínimo no puede ser mayor que el valor máximo.';
    }
    return '';
  });

  /** Error text for the maximum boundary input. */
  readonly maxError = computed<string>(() => {
    const max = this.maxValue();
    if (max !== null && Number.isNaN(max)) {
      return 'Ingresá un número válido.';
    }
    if (max !== null && max < 0) {
      return 'El valor máximo no puede ser negativo.';
    }
    if (this.currentUnit() === '%' && max !== null && max > 100) {
      return 'El porcentaje máximo no puede superar el 100%.';
    }
    return '';
  });

  readonly validationError = computed<string | null>(() => {
    if (this.courseIdError()) {
      return this.courseIdError();
    }
    if (this.duplicateError()) {
      return this.duplicateError();
    }
    const min = this.minValue();
    const max = this.maxValue();
    if (
      min !== null &&
      (Number.isNaN(min) || min < 0 || (this.currentUnit() === '%' && min > 100))
    ) {
      return this.minError();
    }
    if (
      max !== null &&
      (Number.isNaN(max) || max < 0 || (this.currentUnit() === '%' && max > 100))
    ) {
      return this.maxError();
    }
    if (this.minError()) {
      return this.minError();
    }
    if (this.maxError()) {
      return this.maxError();
    }
    if (min === null && max === null) {
      return 'Debés especificar al menos un límite (mínimo o máximo).';
    }
    return null;
  });

  onSave(): void {
    if (this.validationError()) {
      return;
    }

    const payload: AlertThresholdRequest = {
      indicator: this.indicator(),
      courseId: this.courseId().trim() || null,
      minValue: this.minValue(),
      maxValue: this.maxValue(),
      enabled: this.enabled(),
    };

    this.save.emit(payload);
  }
}
