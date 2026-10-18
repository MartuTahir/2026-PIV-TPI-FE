import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { StudentQuestion } from '../../data-access/student-attempt.models';
import { AttemptLineAnswer, AttemptLinesComponent } from './attempt-lines.component';

describe('AttemptLinesComponent (HU101)', () => {
  const questions: StudentQuestion[] = [7, 8, 9].map(itemVersionId => ({
    itemVersionId,
    statement: `Pregunta ${itemVersionId}`,
    type: 'TRUE_FALSE',
    points: 0,
    payload: {},
  }));
  let fixture: ComponentFixture<AttemptLinesComponent>;

  const render = (answers: Record<number, unknown> = {}): HTMLElement => {
    fixture = TestBed.createComponent(AttemptLinesComponent);
    fixture.componentRef.setInput('questions', questions);
    fixture.componentRef.setInput('answers', answers);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideFakeI18n()] }));

  it('shows every question one under the other, in a list, with "Entregar" at the end', () => {
    const host = render();

    expect(host.querySelectorAll('ol > li app-theory-question-answer').length).toBe(3);
    expect(host.querySelector('.actions generic-button')?.textContent?.trim()).toBe(
      'theoretical.attempt.stepper.submit',
    );
  });

  it('gives each question the answer the page holds', () => {
    render({ 8: { value: true } });

    const shown = fixture.debugElement
      .queryAll(debug => debug.name === 'app-theory-question-answer')
      .map(debug => (debug.componentInstance as { response(): unknown }).response());
    expect(shown).toEqual([undefined, { value: true }, undefined]);
  });

  it('tells the page which question changed and when the student delivers', () => {
    render();
    const changed: AttemptLineAnswer[] = [];
    const delivered = vi.fn();
    fixture.componentInstance.responseChange.subscribe(answer => changed.push(answer));
    fixture.componentInstance.deliver.subscribe(delivered);

    const second = fixture.debugElement.queryAll(
      debug => debug.name === 'app-theory-question-answer',
    )[1];
    second.triggerEventHandler('responseChange', { value: false });
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>('.actions generic-button button')
      ?.click();

    expect(changed).toEqual([{ itemVersionId: 8, response: { value: false } }]);
    expect(delivered).toHaveBeenCalledTimes(1);
  });

  it('takes the focus to the question the side grid asks for', () => {
    const host = render();
    const third = host.querySelectorAll<HTMLElement>('ol > li')[2];
    const scroll = vi.fn();
    third.scrollIntoView = scroll;

    fixture.componentInstance.reveal(2);

    expect(scroll).toHaveBeenCalledWith({ block: 'start' });
    expect(document.activeElement).toBe(third);
  });
});
