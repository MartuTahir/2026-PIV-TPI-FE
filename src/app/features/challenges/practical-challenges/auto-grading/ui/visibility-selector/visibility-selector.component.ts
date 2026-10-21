import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericSegmented, GenericSegmentedOption } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { TestCardVisibility, VISIBILITY_VALUES } from '../../data-access/cards/test-card.model';

/**
 * Presentational "Qué ve el alumno" control of a test card (HU-8.4-T3): a kit segmented control
 * with one option per `VISIBILITY_VALUES`, the help text of the chosen option and the Sandbox error
 * of `suites[i].visibility`. It only emits: the container stores the value.
 */
@Component({
  selector: 'app-visibility-selector',
  standalone: true,
  imports: [GenericSegmented, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './visibility-selector.component.html',
  styleUrl: './visibility-selector.component.css',
})
export class VisibilitySelectorComponent {
  private readonly i18n = inject(I18nPort);

  readonly value = input<TestCardVisibility>('tests');
  /** Sandbox error text of the visibility, already translated; empty when there is none. */
  readonly error = input('');

  readonly valueChange = output<TestCardVisibility>();

  readonly options = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return VISIBILITY_VALUES.map(value => ({
      value,
      label: this.i18n.t(`grading.visibility.options.${value}`),
    }));
  });

  readonly helpText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`grading.visibility.help.${this.value()}`);
  });

  /**
   * Emits the chosen visibility, ignoring any value outside `VISIBILITY_VALUES`.
   * @param value selected option value
   */
  onValueChange(value: string): void {
    const visibility = VISIBILITY_VALUES.find(known => known === value);
    if (visibility) {
      this.valueChange.emit(visibility);
    }
  }
}
