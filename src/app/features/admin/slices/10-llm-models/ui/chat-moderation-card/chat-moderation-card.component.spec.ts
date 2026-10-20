import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ChatModerationStatus } from '../../data-access/function-models.models';
import { ChatModerationCardComponent } from './chat-moderation-card.component';

const STATUS: ChatModerationStatus = {
  routingMode: 'PRIORITY',
  providers: [
    {
      provider: 'llama-guard',
      model: 'openai/gpt-oss-safeguard-20b',
      position: 1,
      deciding: true,
      registered: true,
      breaker: 'HALF_OPEN',
      timeoutMs: 1800,
    },
    {
      provider: 'omni-moderation',
      model: 'omni-moderation-latest',
      position: 2,
      deciding: false,
      registered: true,
      breaker: 'OPEN',
      timeoutMs: null,
    },
    {
      provider: 'grabado',
      model: null,
      position: null,
      deciding: false,
      registered: false,
      breaker: 'CLOSED',
      timeoutMs: null,
    },
  ],
};

describe('ChatModerationCardComponent', () => {
  let fixture: ComponentFixture<ChatModerationCardComponent>;
  let card: ChatModerationCardComponent;

  function render(inputs: Record<string, unknown>): HTMLElement {
    TestBed.configureTestingModule({
      imports: [ChatModerationCardComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ChatModerationCardComponent);
    card = fixture.componentInstance;
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

  it('listsTheProvidersInOrderWithTheirModelAndWhoDecides_readOnly', () => {
    const host = render({ status: STATUS });

    expect(text(host)).toContain('Moderador del chat');
    expect(text(host)).toContain('Solo lectura');
    expect(text(host)).toContain('Decide el primero');
    expect(text(host)).toContain('openai/gpt-oss-safeguard-20b');
    expect(text(host)).toContain('Decide');
    expect(text(host)).toContain('Respaldo');
    expect(text(host)).toContain('Límite de 1800 ms');
    expect(text(host)).toContain('Sin clave');
    expect(host.querySelectorAll('li.provider').length).toBe(3);
    expect(host.querySelector('generic-select')).toBeNull();
  });

  it('colorsEachBreakerState', () => {
    render({ status: STATUS });

    expect(STATUS.providers.map(provider => card.breakerTone(provider))).toEqual([
      'gold',
      'danger',
      'neutral',
    ]);
    expect(card.breakerTone({ ...STATUS.providers[0], breaker: 'CLOSED' })).toBe('success');
    expect(card.stateKey(STATUS.providers[1])).toBe('admin.llm.chatModeration.breaker.OPEN');
  });

  it('roundRobinIsExplained_andAnEmptyRoutingSaysSo', () => {
    const host = render({ status: { routingMode: 'ROUND_ROBIN', providers: [] } });

    expect(text(host)).toContain('Los proveedores se turnan');
    expect(text(host)).toContain('No hay proveedores de moderación configurados.');
  });

  it('withoutAStatusItAssumesNoRoutingMode', () => {
    const host = render({});

    expect(card.modeKey()).toBeNull();
    expect(text(host)).not.toContain('Decide el primero');
    expect(text(host)).toContain('No hay proveedores de moderación configurados.');
  });

  it('showsLoadingAndAFailureWithRetry', () => {
    const host = render({ loading: true });
    expect(host.querySelector('generic-skeleton')).not.toBeNull();
    expect(host.querySelector('[aria-busy="true"]')?.getAttribute('aria-label')).toBe(
      'Cargando los proveedores de moderación',
    );

    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('failed', true);
    fixture.detectChanges();
    let retried = 0;
    card.retry.subscribe(() => retried++);
    host.querySelector<HTMLElement>('generic-button')!.click();

    expect(text(host)).toContain('No se pudieron cargar los proveedores de moderación');
    expect(retried).toBe(1);
  });
});
