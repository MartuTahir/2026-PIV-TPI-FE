import { outputToObservable } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DiscoveredModel } from '../../data-access/llm-provider.models';
import { LlmDiscoveredModelsComponent } from './llm-discovered-models.component';

const MODEL: DiscoveredModel = {
  modelId: 'gpt-4o',
  displayName: 'GPT-4o',
  name: 'GPT-4o',
  description: 'Flagship multimodal model',
  contextWindow: 128000,
  maxOutputTokens: 4096,
};

describe('LlmDiscoveredModelsComponent', () => {
  let fixture: ComponentFixture<LlmDiscoveredModelsComponent>;
  let component: LlmDiscoveredModelsComponent;
  let tested: DiscoveredModel[];
  let registered: DiscoveredModel[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LlmDiscoveredModelsComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(LlmDiscoveredModelsComponent);
    component = fixture.componentInstance;
    tested = [];
    registered = [];
    outputToObservable(component.testModel).subscribe(model => tested.push(model));
    outputToObservable(component.registerModel).subscribe(model => registered.push(model));
    fixture.componentRef.setInput('credentialName', 'OpenAI Prod');
    fixture.componentRef.setInput('models', [MODEL]);
    fixture.detectChanges();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('render_filledModel_showsNameIdDescriptionAndLimits', () => {
    // GIVEN / WHEN
    const text = element().textContent ?? '';

    // THEN
    expect(text).toContain('GPT-4o');
    expect(text).toContain('gpt-4o');
    expect(text).toContain('Flagship multimodal model');
    expect(text).toContain('128000');
    expect(text).toContain('4096');
    expect(text).toContain('OpenAI Prod');
  });

  it('render_modelWithoutOptionalFields_omitsDescriptionAndContext', () => {
    // GIVEN a model without description nor limits
    fixture.componentRef.setInput('models', [{ modelId: 'm', displayName: 'M', name: 'M' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(element().querySelector('.model-description')).toBeNull();
    expect(element().querySelector('.model-spec')).toBeNull();
  });

  it('testButton_click_emitsTheModel', () => {
    // GIVEN
    const buttons = Array.from(element().querySelectorAll<HTMLElement>('generic-button'));

    // WHEN
    buttons[0].click();

    // THEN
    expect(tested).toEqual([MODEL]);
  });

  it('registerButton_click_emitsTheModel', () => {
    // GIVEN
    const buttons = Array.from(element().querySelectorAll<HTMLElement>('generic-button'));

    // WHEN
    buttons[1].click();

    // THEN
    expect(registered).toEqual([MODEL]);
  });

  it('render_whileTesting_showsTheInFlightLabelAndTheResult', () => {
    // GIVEN
    fixture.componentRef.setInput('testingModelId', 'gpt-4o');
    fixture.componentRef.setInput('testResult', {
      modelId: 'gpt-4o',
      status: 'OK',
      latencyMs: 42,
      success: true,
    });

    // WHEN
    fixture.detectChanges();

    // THEN
    const text = element().textContent ?? '';
    expect(text).toContain('Probando…');
    expect(text).toContain('Latencia: 42 ms');
    expect(text).toContain('ESTADO: OK');
  });
});
