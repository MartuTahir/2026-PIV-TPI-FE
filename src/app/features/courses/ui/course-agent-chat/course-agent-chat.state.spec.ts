import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { AgentChatMessage } from '../../data-access/agent-chat.models';
import { AgentChatState, agentChatFailure, policyMessageKey } from './course-agent-chat.state';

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

  it('keeps the backend detail of a blocked question and drops it on the next send', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.begin();
    chat.fail('blocked', 'Tu pregunta excede el límite');

    expect(chat.failureDetail()).toBe('Tu pregunta excede el límite');

    chat.begin();
    expect(chat.failureDetail()).toBeNull();
  });

  it('ignores the detail of failures other than blocked', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.begin();
    chat.fail('failed', 'Algo');

    expect(chat.failureDetail()).toBeNull();
  });

  it('dismisses a blocked or failed message when the text is edited, not when it is unchanged', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.begin();
    chat.fail('blocked', 'Detalle');

    chat.setDraft('Hola');
    expect(chat.failure()).toBe('blocked');

    chat.setDraft('Hola!');
    expect(chat.failure()).toBeNull();
    expect(chat.failureDetail()).toBeNull();
  });

  it('keeps failures that do not depend on the text while it is edited', () => {
    const chat = state();
    chat.setDraft('Hola');
    chat.begin();
    chat.fail('balanceExhausted');

    chat.setDraft('Hola!');
    expect(chat.failure()).toBe('balanceExhausted');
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

describe('policy codes', () => {
  const CODES: readonly [string, string][] = [
    ['LLM_FUNCTION_OFF', 'courses.aiPolicy.student.off'],
    ['LLM_FUNCTION_REQUIRES_TEACHER_KEY', 'courses.aiPolicy.student.requiresTeacherKey'],
    ['LLM_FUNCTION_DEPENDENCY_UNAVAILABLE', 'courses.aiPolicy.student.dependencyUnavailable'],
    ['LLM_TEACHER_KEY_UNAVAILABLE', 'courses.aiPolicy.student.unavailable'],
    ['LLM_TEACHER_KEY_STUDENT_CAP_REACHED', 'courses.aiPolicy.student.studentCapReached'],
    ['LLM_FALLBACK_CAP_REACHED', 'courses.aiPolicy.student.fallbackCapReached'],
  ];

  for (const [code, key] of CODES) {
    for (const status of [409, 429, 503]) {
      it(`${code} with ${status} is its own failure, neutral and never retried`, () => {
        const error = httpError(status, code);
        expect(agentChatFailure(error)).toBe('policy');
        expect(policyMessageKey(error)).toBe(key);

        const chat = state(3);
        chat.setDraft('hola');
        chat.begin();
        chat.fail(agentChatFailure(error), null, policyMessageKey(error));
        expect(chat.failure()).toBe('policy');
        expect(chat.policyMessageKey()).toBe(key);
        expect(chat.canRetry()).toBe(false);
        expect(chat.pending()).toBeNull();
        expect(chat.remaining()).toBe(3);
        expect(chat.draft()).toBe('hola');
      });
    }
  }

  it('keeps the old rules for a 409 or a 429 without a policy code', () => {
    expect(agentChatFailure(httpError(409))).toBe('failed');
    expect(agentChatFailure(httpError(429))).toBe('quotaExceeded');
    expect(policyMessageKey(httpError(409))).toBeNull();
    expect(policyMessageKey(httpError(429, 'LLM_QUOTA_EXCEEDED'))).toBeNull();
  });

  it('still retries a plain 409 with the same key', () => {
    const chat = state(3);
    chat.setDraft('hola');
    const first = chat.begin();
    chat.fail(agentChatFailure(httpError(409)));
    expect(chat.canRetry()).toBe(true);
    expect(chat.begin()?.key).toBe(first?.key);
  });

  it('clears the policy message when a new question starts', () => {
    const chat = state(3);
    chat.setDraft('hola');
    chat.begin();
    chat.fail('policy', null, 'courses.aiPolicy.student.off');
    chat.begin();
    expect(chat.policyMessageKey()).toBeNull();
  });
});
