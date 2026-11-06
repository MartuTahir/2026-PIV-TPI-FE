import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AgentChat, AgentChatMessage, AgentChatTurn } from '../../data-access/agent-chat.models';
import { AgentChatService } from '../../data-access/agent-chat.service';
import { CourseAgentChatComponent } from './course-agent-chat.component';

const message = (
  id: string,
  role: 'student' | 'agent',
  kind: AgentChatMessage['kind'] = role === 'agent' ? 'material' : null,
): AgentChatMessage => ({
  id,
  role,
  text: `texto ${id}`,
  kind,
  citations:
    kind === 'material'
      ? [{ documentId: 'd1', documentName: 'apunte.pdf', pageNumber: 2, excerpt: 'x' }]
      : [],
  createdAt: '2026-11-06T10:00:00Z',
});

class AgentChatServiceStub {
  readonly value = signal<AgentChat | undefined>({
    available: true,
    remainingQuestions: 3,
    messages: [
      message('m1', 'student'),
      message('m2', 'agent'),
      message('m3', 'agent', 'small_talk'),
    ],
  });
  readonly reload = vi.fn<() => void>();
  replies = new Subject<AgentChatTurn>();
  readonly ask = vi.fn<(cohortId: string, text: string, key: string) => Observable<AgentChatTurn>>(
    () => {
      this.replies = new Subject<AgentChatTurn>();
      return this.replies;
    },
  );

  chat(): HttpResourceRef<AgentChat | undefined> {
    return { value: this.value, reload: this.reload } as unknown as HttpResourceRef<
      AgentChat | undefined
    >;
  }
}

describe('CourseAgentChatComponent', () => {
  let fixture: ComponentFixture<CourseAgentChatComponent>;
  let service: AgentChatServiceStub;
  let host: HTMLElement;

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function open(): Promise<void> {
    host.querySelector<HTMLButtonElement>('.agent-chat-launcher')?.click();
    await render();
  }

  async function ask(text: string): Promise<void> {
    fixture.componentInstance.state.setDraft(text);
    await render();
    fixture.componentInstance.send();
    await render();
  }

  function fail(status: number, code?: string): Promise<void> {
    service.replies.error(new HttpErrorResponse({ status, error: code ? { code } : null }));
    return render();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseAgentChatComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: AgentChatService, useClass: AgentChatServiceStub },
      ],
    }).compileComponents();
    service = TestBed.inject(AgentChatService) as unknown as AgentChatServiceStub;
    fixture = TestBed.createComponent(CourseAgentChatComponent);
    fixture.componentRef.setInput('cohortId', 'c1');
    host = fixture.nativeElement as HTMLElement;
    await render();
  });

  it('shows nothing while the chat is not available', async () => {
    service.value.set({ available: false, remainingQuestions: 0, messages: [] });
    await render();

    expect(host.querySelector('.agent-chat-launcher')).toBeNull();
  });

  it('opens the history with the questions left and focuses the composer', async () => {
    const launcher = host.querySelector<HTMLButtonElement>('.agent-chat-launcher');
    expect(launcher?.getAttribute('aria-expanded')).toBe('false');
    expect(launcher?.hasAttribute('aria-controls')).toBe(false);
    await open();

    expect(launcher?.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector(`#${launcher?.getAttribute('aria-controls')}`)).not.toBeNull();
    expect(host.querySelectorAll('.agent-chat-message')).toHaveLength(3);
    expect(host.querySelector('[role="log"]')?.getAttribute('aria-live')).toBe('polite');
    expect(host.querySelector('.agent-chat-launcher')?.getAttribute('aria-label')).toContain(
      'Te quedan 3 preguntas hoy',
    );
    expect(document.activeElement).toBe(host.querySelector('textarea'));
  });

  it('focuses the history when no questions are left', async () => {
    service.value.set({ available: true, remainingQuestions: 0, messages: [] });
    await render();
    await open();

    expect(document.activeElement).toBe(host.querySelector('.agent-chat-log'));
  });

  it('names the launcher by its action and the questions left for screen readers', () => {
    const launcher = host.querySelector('.agent-chat-launcher');

    // The aria-label is the whole accessible name: any text inside the button is not read.
    expect(launcher?.getAttribute('aria-label')).toBe(
      'Preguntale al agente. Te quedan 3 preguntas hoy',
    );
  });

  it('shows agent answers without their inline source references', async () => {
    service.value.set({
      available: true,
      remainingQuestions: 3,
      messages: [{ ...message('m9', 'agent'), text: 'Una pila es LIFO (ver apunte.pdf).' }],
    });
    await render();
    await open();

    expect(host.querySelector('.agent-chat-text')?.textContent?.trim()).toBe('Una pila es LIFO.');
  });

  it('shows the sources only on material answers', async () => {
    await open();

    expect(host.querySelectorAll('app-agent-sources')).toHaveLength(1);
  });

  it('closes with Escape and gives the focus back to the launcher', async () => {
    await open();
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await render();

    expect(host.querySelector('.agent-chat-panel')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('.agent-chat-launcher'));
  });

  it('sends, shows "Pensando…" and appends the turn', async () => {
    await open();
    await ask('¿Qué es un join?');

    expect(service.ask).toHaveBeenCalledWith('c1', '¿Qué es un join?', expect.any(String));
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Pensando');
    expect(host.querySelector<HTMLTextAreaElement>('textarea')?.disabled).toBe(true);

    service.replies.next({ question: message('q', 'student'), reply: message('r', 'agent') });
    await render();

    expect(host.querySelectorAll('.agent-chat-message')).toHaveLength(5);
    expect(host.querySelector('.agent-chat-launcher')?.getAttribute('aria-label')).toContain(
      'Te quedan 2 preguntas hoy',
    );
  });

  it('sends with Enter and not with Shift+Enter', async () => {
    await open();
    fixture.componentInstance.state.setDraft('Hola');
    const textarea = host.querySelector('generic-textarea')!;
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    expect(service.ask).not.toHaveBeenCalled();
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(service.ask).toHaveBeenCalledTimes(1);
  });

  it('sends with the send button, which is off without a question', async () => {
    await open();
    const sendButton = host.querySelector<HTMLButtonElement>('.agent-chat-send');
    expect(sendButton?.getAttribute('aria-label')).toBe('Enviar');
    expect(sendButton?.disabled).toBe(true);

    fixture.componentInstance.state.setDraft('Hola');
    await render();
    sendButton?.click();

    expect(service.ask).toHaveBeenCalledWith('c1', 'Hola', expect.any(String));
  });

  it('drops the answer of a question asked in another course', async () => {
    await open();
    await ask('¿Qué es un join?');
    const replies = service.replies;

    fixture.componentRef.setInput('cohortId', 'c2');
    service.value.set({ available: true, remainingQuestions: 5, messages: [] });
    await render();

    expect(replies.observed).toBe(false);
    replies.next({ question: message('q', 'student'), reply: message('r', 'agent') });
    await render();

    expect(fixture.componentInstance.state.messages()).toEqual([]);
    expect(fixture.componentInstance.state.remaining()).toBe(5);
    expect(fixture.componentInstance.state.sending()).toBe(false);
  });

  it('retries a failed question with the same key', async () => {
    await open();
    await ask('Hola');
    await fail(503);

    expect(host.textContent).toContain('No pude responder ahora');
    const retry = [...host.querySelectorAll('generic-button')].find(button =>
      button.textContent?.includes('Reintentar'),
    );
    retry?.querySelector('button')?.click();
    await render();

    expect(service.ask.mock.calls[1][2]).toBe(service.ask.mock.calls[0][2]);
    expect(document.activeElement).toBe(host.querySelector('.agent-chat-log'));
  });

  it('tells the quota limit and disables the composer', async () => {
    await open();
    await ask('Hola');
    await fail(429, 'LLM_QUOTA_EXCEEDED');

    expect(host.textContent).toContain('Llegaste al límite de preguntas de hoy');
    expect(host.querySelector<HTMLTextAreaElement>('textarea')?.disabled).toBe(true);
  });

  it('links to the AI credits when the balance ran out', async () => {
    await open();
    await ask('Hola');
    await fail(429, 'LLM_AI_BALANCE_EXHAUSTED');

    expect(host.textContent).toContain('Te quedaste sin créditos de IA');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/courses/c1/my-ai-credits');
  });

  it('reloads the chat when the agent became unavailable', async () => {
    await open();
    await ask('Hola');
    await fail(409, 'LLM_AGENT_CHAT_UNAVAILABLE');

    expect(service.reload).toHaveBeenCalled();
  });

  it('offers a retry and reloads the history on another 409', async () => {
    await open();
    await ask('Hola');
    await fail(409, 'LLM_IDEMPOTENCY_KEY_REUSED');

    expect(host.textContent).toContain('No pude responder ahora');
    expect(host.textContent).not.toContain('no está disponible');
    expect(fixture.componentInstance.state.canRetry()).toBe(true);
    expect(service.reload).toHaveBeenCalled();
  });

  it('keeps the blocked question in the composer', async () => {
    await open();
    await ask('Pregunta rara');
    await fail(400, 'LLM_AGENT_GUARDRAIL_BLOCKED');

    expect(host.textContent).toContain('No puedo responder esa pregunta');
    expect(fixture.componentInstance.state.draft()).toBe('Pregunta rara');
  });

  it('hides when the server says the person is not an active student', async () => {
    await open();
    await ask('Hola');
    await fail(403, 'LLM_STUDENT_NOT_ACTIVE');

    expect(host.querySelector('.agent-chat-launcher')).toBeNull();
  });
});
