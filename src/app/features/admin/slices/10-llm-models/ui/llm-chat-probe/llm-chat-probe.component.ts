import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  GenericButton,
  GenericCallout,
  GenericChat,
  GenericChatMessage,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import type { ChatTokens } from '../../data-access/chat-stream';

/** Everything the administrator chat of one function shows. */
export interface FunctionChatState {
  /** Selector value of the model being probed. */
  readonly ref: string;
  /** Readable model ("Groq · llama-3.3-70b-versatile"). */
  readonly modelLabel: string;
  readonly messages: GenericChatMessage[];
  readonly sending: boolean;
  /** Already translated: the failure is shown as a banner without blocking the panel. */
  readonly error: string | null;
  readonly tokens: ChatTokens | null;
  /** Platform models cannot be probed by an ADMIN: the composer stays disabled. */
  readonly blocked: boolean;
}

/** One test message is short on purpose: it is a connection check, not a conversation. */
const MAX_CHAT_MESSAGE_LENGTH = 2000;

/**
 * Small administrator chat under one function of "Modelos por función". It only holds the
 * composer; the container registers the model and streams the answer, so this component stays
 * presentational and testable.
 */
@Component({
  selector: 'app-llm-chat-probe',
  imports: [
    FormsModule,
    GenericButton,
    GenericCallout,
    GenericChat,
    GenericSpinner,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './llm-chat-probe.component.html',
  styleUrl: './llm-chat-probe.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmChatProbeComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly chat = input.required<FunctionChatState>();

  readonly send = output<string>();
  readonly closeRequested = output<void>();

  readonly maxLength = MAX_CHAT_MESSAGE_LENGTH;
  readonly draft = signal('');
  readonly canSend = computed(
    () =>
      !this.chat().blocked &&
      !this.chat().sending &&
      this.draft().trim().length > 0 &&
      this.draft().trim().length <= MAX_CHAT_MESSAGE_LENGTH,
  );

  private lastRef: string | null = null;

  constructor() {
    // A chat for another model starts empty: the message written for the previous one is not reused.
    effect(() => {
      const ref = this.chat().ref;
      if (ref !== this.lastRef) {
        this.lastRef = ref;
        this.draft.set('');
      }
    });

    // The chat opens at the end of the drawer body, far from the button that opened it: take the
    // keyboard to the composer so it can be typed into without tabbing through the whole drawer.
    afterNextRender(() => this.focusComposer());

    // The answer grows below the fold: keep the newest text in view while it streams.
    afterRenderEffect(() => {
      const messages = this.chat().messages;
      const sending = this.chat().sending;
      if (messages.length > 0 || sending) {
        this.scrollToLatest();
      }
    });
  }

  private focusComposer(): void {
    this.host.nativeElement.querySelector<HTMLTextAreaElement>('textarea')?.focus();
  }

  /**
   * The kit's chat renders its own scroll container inside `generic-chat`, so that is the element
   * to follow. It is a kit class, not ours: if it ever changes, the query finds nothing and the
   * conversation simply stops auto-scrolling.
   */
  private scrollToLatest(): void {
    const scroller = this.host.nativeElement.querySelector<HTMLElement>('.tpi-tutor-chat-body');
    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  submit(): void {
    if (!this.canSend()) {
      return;
    }
    this.send.emit(this.draft().trim());
    this.draft.set('');
  }

  /** @returns the translated label of the send action while a reply is in flight */
  readonly sendLabel = computed(() =>
    this.i18n.t(
      this.chat().sending ? 'admin.llm.functions.chat.sending' : 'admin.llm.functions.chat.send',
    ),
  );
}
