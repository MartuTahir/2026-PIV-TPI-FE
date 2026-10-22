import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ANTHROPIC_CARD, GROQ_CARD, ONNX_CARD } from '../../data-access/llm-provider.fixture';
import { ProviderCard } from '../../data-access/llm-provider.models';
import { ProviderTestState } from '../llm-provider-card/llm-provider-card.component';
import { LlmProviderDetailDrawerComponent } from './llm-provider-detail-drawer.component';

describe('LlmProviderDetailDrawerComponent', () => {
  let fixture: ComponentFixture<LlmProviderDetailDrawerComponent>;

  function render(card: ProviderCard, extra: Record<string, unknown> = {}): HTMLElement {
    TestBed.configureTestingModule({
      imports: [LlmProviderDetailDrawerComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(LlmProviderDetailDrawerComponent);
    fixture.componentRef.setInput('card', card);
    fixture.componentRef.setInput('protocolName', 'OpenAI compatible');
    fixture.componentRef.setInput('destination', 'api.groq.com');
    for (const [name, value] of Object.entries(extra)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => fixture?.destroy());

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

  it('namesTheProviderAndShowsItsProtocolDestinationKeyAndRotationDate', () => {
    const host = render(GROQ_CARD);

    expect(text(host)).toContain('Groq');
    expect(text(host)).toContain('Detalle del proveedor');
    expect(text(host)).toContain('OpenAI compatible');
    expect(text(host)).toContain('api.groq.com');
    expect(text(host)).toContain('gsk_••••a91F');
    expect(text(host)).toContain('Rotada el 02/10/2026');
    expect(text(host)).toContain('Activo');
  });

  it('saysWhenTheKeyWasLoadedIfItWasNeverRotated', () => {
    const host = render(ANTHROPIC_CARD);

    expect(text(host)).toContain('Cargada el 03/09/2026');
  });

  it('aBuiltInProviderSaysItNeedsNoKey', () => {
    const host = render(ONNX_CARD, { needsKey: false });

    expect(text(host)).toContain('No necesita clave');
    expect(text(host)).not.toContain('Última actualización de la clave');
  });

  it('listsTheRegisteredModelsWithTheirType', () => {
    const host = render(GROQ_CARD);
    const models = Array.from(
      host.querySelectorAll('[aria-labelledby="provider-detail-models"] li'),
    ).map(item => [
      item.querySelector('.mono')?.textContent?.trim(),
      item.querySelector('generic-badge')?.textContent?.trim(),
    ]);

    expect(models).toEqual([
      ['llama-3.3-70b-versatile', 'Chat'],
      ['meta-llama/llama-guard-4-12b', 'Chat'],
    ]);

    fixture.destroy();
    TestBed.resetTestingModule();
    expect(text(render(ONNX_CARD))).toContain('Embeddings');
  });

  it('listsEveryFunctionThatUsesTheProvider_markingTheCourseOnes', () => {
    const host = render({
      ...GROQ_CARD,
      usage: [GROQ_CARD.usage[0], { ...GROQ_CARD.usage[1], courseCohortId: 'c-1' }],
    });

    expect(text(host)).toContain('Tutor · Principal');
    expect(text(host)).toContain('llama-3.3-70b-versatile');
    expect(text(host)).toContain('(en un curso)');
  });

  it('saysWhenNoFunctionUsesItOrItHasNoModels', () => {
    const host = render({ ...ANTHROPIC_CARD, models: [] });

    expect(text(host)).toContain('Ninguna función usa este proveedor.');
    expect(text(host)).toContain('Todavía no tiene modelos registrados.');
  });

  it('showsTheLastTestOfTheProvider', () => {
    const host = render(GROQ_CARD, {
      test: { status: 'error', message: 'No responde' } satisfies ProviderTestState,
    });

    expect(text(host)).toContain('No responde');
  });

  it('emitsClosedWhenTheDrawerCloses', () => {
    const host = render(GROQ_CARD);
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);

    host.querySelector<HTMLElement>('generic-drawer button[aria-label="Cerrar"]')?.click();

    expect(closed).toBe(1);
  });
});
