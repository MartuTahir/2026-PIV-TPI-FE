import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericRadioGroup, GenericRadioOption } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { TestCardVisibility, VISIBILITY_VALUES } from '../../data-access/cards/test-card.model';
import { AUTO_GRADING_HELP_TOPICS } from '../../help-topics';

/**
 * Presentational "Visibilidad para el alumno" field of a test card (HU-8.4-T3): a kit radio group with one
 * option per `VISIBILITY_VALUES`, each with its description, and the Sandbox error of
 * `suites[i].visibility`. It only emits: the container stores the value.
 */
@Component({
  selector: 'app-visibility-selector',
  standalone: true,
  imports: [GenericRadioGroup, HelpHintComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './visibility-selector.component.html',
  styleUrl: './visibility-selector.component.css',
})
export class VisibilitySelectorComponent {
  private readonly i18n = inject(I18nPort);
  protected readonly help = AUTO_GRADING_HELP_TOPICS;

  /** Client uid of the card; it names the radio group so two cards never share one. */
  readonly cardUid = input.required<string>();
  readonly value = input<TestCardVisibility>('tests');
  /** Sandbox error text of the visibility, already translated; empty when there is none. */
  readonly error = input('');

  readonly valueChange = output<TestCardVisibility>();

  readonly name = computed(() => `test-card-${this.cardUid()}-visibility`);

  readonly options = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return VISIBILITY_VALUES.map(value => ({
      value,
      label: this.i18n.t(`grading.visibility.options.${value}`),
      description: this.i18n.t(`grading.visibility.help.${value}`),
    }));
  });

  /**
   * Emits the chosen visibility, ignoring any value outside `VISIBILITY_VALUES`.
   * @param value selected option value
   */
  onValueChange(value: string | undefined): void {
    const visibility = VISIBILITY_VALUES.find(known => known === value);
    if (visibility) {
      this.valueChange.emit(visibility);
    }
  }
}
