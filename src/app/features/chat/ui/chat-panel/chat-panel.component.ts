import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericIcon, GenericIconButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ChatPanelView } from '../../data-access/chat-panel.models';

/**
 * Presentational shell of the floating chat panel: a header, an optional tools area
 * (only in list view) and a body that receives the content. It holds no state and
 * does no HTTP; the container owns both and passes the view down.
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
  readonly back = output<void>();
}
