import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';

/**
 * Help next to a title of the attendance screens. It is the shared `app-help-hint` (the kit has
 * no help button of its own), so it looks, opens and announces like every other help of the app.
 */
@Component({
  selector: 'app-attendance-help',
  standalone: true,
  imports: [HelpHintComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-help-hint [title]="label()" [steps]="steps()" [buttonLabel]="label()" />
  `,
  styles: `
    :host {
      display: inline-flex;
    }
  `,
})
export class AttendanceHelpComponent {
  /** What the help explains. */
  readonly text = input.required<string>();
  /** Accessible name of the button, for example "Ayuda sobre la tabla". */
  readonly label = input.required<string>();

  protected readonly steps = computed(() => [this.text()]);
}
