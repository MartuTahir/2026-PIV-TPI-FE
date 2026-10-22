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

  function actionsOf(): ProviderCardAction[] {
    const picked: ProviderCardAction[] = [];
    fixture.componentInstance.action.subscribe(action => picked.push(action));
    return picked;
  }

  it('showsOnlyTheEssentials_nameProtocolDestinationStatusAndHowManyFunctionsUseIt', () => {
    const host = render(GROQ_CARD);

    expect(text(host)).toContain('Groq');
    expect(text(host)).toContain('OpenAI compatible · api.groq.com');
    expect(text(host)).toContain('Activo');
    expect(text(host)).toContain('Usado por 2 funciones');
  });

  it('leavesTheKeyTheDatesAndTheUsageListForTheDetail', () => {
    const host = render(GROQ_CARD);

    expect(text(host)).not.toContain('gsk_••••a91F');
    expect(text(host)).not.toContain('Rotada el');
    expect(text(host)).not.toContain('Tutor · Principal');
    expect(host.querySelector('generic-disclosure')).toBeNull();
  });

  it('countsOneFunctionInTheSingular_andSaysWhenNoneUsesIt', () => {
    const host = render({ ...GROQ_CARD, usage: [GROQ_CARD.usage[0]] });
    expect(text(host)).toContain('Usado por 1 función');

    TestBed.resetTestingModule();
    const unused = render(ANTHROPIC_CARD);
    expect(text(unused)).toContain('Sin uso');
  });

  it('offersSeeDetailFirstInTheMenu', () => {
    render(GROQ_CARD);

    const items = fixture.componentInstance.menuItems();
    expect(items[0]).toEqual({ id: 'detail', label: 'Ver detalle' });
  });

  it('aBuiltInProviderCanOnlyBeSeenAndTested', () => {
    render(ONNX_CARD, { needsKey: false, builtin: true });

    expect(fixture.componentInstance.menuItems().map(item => item.id)).toEqual(['detail', 'test']);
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
    const picked = actionsOf();

    for (const item of fixture.componentInstance.menuItems()) {
      fixture.componentInstance.pick(item);
    }

    expect(picked).toEqual(['detail', 'edit', 'rotate', 'test', 'remove']);
  });

  it('opensTheDetailWhenAnyPartOfTheCardIsClicked', () => {
    const host = render(GROQ_CARD);
    const picked = actionsOf();

    host.querySelector<HTMLElement>('.name')?.click();
    host.querySelector<HTMLElement>('.usage')?.click();
    host.querySelector<HTMLElement>('article')?.click();

    expect(picked).toEqual(['detail', 'detail', 'detail']);
  });

  it('aClickOnTheMenuDoesNotOpenTheDetail', () => {
    const host = render(GROQ_CARD);
    const picked = actionsOf();

    host.querySelector<HTMLElement>('generic-dropdown button')?.click();

    expect(picked).toEqual([]);
  });

  // Every card shares one structure (identity and status on top, usage below), so a row of cards
  // lines up.
  it('placesEveryPieceInTheSameGridAreaWhetherOrNotAFunctionUsesIt', () => {
    const areaOf = (host: HTMLElement, selector: string): string | undefined => {
      const element = host.querySelector<HTMLElement>(selector);
      return element ? getComputedStyle(element).gridArea : undefined;
    };

    for (const card of [GROQ_CARD, ANTHROPIC_CARD]) {
      TestBed.resetTestingModule();
      const host = render(card);

      expect(areaOf(host, '.identity-row')).toBe('identity');
      expect(areaOf(host, '.usage')).toBe('usage');
      expect(areaOf(host, '.side')).toBe('side');
    }
  });

  // The tab order follows the screen: the status menu sits on the top row, so it comes before the
  // usage line of the row below, in the DOM as on screen.
  it('putsTheStatusMenuBeforeTheUsageInTheDomSoTheTabOrderFollowsTheScreen', () => {
    const host = render(GROQ_CARD);
    const inReadingOrder = ['.identity-row', '.side', '.usage'].map(selector =>
      host.querySelector<HTMLElement>(selector)!,
    );

    for (let index = 1; index < inReadingOrder.length; index++) {
      const follows = inReadingOrder[index - 1].compareDocumentPosition(inReadingOrder[index]);
      expect(follows & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});
