import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { AssistantChatBodyComponent } from './assistant-chat-body.component';
import { AssistantChatTarget } from './assistant-chat.models';

const target: AssistantChatTarget = {
  id: 'help',
  label: 'Label',
  title: 'Title',
  legend: 'Legend',
  author: 'Author',
  icon: 'book',
  emptyTitle: 'Empty',
  emptyBody: 'Body',
  examples: ['Example'],
  placeholder: 'Placeholder',
  maxLength: 100,
  available: true,
};

describe('AssistantChatBodyComponent', () => {
  let fixture: ComponentFixture<AssistantChatBodyComponent>;
  let host: HTMLElement;
  let sent: number;

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AssistantChatBodyComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AssistantChatBodyComponent);
    fixture.componentRef.setInput('target', target);
    host = fixture.nativeElement as HTMLElement;
    sent = 0;
    fixture.componentInstance.send.subscribe(() => sent++);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows the examples of the empty log, and asks one with a press', async () => {
    await render();

    const example = host.querySelector<HTMLButtonElement>('.assistant-chat-examples button');
    expect(example?.textContent).toContain('Example');
    example?.click();

    expect(sent).toBe(1);
    expect(fixture.componentInstance.draft()).toBe('Example');
  });

  it('sends on Enter and not on Shift+Enter, and never a blank draft', async () => {
    await render();
    const component = fixture.componentInstance;

    component.draft.set('   ');
    component.onComposerKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(sent).toBe(0);

    component.draft.set('hola');
    component.onComposerKeydown(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    expect(sent).toBe(0);

    component.onComposerKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(sent).toBe(1);
  });

  it('does not send while an answer is awaited', async () => {
    fixture.componentRef.setInput('sending', true);
    await render();

    fixture.componentInstance.draft.set('hola');
    fixture.componentInstance.submit();

    expect(sent).toBe(0);
    expect(host.querySelector('.assistant-chat-status')?.textContent).toContain('Author');
  });

  it('does not send to a target that is not available', async () => {
    fixture.componentRef.setInput('target', { ...target, available: false });
    await render();

    fixture.componentInstance.draft.set('hola');
    fixture.componentInstance.submit();

    expect(sent).toBe(0);
  });
});
