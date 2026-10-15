import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericButtonStyle, GenericTooltip } from '@2026-p4-fe/ui';

import { FieldHelpService, HelpField } from '../../data-access/field-help.service';

/**
 * Small "?" next to a field label. Hovering it, focusing it with the keyboard or tapping it shows
 * what the field does, when to use it and what it risks; Escape dismisses it.
 */
@Component({
  selector: 'app-field-help',
  imports: [GenericButtonStyle, GenericTooltip],
  templateUrl: './field-help.component.html',
  styleUrl: './field-help.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldHelpComponent {
  private readonly help = inject(FieldHelpService);

  /** Field the help explains. */
  readonly field = input.required<HelpField>();

  protected readonly text = computed(() => this.help.text(this.field()));
  protected readonly label = computed(() => this.help.label(this.field()));
}
