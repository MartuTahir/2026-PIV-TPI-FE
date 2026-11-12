import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, input } from '@angular/core';

import { GenericButtonStyle, GenericTooltip, GenericTooltipContent } from '@2026-p4-fe/ui';

/**
 * Help button of a figure of the teacher panel (a card, a chart): an "i" that says what the figure
 * means in a tooltip above it, on hover and on keyboard focus. It looks like the help button the
 * tables of the kit draw in their headers, so every help of the panel reads as the same control.
 *
 * `GenericStat` and `GenericChart` have no slot for a help, so each screen lays this over the
 * corner of its figure with its own CSS.
 *
 * Built only from the library: `GenericTooltip` and the kit button style (`<button genericButton>`).
 */
@Component({
  selector: 'app-teacher-panel-figure-help',
  imports: [GenericButtonStyle, GenericTooltip, GenericTooltipContent, NgTemplateOutlet],
  templateUrl: './figure-help.component.html',
  styleUrl: './figure-help.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelFigureHelpComponent {
  /** Accessible name of the button, already translated: it says which figure it explains. */
  readonly label = input.required<string>();

  /** What the figure means, in one sentence, already translated. */
  readonly text = input('');

  /** Richer help (several lines) drawn instead of `text`; its template belongs to the screen. */
  readonly content = input<TemplateRef<unknown> | null>(null);
}
