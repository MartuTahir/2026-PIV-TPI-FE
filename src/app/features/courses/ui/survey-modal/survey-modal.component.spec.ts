// @vitest-environment jsdom
import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { SIGNAL } from '@angular/core/primitives/signals';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { EvaluationFormResponse, PendingSurvey } from '../../data-access/survey.models';
import { SurveysService } from '../../data-access/surveys.service';
import { SurveyModalComponent } from './survey-modal.component';

function setSignalInput<T>(inputSignal: unknown, value: T): void {
  const node = (
    inputSignal as Record<symbol, { applyValueToInputSignal: (n: unknown, v: T) => void }>
  )[SIGNAL];
  if (node && typeof node.applyValueToInputSignal === 'function') {
    node.applyValueToInputSignal(node, value);
  }
}

describe('SurveyModalComponent', () => {
  let component: SurveyModalComponent;
  let fixture: ComponentFixture<SurveyModalComponent>;
  let mockSurveysService: {
    getSurveyForm: ReturnType<typeof vi.fn>;
    submitResponses: ReturnType<typeof vi.fn>;
  };
  let mockToast: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  const samplePending: PendingSurvey = {
    surveyId: 's-1',
    cohortId: 'cohort-101',
    subjectName: 'PROGRAMACIÓN IV',
    title: 'Evaluación Docente',
    description: 'Obligatoria',
    archivedAt: '2026-10-01',
  };

  const sampleForm: EvaluationFormResponse = {
    surveyId: 's-1',
    cohortId: 'cohort-101',
    subjectName: 'PROGRAMACIÓN IV',
    title: 'Evaluación Docente',
    description: 'Obligatoria',
    professors: [],
    sections: [
      {
        sectionId: 'sec-1',
        title: 'Materia y Contenido',
        description: 'Aspectos generales',
        sectionType: 'GENERAL',
        orderIndex: 1,
        questions: [
          {
            questionId: 'q-1',
            questionText: 'Contenido adecuado',
            questionType: 'SCALE_UTN_STANDARD',
            required: true,
            orderIndex: 1,
            availableOptions: ['EXCELENTE', 'MUY_BUENO', 'BUENO', 'REGULAR', 'MALO', 'NO_CONTESTA'],
          },
          {
            questionId: 'q-nps',
            questionText: '¿Recomendarías este curso?',
            questionType: 'SCALE_NPS_1_10',
            required: true,
            orderIndex: 2,
            availableOptions: [],
          },
        ],
      },
    ],
  };

  beforeEach(() => {
    mockSurveysService = {
      getSurveyForm: vi.fn().mockReturnValue(of(sampleForm)),
      submitResponses: vi.fn().mockReturnValue(of(undefined)),
    };

    mockToast = {
      success: vi.fn(),
      error: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [SurveyModalComponent],
      providers: [
        provideFakeI18n(),
        { provide: SurveysService, useValue: mockSurveysService },
        { provide: ToastService, useValue: mockToast },
      ],
    });

    fixture = TestBed.createComponent(SurveyModalComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('computes effectiveCohortId from pending survey input', () => {
    setSignalInput(component.survey, samplePending);
    expect(component.effectiveCohortId()).toBe('cohort-101');
  });

  it('calculates missing required questions accurately and prevents submit when incomplete', () => {
    component.form.set(sampleForm);

    expect(component.requiredMissingCount()).toBe(2);
    expect(component.canSubmit()).toBe(false);

    component.onAnswerSelected({
      questionId: 'q-1',
      selectedOption: 'EXCELENTE',
    });
    expect(component.requiredMissingCount()).toBe(1);

    component.onAnswerSelected({
      questionId: 'q-nps',
      numericValue: 10,
    });
    expect(component.requiredMissingCount()).toBe(0);
    expect(component.canSubmit()).toBe(true);
  });

  it('submits survey answers and notifies on success', () => {
    setSignalInput(component.survey, samplePending);
    component.form.set(sampleForm);
    component.open.set(true);

    component.onAnswerSelected({
      questionId: 'q-1',
      selectedOption: 'EXCELENTE',
    });
    component.onAnswerSelected({
      questionId: 'q-nps',
      numericValue: 9,
    });

    let submittedEmitted = false;
    component.submitted.subscribe(() => {
      submittedEmitted = true;
    });

    component.submitSurvey();

    expect(mockSurveysService.submitResponses).toHaveBeenCalledWith('cohort-101', {
      answers: [
        { questionId: 'q-1', selectedOption: 'EXCELENTE' },
        { questionId: 'q-nps', numericValue: 9 },
      ],
    });
    expect(mockToast.success).toHaveBeenCalled();
    expect(component.open()).toBe(false);
    expect(submittedEmitted).toBe(true);
  });

  it('enforces modal to remain open and prevents dismissal when survey is mandatory', () => {
    setSignalInput(component.survey, samplePending);
    component.open.set(true);

    let closedEmitted = false;
    component.closed.subscribe(() => {
      closedEmitted = true;
    });

    component.onModalClosed();

    expect(component.isMandatory()).toBe(true);
    expect(component.open()).toBe(true);
    expect(closedEmitted).toBe(false);
  });

  it('allows dismissal when mandatory is explicitly false and no pending survey', () => {
    setSignalInput(component.mandatory, false);
    setSignalInput(component.survey, null);

    let closedEmitted = false;
    component.closed.subscribe(() => {
      closedEmitted = true;
    });

    component.onModalClosed();

    expect(component.isMandatory()).toBe(false);
    expect(closedEmitted).toBe(true);
  });
});
