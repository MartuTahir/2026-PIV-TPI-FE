import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { RunCaseCardComponent } from './run-case-card.component';

describe('RunCaseCardComponent', () => {
  let fixture: ComponentFixture<RunCaseCardComponent>;
  let card: RunCaseCardComponent;
  let element: HTMLElement;
  const emitted = { correct: [] as Record<string, number>[], accept: 0, retry: 0 };

  function render(
    inputs: Partial<{ model: Record<string, number>; unstable: boolean; canWrite: boolean }> = {},
  ) {
    TestBed.configureTestingModule({
      imports: [RunCaseCardComponent],
      providers: [provideFakeI18n()],
    });
    fixture = TestBed.createComponent(RunCaseCardComponent);
    card = fixture.componentInstance;
    fixture.componentRef.setInput('number', 1);
    fixture.componentRef.setInput('dimensions', [
      { key: 'claridad', name: 'Claridad' },
      { key: 'autonomia', name: 'Autonomía' },
    ]);
    fixture.componentRef.setInput('reference', { claridad: 80, autonomia: 60 });
    fixture.componentRef.setInput('model', inputs.model ?? { claridad: 70, autonomia: 60 });
    fixture.componentRef.setInput('unstable', inputs.unstable ?? false);
    fixture.componentRef.setInput('canWrite', inputs.canWrite ?? true);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    card.correct.subscribe(scores => emitted.correct.push(scores));
    card.acceptModel.subscribe(() => emitted.accept++);
    card.retry.subscribe(() => emitted.retry++);
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    emitted.correct = [];
    emitted.accept = 0;
    emitted.retry = 0;
  });

  it('shows the gap between the reference and the model per dimension', () => {
    render();
    expect(card.rows().map(row => row.gap)).toEqual([10, 0]);
  });

  it('highlights an unstable case with the plain message and allows retrying it', () => {
    render({ unstable: true });
    expect(element.textContent).toContain('calibrationFlow.run.cases.unstableHint');
    expect(card.retriable()).toBe(true);
  });

  it('does not offer a retry for a stable case that was evaluated', () => {
    render();
    expect(card.retriable()).toBe(false);
  });

  it('a case without model output can be retried but not accepted', () => {
    render({ model: {} });
    expect(card.hasModel()).toBe(false);
    expect(card.retriable()).toBe(true);
    expect(element.textContent).toContain('calibrationFlow.run.cases.notEvaluated');
  });

  it('saves only a valid change, with every dimension', () => {
    render();
    card.startEditing();
    expect(card.canSave()).toBe(false);
    card.type('claridad', '101');
    expect(card.invalid('claridad')).toBe(true);
    card.save();
    expect(emitted.correct).toEqual([]);

    card.type('claridad', '55');
    expect(card.canSave()).toBe(true);
    card.save();
    expect(emitted.correct).toEqual([{ claridad: 55, autonomia: 60 }]);
    // Stays open with what was typed: a refused save must not lose the score.
    expect(card.editing()).toBe(true);
  });

  it('hides the actions from a read-only teacher', () => {
    render({ canWrite: false });
    expect(element.querySelector('generic-button')).toBeNull();
  });
});
