import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../../core/i18n';

/**
 * "Quitar proveedor": the only destructive confirmation of the screen, so it is a modal. While a
 * function uses the provider it offers "Ir a Modelos LLM" instead of removing.
 */
@Component({
  selector: 'app-llm-remove-provider-modal',
  imports: [GenericButton, GenericCallout, GenericModal, OverlayFocusDirective, TPipe],
  templateUrl: './llm-remove-provider-modal.component.html',
  styleUrl: './llm-remove-provider-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmRemoveProviderModalComponent {
  readonly name = input.required<string>();
  readonly protocolName = input.required<string>();
  /** Who uses it ("TUTOR · principal"...); empty when it can be removed. */
  readonly usages = input<readonly string[]>([]);
  readonly busy = input(false);

  readonly closed = output<void>();
  readonly confirmed = output<void>();
  readonly goToModels = output<void>();
}
