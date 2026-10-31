import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { GenericConfirmModal } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  ActiveCalibration,
  GoldenSetCase,
  GoldenSetDetail,
  HistoryPage,
} from '../../data-access/calibration.models';
import {
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
} from '../../data-access/course-calibration-api';
import { GoldenSetEditorPageComponent } from './golden-set-editor-page.component';
import { llmProblem } from '../../data-access/calibration-error.testing';

const FULL = { AUTONOMY: 80, CLARITY: 70, PROGRESSION: 60, COMPLIANCE: 90, EFFICIENCY: 75 };

function goldenCase(order: number, complete = true): GoldenSetCase {
  return {
    id: `case-${order}`,
    order,
    transcript: [{ role: 'STUDENT', content: `Pregunta ${order}`, position: 0 }],
    reference_scores: complete ? FULL : { AUTONOMY: 80 },
  };
}

function detail(state: GoldenSetDetail['state'], cases: GoldenSetCase[]): GoldenSetDetail {
  return { id: 'gs1', family_id: 'f1', name: 'Casos del curso', version: 1, state, cases };
}

describe('GoldenSetEditorPageComponent', () => {
  let fixture: ComponentFixture<GoldenSetEditorPageComponent>;
  let page: GoldenSetEditorPageComponent;
  let resource: FakeResource<GoldenSetDetail | undefined>;
  let goldenSets: {
    deleteCase: ReturnType<typeof vi.fn>;
    publish: ReturnType<typeof vi.fn>;
    nextVersion: ReturnType<typeof vi.fn>;
  };

  function render(version: GoldenSetDetail, activeCalibration?: ActiveCalibration): HTMLElement {
    resource = fakeResource<GoldenSetDetail | undefined>(version);
    const active = fakeResource<ActiveCalibration | undefined>(activeCalibration);
    if (!activeCalibration) {
      active.error.set(new HttpErrorResponse({ status: 404 }));
    }
    goldenSets = {
      deleteCase: vi.fn(() => of(undefined)),
      publish: vi.fn(() => of(undefined)),
      nextVersion: vi.fn(() => of({ ...version, id: 'gs2', version: 2, state: 'DRAFT' })),
    };
    TestBed.configureTestingModule({
      imports: [GoldenSetEditorPageComponent],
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
          provide: CourseCalibrationRunsService,
          useValue: {
            activeResource: (): FakeResource<ActiveCalibration | undefined> => active,
            historyResource: (): FakeResource<HistoryPage | undefined> =>
              fakeResource<HistoryPage | undefined>({
                items: [],
                page: 0,
                size: 100,
                total_elements: 0,
              }),
          },
        },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(true) },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(GoldenSetEditorPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('versionId', 'gs1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the cases with whether each has every human score', () => {
    const host = render(detail('DRAFT', [goldenCase(0), goldenCase(1, false)]));

    expect(host.querySelectorAll('li.case').length).toBe(2);
    expect(host.textContent).toContain('Pregunta 0');
    expect(host.textContent).toContain('courses.calibration.goldenSetEditor.scoresComplete');
    expect(host.textContent).toContain('courses.calibration.goldenSetEditor.scoresMissing');
    expect(page.incomplete()).toBe(1);
  });

  it('a Golden Set derived for a pack counts a case complete only with every pack key', () => {
    const cases = [goldenCase(0), { ...goldenCase(1), reference_scores: { ...FULL, TESTING: 70 } }];
    render({ ...detail('DRAFT', cases), prepared_dimension_keys: ['AUTONOMY', 'TESTING'] });

    expect(page.isComplete(cases[0])).toBe(false);
    expect(page.isComplete(cases[1])).toBe(true);
    expect(page.incomplete()).toBe(1);
  });

  it('does not publish with fewer than 3 cases', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1)]));

    page.requestPublish();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.caseCount');
    expect(goldenSets.publish).not.toHaveBeenCalled();
  });

  it('does not publish while a case is missing scores', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2, false)]));

    page.requestPublish();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.incompleteScores');
    expect(goldenSets.publish).not.toHaveBeenCalled();
  });

  it('publishes right away when no active calibration would be suspended', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));

    page.requestPublish();

    expect(page.confirmOpen()).toBe(false);
    expect(goldenSets.publish).toHaveBeenCalledWith('c1', 'gs1', expect.any(String));
    expect(resource.reload).toHaveBeenCalled();
  });

  it('asks to confirm the consequence when the course has an active calibration', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]), {
      course_id: 'c1',
      calibration_run_id: 'run-1',
      activated_at: '2026-10-17T12:00:00Z',
    });

    page.requestPublish();

    expect(page.confirmOpen()).toBe(true);
    expect(goldenSets.publish).not.toHaveBeenCalled();
  });

  it('a 409 on publish with a valid case count says the version is no longer a draft', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.publish.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.requestPublish();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.notDraft');
  });

  it('a missing reference score is explained by its dimension', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.publish.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { field: 'CLARITY' } })),
    );

    page.requestPublish();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.score');
  });

  it('a missing score in a problem the interceptor wrapped is explained by its dimension', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.publish.mockReturnValue(throwError(() => llmProblem(400, { field: 'CLARITY' })));

    page.requestPublish();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.score');
  });

  it('a wrapped 409 on publish with a valid case count says the version is no longer a draft', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.publish.mockReturnValue(throwError(() => llmProblem(409)));

    page.requestPublish();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.notDraft');
  });

  it('a 400 on a field that is not a dimension gets the generic text', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.publish.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { field: 'transcript' } })),
    );

    page.requestPublish();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.generic');
  });

  it('a publish whose answer was lost is retried with the same key', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.publish.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );

    page.requestPublish();
    page.requestPublish();

    const [first, retry] = goldenSets.publish.mock.calls.map(call => call[2] as string);
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
  });

  it('a 409 on the next version explains it, not as a draft that changed', () => {
    render(detail('PUBLISHED', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.nextVersion.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );

    page.createNextVersion();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.nextConflict');
  });

  it('removing a case asks for confirmation first', () => {
    const host = render(detail('DRAFT', [goldenCase(0), goldenCase(1)]));

    page.askRemove(goldenCase(1));
    fixture.detectChanges();

    expect(page.removeOpen()).toBe(true);
    expect(goldenSets.deleteCase).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('courses.calibration.goldenSetEditor.removeBody');

    page.confirmRemove();

    expect(goldenSets.deleteCase).toHaveBeenCalledWith('c1', 'gs1', 'case-1');
    expect(resource.reload).toHaveBeenCalled();
    expect(page.removeOpen()).toBe(false);
    expect(host).toBeTruthy();
  });

  it('removes the case when the confirm modal is confirmed, not when it is cancelled', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1)]));
    const modal = (): GenericConfirmModal =>
      fixture.debugElement.query(By.directive(GenericConfirmModal))
        .componentInstance as GenericConfirmModal;

    page.askRemove(goldenCase(1));
    fixture.detectChanges();
    modal().cancel();
    fixture.detectChanges();
    expect(goldenSets.deleteCase).not.toHaveBeenCalled();
    expect(page.removeOpen()).toBe(false);

    page.askRemove(goldenCase(1));
    fixture.detectChanges();
    modal().confirm();

    // Closing the modal must not clear the case that confirming removes.
    expect(goldenSets.deleteCase).toHaveBeenCalledWith('c1', 'gs1', 'case-1');
  });

  it('cancelling the removal keeps the case', () => {
    render(detail('DRAFT', [goldenCase(0)]));

    page.askRemove(goldenCase(0));
    page.cancelRemove();

    expect(page.removeOpen()).toBe(false);
    expect(goldenSets.deleteCase).not.toHaveBeenCalled();
  });

  it('allows retrying when publish fails with a server error', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.publish.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    page.publish();

    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.generic');
    expect(page.canRetry()).toBe(true);

    goldenSets.publish.mockReturnValue(of(detail('PUBLISHED', [goldenCase(0)])));
    page.retryLastAction();

    expect(goldenSets.publish).toHaveBeenCalledTimes(2);
  });

  it('retries a failed removal on the same case', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1)]));
    goldenSets.deleteCase.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    page.askRemove(goldenCase(1));
    page.confirmRemove();

    expect(page.canRetry()).toBe(true);
    expect(page.removing()).toBeNull();

    goldenSets.deleteCase.mockReturnValue(of(undefined));
    page.retryLastAction();

    expect(goldenSets.deleteCase).toHaveBeenCalledTimes(2);
    expect(goldenSets.deleteCase).toHaveBeenLastCalledWith('c1', 'gs1', 'case-1');
  });

  it('ignores a second removal or publish while one is in flight', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    goldenSets.deleteCase.mockReturnValue(NEVER);
    goldenSets.publish.mockReturnValue(NEVER);

    page.askRemove(goldenCase(1));
    page.confirmRemove();
    page.confirmRemove(goldenCase(2));
    page.publish();

    expect(goldenSets.deleteCase).toHaveBeenCalledTimes(1);
    expect(goldenSets.publish).not.toHaveBeenCalled();
  });

  it('no more cases can be added at 5', () => {
    render(
      detail(
        'DRAFT',
        [0, 1, 2, 3, 4].map(order => goldenCase(order)),
      ),
    );

    expect(page.canAdd()).toBe(false);
  });

  it('nothing is editable while the version loads or after it failed to load', () => {
    const host = render(detail('PUBLISHED', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    resource.value.set(undefined);
    resource.isLoading.set(true);
    fixture.detectChanges();
    expect(page.editable()).toBe(false);
    expect(page.canAdd()).toBe(false);

    resource.isLoading.set(false);
    resource.error.set(new HttpErrorResponse({ status: 502 }));
    fixture.detectChanges();
    expect(page.editable()).toBe(false);
    expect(host.textContent).not.toContain('courses.calibration.goldenSetEditor.addCase');
  });

  it('a published version is read-only and changes by creating the next version', () => {
    const host = render(detail('PUBLISHED', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(page.editable()).toBe(false);
    expect(
      host.querySelector('[aria-label="courses.calibration.goldenSetEditor.removeCase"]'),
    ).toBeNull();

    page.createNextVersion();

    expect(goldenSets.nextVersion).toHaveBeenCalledWith('c1', 'gs1', expect.any(String));
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'golden-sets',
      'gs2',
    ]);
  });
});
