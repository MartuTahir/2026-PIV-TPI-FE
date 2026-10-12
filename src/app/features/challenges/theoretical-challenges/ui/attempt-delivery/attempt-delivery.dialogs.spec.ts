import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { AttemptResult } from '../../data-access/student-attempt.models';
import { AttemptResultDialogComponent, resultKindOf } from './attempt-result-dialog.component';
import { SubmitConfirmDialogComponent } from './submit-confirm-dialog.component';
import { SubmitSentDialogComponent } from './submit-sent-dialog.component';

beforeEach(() => TestBed.configureTestingModule({ providers: [provideFakeI18n()] }));

describe('SubmitConfirmDialogComponent (HU74)', () => {
  const render = (unanswered: number, note: string | null = null): HTMLElement => {
    const fixture = TestBed.createComponent(SubmitConfirmDialogComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('unanswered', unanswered);
    fixture.componentRef.setInput('note', note);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('warns that it cannot be undone', () => {
    const text = render(0).textContent ?? '';

    expect(text).toContain('theoretical.attempt.confirm.title');
    expect(text).toContain('theoretical.attempt.confirm.note');
  });

  it('tells how many questions were left unanswered, in plural and singular', () => {
    expect(render(3).textContent).toContain('theoretical.attempt.confirm.unansweredMany');
    const one = render(1).textContent ?? '';
    expect(one).toContain('theoretical.attempt.confirm.unansweredOne');
    expect(one).not.toContain('unansweredMany');
  });

  it('says nothing about unanswered questions when there are none', () => {
    expect(render(0).textContent).not.toContain('unanswered');
  });

  it('shows the note of a late delivery instead of the usual one', () => {
    const text = render(0, 'Venció el plazo').textContent ?? '';

    expect(text).toContain('Venció el plazo');
    expect(text).not.toContain('theoretical.attempt.confirm.note');
  });

  it('emits confirm and cancel, and starts on the safe choice', () => {
    const fixture = TestBed.createComponent(SubmitConfirmDialogComponent);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    const events: string[] = [];
    fixture.componentInstance.confirmed.subscribe(() => events.push('confirmed'));
    fixture.componentInstance.cancelled.subscribe(() => events.push('cancelled'));
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '[footer] generic-button',
    );

    expect(buttons[0].hasAttribute('cdkFocusInitial')).toBe(true);
    buttons[0].click();
    buttons[1].click();

    expect(events).toEqual(['cancelled', 'confirmed']);
  });
});

describe('SubmitSentDialogComponent (HU74)', () => {
  const render = (phase: 'sending' | 'sent'): HTMLElement => {
    const fixture = TestBed.createComponent(SubmitSentDialogComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('phase', phase);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows the plane while it is on its way, with no tick', () => {
    const host = render('sending');

    expect(host.querySelector('.plane')).not.toBeNull();
    expect(host.querySelector('app-sent-check')).toBeNull();
  });

  it('ends in the green tick and the text of a successful delivery', () => {
    const host = render('sent');

    expect(host.querySelector('app-sent-check')).not.toBeNull();
    expect(host.querySelector('.plane')).toBeNull();
    expect(host.textContent).toContain('theoretical.attempt.sent.text');
    expect(host.textContent).toContain('theoretical.attempt.sent.seeResult');
  });

  it('cannot be dismissed: the page moves on by itself', () => {
    const host = render('sending');

    expect(host.querySelector('.tpi-icon-btn')).toBeNull();
  });
});

describe('AttemptResultDialogComponent (HU74)', () => {
  const base: AttemptResult = {
    attemptId: 'a',
    status: 'GRADED',
    submitted: true,
    correction: 'IMMEDIATE',
    grade: 75,
    submittedAt: null,
    items: [
      { itemVersionId: 1, pointsObtained: 50, pointsPossible: 50 },
      { itemVersionId: 2, pointsObtained: 25, pointsPossible: 50 },
    ],
  };

  const render = (result: AttemptResult): HTMLElement => {
    const fixture = TestBed.createComponent(AttemptResultDialogComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('result', result);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('tells the story of each status', () => {
    expect(resultKindOf('GRADED')).toBe('graded');
    expect(resultKindOf('UNDER_REVIEW')).toBe('pending');
    expect(resultKindOf('NO_ANSWERS')).toBe('noAnswers');
    expect(resultKindOf('CORRECTION_EXPIRED')).toBe('expired');
  });

  it('shows the grade in the scale of the content, and how many were right', () => {
    const host = render({ ...base, gradeScale: 10 });

    expect(host.querySelector('.grade strong')?.textContent?.trim()).toBe('7,50');
    expect(host.textContent).toContain('theoretical.attempt.result.correctCount');
  });

  it('shows no grade, and says so, while a professor has questions to correct', () => {
    const host = render({
      ...base,
      status: 'UNDER_REVIEW',
      correction: 'DEFERRED',
      grade: null,
      items: [{ itemVersionId: 1, pointsObtained: null, pointsPossible: 50 }],
    });

    expect(host.querySelector('.grade')).toBeNull();
    expect(host.textContent).toContain('theoretical.attempt.result.pendingText');
    expect(host.textContent).not.toContain('theoretical.attempt.result.gradeLabel');
  });

  it('offers "Ver mis respuestas" when there is a detail, and not when there is none', () => {
    const withItems = render(base);
    expect(withItems.textContent).toContain('theoretical.attempt.result.viewAnswers');

    const without = render({ ...base, status: 'NO_ANSWERS', grade: null, items: [] });
    expect(without.textContent).not.toContain('theoretical.attempt.result.viewAnswers');
  });

  it('emits the inline detail, review and close actions (PR475)', () => {
    const fixture = TestBed.createComponent(AttemptResultDialogComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('result', base);
    fixture.detectChanges();
    const events: string[] = [];
    fixture.componentInstance.viewAnswers.subscribe(() => events.push('viewAnswers'));
    fixture.componentInstance.viewDetail.subscribe(() => events.push('viewDetail'));
    fixture.componentInstance.closed.subscribe(() => events.push('closed'));
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '[footer] generic-button',
    );

    const action = (key: string): HTMLElement => {
      const button = Array.from(buttons).find(candidate => candidate.textContent?.includes(key));
      expect(button).toBeDefined();
      return button!;
    };
    action('theoretical.attempt.result.showDetail').click();
    action('theoretical.attempt.result.viewAnswers').click();
    action('theoretical.attempt.result.close').click();

    expect(events).toEqual(['viewDetail', 'viewAnswers', 'closed']);
  });
});
