import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { NotebookCounter } from '../../../data-access/notebook-usage';
import { NotebookChatComponent } from './notebook-chat.component';

describe('NotebookChatComponent header and limits', () => {
  let fixture: ComponentFixture<NotebookChatComponent>;
  const text = (): string =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  const query = (selector: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(selector);

  function render(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(NotebookChatComponent);
    fixture.componentRef.setInput('messages', []);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  const interactions: NotebookCounter = {
    kind: 'interactions',
    remaining: 35,
    limit: 40,
    period: 'DAILY',
    resetsAt: null,
  };

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [NotebookChatComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }),
  );

  it('counts interactions without a coin, and says when they start over', () => {
    render({ counter: interactions, resetsLabel: 'mañana 00:00' });
    expect(text()).toContain('Interacciones: 35/40');
    expect(text()).toContain('Se restablece mañana 00:00');
    expect(query('generic-coin-counter')).toBeNull();
    expect(query('generic-icon[name="coin"]')).toBeNull();
  });

  it('shows the credits apart, with a coin and as the backend wrote them', () => {
    render({ counter: interactions, credits: '12.50' });
    expect(text()).toContain('12.50 créditos');
    expect(query('generic-icon[name="coin"]')).not.toBeNull();
  });

  it('shows the own key with no limit, and neither the count nor the credits', () => {
    render({ counter: { kind: 'ownKey' } });
    expect(text()).toContain('Usando tu propia key · sin límite');
    expect(text()).not.toContain('Interacciones');
    expect(query('generic-icon[name="coin"]')).toBeNull();
  });

  it('shows nothing about usage when the backend sends no limit and no credits', () => {
    render();
    expect(query('.usage')).toBeNull();
  });

  it('offers to add an own key, and says which providers the course needs', () => {
    render({ counter: interactions, keyNotice: 'noKey', keysLink: '/profile/assistant-key' });
    const link = query('.usage a');
    expect(link?.textContent).toContain('Cargá tu propia key para no tener límite');
    expect(link?.getAttribute('href')).toBe('/profile/assistant-key');

    render({ keyNotice: 'providerMismatch', courseProviders: 'openai, anthropic' });
    expect(text()).toContain(
      'Tu key no sirve para el modelo de este curso. Necesitás una key de: openai, anthropic.',
    );
  });

  it('tells the interaction limit with its reset and keeps the box closed until then', () => {
    render({ failure: 'interactionLimit', blockedLabel: 'mañana 00:00', canSend: false });
    expect(text()).toContain('Llegaste al límite de interacciones. Se restablece mañana 00:00.');
    expect(query('textarea')?.hasAttribute('disabled')).toBe(true);
  });

  it('tells the credits ran out and asks the teacher to top them up', () => {
    render({ failure: 'balanceExhausted' });
    expect(text()).toContain('No te quedan créditos; pedile a tu docente que te recargue.');
  });

  it('tells which own key failed and why, with the way to the keys and no retry', () => {
    render({
      failure: 'studentKeyFailed',
      failureInfo: { resetsAt: null, provider: 'OpenAI', reason: 'invalid_key' },
      keysLink: '/profile/assistant-key',
      canRetry: false,
    });
    expect(text()).toContain(
      'Tu key de OpenAI falló (la key no es válida). Revisala o quitala para seguir con la del curso.',
    );
    expect(text()).toContain('Revisar mis keys');
    expect(text()).not.toContain('Reintentar');

    render({
      failure: 'studentKeyFailed',
      failureInfo: { resetsAt: null, provider: null, reason: 'something_new' },
    });
    expect(text()).toContain('Tu key de tu proveedor falló (error del proveedor).');
  });

  it('never says agent', () => {
    render({ counter: interactions });
    expect(text().toLowerCase()).not.toContain('agente');
  });
});
