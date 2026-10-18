// @vitest-environment jsdom
import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { EvaluationFormResponse } from '../../data-access/survey.models';
import { SurveysService } from '../../data-access/surveys.service';
import { SurveyRespondPageComponent } from './survey-respond-page.component';

describe('SurveyRespondPageComponent', () => {
  let component: SurveyRespondPageComponent;
  let fixture: ComponentFixture<SurveyRespondPageComponent>;
  let router: Router;
  let mockSurveysService: {
    getSurveyForm: ReturnType<typeof vi.fn>;
    submitResponses: ReturnType<typeof vi.fn>;
  };
  let mockToast: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  const sampleForm: EvaluationFormResponse = {
    surveyId: 's-1',
    cohortId: 'cohort-101',
    subjectName: 'PROGRAMACIÓN III',
    title: 'Evaluación Docente',
    description: 'Obligatoria',
    professors: [
      {
        professorId: 'p-1',
        role: 'TITULAR',
        institutionalEmail: 'titular@utn.edu.ar',
      },
    ],
    sections: [
      {
        sectionId: 'sec-1',
        title: '1. SOBRE LA ASIGNATURA',
        description: 'Materia',
        sectionType: 'GENERAL',
        orderIndex: 1,
        questions: [
          {
            questionId: 'q-1',
            questionText: 'Desarrollo general',
            questionType: 'SCALE_UTN_STANDARD',
            required: true,
            orderIndex: 1,
            availableOptions: ['EXCELENTE', 'MUY_BUENO', 'BUENO', 'REGULAR', 'MALO', 'NO_CONTESTA'],
          },
        ],
      },
      {
        sectionId: 'sec-2',
        title: '2. SOBRE EL DOCENTE',
        description: 'Docente',
        sectionType: 'PER_PROFESSOR',
        orderIndex: 2,
        questions: [
          {
            questionId: 'q-2',
            questionText: 'Claridad',
            questionType: 'SCALE_UTN_STANDARD',
            required: true,
            orderIndex: 1,
            availableOptions: ['EXCELENTE', 'MUY_BUENO', 'BUENO', 'REGULAR', 'MALO', 'NO_CONTESTA'],
          },
        ],
      },
    ],
  };

  beforeEach(async (): Promise<void> => {
    mockSurveysService = {
      getSurveyForm: vi.fn().mockReturnValue(of(sampleForm)),
      submitResponses: vi.fn().mockReturnValue(of(undefined)),
    };
    mockToast = {
      success: vi.fn(),
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [SurveyRespondPageComponent],
      providers: [
        { provide: SurveysService, useValue: mockSurveysService },
        { provide: ToastService, useValue: mockToast },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ cohortId: 'cohort-101' }),
            },
          },
        },
        provideFakeI18n(),
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(SurveyRespondPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads the survey form on init', () => {
    expect(mockSurveysService.getSurveyForm).toHaveBeenCalledWith('cohort-101');
    expect(component.form()).toEqual(sampleForm);
    expect(component.loading()).toBe(false);
    expect(component.steps().length).toBe(2);
  });

  it('calculates missing required questions accurately across general and per-professor questions', () => {
    // Both q-1 (general) and q-2 (for prof p-1) are required and unanswered
    expect(component.requiredMissingCount()).toBe(2);
    expect(component.canSubmit()).toBe(false);

    // Answer q-1
    component.onAnswerSelected({
      questionId: 'q-1',
      selectedOption: 'EXCELENTE',
    });
    expect(component.requiredMissingCount()).toBe(1);
    expect(component.canSubmit()).toBe(false);

    // Answer q-2 for p-1
    component.onAnswerSelected({
      questionId: 'q-2',
      targetProfessorId: 'p-1',
      selectedOption: 'MUY_BUENO',
    });
    expect(component.requiredMissingCount()).toBe(0);
    expect(component.canSubmit()).toBe(true);
  });

  it('navigates through steps with nextStep and prevStep', () => {
    expect(component.currentStepIndex()).toBe(0);

    component.nextStep();
    expect(component.currentStepIndex()).toBe(1);

    component.prevStep();
    expect(component.currentStepIndex()).toBe(0);
  });

  it('submits answers and navigates to dashboard on completion', () => {
    // Fill all required answers
    component.onAnswerSelected({
      questionId: 'q-1',
      selectedOption: 'EXCELENTE',
    });
    component.onAnswerSelected({
      questionId: 'q-2',
      targetProfessorId: 'p-1',
      selectedOption: 'MUY_BUENO',
    });

    component.submitSurvey();

    expect(mockSurveysService.submitResponses).toHaveBeenCalledWith('cohort-101', {
      answers: [
        { questionId: 'q-1', selectedOption: 'EXCELENTE' },
        { questionId: 'q-2', targetProfessorId: 'p-1', selectedOption: 'MUY_BUENO' },
      ],
    });
    expect(mockToast.success).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('displays error callout when form fails to load', () => {
    mockSurveysService.getSurveyForm.mockReturnValue(throwError(() => new Error('Not found')));
    component.loadForm();
    fixture.detectChanges();

    expect(component.loadError()).not.toBeNull();
    expect(component.loading()).toBe(false);
  });
});
