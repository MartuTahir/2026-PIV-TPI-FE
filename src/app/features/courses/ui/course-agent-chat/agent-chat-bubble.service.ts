import { Injectable, signal } from '@angular/core';

import { clearBubbleHidden, isBubbleHidden, saveBubbleHidden } from './agent-chat-bubble';

/**
 * Whether the student hid the agent chat bubble in this browser session. Shared, because the bubble
 * hides itself (dropped on the hide target) and another part of the course page brings it back.
 */
@Injectable({ providedIn: 'root' })
export class AgentChatBubbleService {
  readonly hidden = signal(isBubbleHidden());
  /**
   * The course on screen has an agent this student can use. Set by the chat widget; the way back
   * to a hidden bubble is offered only then, since there is no bubble to bring back otherwise.
   */
  readonly available = signal(false);

  /**
   * Counts the requests to move the focus to the way back (the restore button of the course page)
   * after the bubble was hidden from inside the chat. The page owns the button, so it does the focusing.
   */
  readonly restoreFocus = signal(0);

  requestRestoreFocus(): void {
    this.restoreFocus.update(count => count + 1);
  }

  hide(): void {
    this.hidden.set(true);
    saveBubbleHidden();
  }

  show(): void {
    this.hidden.set(false);
    clearBubbleHidden();
  }
}
