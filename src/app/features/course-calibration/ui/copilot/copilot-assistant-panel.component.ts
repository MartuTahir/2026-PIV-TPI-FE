import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  model,
  output,
  untracked,
  viewChild,
} from '@angular/core';

import { GenericButtonStyle, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { GuideMode } from '../../data-access/copilot/copilot.models';
import { AssistantChatBodyComponent } from '../../../../core/ui/assistant-chat/assistant-chat-body.component';
import {
  AssistantChatMessage,
  AssistantChatTarget,
} from '../../../../core/ui/assistant-chat/assistant-chat.models';

/** A failure to tell under the chat, already translated. The page decides which actions it offers. */
export interface CopilotFailureView {
  readonly tone: 'info' | 'warning' | 'danger';
  readonly text: string;
  /** A second line under the text (e.g. how much of a failed generation was saved). */
  readonly detail?: string;
  /** Re-send the same request with the same Idempotency-Key. */
  readonly retry: boolean;
  /** Change the text and send it again when the answer could not be used (not retryable). */
  readonly rephrase?: boolean;
  /** Ask the copilot for the stage proposal after a failed opening turn. */
  readonly requestProposal?: boolean;
  /** Continue with the other method (ai-consumption/calibration). */
  readonly otherMethod: boolean;
  /** Read the session again (a revision conflict). */
  readonly reload: boolean;
  /** Start the conversation again (an expired or missing session). */
  readonly restart?: boolean;
  /** Go to the review of the delivered calibration (a finished conversation). */
  readonly review?: boolean;
  /** Go to the CASES stage, where conversations are generated. */
  readonly goToCases?: boolean;
  /** Undo the stage move of a failed opening, going back to the previous stage. */
  readonly back?: boolean;
}

/**
 * The assistant of the copilot: the shared chat body (not modified) plus what is specific here: the
 * quick options above the composer (outside the shared component), the change request label, the
 * turn's progress, the "assistant answer N of 40" counter and the failure under the chat. Focus goes back to
 * the composer after every answer.
 */
@Component({
  selector: 'app-copilot-assistant-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AssistantChatBodyComponent, GenericButtonStyle, GenericCallout, TPipe],
  templateUrl: './copilot-assistant-panel.component.html',
  styleUrl: './copilot-assistant-panel.component.scss',
})
export class CopilotAssistantPanelComponent {
  readonly target = input.required<AssistantChatTarget>();
  readonly messages = input<readonly AssistantChatMessage[]>([]);
  /** The message on its way, shown at the end of the log until it is answered. */
  readonly pending = input<string | null>(null);
  readonly sending = input(false);
  /** The text in the composer (two-way with the store). */
  readonly draft = model('');
  readonly failure = input<CopilotFailureView | null>(null);
  /** Quick options of the last answer of the copilot. */
  readonly quickOptions = input<readonly string[]>([]);
  /** Label of the "go to the next stage" action under the answer, or null when it is not offered. */
  readonly advanceLabel = input<string | null>(null);
  /** The change request in progress: "Pedido de cambio sobre: …", or null. */
  readonly focusLabel = input<string | null>(null);
  /** "Assistant answer N of 40", always visible. */
  readonly counter = input('');
  /** Warning from 35 messages on; null before. */
  readonly nearLimit = input<string | null>(null);
  /** The conversation reached its message limit: the composer is off and the reason is shown. */
  readonly limitReached = input(false);
  /** The phase of the turn in progress, translated; null when nothing runs. */
  readonly progress = input<string | null>(null);
  /** The turn in progress is opening a stage and the assistant is preparing its proposal. */
  readonly preparingProposal = input(false);
  /** Whether the composer takes a message now (the chips follow it). */
  readonly canSend = input(false);

  /** How the teacher chose to be guided; null while they have not chosen. */
  readonly guideMode = input<GuideMode | null>(null);
  /** Whether the card that asks how to guide the teacher is shown (not while the intro is). */
  readonly askGuideMode = input(false);
  /** Whether the teacher can change the way of being guided now (no turn running). */
  readonly canChooseMode = input(false);

  readonly chooseMode = output<GuideMode>();
  readonly send = output<void>();
  readonly chip = output<string>();
  readonly advance = output<void>();
  readonly unfocus = output<void>();
  readonly retry = output<void>();
  readonly rephrase = output<void>();
  readonly requestProposal = output<void>();
  readonly otherMethod = output<void>();
  readonly reload = output<void>();
  readonly restart = output<void>();
  readonly review = output<void>();
  readonly goToCases = output<void>();
  readonly back = output<void>();

  private readonly body = viewChild(AssistantChatBodyComponent);

  constructor() {
    // Focus goes back to the composer when an answer lands: the composer was disabled meanwhile.
    let wasSending = false;
    effect(() => {
      const sending = this.sending();
      if (wasSending && !sending) {
        untracked(() => this.body()?.focusComposer());
      }
      wasSending = sending;
    });
  }

  /** The other way of being guided: what the "Cambiar" button switches to. */
  otherMode(mode: GuideMode): GuideMode {
    return mode === 'FIRST_TIME' ? 'DIRECT' : 'FIRST_TIME';
  }

  /** Takes the focus to the composer (after "Pedir cambio"). */
  focusComposer(): void {
    this.body()?.focusComposer();
  }
}
