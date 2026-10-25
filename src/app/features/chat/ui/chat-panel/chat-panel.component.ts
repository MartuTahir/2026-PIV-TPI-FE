import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericIcon, GenericIconButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ChatPanelView } from '../../data-access/chat-panel.models';

/**
 * Presentational shell of the floating chat panel: a header ("Comunidad · Mensajes" and a close
 * button), an optional tools area and footer (only in list view) and a body that receives the
 * content. It holds no state and does no HTTP; the container owns both and passes the view down.
 */
@Component({
  selector: 'app-chat-panel',
  standalone: true,
  imports: [GenericIcon, GenericIconButton, TPipe],
  templateUrl: './chat-panel.component.html',
  styleUrl: './chat-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPanelComponent {
  readonly view = input.required<ChatPanelView>();
  /** Name of the open room. The list keeps the panel title. */
  readonly heading = input<string | null>(null);
  readonly back = output<void>();
  /** The person asked to expand the panel to a full-screen overlay. */
  readonly expand = output<void>();
  /** The person asked to close the panel. */
  readonly closed = output<void>();
}
