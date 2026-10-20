import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { LocalChatMessage } from '../../data-access/chat.models';
import { ChatMessageAppealFormComponent } from './chat-message-appeal-form.component';

const blockedMessage: LocalChatMessage = {
  id: 'server-msg-1',
  clientMessageId: 'client-msg-1',
  channelId: 'room-1',
  authorId: 'student-1',
  text: 'Mensaje bloqueado',
  status: 'BLOCKED',
  from: 'me',
  createdAt: '2026-10-09T12:00:00Z',
};

describe('ChatMessageAppealFormComponent', () => {
  let fixture: ComponentFixture<ChatMessageAppealFormComponent>;
  let component: ChatMessageAppealFormComponent;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChatMessageAppealFormComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatMessageAppealFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('message', blockedMessage);
    fixture.detectChanges();
  });

  it('blocks blank and too-short reasons', () => {
    component.reason.set(' corto ');

    component.submit({ preventDefault: vi.fn() } as unknown as SubmitEvent);

    expect(component.reasonError()).toBe('Escribí al menos 10 caracteres.');
  });

  it('emits the server message id and trimmed reason on submit', () => {
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);
    component.reason.set('  Revisen este bloqueo, por favor.  ');

    component.submit({ preventDefault: vi.fn() } as unknown as SubmitEvent);

    expect(submitted).toHaveBeenCalledWith({
      messageId: 'server-msg-1',
      reason: 'Revisen este bloqueo, por favor.',
    });
  });

  it('submits with Ctrl Enter when the reason is valid', () => {
    const submitted = vi.fn();
    const event = { preventDefault: vi.fn() } as unknown as Event;
    component.submitted.subscribe(submitted);
    component.reason.set('Motivo suficiente para revisar.');

    component.submitFromShortcut(event);

    expect(submitted).toHaveBeenCalledOnce();
  });

  it('sits in the page, named by its heading, not in a modal', () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector('section');
    const heading = element.querySelector('h3');

    expect(element.querySelector('generic-modal')).toBeNull();
    expect(section?.getAttribute('aria-labelledby')).toBe(heading?.id);
    expect(heading?.textContent).toContain('Pedir revisión');
  });

  it('moves the focus to the reason when it opens', async () => {
    await fixture.whenStable();

    expect(document.activeElement).toBe(
      (fixture.nativeElement as HTMLElement).querySelector('textarea'),
    );
  });

  it('closes with Escape without letting it reach the chat panel', () => {
    const cancelled = vi.fn();
    const outside = vi.fn();
    component.cancelled.subscribe(cancelled);
    document.addEventListener('keydown', outside);

    (fixture.nativeElement as HTMLElement)
      .querySelector('form')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.removeEventListener('keydown', outside);

    expect(cancelled).toHaveBeenCalledOnce();
    expect(outside).not.toHaveBeenCalled();
  });

  it('cannot be closed while the request is being sent', () => {
    const cancelled = vi.fn();
    component.cancelled.subscribe(cancelled);
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();

    component.cancel();

    expect(cancelled).not.toHaveBeenCalled();
  });
});
