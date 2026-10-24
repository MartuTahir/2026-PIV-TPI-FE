// @vitest-environment jsdom
import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { SIGNAL } from '@angular/core/primitives/signals';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';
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

const LOAD_FAILED =
  'No pudimos cargar la evaluación de la cohorte. Verificá si la encuesta sigue vigente o reintentá.';
const SUBMIT_FAILED_TITLE = 'No pudimos enviar tu evaluación';
const SUBMIT_FAILED_BODY = 'Tus respuestas no se perdieron. Revisá tu conexión y volvé a intentar.';
const SERVICE_DOWN =
  'El servicio no está respondiendo bien en este momento. No es algo que hayas hecho vos; probá de nuevo en unos minutos.';

/** A course service failure with a contract code, as the auth interceptor hands it over. */
function serviceDown(): ApiError {
  return new ApiError(
    {
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      detail: 'NullPointerException in SurveyResponseService',
      instance: '/course/course-cohorts/cohort-101/survey/responses',
      requestId: 'req-1',
      code: 'COURSE_UNEXPECTED_FAILURE',
    },
    null,
  );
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
        provideSpanishI18n(),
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

  it('shows the screen text when the form fails to load', () => {
    setSignalInput(component.survey, samplePending);
    mockSurveysService.getSurveyForm.mockReturnValue(throwError(() => new Error('Not found')));

    component.loadForm();

    expect(component.loadError()).toBe(LOAD_FAILED);
    expect(component.loading()).toBe(false);
  });

  it('shows the shared status text, never the backend detail, when the form fails to load', () => {
    setSignalInput(component.survey, samplePending);
    mockSurveysService.getSurveyForm.mockReturnValue(throwError(() => serviceDown()));

    component.loadForm();

    expect(component.loadError()).toBe(SERVICE_DOWN);
  });

  describe('when the submission fails', () => {
    beforeEach(() => {
      setSignalInput(component.survey, samplePending);
      component.form.set(sampleForm);
      component.open.set(true);
      component.onAnswerSelected({ questionId: 'q-1', selectedOption: 'EXCELENTE' });
      component.onAnswerSelected({ questionId: 'q-nps', numericValue: 9 });
    });

    it('tells the student the service failed instead of blaming unanswered questions', () => {
      mockSurveysService.submitResponses.mockReturnValue(throwError(() => serviceDown()));

      component.submitSurvey();

      expect(mockToast.error).toHaveBeenCalledWith(SUBMIT_FAILED_TITLE, SERVICE_DOWN);
      expect(component.submitting()).toBe(false);
      expect(component.open()).toBe(true);
    });

    it('keeps the answers and uses the screen text when the failure has no status text', () => {
      mockSurveysService.submitResponses.mockReturnValue(
        throwError(() => new Error('Http failure response: 0 Unknown Error')),
      );

      component.submitSurvey();

      expect(mockToast.error).toHaveBeenCalledWith(SUBMIT_FAILED_TITLE, SUBMIT_FAILED_BODY);
      expect(Object.keys(component.answers()).length).toBe(2);
    });
  });
});
