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
    expect(probe.draft()).toBe('');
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
