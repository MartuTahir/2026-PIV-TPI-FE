import { Injectable, OnDestroy, computed, inject } from '@angular/core';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { AssistantHelpOffer } from '../../../../core/ui/assistant-chat/assistant-chat-help';
import {
  AssistantChatMessage,
  AssistantChatNotice,
  AssistantChatTarget,
} from '../../../../core/ui/assistant-chat/assistant-chat.models';
import { HelpChatConversation } from '../../data-access/help-chat.conversation';
import { HELP_CHAT_MAX_LENGTH } from '../../data-access/help-chat.models';
import { HelpChatService } from '../../data-access/help-chat.service';

/** Id of the help target in the assistant's selector. */
export const HELP_TARGET_ID = 'help';

/**
 * The person's conversation with the help bot and what the chats draw from it. It lives in the
 * root, not in a component, because two places show the same conversation (the standalone bubble
 * and the help destination of the course agent's panel) and swapping them must not lose it.
 * Leaving the app erases the conversation on the server too.
 */
@Injectable({ providedIn: 'root' })
export class HelpAssistantStore implements AssistantHelpOffer, OnDestroy {
  private readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nPort);
  private readonly auth = inject(AuthService);

  readonly chat = new HelpChatConversation(inject(HelpChatService));

  readonly visible = computed(
    () => this.permissions.can('useHelpChat') && this.chat.failure() !== 'forbidden',
  );

  readonly target = computed<AssistantChatTarget>(() => ({
    id: HELP_TARGET_ID,
    label: this.i18n.t('helpAssistant.label'),
    title: this.i18n.t('helpAssistant.title'),
    legend: this.i18n.t('helpAssistant.legend'),
    author: this.i18n.t('helpAssistant.author'),
    icon: 'book',
    emptyTitle: this.i18n.t('helpAssistant.emptyTitle'),
    emptyBody: this.emptyBody(),
    examples: [],
    placeholder: this.i18n.t('helpAssistant.placeholder'),
    maxLength: HELP_CHAT_MAX_LENGTH,
    available: true,
  }));

  /** What the help answers, in the words of the manual of this person's audience. */
  private readonly emptyBody = computed(() => {
    const role = this.auth.roles();
    return role
      ? this.i18n.t(`helpAssistant.emptyBodyByRole.${role}`)
      : this.i18n.t('helpAssistant.emptyBody');
  });

  readonly messages = computed<readonly AssistantChatMessage[]>(() =>
    this.chat.messages().map(message => ({
      id: message.id,
      from: message.role === 'student' ? 'me' : 'them',
      text: message.text,
    })),
  );

  readonly pending = this.chat.pending;
  readonly sending = this.chat.sending;
  readonly draft = this.chat.draft;

  readonly notice = computed<AssistantChatNotice | null>(() => {
    switch (this.chat.failure()) {
      case 'unavailable':
        return { tone: 'info', text: this.i18n.t('helpAssistant.failure.unavailable') };
      case 'blocked':
        return { tone: 'warning', text: this.i18n.t('helpAssistant.failure.blocked') };
      case 'failed':
        return { tone: 'danger', text: this.i18n.t('helpAssistant.failure.failed') };
      default:
        return null;
    }
  });

  setDraft(text: string): void {
    this.chat.setDraft(text);
  }

  send(): void {
    this.chat.send();
  }

  ngOnDestroy(): void {
    this.chat.reset();
  }
}
