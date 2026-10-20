import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import {
  EvaluationRubricRequest,
  EvaluationRubricResponse,
  RUBRIC_COMMON_STYLE_CHECKS,
  RubricDimension,
  RubricStyleCheck,
} from '../../data-access/rubric-authoring.models';
import { RubricEditorComponent } from './rubric-editor.component';

describe('RubricEditorComponent', () => {
  const preset = (
    presetName: string,
    weights: EvaluationRubricResponse['weights'],
    styleChecks: readonly RubricStyleCheck[] = RUBRIC_COMMON_STYLE_CHECKS,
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
    styleChecks,
  });
  const introductory = preset('introductory', {
    correctness: 70,
    performance: 10,
    complexity: 10,
    style: 10,
  });
  const advanced = preset(
    'advanced',
    {
      correctness: 40,
      performance: 30,
      complexity: 20,
      style: 10,
    },
    ['NAMING', 'LONG_METHOD', 'DUPLICATE_LITERAL', 'UNUSED_CODE', 'LARGE_CLASS'],
  );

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
        styleChecks: ['NAMING', 'LONG_METHOD', 'DUPLICATE_LITERAL'],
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

  describe('style criteria', () => {
    const editor = (): RubricEditorComponent => fixture.componentInstance;
    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const custom = (styleChecks: readonly RubricStyleCheck[]): EvaluationRubricResponse => ({
      ...introductory,
      mode: 'custom',
      styleChecks,
    });
    const submit = (): void => editor().submit(new Event('submit'));

    it('reads the criteria of the stored rubric and sums them up on the screen', () => {
      render(custom(['NAMING', 'UNUSED_CODE', 'LARGE_CLASS']));

      expect(editor().activeStyleChecks()).toEqual(['NAMING', 'UNUSED_CODE', 'LARGE_CLASS']);
      expect(host().querySelector('.style-summary')?.textContent).toContain(
        '3 de 7 criterios activos',
      );
    });

    it('shows the criteria of the chosen preset while a preset is selected', () => {
      render();

      editor().chooseProfile('advanced@1');

      expect(editor().activeStyleChecks()).toEqual(advanced.styleChecks);
      expect(editor().styleReadOnly()).toBe(true);
    });

    it('does not let the criteria change while a preset is selected', () => {
      render();

      editor().applyStyleChecks(['NAMING']);

      expect(editor().draft().styleChecks).toEqual(RUBRIC_COMMON_STYLE_CHECKS);
    });

    it('starts custom mode from the criteria the chosen preset brings', () => {
      render();

      editor().chooseProfile('advanced@1');
      editor().chooseProfile('custom');

      expect(editor().styleReadOnly()).toBe(false);
      expect(editor().activeStyleChecks()).toEqual(advanced.styleChecks);
    });

    it('keeps a choice the professor applied while another preset is previewed', () => {
      render();
      editor().chooseProfile('custom');
      editor().applyStyleChecks(['NAMING', 'LARGE_CLASS']);

      editor().chooseProfile('advanced@1');
      editor().chooseProfile('custom');

      expect(editor().activeStyleChecks()).toEqual(['NAMING', 'LARGE_CLASS']);
    });

    it('keeps the criteria together with the weights when another preset is previewed', () => {
      render();
      editor().chooseProfile('custom');

      editor().chooseProfile('advanced@1');
      editor().chooseProfile('custom');

      expect(editor().activeStyleChecks()).toEqual(RUBRIC_COMMON_STYLE_CHECKS);
    });

    it('sends what a stored custom rubric had after previewing a preset and coming back', () => {
      render(custom(['NAMING', 'UNUSED_CODE']));

      editor().chooseProfile('advanced@1');
      editor().chooseProfile('custom');
      submit();

      expect(emitted[0].styleChecks).toEqual(['NAMING', 'UNUSED_CODE']);
    });

    it('brings the common criteria back when Style is turned on from a stored weight of 0', () => {
      render({
        ...custom([]),
        weights: { correctness: 70, performance: 20, complexity: 10, style: 0 },
      });

      editor().changeWeight('style', 40);

      expect(editor().styleBlocked()).toBe(false);
      expect(editor().canSave()).toBe(true);
      submit();
      expect(emitted[0].styleChecks).toEqual(RUBRIC_COMMON_STYLE_CHECKS);
    });

    it('does not undo a professor who emptied the criteria while Style already weighed', () => {
      render(custom(['NAMING']));
      editor().applyStyleChecks([]);

      editor().changeWeight('style', 50);

      expect(editor().styleBlocked()).toBe(true);
    });

    it('never sends criteria in preset mode: the backend rejects them', () => {
      render();

      editor().chooseProfile('advanced@1');
      submit();

      expect(emitted).toEqual([{ mode: 'preset', presetName: 'advanced', presetVersion: 1 }]);
      expect(Object.keys(emitted[0])).not.toContain('styleChecks');
    });

    it('sends the chosen criteria in custom mode', () => {
      render();
      editor().chooseProfile('custom');
      editor().applyStyleChecks(['NAMING', 'UNUSED_CODE']);

      submit();

      expect(emitted[0].styleChecks).toEqual(['NAMING', 'UNUSED_CODE']);
    });

    it('sends an empty list when Style weighs nothing', () => {
      render();
      editor().chooseProfile('custom');
      editor().changeWeight('style', 0);

      submit();

      expect(emitted[0].styleChecks).toEqual([]);
    });

    describe('with no criterion chosen while Style weighs something', () => {
      beforeEach(() => {
        render();
        editor().chooseProfile('custom');
        editor().applyStyleChecks([]);
        fixture.detectChanges();
      });

      it('warns, and blocks saving', () => {
        expect(editor().styleBlocked()).toBe(true);
        expect(editor().canSave()).toBe(false);
        expect(host().querySelector('.style-blocked')?.textContent).toContain(
          'Estilo pesa 10% de la nota',
        );
      });

      it('does not emit a save request', () => {
        submit();

        expect(emitted).toEqual([]);
      });

      it('lets it save again once a criterion is back', () => {
        editor().applyStyleChecks(['NAMING']);

        expect(editor().styleBlocked()).toBe(false);
        expect(editor().canSave()).toBe(true);
      });

      it('lets it save again once Style weighs nothing', () => {
        editor().changeWeight('style', 0);

        expect(editor().styleBlocked()).toBe(false);
        expect(editor().canSave()).toBe(true);
      });
    });

    it('switches the summary and the button off while Style weighs nothing', () => {
      render();
      editor().chooseProfile('custom');
      editor().changeWeight('style', 0);
      fixture.detectChanges();
      const button = host().querySelector<HTMLButtonElement>('.weight-extra generic-button button');

      expect(editor().styleWeightless()).toBe(true);
      expect(host().querySelector('.style-summary')?.textContent).toContain(
        'Estilo no pesa en la nota',
      );
      expect(host().querySelector('.style-summary-off')).not.toBeNull();
      expect(button?.disabled).toBe(true);
    });

    it('does not block a preset: it never needs the criteria to be chosen', () => {
      render(preset('flat', { correctness: 100, performance: 0, complexity: 0, style: 0 }, []));

      expect(editor().styleBlocked()).toBe(false);
      expect(editor().canSave()).toBe(true);
    });

    it('applies the choice the popup hands over and opens and closes it', () => {
      render();
      editor().chooseProfile('custom');
      fixture.detectChanges();

      host().querySelector<HTMLButtonElement>('.weight-extra generic-button button')?.click();
      expect(editor().styleDialogOpen()).toBe(true);

      editor().applyStyleChecks(['LONG_METHOD']);
      editor().styleDialogOpen.set(false);

      expect(editor().activeStyleChecks()).toEqual(['LONG_METHOD']);
      expect(editor().styleDialogOpen()).toBe(false);
    });

    it('starts over from the stored criteria when the rubric is re-presented', () => {
      render(custom(['NAMING', 'UNUSED_CODE']));
      editor().applyStyleChecks(['LARGE_CLASS']);

      fixture.componentRef.setInput('rubric', custom(['NAMING', 'LONG_METHOD']));
      fixture.detectChanges();

      expect(editor().activeStyleChecks()).toEqual(['NAMING', 'LONG_METHOD']);
    });
  });

  describe('unsaved changes', () => {
    it('has none right after loading the stored rubric', () => {
      render();

      expect(fixture.componentInstance.pendingChanges()).toBe(0);
      expect(fixture.componentInstance.isDirty()).toBe(false);
    });

    it('counts a scheme change as one change', () => {
      render();

      fixture.componentInstance.chooseProfile('advanced@1');

      expect(fixture.componentInstance.pendingChanges()).toBe(1);
      expect(fixture.componentInstance.isDirty()).toBe(true);
    });

    it('counts the scheme, each moved slider and the style criteria in custom mode', () => {
      render();

      fixture.componentInstance.chooseProfile('custom');
      expect(fixture.componentInstance.pendingChanges()).toBe(1);

      fixture.componentInstance.changeWeight('correctness', 30);
      fixture.componentInstance.changeWeight('style', 50);
      expect(fixture.componentInstance.pendingChanges()).toBe(3);

      fixture.componentInstance.applyStyleChecks(['NAMING']);
      expect(fixture.componentInstance.pendingChanges()).toBe(4);
    });

    it('goes back to zero when the stored rubric is restored by hand', () => {
      render();

      fixture.componentInstance.chooseProfile('advanced@1');
      fixture.componentInstance.chooseProfile('introductory@1');

      expect(fixture.componentInstance.pendingChanges()).toBe(0);
    });

    it('reset drops every edit and goes back to the stored rubric', () => {
      render();
      fixture.componentInstance.chooseProfile('custom');
      fixture.componentInstance.changeWeight('style', 50);
      expect(fixture.componentInstance.isDirty()).toBe(true);

      fixture.componentInstance.reset();

      expect(fixture.componentInstance.isDirty()).toBe(false);
      expect(fixture.componentInstance.draft().mode).toBe('preset');
      expect(fixture.componentInstance.draft().presetKey).toBe('introductory@1');
    });

    it('counts a changed base preset even when the draft is back in custom mode', () => {
      const savedCustom: EvaluationRubricResponse = { ...introductory, mode: 'custom' };
      render(savedCustom);
      expect(fixture.componentInstance.pendingChanges()).toBe(0);

      fixture.componentInstance.chooseProfile('advanced@1');
      fixture.componentInstance.chooseProfile('custom');

      expect(fixture.componentInstance.draft().mode).toBe('custom');
      expect(fixture.componentInstance.pendingChanges()).toBe(1);
      expect(fixture.componentInstance.isDirty()).toBe(true);
      fixture.componentInstance.save();
      expect(emitted[0].mode).toBe('custom');
      expect(emitted[0].presetName).toBe('advanced');
    });

    it('does not count the base preset again after going back to the saved one', () => {
      const savedCustom: EvaluationRubricResponse = { ...introductory, mode: 'custom' };
      render(savedCustom);

      fixture.componentInstance.chooseProfile('advanced@1');
      fixture.componentInstance.chooseProfile('custom');
      fixture.componentInstance.chooseProfile('introductory@1');
      fixture.componentInstance.chooseProfile('custom');

      expect(fixture.componentInstance.pendingChanges()).toBe(0);
    });

    it('save() emits the same request as the form button', () => {
      render();
      fixture.componentInstance.chooseProfile('advanced@1');

      fixture.componentInstance.save();

      expect(emitted).toEqual([{ mode: 'preset', presetName: 'advanced', presetVersion: 1 }]);
    });

    it('save() does nothing while a save is in flight', () => {
      render();
      fixture.componentRef.setInput('saving', true);
      fixture.detectChanges();

      fixture.componentInstance.save();

      expect(emitted).toEqual([]);
    });
  });
  it('works for a language with no preset in the catalog: its own preset, then a custom rubric on it', () => {
    const javascript: EvaluationRubricResponse = {
      ...preset('javascript-correctness', {
        correctness: 100,
        performance: 0,
        complexity: 0,
        style: 0,
      }),
      language: 'JAVASCRIPT',
      correctnessThreshold: 50,
      applicableDimensions: ['correctness'],
      availableStyleChecks: [],
      defaultStyleChecks: [],
      styleChecks: [],
    };
    render(javascript);

    // The catalog only holds Java presets, so the stored one is the only preset on offer.
    expect(fixture.componentInstance.profileOptions().map(option => option.value)).toEqual([
      'javascript-correctness@1',
      'custom',
    ]);
    expect(fixture.componentInstance.canSave()).toBe(true);

    fixture.componentInstance.chooseProfile('custom');
    fixture.componentInstance.changeWeight('performance', 40);
    fixture.componentInstance.save();

    expect(emitted).toEqual([
      {
        mode: 'custom',
        presetName: 'javascript-correctness',
        presetVersion: 1,
        weights: { correctness: 100, performance: 0, complexity: 0, style: 0 },
        styleChecks: [],
      },
    ]);
  });

  it('zeros and disables non-applicable dimensions and only sends catalog criteria', () => {
    render({
      ...introductory,
      language: 'JAVASCRIPT',
      mode: 'custom',
      applicableDimensions: ['correctness'],
      availableStyleChecks: [],
      defaultStyleChecks: [],
      styleChecks: [],
    });
    fixture.componentInstance.changeWeight('complexity', 90);
    fixture.detectChanges();
    expect(fixture.componentInstance.displayedWeights()).toEqual({
      correctness: 100,
      performance: 0,
      complexity: 0,
      style: 0,
    });
    expect(fixture.componentInstance.normalized()).toEqual({
      correctness: 100,
      performance: 0,
      complexity: 0,
      style: 0,
    });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Este lenguaje no evalúa esta dimensión',
    );
    fixture.componentInstance.save();
    expect(emitted[0].weights).toEqual({
      correctness: 100,
      performance: 0,
      complexity: 0,
      style: 0,
    });
    expect(emitted[0].styleChecks).toEqual([]);
  });
});
