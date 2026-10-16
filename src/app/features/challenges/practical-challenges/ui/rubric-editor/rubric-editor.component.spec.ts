import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  EvaluationRubricRequest,
  EvaluationRubricResponse,
  RubricDimension,
} from '../../data-access/rubric-authoring.models';
import { RubricEditorComponent } from './rubric-editor.component';

describe('RubricEditorComponent', () => {
  const preset = (
    presetName: string,
    weights: EvaluationRubricResponse['weights'],
  ): EvaluationRubricResponse => ({
    mode: 'preset',
    evaluationProfileId: `profile-${presetName}`,
    profileName: presetName,
    profileVersion: 1,
    presetName,
    presetVersion: 1,
    language: 'java',
    correctnessThreshold: 60,
    weights,
  });
  const introductory = preset('introductory', {
    correctness: 70,
    performance: 10,
    complexity: 10,
    style: 10,
  });
  const advanced = preset('advanced', {
    correctness: 40,
    performance: 30,
    complexity: 20,
    style: 10,
  });

  let fixture: ComponentFixture<RubricEditorComponent>;
  let emitted: EvaluationRubricRequest[];

  const render = (rubric: EvaluationRubricResponse = introductory): void => {
    fixture = TestBed.createComponent(RubricEditorComponent);
    emitted = [];
    fixture.componentInstance.saved.subscribe(request => emitted.push(request));
    fixture.componentRef.setInput('profiles', [introductory, advanced]);
    fixture.componentRef.setInput('rubric', rubric);
    fixture.detectChanges();
  };
  const setWeights = (values: Record<RubricDimension, number>): void => {
    for (const [dimension, value] of Object.entries(values)) {
      fixture.componentInstance.changeWeight(dimension as RubricDimension, value);
    }
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  it('saves the chosen preset without weights in preset mode', () => {
    render();

    fixture.componentInstance.chooseProfile('advanced@1');
    fixture.componentInstance.submit(new Event('submit'));

    expect(emitted).toEqual([{ mode: 'preset', presetName: 'advanced', presetVersion: 1 }]);
  });

  it('lists the catalog presets followed by a custom option', () => {
    render();

    const values = fixture.componentInstance.profileOptions().map(option => option.value);

    expect(values).toEqual(['introductory@1', 'advanced@1', 'custom']);
  });

  it('sends equal relative weights normalized to 25 each', () => {
    render();
    fixture.componentInstance.chooseProfile('custom');

    setWeights({ correctness: 100, performance: 100, complexity: 100, style: 100 });
    fixture.componentInstance.submit(new Event('submit'));

    expect(emitted).toEqual([
      {
        mode: 'custom',
        presetName: 'introductory',
        presetVersion: 1,
        weights: { correctness: 25, performance: 25, complexity: 25, style: 25 },
      },
    ]);
  });

  it('closes the rounding on exactly 100 when it sends the weights', () => {
    render();
    fixture.componentInstance.chooseProfile('custom');

    setWeights({ correctness: 60, performance: 20, complexity: 20, style: 20 });
    fixture.componentInstance.submit(new Event('submit'));

    expect(emitted[0].weights).toEqual({
      correctness: 50,
      performance: 17,
      complexity: 17,
      style: 16,
    });
  });

  it('accepts correctness alone and blocks saving only when every weight is 0', () => {
    render();
    fixture.componentInstance.chooseProfile('custom');

    setWeights({ correctness: 5, performance: 0, complexity: 0, style: 0 });
    expect(fixture.componentInstance.canSave()).toBe(true);
    expect(fixture.componentInstance.normalized()?.correctness).toBe(100);

    setWeights({ correctness: 0, performance: 0, complexity: 0, style: 0 });
    expect(fixture.componentInstance.canSave()).toBe(false);
    expect(fixture.componentInstance.normalized()).toBeNull();
    fixture.componentInstance.submit(new Event('submit'));
    expect(emitted).toEqual([]);
  });

  it('keeps the last real preset as the base of the custom weights', () => {
    render();

    fixture.componentInstance.chooseProfile('advanced@1');
    fixture.componentInstance.chooseProfile('custom');

    expect(fixture.componentInstance.draft().presetKey).toBe('advanced@1');
    // 40/30/20/10 rescaled so the biggest reads 100.
    expect(fixture.componentInstance.displayedWeights()).toEqual({
      correctness: 100,
      performance: 75,
      complexity: 50,
      style: 25,
    });
  });

  it('keeps the custom sliders when the professor previews a preset and comes back', () => {
    render();
    fixture.componentInstance.chooseProfile('custom');
    setWeights({ correctness: 100, performance: 0, complexity: 35, style: 5 });

    fixture.componentInstance.chooseProfile('advanced@1');
    fixture.componentInstance.chooseProfile('custom');

    expect(fixture.componentInstance.displayedWeights()).toEqual({
      correctness: 100,
      performance: 0,
      complexity: 35,
      style: 5,
    });
  });

  it('rescales the stored weights for display when the rubric is reopened', () => {
    render({
      ...introductory,
      mode: 'custom',
      weights: { correctness: 50, performance: 25, complexity: 25, style: 0 },
    });

    expect(fixture.componentInstance.draft().mode).toBe('custom');
    expect(fixture.componentInstance.displayedWeights()).toEqual({
      correctness: 100,
      performance: 50,
      complexity: 50,
      style: 0,
    });
  });

  it('ignores weight edits while a preset is selected', () => {
    render();

    fixture.componentInstance.changeWeight('style', 0);

    expect(fixture.componentInstance.draft().weights.style).toBe(14);
  });

  it('does not save while a save is in flight', () => {
    render();
    fixture.componentRef.setInput('saving', true);

    fixture.componentInstance.submit(new Event('submit'));

    expect(emitted).toEqual([]);
  });

  it('starts over from the stored rubric when it is re-presented after a conflict', () => {
    render();
    fixture.componentInstance.chooseProfile('custom');
    fixture.componentInstance.changeWeight('style', 0);

    fixture.componentRef.setInput('rubric', advanced);
    fixture.detectChanges();

    expect(fixture.componentInstance.draft().mode).toBe('preset');
    expect(fixture.componentInstance.draft().presetKey).toBe('advanced@1');
    expect(fixture.componentInstance.draft().weights.style).toBe(25);
  });
});
