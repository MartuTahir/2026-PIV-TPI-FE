// @vitest-environment jsdom
import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { SIGNAL } from '@angular/core/primitives/signals';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { FormQuestion } from '../../data-access/survey.models';
import { SurveyNpsComponent } from './survey-nps.component';

function setSignalInput<T>(inputSignal: unknown, value: T): void {
  const node = (
    inputSignal as Record<symbol, { applyValueToInputSignal: (n: unknown, v: T) => void }>
  )[SIGNAL];
  if (node && typeof node.applyValueToInputSignal === 'function') {
    node.applyValueToInputSignal(node, value);
  }
}

describe('SurveyNpsComponent', () => {
  let component: SurveyNpsComponent;
  let fixture: ComponentFixture<SurveyNpsComponent>;

  const mockQuestion: FormQuestion = {
    questionId: 'q-nps-1',
    questionText: '¿Qué tan probable es que recomiendes este curso a un colega?',
    questionType: 'SCALE_NPS_1_10',
    required: true,
    orderIndex: 1,
    availableOptions: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
  };

  beforeEach(async (): Promise<void> => {
    await TestBed.configureTestingModule({
      imports: [SurveyNpsComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(SurveyNpsComponent);
    component = fixture.componentInstance;
    setSignalInput(component.question, mockQuestion);
    setSignalInput(component.selectedValue, null);
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders 10 rating scale buttons with numbers 1 through 10', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const buttons = compiled.querySelectorAll('.nps-score-btn');
    expect(buttons.length).toBe(10);
    expect(buttons[0].textContent?.trim()).toBe('1');
    expect(buttons[9].textContent?.trim()).toBe('10');
    expect(component.isAnswered()).toBe(false);
  });

  it('renders required indicator when question is marked required', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const requiredStar = compiled.querySelector('.required-star');
    expect(requiredStar).not.toBeNull();
  });

  it('emits answerSelected when a score button is clicked', () => {
    const emitSpy = vi.spyOn(component.answerSelected, 'emit');

    component.onScoreChanged('9');

    expect(emitSpy).toHaveBeenCalledWith({
      questionId: 'q-nps-1',
      numericValue: 9,
    });
  });

  it('computes correct badge tones and button variants for detractor, passive, and promoter', () => {
    setSignalInput(component.selectedValue, 3);
    expect(component.scoreBadgeTone()).toBe('danger');
    expect(component.scoreButtonVariant('3')).toBe('danger');

    setSignalInput(component.selectedValue, 7);
    expect(component.scoreBadgeTone()).toBe('primary');
    expect(component.scoreButtonVariant('7')).toBe('primary');

    setSignalInput(component.selectedValue, 10);
    expect(component.scoreBadgeTone()).toBe('success');
    expect(component.scoreButtonVariant('10')).toBe('success');
  });

  it('marks selected score with aria-checked and is-selected class', () => {
    setSignalInput(component.selectedValue, 8);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const selectedBtn = compiled.querySelector('.nps-score-btn.is-selected');
    expect(selectedBtn).not.toBeNull();
    expect(selectedBtn?.textContent?.trim()).toBe('8');
    expect(selectedBtn?.getAttribute('aria-checked')).toBe('true');
    expect(component.isAnswered()).toBe(true);
  });
});
