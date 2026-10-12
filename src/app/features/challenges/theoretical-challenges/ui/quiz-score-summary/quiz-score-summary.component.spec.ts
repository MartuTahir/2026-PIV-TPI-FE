import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizScoreSummaryComponent } from './quiz-score-summary.component';

describe('QuizScoreSummaryComponent', () => {
  let fixture: ComponentFixture<QuizScoreSummaryComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(QuizScoreSummaryComponent);
    fixture.componentRef.setInput('totalLabel', '7');
    fixture.componentRef.setInput('fullScoreLabel', '10');
    fixture.componentRef.setInput('total', 700);
    fixture.componentRef.setInput('fullScore', 1000);
    fixture.componentRef.setInput('tone', 'secondary');
    host = fixture.nativeElement as HTMLElement;
  });

  function buttons(): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll('button'));
  }

  it('shows the total against the full score', () => {
    fixture.detectChanges();

    expect(host.querySelector('.score-indicator')?.textContent?.trim()).toBe('7/10');
  });

  it('splits the points only when there are questions to split them between', () => {
    let distributed = 0;
    fixture.componentInstance.distribute.subscribe(() => distributed++);
    fixture.detectChanges();
    expect(buttons()[0].disabled).toBe(true);

    fixture.componentRef.setInput('canDistribute', true);
    fixture.detectChanges();
    buttons()[0].click();

    expect(distributed).toBe(1);
  });

  it('leaves saving to the last step of the composition', () => {
    fixture.componentRef.setInput('canDistribute', true);
    fixture.detectChanges();

    expect(buttons().map(button => button.textContent?.trim())).toEqual([
      'Repartir equitativamente',
    ]);
  });
});
