import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CalibrationModelOption } from '../../data-access/calibration-models';

/**
 * "Modelo para la calibración": the picker of the model (provider and model) the calibration is
 * launched with. It starts on the default one and says which that is, and it has no empty choice:
 * a model is required. When there is no model, or the list could not be read, it says so (with a
 * retry) and the screen keeps its start button disabled.
 */
@Component({
  selector: 'app-calibration-model-select',
  imports: [GenericButton, GenericCallout, GenericSelect, TPipe],
  templateUrl: './calibration-model-select.component.html',
  styleUrl: './calibration-model-select.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationModelSelectComponent {
  private readonly i18n = inject(I18nPort);

  readonly options = input.required<readonly CalibrationModelOption[]>();
  /** The model chosen; '' while there is none. */
  readonly value = input('');
  /** The model used when the choice is left alone. */
  readonly defaultId = input('');
  readonly loading = input(false);
  /** The list of models could not be read. */
  readonly error = input(false);
  readonly disabled = input(false);
  readonly valueChange = output<string>();
  readonly retry = output<void>();

  protected readonly selectOptions = computed<GenericSelectOption[]>(() =>
    this.options().map(item => ({ value: item.id, label: item.label })),
  );

  protected readonly hint = computed(() => {
    this.i18n.lang();
    const standard = this.options().find(item => item.id === this.defaultId());
    return this.i18n.t(
      standard ? 'calibrationFlow.model.hintDefault' : 'calibrationFlow.model.hintPick',
      { name: standard?.label ?? '' },
    );
  });
}
