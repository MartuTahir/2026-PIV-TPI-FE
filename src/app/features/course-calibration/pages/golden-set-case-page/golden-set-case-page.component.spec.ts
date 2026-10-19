import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { GoldenSetCase, GoldenSetDetail } from '../../data-access/calibration.models';
import { CourseGoldenSetsService } from '../../data-access/course-calibration-api';
import { GoldenSetCasePageComponent } from './golden-set-case-page.component';
import { llmProblem } from '../../data-access/calibration-error.testing';

const SCORES = { AUTONOMY: 80, CLARITY: 70, PROGRESSION: 60, COMPLIANCE: 90, EFFICIENCY: 75 };

const STORED: GoldenSetCase = {
  id: 'case-1',
  order: 0,
  transcript: [
    { role: 'TUTOR', content: '¿Qué probaste?', position: 1 },
    { role: 'STUDENT', content: 'No entiendo la recursión', position: 0 },
  ],
  reference_scores: SCORES,
  challengeContext: { externalChallengeId: 'REC-1', statement: 'Factorial recursivo' },
  metadata: { source: 'REAL', lang: 'es' },
  author: 'teacher-1',
  review_state: 'DRAFT',
  score_justifications: { AUTONOMY: 'Pidió pistas, no la solución' },
};

function version(
  state: GoldenSetDetail['state'],
  cases: GoldenSetCase[] = [STORED],
): GoldenSetDetail {
  return { id: 'gs1', family_id: 'f1', name: 'Casos', version: 1, state, cases };
}

describe('GoldenSetCasePageComponent', () => {
  let fixture: ComponentFixture<GoldenSetCasePageComponent>;
  let page: GoldenSetCasePageComponent;
  let resource: FakeResource<GoldenSetDetail | undefined>;
  let goldenSets: { addCase: ReturnType<typeof vi.fn>; updateCase: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.fn>;

  function render(caseId: string, detail: GoldenSetDetail = version('DRAFT')): HTMLElement {
    resource = fakeResource<GoldenSetDetail | undefined>(detail);
    goldenSets = {
      addCase: vi.fn(() => of({ id: 'case-new', order: 1 })),
      updateCase: vi.fn(() => of({ id: 'case-1', order: 0 })),
    };
    TestBed.configureTestingModule({
      imports: [GoldenSetCasePageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: CourseGoldenSetsService,
          useValue: {
            ...goldenSets,
            detailResource: (): FakeResource<GoldenSetDetail | undefined> => resource,
          },
        },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(true) },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    navigate = vi.fn(() => Promise.resolve(true));
    TestBed.inject(Router).navigateByUrl = navigate as unknown as Router['navigateByUrl'];
    fixture = TestBed.createComponent(GoldenSetCasePageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('versionId', 'gs1');
    fixture.componentRef.setInput('caseId', caseId);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.nativeElement as HTMLElement;
  }

  it('editing round-trips every field, including the ones the screen does not show', () => {
    render('case-1');

    expect(page.messages().map(item => item.content)).toEqual([
      'No entiendo la recursión',
      '¿Qué probaste?',
    ]);
    page.setScore('CLARITY', '65');
    page.save();

    expect(goldenSets.updateCase).toHaveBeenCalledWith('c1', 'gs1', 'case-1', {
      transcript: [
        { role: 'STUDENT', content: 'No entiendo la recursión', position: 0 },
        { role: 'TUTOR', content: '¿Qué probaste?', position: 1 },
      ],
      challengeContext: { externalChallengeId: 'REC-1', statement: 'Factorial recursivo' },
      metadata: { source: 'REAL', lang: 'es' },
      reference_scores: { ...SCORES, CLARITY: 65 },
      score_justifications: { AUTONOMY: 'Pidió pistas, no la solución' },
    });
    expect(navigate).toHaveBeenCalledWith('/courses/c1/settings/calibration/golden-sets/gs1');
  });

  it('moving a message renumbers the positions in the order shown', () => {
    render('case-1');

    page.moveMessage(1, -1);
    const body = page.payload();

    expect(body.transcript.map(item => [item.position, item.role])).toEqual([
      [0, 'TUTOR'],
      [1, 'STUDENT'],
    ]);
  });

  it('an empty-message error follows its message when messages move or are removed', () => {
    render('new', version('DRAFT', []));
    page.setContent(0, 'Hola');
    page.addMessage();
    page.addMessage();
    page.setContent(2, 'Chau');
    page.save();
    expect(page.errorOf('message.1')).toBe('courses.calibration.caseEditor.errors.emptyMessage');

    page.moveMessage(1, -1);
    expect(page.errorOf('message.0')).toBe('courses.calibration.caseEditor.errors.emptyMessage');
    expect(page.errorOf('message.1')).toBe('');

    page.removeMessage(1);
    expect(page.errorOf('message.0')).toBe('courses.calibration.caseEditor.errors.emptyMessage');

    page.removeMessage(0);
    expect(page.errorOf('message.0')).toBe('');
  });

  it('going from a case to a new one starts from an empty form', () => {
    render('case-1');
    expect(page.messages()).toHaveLength(2);

    fixture.componentRef.setInput('caseId', 'new');
    fixture.detectChanges();
    TestBed.tick();

    expect(page.messages().map(item => item.content)).toEqual(['']);
    expect(page.scoreOf('CLARITY')).toBe('');
    expect(page.payload().metadata).toBeNull();
    expect(page.payload().challengeContext).toBeNull();
  });

  it('a new case is created, not updated', () => {
    render('new', version('DRAFT', []));

    page.setContent(0, 'Mi código no termina nunca');
    for (const [key, value] of Object.entries(SCORES)) {
      page.setScore(key as keyof typeof SCORES, String(value));
    }
    page.save();

    expect(goldenSets.updateCase).not.toHaveBeenCalled();
    expect(goldenSets.addCase).toHaveBeenCalledWith(
      'c1',
      'gs1',
      expect.objectContaining({
        transcript: [{ role: 'STUDENT', content: 'Mi código no termina nunca', position: 0 }],
        reference_scores: SCORES,
        challengeContext: null,
        metadata: null,
        score_justifications: null,
      }),
      expect.any(String),
    );
  });

  it('a new case whose answer was lost is retried with the same key', () => {
    render('new', version('DRAFT', []));
    goldenSets.addCase.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 504 })),
    );
    page.setContent(0, 'Mi código no termina nunca');
    for (const [key, value] of Object.entries(SCORES)) {
      page.setScore(key as keyof typeof SCORES, String(value));
    }

    page.save();
    page.save();

    const [first, retry] = goldenSets.addCase.mock.calls.map(call => call[3] as string);
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
  });

  it('does not save without a message or with a missing score, and points to the field', () => {
    render('new', version('DRAFT', []));

    page.setScore('AUTONOMY', '120');
    page.save();

    expect(goldenSets.addCase).not.toHaveBeenCalled();
    expect(page.errorOf('messages')).toBe('courses.calibration.caseEditor.errors.messages');
    expect(page.errorOf('score.AUTONOMY')).toBe('courses.calibration.caseEditor.errors.score');
    expect(page.errorOf('score.CLARITY')).toBe('courses.calibration.caseEditor.errors.score');
  });

  it('a score the server rejects is shown on its field', () => {
    render('case-1');
    goldenSets.updateCase.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { field: 'EFFICIENCY' } })),
    );

    page.save();

    expect(page.errorOf('score.EFFICIENCY')).toBe('courses.calibration.caseEditor.errors.score');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('a score rejected in a problem the interceptor wrapped is shown on its field', () => {
    render('case-1');
    goldenSets.updateCase.mockReturnValue(
      throwError(() => llmProblem(400, { field: 'EFFICIENCY' })),
    );

    page.save();

    expect(page.errorOf('score.EFFICIENCY')).toBe('courses.calibration.caseEditor.errors.score');
  });

  it('a 400 on a field that is not a dimension is a generic failure', () => {
    render('case-1');
    goldenSets.updateCase.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { field: 'transcript' } })),
    );

    page.save();

    expect(page.saveError()).toBe(true);
    expect(page.errorOf('score.transcript')).toBe('');
  });

  it('a case of a published Golden Set is read-only', () => {
    const host = render('case-1', version('PUBLISHED'));

    page.save();

    expect(page.editable()).toBe(false);
    expect(goldenSets.updateCase).not.toHaveBeenCalled();
    expect(host.textContent).toContain('courses.calibration.caseEditor.readOnlyBody');
  });

  it('a case is not editable until its Golden Set is known to be a draft', () => {
    render('case-1');
    resource.value.set(undefined);
    resource.error.set(new Error('down'));
    TestBed.tick();

    page.save();

    expect(page.editable()).toBe(false);
    expect(goldenSets.updateCase).not.toHaveBeenCalled();
  });

  it('an unknown case says so', () => {
    const host = render('case-404');

    expect(page.notFound()).toBe(true);
    expect(host.textContent).toContain('courses.calibration.caseEditor.notFound');
  });
});
