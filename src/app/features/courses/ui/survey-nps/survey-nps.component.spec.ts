import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AnswerSubmission, FormQuestion } from '../../data-access/survey.models';
import { SurveyNpsComponent } from './survey-nps.component';

const QUESTION: FormQuestion = {
  questionId: 'q-nps',
  questionText: '¿Recomendarías esta materia?',
  questionType: 'SCALE_NPS_1_10',
  required: true,
  orderIndex: 1,
  availableOptions: [],
};

describe('SurveyNpsComponent', () => {
  let fixture: ComponentFixture<SurveyNpsComponent>;
  let component: SurveyNpsComponent;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SurveyNpsComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(SurveyNpsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('question', QUESTION);
  });

  function select(value: number | null): void {
    fixture.componentRef.setInput('selectedValue', value);
    fixture.detectChanges();
  }

  it('offers the ten scores from 1 to 10', () => {
    expect(component.scoreOptions.map(option => option.value)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
    ]);
  });

  it('shows the question, marks it required and explains both ends of the scale', () => {
    select(null);

    expect(host().querySelector('.prompt-text')?.textContent).toContain(QUESTION.questionText);
    expect(host().querySelector('.required-star')).not.toBeNull();
    expect(host().querySelector('.legend-detractor')?.textContent).toContain('Nada probable');
    expect(host().querySelector('.legend-promoter')?.textContent).toContain('Muy probable');
  });

  it('does not mark an optional question as required', () => {
    fixture.componentRef.setInput('question', { ...QUESTION, required: false });
    select(null);

    expect(host().querySelector('.required-star')).toBeNull();
  });

  it('shows no score while the question is unanswered', () => {
    select(null);

    expect(component.isAnswered()).toBe(false);
    expect(component.selectedScoreString()).toBe('');
    expect(host().querySelector('generic-badge')).toBeNull();
    expect(host().querySelector('.nps-box')?.classList).not.toContain('is-answered');
  });

  it('shows the chosen score out of ten once answered', () => {
    select(9);

    expect(component.isAnswered()).toBe(true);
    expect(component.selectedScoreString()).toBe('9');
    expect(host().querySelector('generic-badge')?.textContent).toContain('9 / 10');
    expect(host().querySelector('.nps-box')?.classList).toContain('is-answered');
  });

  it('paints detractors, passives and promoters with their tone', () => {
    select(null);
    expect(component.scoreBadgeTone()).toBe('primary');

    select(1);
    expect(component.scoreBadgeTone()).toBe('danger');
    select(6);
    expect(component.scoreBadgeTone()).toBe('danger');

    select(7);
    expect(component.scoreBadgeTone()).toBe('primary');
    select(8);
    expect(component.scoreBadgeTone()).toBe('primary');

    select(9);
    expect(component.scoreBadgeTone()).toBe('success');
    select(10);
    expect(component.scoreBadgeTone()).toBe('success');
  });

  it('answers the question with the score as a number', () => {
    const answers: AnswerSubmission[] = [];
    component.answerSelected.subscribe(answer => answers.push(answer));

    component.onScoreChanged('7');

    expect(answers).toEqual([{ questionId: 'q-nps', numericValue: 7 }]);
  });

  it('ignores a value that is not a score', () => {
    const answers: AnswerSubmission[] = [];
    component.answerSelected.subscribe(answer => answers.push(answer));

    component.onScoreChanged('');
    component.onScoreChanged('abc');

    expect(answers).toEqual([]);
  });
});
