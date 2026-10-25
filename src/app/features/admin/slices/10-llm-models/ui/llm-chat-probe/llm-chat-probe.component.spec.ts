import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { FunctionChatState, LlmChatProbeComponent } from './llm-chat-probe.component';

const state = (overrides: Partial<FunctionChatState> = {}): FunctionChatState => ({
  ref: 'p1|llama-3.3-70b-versatile',
  modelLabel: 'Groq · llama-3.3-70b-versatile',
  messages: [],
  sending: false,
  error: null,
  tokens: null,
  blocked: false,
  ...overrides,
});

describe('LlmChatProbeComponent', () => {
  let fixture: ComponentFixture<LlmChatProbeComponent>;
  let probe: LlmChatProbeComponent;

  function render(overrides: Partial<FunctionChatState> = {}): HTMLElement {
    TestBed.configureTestingModule({
      imports: [LlmChatProbeComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(LlmChatProbeComponent);
    probe = fixture.componentInstance;
    fixture.componentRef.setInput('chat', state(overrides));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('doesNotSendAnEmptyOrWhitespaceMessage', () => {
    render();
    const sent: string[] = [];
    probe.send.subscribe(message => sent.push(message));

    probe.draft.set('   ');
    probe.submit();
    expect(probe.canSend()).toBe(false);
    expect(sent).toEqual([]);

    probe.draft.set('  Hola  ');
    expect(probe.canSend()).toBe(true);
    probe.submit();
    expect(sent).toEqual(['Hola']);
  });

  it('keepsTheMessageUntilTheContainerAcceptsIt', () => {
    const host = render();
    const sent: string[] = [];
    probe.send.subscribe(message => sent.push(message));

    probe.draft.set('Hola');
    fixture.detectChanges();
    probe.submit();

    // Nothing was streamed yet: a submit the container could ignore must not lose the text.
    expect(sent).toEqual(['Hola']);
    expect(probe.draft()).toBe('Hola');

    fixture.componentRef.setInput(
      'chat',
      state({ messages: [{ id: 'q1', text: 'Hola', from: 'me' }], sending: true }),
    );
    fixture.detectChanges();

    expect(probe.draft()).toBe('');
    expect(host.textContent).toContain('Hola');
  });

  it('sendsWithEnterAndKeepsTheCaretInTheComposer', () => {
    const host = render();
    const sent: string[] = [];
    probe.send.subscribe(message => sent.push(message));
    const textarea = host.querySelector('textarea');
    probe.draft.set('Hola');
    fixture.detectChanges();
    textarea?.focus();

    textarea?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );

    expect(sent).toEqual(['Hola']);
    // Sending must not push the administrator to click the composer again.
    expect(document.activeElement).toBe(textarea);
  });

  it('keepsWritingWhileTheAnswerArrives', () => {
    const host = render({ sending: true });
    fixture.detectChanges();

    // Disabling the field while the reply streams would drop the focus and the caret.
    expect(host.querySelector('textarea')?.disabled).toBe(false);
  });

  it('handlesTheFormSubmitInsteadOfLettingTheBrowserReloadThePage', () => {
    const host = render();
    const sent: string[] = [];
    probe.send.subscribe(message => sent.push(message));
    probe.draft.set('Hola');
    fixture.detectChanges();

    const form = host.querySelector('form');
    const submit = new Event('submit', { bubbles: true, cancelable: true });
    form?.dispatchEvent(submit);

    // Without `FormsModule` the form is not an `NgForm`: the browser navigates and the SPA reloads.
    expect(submit.defaultPrevented).toBe(true);
    expect(sent).toEqual(['Hola']);
  });

  it('disablesTheComposerForAPlatformModel', () => {
    const host = render({ blocked: true, error: null });

    expect(probe.canSend()).toBe(false);
    expect(host.textContent).toContain('Lo prueba la administración');
    expect(host.textContent).toContain('Enviar');
  });

  it('showsTheAnswerAndTheTokensWhenTheyArrive', () => {
    const host = render({
      messages: [{ id: 'reply', text: 'Hola mundo', from: 'them' }],
      tokens: { inputTokens: 3, outputTokens: 2 },
    });

    expect(host.textContent).toContain('Hola mundo');
    expect(host.textContent).toContain('Tokens: 3 de entrada, 2 de salida');
  });
});
