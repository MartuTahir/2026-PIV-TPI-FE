import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { AssistantChatTarget } from './assistant-chat.models';
import { AssistantChatComponent } from './assistant-chat.component';

const target = (id: string, overrides: Partial<AssistantChatTarget> = {}): AssistantChatTarget => ({
  id,
  label: `Label ${id}`,
  title: `Title ${id}`,
  legend: `Legend ${id}`,
  author: `Author ${id}`,
  icon: 'book',
  emptyTitle: `Empty ${id}`,
  emptyBody: `Body ${id}`,
  examples: [`Example ${id}`],
  placeholder: `Placeholder ${id}`,
  maxLength: 100,
  available: true,
  ...overrides,
});

describe('AssistantChatComponent', () => {
  let fixture: ComponentFixture<AssistantChatComponent>;
  let host: HTMLElement;

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function setup(targets: AssistantChatTarget[], open = true): void {
    fixture = TestBed.createComponent(AssistantChatComponent);
    fixture.componentRef.setInput('targets', targets);
    fixture.componentRef.setInput('activeId', targets[0].id);
    fixture.componentRef.setInput('open', open);
    host = fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AssistantChatComponent],
      providers: [provideSpanishI18n()],
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows only the launcher while closed', async () => {
    setup([target('help')], false);
    await render();

    expect(host.querySelector('.assistant-chat-panel')).toBeNull();
    expect(host.querySelector('.assistant-chat-launcher')).not.toBeNull();
  });

  it('draws a plain chat, with no selector, when there is a single target', async () => {
    setup([target('help')]);
    await render();

    expect(host.querySelector('.assistant-chat-title')?.textContent).toContain('Title help');
    expect(host.querySelector('generic-segmented')).toBeNull();
  });

  it('draws the selector when there are two targets', async () => {
    setup([target('agent'), target('help')]);
    await render();

    expect(host.querySelector('generic-segmented')).not.toBeNull();
  });

  it('says why a target cannot be picked', async () => {
    setup([
      target('agent', { available: false, unavailableReason: 'No questions left' }),
      target('help'),
    ]);
    await render();

    expect(host.querySelector('.assistant-chat-note')?.textContent).toContain('No questions left');
  });

  it('shows the examples of the empty log, and asks one with a press', async () => {
    setup([target('help')]);
    const sent: string[] = [];
    fixture.componentInstance.send.subscribe(() => sent.push(fixture.componentInstance.draft()));
    await render();

    const example = host.querySelector<HTMLButtonElement>('.assistant-chat-examples button');
    expect(example?.textContent).toContain('Example help');
    example?.click();

    expect(sent).toEqual(['Example help']);
  });

  it('shows the question on its way and the failure of the last one', async () => {
    setup([target('help')]);
    fixture.componentRef.setInput('pending', 'Mi pregunta');
    fixture.componentRef.setInput('notice', { tone: 'danger', text: 'Algo falló' });
    await render();

    expect(host.querySelector('.assistant-chat-message.is-mine')?.textContent).toContain(
      'Mi pregunta',
    );
    expect(host.querySelector('generic-callout')?.textContent).toContain('Algo falló');
  });

  it('closes with Escape', async () => {
    setup([target('help')]);
    await render();

    fixture.componentInstance.close();
    await render();

    expect(fixture.componentInstance.open()).toBe(false);
    expect(host.querySelector('.assistant-chat-panel')).toBeNull();
  });
});
