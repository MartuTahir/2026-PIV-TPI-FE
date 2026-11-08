import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { textOf } from '../../../../../testing/dom.testing';
import { GradeAdjustments, GradeChange } from '../../data-access/code-review.models';

import { GradeAdjustActionComponent } from './grade-adjust-action.component';

const grades = (patch: Partial<GradeAdjustments> = {}): GradeAdjustments => ({
  attemptId: 'a1',
  currentRevision: 1,
  currentQuality: 0,
  requiredMinimumsMet: null,
  adjustments: [],
  ...patch,
});

describe('GradeAdjustActionComponent', () => {
  let fixture: ComponentFixture<GradeAdjustActionComponent>;
  let component: GradeAdjustActionComponent;
  let sent: GradeChange[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GradeAdjustActionComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(GradeAdjustActionComponent);
    component = fixture.componentInstance;
    sent = [];
    component.adjust.subscribe(change => sent.push(change));
    fixture.componentRef.setInput('gradeAdjustments', grades());
    fixture.detectChanges();
  });

  /** Sends a grade and lets the page answer it: busy, then done with or without a failure. */
  const sendAndAnswer = (failed: boolean): void => {
    component.confirm();
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    fixture.componentRef.setInput(
      'error',
      failed ? { action: 'adjust', kind: 'manualGrading', fields: [] } : null,
    );
    fixture.componentRef.setInput('busy', false);
    fixture.detectChanges();
  };

  it('offers "Ajustar nota" and shows the grade in force only after a teacher confirmed one', () => {
    expect(textOf(fixture)).toContain('Ajustar nota');
    expect(component.gradeLine()).toBeNull();

    fixture.componentRef.setInput(
      'gradeAdjustments',
      grades({ currentRevision: 2, currentQuality: 80 }),
    );
    fixture.detectChanges();

    expect(component.gradeLine()).toBe('Nota vigente: 80 (revisión 2)');
    expect(textOf(fixture)).toContain('Nota vigente: 80 (revisión 2)');
  });

  it('sends the grade and closes, clearing it, once the page saved it', () => {
    component.open();
    component.quality.set('80');
    sendAndAnswer(false);

    expect(sent).toEqual([{ quality: 80, reason: '' }]);
    expect(component.opened()).toBe(false);
    expect(component.quality()).toBe('');
  });

  it('keeps the modal and what was typed when the grade fails, and explains why', () => {
    component.open();
    component.quality.set('80');
    sendAndAnswer(true);

    expect(component.opened()).toBe(true);
    expect(component.quality()).toBe('80');
    expect(component.modalNotice()).toBe('practicalReview.code.review.errors.adjust.manualGrading');
    expect(component.barNotice()).toBeNull();

    component.cancel();
    expect(component.barNotice()).toBe('practicalReview.code.review.errors.adjust.manualGrading');
  });

  it('asks a second click before a grade that waives the failed minimums', () => {
    fixture.componentRef.setInput('gradeAdjustments', grades({ requiredMinimumsMet: false }));
    component.open();
    component.quality.set('70');
    component.minimumsWaived.set(true);

    component.confirm();
    expect(sent).toEqual([]);
    expect(component.waiverConfirming()).toBe(true);

    component.confirm();
    expect(sent).toEqual([{ quality: 70, reason: '', minimumsWaived: true }]);
  });

  it('does not send an invalid grade nor while another request is in flight', () => {
    component.open();
    component.quality.set('120');
    component.confirm();
    expect(sent).toEqual([]);

    component.quality.set('90');
    fixture.componentRef.setInput('busy', true);
    component.confirm();
    expect(sent).toEqual([]);
  });
});
