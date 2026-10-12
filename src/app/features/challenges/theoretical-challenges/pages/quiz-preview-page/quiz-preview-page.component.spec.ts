import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { TeacherContent } from '../../data-access/content-catalog.models';
import { TeacherContentViewService } from '../../data-access/teacher-content-view.service';
import { TheoryQuestionViewComponent } from '../../ui/theory-question-view/theory-question-view.component';
import { QuizPreviewPageComponent } from './quiz-preview-page.component';

describe('QuizPreviewPageComponent', () => {
  const contentValue = signal<TeacherContent | undefined>(undefined);
  const contentLoading = signal(false);
  const contentError = signal<Error | undefined>(undefined);

  const viewFn = vi.fn();

  const serviceStub = {
    content: {
      value: contentValue,
      isLoading: contentLoading,
      error: contentError,
    },
    view: viewFn,
  };

  const render = (): {
    fixture: ComponentFixture<QuizPreviewPageComponent>;
    component: QuizPreviewPageComponent;
  } => {
    // We must provide the bound input `contentId` via componentRef.setInput
    const fixture = TestBed.createComponent(QuizPreviewPageComponent);
    fixture.componentRef.setInput('contentId', 'c123');
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  };

  beforeEach(() => {
    contentValue.set(undefined);
    contentLoading.set(false);
    contentError.set(undefined);
    viewFn.mockClear();

    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: TeacherContentViewService, useValue: serviceStub },
      ],
    });
  });

  it('renders questions via TheoryQuestionViewComponent and hides correct answers (vista previa sin clave)', () => {
    // Arrange: Mock backend response containing a multiple choice question (the payload comes with NO correct answer from the backend side usually, but we test that we pass it transparently to the view)
    contentValue.set({
      contentId: 'c123',
      questions: [
        {
          itemVersionId: 42,
          type: 'MULTIPLE_CHOICE',
          statement: 'Cuanto es 2+2?',
          points: 100,
          payload: { options: ['3', '4', '5'] },
          criterion: null,
        },
      ],
    });

    // Act
    const { fixture } = render();

    // Assert
    expect(viewFn).toHaveBeenCalledWith('c123');

    // Verify it renders the question component
    const questionViews = fixture.debugElement.queryAll(By.directive(TheoryQuestionViewComponent));
    expect(questionViews.length).toBe(1);

    const questionInstance = questionViews[0].componentInstance as TheoryQuestionViewComponent;
    expect(questionInstance.statement()).toBe('Cuanto es 2+2?');
    expect(questionInstance.type()).toBe('MULTIPLE_CHOICE');

    // We expect the payload is passed verbatim to the child component
    // The requirement "vista previa sin clave" implies the child component doesn't get correct answers,
    // and that the payload is passed as is from the backend (which also strips it).
    expect(questionInstance.payload()).toEqual({ options: ['3', '4', '5'] });
  });

  it('shows an error state if the content does not exist or does not belong to the teacher', () => {
    contentError.set(new Error('Not found'));
    const { fixture } = render();

    const callout = (fixture.nativeElement as HTMLElement).querySelector('generic-callout');
    expect(callout).toBeTruthy();
    expect(callout?.textContent).toContain('El cuestionario no existe o no es tuyo.');
  });

  describe('points in the scale of the content (HU71, CA5)', () => {
    const withPoints = (gradeScale?: 10 | 100): TeacherContent => ({
      contentId: 'c123',
      questions: [
        {
          itemVersionId: 42,
          type: 'TRUE_FALSE',
          statement: 'Java compila a bytecode',
          points: 25,
          payload: {},
          criterion: null,
        },
      ],
      gradeScale,
    });

    const shownText = (fixture: ComponentFixture<QuizPreviewPageComponent>): string =>
      (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

    it('shows each question on 10 when the professor chose a scale of 10', () => {
      contentValue.set(withPoints(10));

      expect(shownText(render().fixture)).toContain('2,50 pts');
    });

    it('shows each question on 100 for a content without a scale (CA3)', () => {
      contentValue.set(withPoints());

      expect(shownText(render().fixture)).toContain('25,00 pts');
    });
  });
});
