import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericButtonStyle, GenericStatusIcon, GenericTooltip } from '@2026-p4-fe/ui';
import { TPipe } from '../../../../core/i18n';

/**
 * Information button next to a field label: an "i" whose tooltip explains the field, on hover and
 * on keyboard focus. Same pattern as the help of the grades and grading plan screens.
 */
@Component({
  selector: 'app-field-info',
  imports: [GenericButtonStyle, GenericStatusIcon, GenericTooltip, TPipe],
  templateUrl: './field-info.component.html',
  styleUrl: './field-info.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldInfoComponent {
  /** Name of the field, for the button's accessible name. */
  readonly field = input.required<string>();
  /** What the tooltip explains. */
  readonly text = input.required<string>();
}
