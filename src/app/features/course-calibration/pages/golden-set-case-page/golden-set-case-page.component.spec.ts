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
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import { RubricPack } from '../../data-access/catalogs.models';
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

/** A pack with an institutional key, a free one and a free one without a label. */
const PACK_KEYS = ['AUTONOMY', 'TESTING', 'NAMING'];
const PACK: RubricPack = {
  id: 'pack-1',
  family_id: 'pf1',
  version: 1,
  name: 'Pack de testing',
  state: 'DRAFT',
  revision: 1,
  dimensions: PACK_KEYS.map(key => ({
    key,
    label: key === 'TESTING' ? 'Pruebas' : '',
    criterion: '',
    anchors: { low: null, medium: null, high: null },
    weight: null,
  })),
};

/** A Golden Set derived for `PACK`: its cases were cloned with the five institutional scores. */
function derived(cases: GoldenSetCase[] = [STORED]): GoldenSetDetail {
  return {
    ...version('DRAFT', cases),
    prepared_for_rubric_version_id: PACK.id,
    prepared_dimension_keys: PACK_KEYS,
  };
}

describe('GoldenSetCasePageComponent', () => {
  let fixture: ComponentFixture<GoldenSetCasePageComponent>;
  let page: GoldenSetCasePageComponent;
  let resource: FakeResource<GoldenSetDetail | undefined>;
  let goldenSets: { addCase: ReturnType<typeof vi.fn>; updateCase: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.fn>;
  /** What the page asks the pack resource for, read like the resource would. */
  let packRequest: () => unknown;

  function render(caseId: string, detail: GoldenSetDetail = version('DRAFT')): HTMLElement {
    resource = fakeResource<GoldenSetDetail | undefined>(detail);
    const pack = fakeResource<RubricPack | undefined>(PACK);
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
          provide: CourseRubricPacksService,
          useValue: {
            packResource: (ids: () => unknown): FakeResource<RubricPack | undefined> => {
              packRequest = ids;
              return pack;
            },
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
    expect(navigate).toHaveBeenCalledWith('/courses/c1/ai-consumption/calibration/golden-sets/gs1');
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
      page.setScore(key, String(value));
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
      page.setScore(key, String(value));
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

  it('a Golden Set derived for a pack is scored on the pack keys, with the pack labels', () => {
    const host = render('case-1', derived());

    expect(page.dimensions()).toEqual(PACK_KEYS);
    expect(packRequest()).toEqual({ courseId: 'c1', versionId: 'pack-1' });
    expect(PACK_KEYS.map(key => page.dimensionLabel(key))).toEqual([
      'courses.calibration.rubricEditor.dimensions.AUTONOMY',
      'Pruebas',
      'NAMING',
    ]);
    expect(host.querySelectorAll('fieldset.score legend').length).toBe(3);
    expect(host.textContent).toContain('Pruebas');
    expect(host.textContent).not.toContain('courses.calibration.rubricEditor.dimensions.CLARITY');
    expect(page.scoreOf('AUTONOMY')).toBe('80');
  });

  it('saving a derived case sends the pack keys and keeps the scores it does not show', () => {
    render('case-1', derived());

    page.setScore('TESTING', '70');
    page.setScore('NAMING', '55');
    page.setNote('TESTING', 'Escribió un caso de prueba');
    page.save();

    expect(goldenSets.updateCase).toHaveBeenCalledWith(
      'c1',
      'gs1',
      'case-1',
      expect.objectContaining({
        reference_scores: { ...SCORES, TESTING: 70, NAMING: 55 },
        score_justifications: {
          AUTONOMY: 'Pidió pistas, no la solución',
          TESTING: 'Escribió un caso de prueba',
        },
      }),
    );
  });

  it('a derived case needs a score for every pack key, not for the hidden dimensions', () => {
    render('case-1', derived([{ ...STORED, reference_scores: { AUTONOMY: 80 } }]));

    page.save();

    expect(goldenSets.updateCase).not.toHaveBeenCalled();
    expect(page.errorOf('score.TESTING')).toBe('courses.calibration.caseEditor.errors.score');
    expect(page.errorOf('score.NAMING')).toBe('courses.calibration.caseEditor.errors.score');
    expect(page.errorOf('score.AUTONOMY')).toBe('');
    expect(page.errorOf('score.CLARITY')).toBe('');
  });

  it('a pack score the server rejects is shown on its field', () => {
    render('case-1', derived());
    page.setScore('TESTING', '70');
    page.setScore('NAMING', '55');
    goldenSets.updateCase.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { field: 'TESTING' } })),
    );

    page.save();

    expect(page.errorOf('score.TESTING')).toBe('courses.calibration.caseEditor.errors.score');
    expect(page.saveError()).toBe(false);
  });

  it('a Golden Set without prepared keys keeps the five dimensions and reads no pack', () => {
    render('case-1', { ...version('DRAFT'), prepared_dimension_keys: [] });

    expect(page.dimensions()).toEqual([
      'AUTONOMY',
      'CLARITY',
      'PROGRESSION',
      'COMPLIANCE',
      'EFFICIENCY',
    ]);
    expect(packRequest()).toBeUndefined();
    expect(page.dimensionLabel('CLARITY')).toBe(
      'courses.calibration.rubricEditor.dimensions.CLARITY',
    );
    page.save();
    expect(goldenSets.updateCase).toHaveBeenCalledWith(
      'c1',
      'gs1',
      'case-1',
      expect.objectContaining({ reference_scores: SCORES }),
    );
  });

  it('an unknown case says so', () => {
    const host = render('case-404');

    expect(page.notFound()).toBe(true);
    expect(host.textContent).toContain('courses.calibration.caseEditor.notFound');
  });

  it('a Golden Set the server does not find (404) says the case does not exist, not a failure', () => {
    const host = render('case-1');
    resource.value.set(undefined);
    resource.error.set(llmProblem(404));
    TestBed.tick();
    fixture.detectChanges();

    expect(page.notFound()).toBe(true);
    expect(host.textContent).toContain('courses.calibration.caseEditor.notFound');
    expect(host.textContent).not.toContain('courses.calibration.caseEditor.loadError');
  });

  it('a save answered 404 says the case is gone instead of a generic failure', () => {
    render('case-1');
    goldenSets.updateCase.mockReturnValue(throwError(() => llmProblem(404)));

    page.save();

    expect(page.saveError()).toBe(true);
    expect(page.saveErrorKey()).toBe('courses.calibration.caseEditor.errors.gone');
    expect(navigate).not.toHaveBeenCalled();
  });

  describe('leaving with unsaved edits', () => {
    it('leaves right away without edits, and a published version never asks', () => {
      render('case-1');
      expect(page.canLeave()).toBe(true);

      TestBed.resetTestingModule();
      render('case-1', version('PUBLISHED'));
      page.setNote('AUTONOMY', 'Otra nota');
      expect(page.canLeave()).toBe(true);
    });

    it('asks before leaving with edits and stays when the teacher cancels', async () => {
      const host = render('case-1');
      page.setContent(0, 'Otra pregunta');

      const answer = page.canLeave();
      fixture.detectChanges();
      expect(answer).toBeInstanceOf(Promise);
      expect(host.querySelector('[role="alertdialog"]')?.textContent).toContain(
        'courses.calibration.leave.title',
      );

      page.stayOnPage();
      await expect(answer).resolves.toBe(false);
      expect(page.messages()[0].content).toBe('Otra pregunta');
    });

    it('leaves when the teacher confirms, also from a new case', async () => {
      render('new');
      page.setScore('AUTONOMY', '50');

      const answer = page.canLeave();
      page.leavePage();

      await expect(answer).resolves.toBe(true);
    });

    it('goes back to the version after saving without asking', () => {
      render('case-1');
      page.setScore('CLARITY', '65');

      page.save();

      expect(navigate).toHaveBeenCalledWith(
        '/courses/c1/ai-consumption/calibration/golden-sets/gs1',
      );
      expect(page.canLeave()).toBe(true);
    });

    it('offers Cancel next to Save, back to the version', () => {
      const host = render('case-1');

      const actions = host.querySelector('.actions');
      const cancel = actions?.querySelector<HTMLAnchorElement>('a');
      expect(cancel?.textContent).toContain('courses.calibration.cancel');
      expect(cancel?.getAttribute('href')).toBe(
        '/courses/c1/ai-consumption/calibration/golden-sets/gs1',
      );
      expect(actions?.firstElementChild).toBe(cancel);
    });

    it('asks the browser before closing the tab with edits', () => {
      render('case-1');
      const clean = new Event('beforeunload', { cancelable: true });
      page.onBeforeUnload(clean);
      expect(clean.defaultPrevented).toBe(false);

      page.statement.set('Otro enunciado');
      const dirty = new Event('beforeunload', { cancelable: true });
      page.onBeforeUnload(dirty);
      expect(dirty.defaultPrevented).toBe(true);
    });
  });
});
