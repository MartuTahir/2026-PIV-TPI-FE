import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import {
  ChatModerationProvider,
  ChatModerationStatus,
} from '../../data-access/function-models.models';

type BadgeTone = 'success' | 'gold' | 'danger' | 'neutral';

/**
 * "Moderador del chat": read-only card of Modelos por función. The chat moderation models are not
 * assigned from the UI (llm-service routes them from its configuration), so it only shows the
 * providers in order, the model each one uses, who decides and how its breaker is.
 */
@Component({
  selector: 'app-chat-moderation-card',
  imports: [GenericBadge, GenericButton, GenericCallout, GenericCard, GenericSkeleton, TPipe],
  templateUrl: './chat-moderation-card.component.html',
  styleUrl: './chat-moderation-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatModerationCardComponent {
  readonly status = input<ChatModerationStatus | null>(null);
  readonly loading = input(false);
  readonly failed = input(false);
  /** "Reintentar" after the providers failed to load. */
  readonly retry = output<void>();

  readonly providers = computed<readonly ChatModerationProvider[]>(
    () => this.status()?.providers ?? [],
  );

  /** Null until the service reports its routing mode: the card never assumes one. */
  readonly modeKey = computed(() => {
    const mode = this.status()?.routingMode;
    return mode ? `admin.llm.chatModeration.mode.${mode}` : null;
  });

  /**
   * @param provider a provider
   * @returns the badge tone of its breaker; an unregistered one is neutral
   */
  breakerTone(provider: ChatModerationProvider): BadgeTone {
    if (!provider.registered) {
      return 'neutral';
    }
    switch (provider.breaker) {
      case 'OPEN':
        return 'danger';
      case 'HALF_OPEN':
        return 'gold';
      default:
        return 'success';
    }
  }

  /**
   * @param provider a provider
   * @returns the i18n key of its state
   */
  stateKey(provider: ChatModerationProvider): string {
    return provider.registered
      ? `admin.llm.chatModeration.breaker.${provider.breaker}`
      : 'admin.llm.chatModeration.notRegistered';
  }
}
