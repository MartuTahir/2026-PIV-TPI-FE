import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { fakeResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  CalibrationRun,
  GoldenSetDetail,
  RubricVersion,
  RunMetrics,
} from '../../data-access/calibration.models';
import {
  CalibrationCorrectionsService,
  ScoreCorrectionRun,
} from '../../data-access/calibration-corrections-api';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
} from '../../data-access/course-calibration-api';
import { CourseChallengesCalibrationService } from '../../data-access/course-challenges-api';
import { RunCaseCardComponent } from '../../ui/run-case-card/run-case-card.component';
import { CalibrationRunPageComponent } from './calibration-run-page.component';

const RUN: CalibrationRun = {
  id: 'run-1',
  course_id: 'c1',
  state: 'FAILED',
  rubric_version_id: 'r1',
  golden_set_version_id: 'g1',
};

const RUBRIC = {
  id: 'r1',
  dimensions: [{ key: 'claridad', label: 'Claridad', criterion: null }],
} as unknown as RubricVersion;

const GOLDEN = {
  id: 'g1',
  cases: [
    {
      id: 'k1',
      order: 0,
      transcript: [{ role: 'STUDENT', content: 'Hola', position: 0 }],
      reference_scores: { claridad: 80 },
    },
    {
      id: 'k2',
      order: 1,
      transcript: [],
      reference_scores: { claridad: 70 },
    },
  ],
} as unknown as GoldenSetDetail;

/** k2 is unstable; k1 has no model output (it failed). */
const METRICS: RunMetrics = {
  run_id: 'run-1',
  metrics: [
    {
      run_id: 'run-1',
      case_id: 'k2',
      dimension: 'claridad',
      human_score: 70,
      model_score: 40,
      absolute_error: 30,
      threshold: 10,
      unstable: true,
    },
  ],
};

const DERIVED: ScoreCorrectionRun = {
  run_id: 'run-2',
  parent_run_id: 'run-1',
  state: 'PASSED',
  golden_set_version_id: 'g2',
  cases_to_reevaluate: 0,
  sin_referencia_humana_independiente: false,
};

const confirmation = (): HttpErrorResponse =>
  new HttpErrorResponse({
    status: 409,
    error: {
      error: 'confirmation_required',
      differences: [
        { caseOrder: 1, dimension: 'claridad', original: 70, proposed: 20, difference: 50 },
      ],
    },
  });

describe('CalibrationRunPageComponent corrections', () => {
  let fixture: ComponentFixture<CalibrationRunPageComponent>;
  let page: CalibrationRunPageComponent;
  let element: HTMLElement;
  let navigate: Mock;
  const api = {
    correctReferenceScores: vi.fn(),
    acceptCaseModelScores: vi.fn(),
    acceptAllModelScores: vi.fn(),
    retryCase: vi.fn(),
    reVerdict: vi.fn(),
  };

  function render(
    options: { canWrite?: boolean; run?: CalibrationRun; query?: Record<string, string> } = {},
  ): void {
    TestBed.configureTestingModule({
      imports: [CalibrationRunPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: ChallengeCalibrationService,
          useValue: {
            runResource: () => fakeResource<CalibrationRun | undefined>(options.run ?? RUN),
          },
        },
        {
          provide: CourseGoldenSetsService,
          useValue: { detailResource: () => fakeResource(GOLDEN) },
        },
        { provide: CourseRubricsService, useValue: { rubricResource: () => fakeResource(RUBRIC) } },
        {
          provide: CourseCalibrationRunsService,
          useValue: {
            metricsResource: () => fakeResource(METRICS),
            activeResource: () => fakeResource(undefined),
          },
        },
        {
          provide: CourseChallengesCalibrationService,
          useValue: {
            challengesResource: () => fakeResource(undefined),
            titlesResource: () => fakeResource(new Map<string, string>()),
          },
        },
        { provide: CalibrationCorrectionsService, useValue: api },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(options.canWrite ?? true) },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(CalibrationRunPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('runId', 'run-1');
    fixture.componentRef.setInput('draft', 'd1');
    for (const [name, value] of Object.entries(options.query ?? {})) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    Object.values(api).forEach(spy => spy.mockReset());
  });

  it('lists the cases with the unstable one first and highlighted', () => {
    render();
    const cards = element.querySelectorAll('app-run-case-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('calibrationFlow.run.cases.unstableHint');
    expect(cards[1].textContent).not.toContain('calibrationFlow.run.cases.unstableHint');
    expect(page.unstableCount()).toBe(1);
    expect(element.textContent).toContain('calibrationFlow.run.cases.unstableSummary');
  });

  it('corrects a score and follows the derived run, instant and with the origin shown', () => {
    api.correctReferenceScores.mockReturnValue(of(DERIVED));
    render();
    page.correctCase('k2', { claridad: 60 });
    expect(api.correctReferenceScores).toHaveBeenCalledWith(
      'c1',
      'run-1',
      'k2',
      { claridad: 60 },
      false,
      expect.any(String),
    );
    expect(navigate).toHaveBeenCalledWith(
      ['/courses', 'c1', 'ai-consumption', 'calibration', 'runs', 'run-2'],
      { queryParams: { parent: 'run-1', reevaluating: '0', draft: 'd1' } },
    );
  });

  it('asks for confirmation on a 409 and only resends with confirm after the yes', () => {
    api.correctReferenceScores
      .mockReturnValueOnce(throwError(confirmation))
      .mockReturnValueOnce(of(DERIVED));
    render();
    page.correctCase('k2', { claridad: 20 });
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
    expect(element.textContent).toContain('calibrationFlow.run.cases.confirmTitle');
    expect(page.pending()?.differences).toEqual([
      { caseOrder: 1, dimension: 'claridad', original: 70, proposed: 20, difference: 50 },
    ]);

    page.cancelPending();
    expect(api.correctReferenceScores).toHaveBeenCalledTimes(1);

    api.correctReferenceScores.mockReset();
    api.correctReferenceScores
      .mockReturnValueOnce(throwError(confirmation))
      .mockReturnValueOnce(of(DERIVED));
    page.correctCase('k2', { claridad: 20 });
    page.confirmPending();
    expect(api.correctReferenceScores).toHaveBeenLastCalledWith(
      'c1',
      'run-1',
      'k2',
      { claridad: 20 },
      true,
      expect.any(String),
    );
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('starts the next correction from the derived run once the page follows it', () => {
    api.acceptAllModelScores.mockReturnValue(of(DERIVED));
    render();
    page.acceptAll();
    fixture.componentRef.setInput('runId', 'run-2');
    fixture.detectChanges();
    page.acceptAll();
    expect(api.acceptAllModelScores).toHaveBeenLastCalledWith(
      'c1',
      'run-2',
      false,
      expect.any(String),
    );
  });

  it('numbers the case in the confirmation as the card does (from 1, not from 0)', () => {
    api.correctReferenceScores.mockReturnValueOnce(throwError(confirmation));
    render();
    page.correctCase('k2', { claridad: 20 });
    fixture.detectChanges();
    // The server says position 1 (the second case); the teacher sees "Caso 2".
    expect(page.pendingDifferences()[0].number).toBe(2);
  });

  it('accepts the model scores of one case and of all of them', () => {
    api.acceptCaseModelScores.mockReturnValue(
      of({ ...DERIVED, sin_referencia_humana_independiente: true }),
    );
    api.acceptAllModelScores.mockReturnValue(of(DERIVED));
    render();
    page.acceptCase('k2');
    expect(api.acceptCaseModelScores).toHaveBeenCalledWith(
      'c1',
      'run-1',
      'k2',
      false,
      expect.any(String),
    );
    expect((navigate.mock.calls[0] as unknown[])[1]).toEqual({
      queryParams: { parent: 'run-1', reevaluating: '0', noHumanRef: '1', draft: 'd1' },
    });
    page.acceptAll();
    expect(api.acceptAllModelScores).toHaveBeenCalledWith('c1', 'run-1', false, expect.any(String));
  });

  it('retries a case and the derived run is shown as evaluating', () => {
    api.retryCase.mockReturnValue(of({ ...DERIVED, state: 'QUEUED', cases_to_reevaluate: 1 }));
    render();
    page.retryCase('k1');
    expect(api.retryCase).toHaveBeenCalledWith('c1', 'run-1', 'k1', expect.any(String));
    expect((navigate.mock.calls[0] as unknown[])[1]).toEqual({
      queryParams: { parent: 'run-1', reevaluating: '1', draft: 'd1' },
    });
  });

  it('judges the run again with the saved outputs', () => {
    api.reVerdict.mockReturnValue(of(DERIVED));
    render();
    page.reVerdict();
    expect(api.reVerdict).toHaveBeenCalledWith('c1', 'run-1', expect.any(String));
  });

  it('says a 422 in words and sends nothing twice', () => {
    api.correctReferenceScores.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422 })),
    );
    render();
    page.correctCase('k2', { claridad: 60 });
    fixture.detectChanges();
    expect(element.textContent).toContain('calibrationFlow.run.cases.problem.invalid');
    expect(api.correctReferenceScores).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  /** The card of a case, to edit it as the teacher does. */
  function cardOf(caseNumber: number): RunCaseCardComponent {
    const cards = fixture.debugElement.queryAll(By.directive(RunCaseCardComponent));
    return cards
      .map(card => card.componentInstance as RunCaseCardComponent)
      .find(card => card.number() === caseNumber)!;
  }

  it('shows the 422 on the card of the edited case and keeps the typed score', () => {
    api.correctReferenceScores.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'LEVELS_MISSING', errors: [{ code: 'LEVELS_MISSING' }] },
          }),
      ),
    );
    render();
    const card = cardOf(2);
    card.startEditing();
    card.type('claridad', '25');
    card.save();
    fixture.detectChanges();

    const shown = fixture.debugElement
      .queryAll(By.directive(RunCaseCardComponent))
      .map(item => (item.nativeElement as HTMLElement).textContent ?? '');
    expect(
      shown.filter(text => text.includes('calibrationFlow.run.cases.problem.levelsMissing')),
    ).toHaveLength(1);
    expect(card.editing()).toBe(true);
    expect(card.textOf('claridad')).toBe('25');
    expect(card.canSave()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('marks the dimension the server rejects and keeps the editor open', () => {
    api.correctReferenceScores.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              error: 'validation',
              field: 'claridad',
              code: 'LLM_GOLDEN_SET_REFERENCE_SCORES_INVALID',
            },
          }),
      ),
    );
    render();
    const card = cardOf(2);
    card.startEditing();
    card.type('claridad', '25');
    card.save();
    fixture.detectChanges();

    expect(page.problemField()).toBe('claridad');
    expect(card.editing()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'calibrationFlow.run.cases.invalidScore',
    );
  });

  it('keeps the editor open while the correction is being sent', () => {
    api.correctReferenceScores.mockReturnValue(new Subject<ScoreCorrectionRun>());
    render();
    const card = cardOf(2);
    card.startEditing();
    card.type('claridad', '25');
    card.save();
    expect(card.editing()).toBe(true);
    expect(card.textOf('claridad')).toBe('25');
  });

  it('says a server failure without freezing the page, and a retry reuses the same key', () => {
    api.retryCase.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    render();
    page.retryCase('k1');
    fixture.detectChanges();
    expect(element.textContent).toContain('calibrationFlow.run.cases.problem.failed');
    expect(page.busy()).toBe(false);

    page.retryCase('k1');
    const keys = (api.retryCase.mock.calls as string[][]).map(call => call[3]);
    expect(keys[0]).toBe(keys[1]);
  });

  it('says the 409 codes the server answers with', () => {
    api.retryCase.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({ status: 409, error: { code: 'CALIBRATION_CASE_NOT_RETRIABLE' } }),
      ),
    );
    render();
    page.retryCase('k2');
    fixture.detectChanges();
    expect(element.textContent).toContain('calibrationFlow.run.cases.problem.notRetriable');
  });

  it('does not send a second request while one is running (no duplicated runs)', () => {
    const pending = new Subject<ScoreCorrectionRun>();
    api.acceptAllModelScores.mockReturnValue(pending);
    render();
    page.acceptAll();
    page.acceptAll();
    page.retryCase('k1');
    expect(api.acceptAllModelScores).toHaveBeenCalledTimes(1);
    expect(api.retryCase).not.toHaveBeenCalled();
    expect(page.busy()).toBe(true);
  });

  it('shows where a derived run comes from, instant or evaluating, and the missing human reference', () => {
    render({ query: { parent: 'run-0', reevaluating: '0', noHumanRef: '1' } });
    expect(element.textContent).toContain('calibrationFlow.run.derived.instant');
    expect(element.textContent).toContain('calibrationFlow.run.derived.noHumanReference');
    expect(element.querySelector('a[href*="/runs/run-0"]')).not.toBeNull();

    TestBed.resetTestingModule();
    render({ query: { parent: 'run-0', reevaluating: '2' } });
    expect(element.textContent).toContain('calibrationFlow.run.derived.evaluating');
    expect(element.textContent).not.toContain('calibrationFlow.run.derived.noHumanReference');
  });

  it('shows the cases but sends nothing for a read-only teacher or an unfinished run', () => {
    render({ canWrite: false });
    page.acceptAll();
    expect(api.acceptAllModelScores).not.toHaveBeenCalled();
    expect(element.querySelector('.actions generic-button')).toBeNull();

    TestBed.resetTestingModule();
    render({ run: { ...RUN, state: 'RUNNING' } });
    expect(element.querySelectorAll('app-run-case-card')).toHaveLength(0);
  });
});
