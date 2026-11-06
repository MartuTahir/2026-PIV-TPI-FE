import { computed, signal } from '@angular/core';

import { errorCode, errorStatus } from '../../../../core/http/user-error-message';
import { AgentChat, AgentChatMessage, AgentChatTurn } from '../../data-access/agent-chat.models';

/** Why a question got no answer, as the widget tells it. */
export type AgentChatFailure =
  'quotaExceeded' | 'balanceExhausted' | 'unavailable' | 'blocked' | 'forbidden' | 'failed';

/** A question on its way, with the key that makes its retry idempotent. */
export interface AgentChatPending {
  readonly text: string;
  readonly key: string;
}

/** Maps a failed `POST .../agent/chat/messages` to what the widget tells. */
export function agentChatFailure(error: unknown): AgentChatFailure {
  const code = errorCode(error);
  const status = errorStatus(error);
  if (code === 'LLM_QUOTA_EXCEEDED') return 'quotaExceeded';
  if (code === 'LLM_AI_BALANCE_EXHAUSTED') return 'balanceExhausted';
  if (code === 'LLM_AGENT_CHAT_UNAVAILABLE') return 'unavailable';
  if (status === 403) return 'forbidden';
  if (status === 400) return 'blocked';
  if (status === 429) return 'quotaExceeded';
  // Any other 409 (the same key still being answered, for one) can be retried with that key.
  return 'failed';
}

/** Only a server or network failure can be retried with the same key. */
const RETRYABLE: readonly AgentChatFailure[] = ['failed'];

/**
 * State of the agent chat of one student in one course. Signals only, no HTTP, so the rules
 * (questions left, idempotent retry, reset per course) are tested on their own.
 */
export class AgentChatState {
  readonly messages = signal<readonly AgentChatMessage[]>([]);
  readonly remaining = signal(0);
  readonly draft = signal('');
  readonly sending = signal(false);
  readonly failure = signal<AgentChatFailure | null>(null);
  /** The backend's own explanation of a `blocked` failure (e.g. the question was too long). */
  readonly failureDetail = signal<string | null>(null);
  readonly pending = signal<AgentChatPending | null>(null);
  readonly open = signal(false);

  /** Whether the composer takes a new question. */
  readonly outOfQuestions = computed(() => this.remaining() <= 0);
  readonly canSend = computed(
    () => !this.sending() && !this.outOfQuestions() && this.draft().trim().length > 0,
  );
  /** Whether the last failure offers "Reintentar" with the same key. */
  readonly canRetry = computed(
    () => this.failure() === 'failed' && this.pending() !== null && !this.sending(),
  );

  constructor(private readonly newKey: () => string = () => crypto.randomUUID()) {}

  /** Back to zero, for another course. */
  reset(): void {
    this.messages.set([]);
    this.remaining.set(0);
    this.draft.set('');
    this.sending.set(false);
    this.failure.set(null);
    this.failureDetail.set(null);
    this.pending.set(null);
    this.open.set(false);
  }

  /** Takes the history and the questions left from the server. */
  load(chat: AgentChat): void {
    this.messages.set(chat.messages);
    this.remaining.set(chat.remainingQuestions);
  }

  /**
   * Editing the text of a pending question makes it a new question, with a new key. It also
   * dismisses a failure about that text (blocked, failed): editing is the answer to it. Quota,
   * credits and availability failures do not depend on the text, so they stay.
   */
  setDraft(text: string): void {
    const changed = text !== this.draft();
    this.draft.set(text);
    const failure = this.failure();
    if (changed && (failure === 'blocked' || failure === 'failed')) {
      this.failure.set(null);
      this.failureDetail.set(null);
    }
    const pending = this.pending();
    if (pending && pending.text !== text.trim()) this.pending.set(null);
  }

  /** Starts sending the draft: reuses the pending key for the same text, or makes a new one. */
  begin(): AgentChatPending | null {
    const text = this.draft().trim();
    if (this.sending() || this.outOfQuestions() || !text) return null;
    const previous = this.pending();
    const pending = previous?.text === text ? previous : { text, key: this.newKey() };
    this.pending.set(pending);
    this.failure.set(null);
    this.failureDetail.set(null);
    this.sending.set(true);
    return pending;
  }

  succeed(turn: AgentChatTurn): void {
    // A retry can return a turn the reloaded history already shows (and already counted): never
    // show it twice nor take its question off again.
    const known = new Set(this.messages().map(message => message.id));
    if (!known.has(turn.question.id)) {
      this.messages.update(messages => [
        ...messages,
        ...[turn.question, turn.reply].filter(message => !known.has(message.id)),
      ]);
      this.remaining.update(count => Math.max(0, count - 1));
    }
    this.draft.set('');
    this.pending.set(null);
    this.sending.set(false);
  }

  /** A retryable failure keeps the key; a definitive one drops it. The draft stays to edit it. */
  fail(failure: AgentChatFailure, detail: string | null = null): void {
    this.sending.set(false);
    this.failure.set(failure);
    this.failureDetail.set(failure === 'blocked' ? detail : null);
    if (!RETRYABLE.includes(failure)) this.pending.set(null);
    if (failure === 'quotaExceeded') this.remaining.set(0);
  }
}
