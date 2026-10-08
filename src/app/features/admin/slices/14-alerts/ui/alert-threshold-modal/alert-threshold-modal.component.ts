import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { GenericButton, GenericCallout, GenericModal } from '@2026-p4-fe/ui';

import {
  ALERT_INDICATORS,
  ALERT_INDICATOR_LABELS,
  ALERT_INDICATOR_UNITS,
  AlertIndicator,
  AlertThreshold,
  AlertThresholdRequest,
} from '../../data-access/alerts.models';

/**
 * Presentational modal component to create or edit an alert threshold.
 */
@Component({
  selector: 'app-alert-threshold-modal',
  standalone: true,
  imports: [FormsModule, GenericButton, GenericCallout, GenericModal],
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
