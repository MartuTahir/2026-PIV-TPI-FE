import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { AgentChatMessage } from '../../data-access/agent-chat.models';
import { AgentChatState, agentChatFailure } from './course-agent-chat.state';

const message = (id: string, role: 'student' | 'agent'): AgentChatMessage => ({
  id,
  role,
  text: id,
  kind: role === 'agent' ? 'material' : null,
  citations: [],
  createdAt: '2026-11-06T10:00:00Z',
});

function state(remaining = 3): AgentChatState {
  let next = 0;
  const chat = new AgentChatState(() => `key-${++next}`);
  chat.load({ available: true, remainingQuestions: remaining, messages: [message('m1', 'agent')] });
  return chat;
}

const httpError = (status: number, code?: string): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: code ? { code } : null });

describe('AgentChatState', () => {
  it('appends the turn and takes one question off', () => {
    const chat = state();
    chat.setDraft(' Hola ');
    expect(chat.begin()).toEqual({ text: 'Hola', key: 'key-1' });
    expect(chat.canSend()).toBe(false);

    chat.succeed({ question: message('q', 'student'), reply: message('r', 'agent') });

    expect(chat.messages().map(m => m.id)).toEqual(['m1', 'q', 'r']);
    expect(chat.remaining()).toBe(2);
    expect(chat.draft()).toBe('');
    expect(chat.pending()).toBeNull();
  });

  it('does not repeat a turn the history already shows', () => {
    const chat = state();
    chat.load({
      available: true,
      remainingQuestions: 3,
      messages: [message('m1', 'agent'), message('q', 'student'), message('r', 'agent')],
    });
    chat.setDraft('Hola');
    chat.begin();
    chat.succeed({ question: message('q', 'student'), reply: message('r', 'agent') });

    expect(chat.messages().map(m => m.id)).toEqual(['m1', 'q', 'r']);
    expect(chat.remaining()).toBe(3);
  });

  it('disables the composer with no questions left', () => {
    const chat = state(1);
    chat.setDraft('Hola');
    chat.begin();
    chat.succeed({ question: message('q', 'student'), reply: message('r', 'agent') });
    chat.setDraft('Otra');

    expect(chat.outOfQuestions()).toBe(true);
    expect(chat.canSend()).toBe(false);
    expect(chat.begin()).toBeNull();
  });

  it('retries a failed question with the same key', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.begin();
    chat.fail('failed');

    expect(chat.canRetry()).toBe(true);
    expect(chat.begin()?.key).toBe('key-1');
  });

  it('uses a new key once the pending text is edited', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.begin();
    chat.fail('failed');
    chat.setDraft('Hola, profe');

    expect(chat.pending()).toBeNull();
    expect(chat.begin()?.key).toBe('key-2');
  });

  it('drops the key on a definitive failure and keeps the draft', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.begin();
    chat.fail('blocked');

    expect(chat.pending()).toBeNull();
    expect(chat.draft()).toBe('Hola');
  });

  it('leaves no questions after a quota failure', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.begin();
    chat.fail('quotaExceeded');

    expect(chat.remaining()).toBe(0);
  });

  it('resets everything for another course', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.open.set(true);
    chat.begin();
    chat.fail('failed');
    chat.reset();

    expect(chat.messages()).toEqual([]);
    expect(chat.draft()).toBe('');
    expect(chat.pending()).toBeNull();
    expect(chat.failure()).toBeNull();
    expect(chat.open()).toBe(false);
  });
});

describe('agentChatFailure', () => {
  it.each([
    [httpError(429, 'LLM_QUOTA_EXCEEDED'), 'quotaExceeded'],
    [httpError(429, 'LLM_AI_BALANCE_EXHAUSTED'), 'balanceExhausted'],
    [httpError(409, 'LLM_AGENT_CHAT_UNAVAILABLE'), 'unavailable'],
    [httpError(409, 'LLM_IDEMPOTENCY_KEY_REUSED'), 'failed'],
    [httpError(409, 'LLM_AGENT_MENTION_IN_PROGRESS'), 'failed'],
    [httpError(400, 'LLM_AGENT_GUARDRAIL_BLOCKED'), 'blocked'],
    [httpError(400), 'blocked'],
    [httpError(403, 'LLM_STUDENT_NOT_ACTIVE'), 'forbidden'],
    [httpError(503), 'failed'],
    [httpError(504), 'failed'],
    [httpError(0), 'failed'],
  ])('maps %o to %s', (error, failure) => {
    expect(agentChatFailure(error)).toBe(failure);
  });
});
