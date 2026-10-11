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
    this.minValue.set(value.trim() === '' ? null : Number(value));
  }

  /**
   * Reads the maximum limit from its field; an empty field means no limit.
   *
   * @param value text typed in the field.
   */
  onMaxChange(value: string): void {
    this.maxValue.set(value.trim() === '' ? null : Number(value));
  }

  readonly currentUnit = computed(() => ALERT_INDICATOR_UNITS[this.indicator()] ?? '');

  readonly validationError = computed<string | null>(() => {
    const min = this.minValue();
    const max = this.maxValue();

    if (min != null && min < 0) {
      return 'El valor mínimo no puede ser negativo.';
    }
    if (max != null && max < 0) {
      return 'El valor máximo no puede ser negativo.';
    }
    if (min != null && max != null && min > max) {
      return 'El valor mínimo no puede ser mayor que el valor máximo.';
    }
    if (min == null && max == null) {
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
