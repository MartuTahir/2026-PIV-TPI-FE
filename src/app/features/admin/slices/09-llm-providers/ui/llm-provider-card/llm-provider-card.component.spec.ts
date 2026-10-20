import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ANTHROPIC_CARD, GROQ_CARD, ONNX_CARD } from '../../data-access/llm-provider.fixture';
import { ProviderCard } from '../../data-access/llm-provider.models';
import {
  LlmProviderCardComponent,
  ProviderCardAction,
  ProviderTestState,
} from './llm-provider-card.component';

describe('LlmProviderCardComponent', () => {
  let fixture: ComponentFixture<LlmProviderCardComponent>;

  function render(card: ProviderCard, extra: Record<string, unknown> = {}): HTMLElement {
    TestBed.configureTestingModule({
      imports: [LlmProviderCardComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(LlmProviderCardComponent);
    fixture.componentRef.setInput('card', card);
    fixture.componentRef.setInput('protocolName', 'OpenAI compatible');
    fixture.componentRef.setInput('destination', 'api.groq.com');
    for (const [name, value] of Object.entries(extra)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

  it('showsTheMaskTheRotationDateAndWhoUsesIt', () => {
    const host = render(GROQ_CARD);

    expect(text(host)).toContain('Groq');
    expect(text(host)).toContain('OpenAI compatible · api.groq.com');
    expect(text(host)).toContain('gsk_••••a91F');
    expect(text(host)).toContain('Rotada el 02/10/2026');
    expect(text(host)).toContain('Tutor · Principal');
    expect(text(host)).toContain('Clasificador del tutor · Principal');
    expect(text(host)).toContain('Activo');
  });

  it('saysWhenItWasLoadedAndThatNoFunctionUsesIt', () => {
    const host = render(ANTHROPIC_CARD);

    expect(text(host)).toContain('Cargada el 03/09/2026');
    expect(text(host)).toContain('Ninguna función. Modelos disponibles: 1.');
  });

  it('aBuiltInProviderHasNoKeyAndCanOnlyBeTested', () => {
    const host = render(ONNX_CARD, { needsKey: false, builtin: true });
    const component = fixture.componentInstance;

    expect(text(host)).toContain('No necesita clave');
    expect(component.menuItems().map(item => item.id)).toEqual(['test']);
  });

  it('blocksRotationWhileTheVaultIsDown', () => {
    render(GROQ_CARD, { vaultDown: true });

    const rotate = fixture.componentInstance.menuItems().find(item => item.id === 'rotate');
    expect(rotate?.disabled).toBe(true);
  });

  it('showsTheLastTest', () => {
    const host = render(GROQ_CARD, {
      test: { status: 'ok', latencyMs: 412 } satisfies ProviderTestState,
    });
    expect(text(host)).toContain('OK · 412 ms');

    fixture.componentRef.setInput('test', { status: 'error', message: 'No responde' });
    fixture.detectChanges();
    expect(text(host)).toContain('No responde');

    fixture.componentRef.setInput('test', { status: 'running' });
    fixture.detectChanges();
    expect(text(host)).toContain('Probando…');
  });

  it('emitsTheActionPickedInItsMenu', () => {
    render(GROQ_CARD);
    const picked: ProviderCardAction[] = [];
    fixture.componentInstance.action.subscribe(action => picked.push(action));

    for (const item of fixture.componentInstance.menuItems()) {
      fixture.componentInstance.pick(item);
    }

    expect(picked).toEqual(['edit', 'rotate', 'test', 'remove']);
  });

  it('marksCourseUsages', () => {
    const host = render({
      ...GROQ_CARD,
      usage: [{ ...GROQ_CARD.usage[0], courseCohortId: 'c-1' }],
    });

    expect(text(host)).toContain('(en un curso)');
  });

  // Every card shares one structure (identity and status on top, usage and key below) whether it
  // has the "Usado por" disclosure or the "Ninguna función" line, so a row of cards lines up.
  it('placesEveryPieceInTheSameGridAreaWhetherOrNotAFunctionUsesIt', () => {
    const areaOf = (host: HTMLElement, selector: string): string | undefined => {
      const element = host.querySelector<HTMLElement>(selector);
      return element ? getComputedStyle(element).gridArea : undefined;
    };

    for (const card of [GROQ_CARD, ANTHROPIC_CARD]) {
      TestBed.resetTestingModule();
      const host = render(card);

      expect(areaOf(host, '.identity-row')).toBe('identity');
      expect(areaOf(host, '.key')).toBe('key');
      expect(areaOf(host, '.usage')).toBe('usage');
      expect(areaOf(host, '.side')).toBe('side');
    }
  });

  // The tab order follows the screen: the status menu sits on the top row, so it comes before the
  // usage disclosure of the row below, in the DOM as on screen.
  it('putsTheStatusMenuBeforeTheUsageInTheDomSoTheTabOrderFollowsTheScreen', () => {
    const host = render(GROQ_CARD);
    const inReadingOrder = ['.identity-row', '.side', '.usage', '.key'].map(selector =>
      host.querySelector<HTMLElement>(selector)!,
    );

    for (let index = 1; index < inReadingOrder.length; index++) {
      const follows = inReadingOrder[index - 1].compareDocumentPosition(inReadingOrder[index]);
      expect(follows & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});
