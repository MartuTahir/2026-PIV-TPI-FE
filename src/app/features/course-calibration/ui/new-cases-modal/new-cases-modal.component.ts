import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericModal,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSegmented,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { AUTHORING_LIMITS } from '../../data-access/rubric-authoring.models';
import { CALIBRATION_HELP } from '../../help-topics';

/**
 * "Casos de prueba nuevos" for a published rubric: how many and who writes the conversations. The
 * rubric does not change. The server cannot save cases alone for an existing rubric yet (pending
 * P3), so the dialog says so and does not start.
 */
@Component({
  selector: 'app-new-cases-modal',
  imports: [
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericRadioGroup,
    GenericSegmented,
    HelpHintComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './new-cases-modal.component.html',
  styleUrl: './new-cases-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewCasesModalComponent {
  private readonly i18n = inject(I18nPort);

  readonly open = model(false);
  readonly rubricName = input('');
  /** Whether the server can save new cases for a rubric (P3). */
  readonly available = input(false);

  protected readonly help = CALIBRATION_HELP;
  protected readonly count = signal(String(AUTHORING_LIMITS.defaultCases));
  protected readonly who = signal('manual');
  protected readonly counts = [3, 4, 5].map(n => ({ value: String(n), label: String(n) }));
  protected readonly whoOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return ['manual', 'ai'].map(value => ({
      value,
      label: this.i18n.t(`calibrationFlow.newCases.who.${value}`),
      description: this.i18n.t(`calibrationFlow.newCases.who.${value}Hint`),
    }));
  });
}
