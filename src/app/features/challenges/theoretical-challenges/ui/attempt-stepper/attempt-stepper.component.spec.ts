import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { StudentQuestion } from '../../data-access/student-attempt.models';
import { AttemptStepperComponent } from './attempt-stepper.component';

describe('AttemptStepperComponent (HU74)', () => {
  const question: StudentQuestion = {
    itemVersionId: 7,
    statement: 'Java compila a bytecode',
    type: 'TRUE_FALSE',
    points: 0,
    payload: {},
  };
  let fixture: ComponentFixture<AttemptStepperComponent>;

  const render = (
    inputs: { position?: number; total?: number; canGoBack?: boolean } = {},
  ): HTMLElement => {
    fixture = TestBed.createComponent(AttemptStepperComponent);
    fixture.componentRef.setInput('question', question);
    fixture.componentRef.setInput('position', inputs.position ?? 1);
    fixture.componentRef.setInput('total', inputs.total ?? 3);
    fixture.componentRef.setInput('canGoBack', inputs.canGoBack ?? false);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const buttons = (host: HTMLElement): string[] =>
    Array.from(host.querySelectorAll('generic-button'), button => button.textContent?.trim() ?? '');

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideFakeI18n()] }));

  it('shows one question with its progress', () => {
    const host = render({ position: 2, total: 5 });

    expect(host.querySelectorAll('app-theory-question-answer').length).toBe(1);
    expect(host.querySelector('.progress generic-progress')?.textContent).toContain(
      'theoretical.attempt.stepper.progress',
    );
  });

  it('offers "Continuar" before the last question, and "Entregar" on it', () => {
    expect(buttons(render({ position: 1, total: 3 }))).toEqual([
      'theoretical.attempt.stepper.next',
    ]);
    expect(buttons(render({ position: 3, total: 3 }))).toEqual([
      'theoretical.attempt.stepper.submit',
    ]);
  });

  it('offers "Volver" only when it is allowed', () => {
    expect(buttons(render({ position: 2, canGoBack: false }))).not.toContain(
      'theoretical.attempt.stepper.back',
    );
    expect(buttons(render({ position: 2, canGoBack: true }))).toContain(
      'theoretical.attempt.stepper.back',
    );
  });

  it('emits what each button asks for', () => {
    const host = render({ position: 2, total: 3, canGoBack: true });
    const events: string[] = [];
    fixture.componentInstance.back.subscribe(() => events.push('back'));
    fixture.componentInstance.next.subscribe(() => events.push('next'));

    host.querySelectorAll<HTMLElement>('generic-button').forEach(button => button.click());

    expect(events).toEqual(['back', 'next']);
  });

  it('emits "Entregar" on the last question', () => {
    const host = render({ position: 3, total: 3 });
    let submitted = 0;
    fixture.componentInstance.deliver.subscribe(() => submitted++);

    host.querySelector<HTMLElement>('generic-button')?.click();

    expect(submitted).toBe(1);
  });
});
