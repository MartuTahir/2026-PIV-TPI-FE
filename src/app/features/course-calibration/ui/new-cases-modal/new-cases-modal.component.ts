import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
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

/** Who writes the new cases: the teacher, the platform AI or another AI the teacher uses. */
export const CASES_AUTHORS = ['manual', 'platform', 'external'] as const;
export type CasesAuthor = (typeof CASES_AUTHORS)[number];

/**
 * "Casos de prueba nuevos" for a published rubric: how many and who writes the conversations. The
<<<<<<< HEAD
 * rubric does not change. Written by hand, by the platform AI or with another AI; the institutional
 * rubric of the admin offers only the hand-written ones.
=======
 * rubric does not change. Written by hand, by the platform AI or with another AI, for a course
 * rubric and for the institutional template of the admin alike.
>>>>>>> origin/develop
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
<<<<<<< HEAD
  /** Whether the AI options are offered (a course rubric; not the institutional one). */
=======
  /** Whether the AI options are offered next to the hand-written cases. */
>>>>>>> origin/develop
  readonly withAi = input(false);
  /** The teacher chose how many cases and who writes them. */
  readonly begin = output<{ count: number; who: CasesAuthor }>();

  protected readonly help = CALIBRATION_HELP;
  protected readonly count = signal(String(AUTHORING_LIMITS.defaultCases));
  protected readonly who = signal('manual');
  protected readonly canBegin = computed(() => this.available());

  protected start(): void {
    if (!this.canBegin()) return;
    this.open.set(false);
    this.begin.emit({ count: Number(this.count()), who: this.who() as CasesAuthor });
  }
  protected readonly counts = [3, 4, 5].map(n => ({ value: String(n), label: String(n) }));
  protected readonly whoOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return (this.withAi() ? CASES_AUTHORS : CASES_AUTHORS.slice(0, 1)).map(value => ({
      value,
      label: this.i18n.t(`calibrationFlow.newCases.who.${value}`),
      description: this.i18n.t(`calibrationFlow.newCases.who.${value}Hint`),
    }));
  });
}
