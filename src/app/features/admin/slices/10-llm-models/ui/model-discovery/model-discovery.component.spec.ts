import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ModelDiscoveryComponent, ModelDiscoverySource } from './model-discovery.component';

const GROQ: ModelDiscoverySource = { id: 'p1', name: 'Groq', state: 'idle', found: 0 };
const ANTHROPIC: ModelDiscoverySource = { id: 'p2', name: 'Anthropic', state: 'idle', found: 0 };

describe('ModelDiscoveryComponent', () => {
  let fixture: ComponentFixture<ModelDiscoveryComponent>;
  let component: ModelDiscoveryComponent;

  function render(sources: readonly ModelDiscoverySource[]): HTMLElement {
    TestBed.configureTestingModule({
      imports: [ModelDiscoveryComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ModelDiscoveryComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('sources', sources);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('givenNoActiveKey_whenRendered_thenItOffersNothing', () => {
    const host = render([]);

    expect(host.querySelector('generic-select')).toBeNull();
  });

  it('givenTwoKeys_whenThePersonPicksOne_thenOnlyThatKeyIsRequested', () => {
    render([GROQ, ANTHROPIC]);
    const requested: string[] = [];
    component.requested.subscribe(id => requested.push(id));

    component.pick('p2');

    expect(requested).toEqual(['p2']);
    expect(component.options().map(option => option.label)).toEqual(['Groq', 'Anthropic']);
  });

  it('givenThePlaceholder_whenItIsPickedAgain_thenNothingIsRequested', () => {
    render([GROQ]);
    const requested: string[] = [];
    component.requested.subscribe(id => requested.push(id));

    component.pick('');

    expect(requested).toEqual([]);
    expect(component.status()).toBe('');
  });

  it('givenAKeyBeingAsked_whenRendered_thenItSaysSoAndCannotBeAskedTwice', () => {
    const host = render([{ ...GROQ, state: 'loading' }, ANTHROPIC]);
    component.pick('p1');
    fixture.detectChanges();

    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      'Buscando los modelos de Groq',
    );
    expect(component.options()[0].disabled).toBe(true);
    expect(component.options()[1].disabled).toBe(false);
  });

  it('givenAKeyThatAnswered_whenItOffersNewModels_thenItSaysHowMany', () => {
    render([{ ...GROQ, state: 'done', found: 3 }]);
    component.pick('p1');

    expect(component.status()).toBe(
      'Groq ofrece 3 modelos más: ya podés elegirlos en el selector.',
    );
  });

  it('givenAKeyThatAnswered_whenItOffersOneNewModel_thenItSaysSoInSingular', () => {
    render([{ ...GROQ, state: 'done', found: 1 }]);
    component.pick('p1');

    expect(component.status()).toBe('Groq ofrece 1 modelo más: ya podés elegirlo en el selector.');
  });

  it('givenAKeyThatAnswered_whenItOffersNothingNew_thenItSaysSo', () => {
    render([{ ...GROQ, state: 'done', found: 0 }]);
    component.pick('p1');

    expect(component.status()).toBe('No encontramos modelos nuevos en Groq.');
  });
});
