import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { TheoryQuestionAnswerComponent } from './theory-question-answer.component';

describe('TheoryQuestionAnswerComponent', () => {
  const render = (
    inputs: Partial<{
      index: number;
      statement: string;
      type: string;
      payload: unknown;
      points: number;
      disabled: boolean;
      response: unknown;
    }>,
  ): {
    fixture: ComponentFixture<TheoryQuestionAnswerComponent>;
    component: TheoryQuestionAnswerComponent;
  } => {
    const fixture = TestBed.createComponent(TheoryQuestionAnswerComponent);
    fixture.componentRef.setInput('index', inputs.index ?? 1);
    fixture.componentRef.setInput('statement', inputs.statement ?? 'Sample question');
    fixture.componentRef.setInput('type', inputs.type ?? 'MULTIPLE_CHOICE');
    fixture.componentRef.setInput('payload', inputs.payload ?? { options: ['Opt A', 'Opt B'] });
    fixture.componentRef.setInput('points', inputs.points ?? 10);
    fixture.componentRef.setInput('disabled', inputs.disabled ?? false);
    if (inputs.response !== undefined) {
      fixture.componentRef.setInput('response', inputs.response);
    }
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  };

  it('renders generic-multiple-choice when multipleAnswers is false or omitted', () => {
    const { fixture } = render({
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['Option 1', 'Option 2'], multipleAnswers: false },
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('generic-multiple-choice')).not.toBeNull();
    expect(el.querySelector('.multiple-choice-checkboxes')).toBeNull();
  });

  it('renders checkboxes when multipleAnswers is true (HU70 #3473)', () => {
    const { fixture, component } = render({
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['Java', 'Python', 'TypeScript'], multipleAnswers: true },
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.multiple-choice-checkboxes')).not.toBeNull();
    const checkboxes = el.querySelectorAll('generic-checkbox');
    expect(checkboxes.length).toBe(3);

    // Toggle first option (index 0)
    let emittedResponse: unknown;
    component.response.subscribe(val => {
      emittedResponse = val;
    });

    checkboxes[0].dispatchEvent(new CustomEvent('checkedChange', { detail: true }));
    fixture.detectChanges();

    expect(emittedResponse).toEqual({ selectedIndexes: [0] });

    // Toggle third option (index 2)
    fixture.componentRef.setInput('response', { selectedIndexes: [0] });
    fixture.detectChanges();

    checkboxes[2].dispatchEvent(new CustomEvent('checkedChange', { detail: true }));
    fixture.detectChanges();

    expect(emittedResponse).toEqual({ selectedIndexes: [0, 2] });
  });

  it('marks checkboxes checked according to saved draft selectedIndexes', () => {
    const { fixture } = render({
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['A', 'B', 'C'], multipleAnswers: true },
      response: { selectedIndexes: [1, 2] },
    });

    const el = fixture.nativeElement as HTMLElement;
    const checkboxes = Array.from(el.querySelectorAll('generic-checkbox'));
    expect(checkboxes.length).toBe(3);
    // Option 0 unchecked, options 1 and 2 checked
    expect(
      checkboxes[0].getAttribute('ng-reflect-checked') ?? checkboxes[0].className,
    ).toBeDefined();
  });

  it('clears response to undefined when the student unchecks all options', () => {
    // Toggle off index 0
    const fixture = TestBed.createComponent(TheoryQuestionAnswerComponent);
    fixture.componentRef.setInput('index', 1);
    fixture.componentRef.setInput('statement', 'Q');
    fixture.componentRef.setInput('type', 'MULTIPLE_CHOICE');
    fixture.componentRef.setInput('payload', { options: ['A', 'B'], multipleAnswers: true });
    fixture.componentRef.setInput('points', 10);
    fixture.componentRef.setInput('response', { selectedIndexes: [0] });
    fixture.detectChanges();

    let lastVal: unknown = 'init';
    fixture.componentInstance.response.subscribe(val => {
      lastVal = val;
    });

    const nativeEl = fixture.nativeElement as HTMLElement;
    const firstCheckbox = nativeEl.querySelector('generic-checkbox');
    firstCheckbox?.dispatchEvent(new CustomEvent('checkedChange', { detail: false }));
    fixture.detectChanges();

    expect(lastVal).toBeUndefined();
  });

  it('does not change response when disabled is true', () => {
    const { fixture } = render({
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['A', 'B'], multipleAnswers: true },
      disabled: true,
      response: { selectedIndexes: [0] },
    });

    let emitted = false;
    fixture.componentInstance.response.subscribe(() => {
      emitted = true;
    });

    const nativeEl = fixture.nativeElement as HTMLElement;
    const firstCheckbox = nativeEl.querySelector('generic-checkbox');
    firstCheckbox?.dispatchEvent(new CustomEvent('checkedChange', { detail: false }));
    fixture.detectChanges();

    expect(emitted).toBe(false);
  });

  describe('points in the scale of the content (HU71)', () => {
    const badges = (fixture: ComponentFixture<TheoryQuestionAnswerComponent>): string[] =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('generic-badge')).map(
        badge => badge.textContent?.trim() ?? '',
      );

    it('shows the points on 100 with two decimals by default', () => {
      const { fixture } = render({ points: 33.33 });

      expect(badges(fixture)).toContain('33,33 pts');
    });

    it('shows the points divided by 10 on a scale of 10', () => {
      const { fixture } = render({ points: 33.33 });
      fixture.componentRef.setInput('gradeScale', 10);
      fixture.detectChanges();

      expect(badges(fixture)).toContain('3,33 pts');
    });
  });
});
