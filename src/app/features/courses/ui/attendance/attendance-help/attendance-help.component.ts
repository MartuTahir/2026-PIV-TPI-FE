import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericButton, GenericStatusIcon, GenericTooltip } from '@2026-p4-fe/ui';

/**
 * One-line hint next to a title of the attendance screens: hovering or focusing its button shows
 * the text, as `standards.md` §10 asks for a one-line hint (`app-help-hint` is for defining a
 * concept). The trigger is the kit's quiet icon button with the info icon, the same one the
 * criteria of the grading plan use.
 */
@Component({
  selector: 'app-attendance-help',
  standalone: true,
  imports: [GenericButton, GenericStatusIcon, GenericTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-tooltip [text]="text()" position="right">
      <generic-button variant="quiet" size="sm" [iconOnly]="true" [ariaLabel]="label()">
        <generic-status-icon tone="info" [size]="16" />
      </generic-button>
    </generic-tooltip>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
  `,
})
export class AttendanceHelpComponent {
  /** What the hint says. */
  readonly text = input.required<string>();
  /** Accessible name of the button, for example "Ayuda sobre la tabla". */
  readonly label = input.required<string>();
}
