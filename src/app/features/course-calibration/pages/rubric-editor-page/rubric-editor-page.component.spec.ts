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
import {
  ActiveCalibration,
  DIMENSIONS,
  RubricAnchor,
  RubricDimension,
  RubricVersion,
} from '../../data-access/calibration.models';
import {
  CourseCalibrationRunsService,
  CourseRubricsService,
} from '../../data-access/course-calibration-api';
import { RubricEditorPageComponent } from './rubric-editor-page.component';
import { llmProblem } from '../../data-access/calibration-error.testing';

const anchor = (score: number): RubricAnchor => ({
  behavior: 'Se ve así',
  reference_score: score,
  example: '',
});

function dimension(key: (typeof DIMENSIONS)[number], weight: number | null): RubricDimension {
  return {
    key,
    label: null,
    criterion: 'Qué mira',
    weight,
    anchors: { low: anchor(20), medium: anchor(60), high: anchor(90) },
  };
}

function rubric(state: RubricVersion['state'], weights: (number | null)[]): RubricVersion {
  return {
    id: 'r1',
    family_id: 'f1',
    version: 1,
    name: 'Rúbrica del curso',
    state,
    revision: 7,
    dimensions: DIMENSIONS.map((key, i) => dimension(key, weights[i])),
  };
}

describe('RubricEditorPageComponent', () => {
  let fixture: ComponentFixture<RubricEditorPageComponent>;
  let page: RubricEditorPageComponent;
  let rubricResource: FakeResource<RubricVersion | undefined>;
  let active: FakeResource<ActiveCalibration | undefined>;
  let rubrics: {
    save: ReturnType<typeof vi.fn>;
    publish: ReturnType<typeof vi.fn>;
    nextVersion: ReturnType<typeof vi.fn>;
  };
  let canWrite: ReturnType<typeof signal<boolean>>;

  function render(version: RubricVersion, activeCalibration?: ActiveCalibration): HTMLElement {
    rubricResource = fakeResource<RubricVersion | undefined>(version);
    active = fakeResource<ActiveCalibration | undefined>(activeCalibration);
    if (!activeCalibration) {
      active.error.set(new HttpErrorResponse({ status: 404 }));
    }
    rubrics = {
      save: vi.fn(() => of({ ...version, revision: version.revision + 1 })),
      publish: vi.fn(() => of(undefined)),
      nextVersion: vi.fn(() => of({ ...version, id: 'r2', version: 2, state: 'DRAFT' })),
    };
    canWrite = signal(true);
    TestBed.configureTestingModule({
      imports: [RubricEditorPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: CourseRubricsService,
          useValue: {
            ...rubrics,
            rubricResource: (): FakeResource<RubricVersion | undefined> => rubricResource,
          },
        },
        {
          provide: CourseCalibrationRunsService,
          useValue: { activeResource: (): FakeResource<ActiveCalibration | undefined> => active },
        },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }), canWrite } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(RubricEditorPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('versionId', 'r1');
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    (fixture?.nativeElement as HTMLElement | undefined)?.remove();
  });

  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  };

  it('says how much weight is missing and never completes it for the teacher', () => {
    const host = render(rubric('DRAFT', [20, 20, 20, 20, 15]));

    expect(page.balance()).toEqual({ total: 95, missing: 5, valid: false });
    expect(host.textContent).toContain('courses.calibration.rubricEditor.balance.missing');

    page.setWeight('EFFICIENCY', '30');
    fixture.detectChanges();

    expect(page.dimensions().map(item => item.weight)).toEqual([20, 20, 20, 20, 30]);
    expect(page.balance().missing).toBe(-10);
    expect(host.textContent).toContain('courses.calibration.rubricEditor.balance.extra');

    page.setWeight('EFFICIENCY', '20');
    fixture.detectChanges();
    expect(page.balance().valid).toBe(true);
    expect(host.textContent).toContain('courses.calibration.rubricEditor.balance.complete');
  });

  it('blocks publishing until valid, opening and focusing the first invalid field', async () => {
    render(rubric('DRAFT', [20, null, 20, 20, 20]));

    page.requestPublish();
    await settle();

    expect(rubrics.publish).not.toHaveBeenCalled();
    expect(rubrics.save).not.toHaveBeenCalled();
    expect(page.errorOf('CLARITY.weight')).toBe('courses.calibration.rubricEditor.errors.weight');
    expect(page.isOpen('CLARITY')).toBe(true);
    const field = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-field="CLARITY.weight"] input',
    );
    expect(document.activeElement).toBe(field);
  });

  it('rejects a decimal weight even when the total is 100: weights are whole numbers', () => {
    render(rubric('DRAFT', [20.5, 19.5, 20, 20, 20]));

    expect(page.balance()).toEqual({ total: 100, missing: 0, valid: false });

    page.requestPublish();

    expect(page.errorOf('AUTONOMY.weight')).toBe('courses.calibration.rubricEditor.errors.weight');
    expect(page.errorOf('CLARITY.weight')).toBe('courses.calibration.rubricEditor.errors.weight');
    expect(rubrics.save).not.toHaveBeenCalled();
    expect(rubrics.publish).not.toHaveBeenCalled();
  });

  it('rejects a decimal anchor score before saving, since the backend only takes whole numbers', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    page.setAnchor('AUTONOMY', 'medium', 'reference_score', '60.5');

    page.requestPublish();

    expect(page.errorOf('AUTONOMY.medium.reference_score')).toBe(
      'courses.calibration.rubricEditor.errors.score',
    );
    expect(rubrics.save).not.toHaveBeenCalled();
    expect(rubrics.publish).not.toHaveBeenCalled();
  });

  it('nothing is editable while the version loads or after it failed to load', () => {
    render(rubric('PUBLISHED', [20, 20, 20, 20, 20]));
    rubricResource.value.set(undefined);
    rubricResource.isLoading.set(true);
    TestBed.tick();
    expect(page.editable()).toBe(false);

    rubricResource.isLoading.set(false);
    rubricResource.error.set(new HttpErrorResponse({ status: 502 }));
    TestBed.tick();
    expect(page.editable()).toBe(false);
  });

  it('rejects anchors whose scores do not increase', () => {
    const version = rubric('DRAFT', [20, 20, 20, 20, 20]);
    version.dimensions![0].anchors!.medium = anchor(10);
    render(version);

    page.requestPublish();

    expect(page.errorOf('AUTONOMY.high.reference_score')).toBe(
      'courses.calibration.rubricEditor.errors.increasing',
    );
    expect(rubrics.publish).not.toHaveBeenCalled();
  });

  it('saves the draft with its revision as If-Match and keeps the new revision', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]));

    page.save();
    page.save();

    expect(rubrics.save).toHaveBeenNthCalledWith(
      1,
      'c1',
      'r1',
      7,
      expect.objectContaining({ name: 'Rúbrica del curso' }),
    );
    expect(rubrics.save.mock.calls[1][2]).toBe(8);
  });

  it('a 409 on save says the draft changed elsewhere and offers to reload', () => {
    const host = render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    rubrics.save.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.save();
    fixture.detectChanges();

    expect(page.stale()).toBe(true);
    expect(host.textContent).toContain('courses.calibration.rubricEditor.staleBody');
    page.reload();
    expect(rubricResource.reload).toHaveBeenCalled();
    expect(page.stale()).toBe(false);
  });

  it('publishes right away when the course has no active calibration', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]));

    page.requestPublish();

    expect(page.confirmOpen()).toBe(false);
    expect(rubrics.save).toHaveBeenCalled();
    expect(rubrics.publish).toHaveBeenCalledWith('c1', 'r1', expect.any(String));
    expect(rubricResource.reload).toHaveBeenCalled();
  });

  it('a 409 the interceptor wrapped on save also offers to reload', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    rubrics.save.mockReturnValue(throwError(() => llmProblem(409)));

    page.save();

    expect(page.stale()).toBe(true);
  });

  it('a 409 on publish says the version is no longer a draft and offers to reload', () => {
    const host = render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    rubrics.publish.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.requestPublish();
    fixture.detectChanges();

    expect(page.notDraft()).toBe(true);
    expect(page.stale()).toBe(false);
    expect(page.saveError()).toBe(false);
    expect(host.textContent).toContain('courses.calibration.rubricEditor.errors.notDraft');

    page.reload();
    expect(page.notDraft()).toBe(false);
    expect(rubricResource.reload).toHaveBeenCalled();
  });

  it('a publish that fails after the draft was saved says the publish failed, not the save', () => {
    const host = render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    rubrics.publish.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));

    page.requestPublish();
    fixture.detectChanges();

    expect(rubrics.save).toHaveBeenCalled();
    expect(page.publishError()).toBe(true);
    expect(page.saveError()).toBe(false);
    expect(host.textContent).toContain('courses.calibration.rubricEditor.errors.publishFailed');
  });

  it('waits for the active calibration before publishing, so the warning is never skipped', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    // Like httpResource on its first load: no value, no error yet.
    active.value.set(undefined);
    active.error.set(undefined);
    active.isLoading.set(true);
    fixture.detectChanges();

    page.requestPublish();

    expect(page.checkingActive()).toBe(true);
    expect(rubrics.save).not.toHaveBeenCalled();
    expect(page.confirmOpen()).toBe(false);
  });

  it('asks to confirm when the active calibration could not be read', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    active.error.set(new HttpErrorResponse({ status: 503 }));

    page.requestPublish();

    expect(page.confirmOpen()).toBe(true);
    expect(rubrics.publish).not.toHaveBeenCalled();
  });

  it('retries a publish whose answer was lost with the same key, even if the save now fails', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    rubrics.publish.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    page.requestPublish();

    // The first publish did go through: the draft is published, so saving it answers 409.
    rubrics.save.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    page.requestPublish();

    const [first, retry] = rubrics.publish.mock.calls.map(call => call[2] as string);
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
    expect(page.stale()).toBe(false);
  });

  it('a 409 on the next version explains it instead of the generic error', () => {
    render(rubric('PUBLISHED', [20, 20, 20, 20, 20]));
    const toast = TestBed.inject(ToastService) as unknown as { error: ReturnType<typeof vi.fn> };
    rubrics.nextVersion.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.createNextVersion();

    expect(toast.error).toHaveBeenCalledWith(
      'courses.calibration.rubricEditor.errors.nextConflict',
    );
  });

  it('asks to confirm the consequence when an active calibration would be suspended', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]), {
      course_id: 'c1',
      calibration_run_id: 'run-1',
      activated_at: '2026-10-17T12:00:00Z',
    });

    page.requestPublish();
    fixture.detectChanges();

    expect(page.confirmOpen()).toBe(true);
    expect(rubrics.publish).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('courses.calibration.publishConfirm.consequence');

    page.publish();
    expect(rubrics.publish).toHaveBeenCalledWith('c1', 'r1', expect.any(String));
  });

  it('a published version is read-only and changes by creating the next version', () => {
    const host = render(rubric('PUBLISHED', [20, 20, 20, 20, 20]));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(page.editable()).toBe(false);
    expect(host.textContent).toContain('courses.calibration.rubricEditor.readOnlyPublished');
    expect(host.textContent).not.toContain('courses.calibration.rubricEditor.save');

    page.createNextVersion();

    expect(rubrics.nextVersion).toHaveBeenCalledWith('c1', 'r1', expect.any(String));
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'rubrics',
      'r2',
    ]);
  });

  it('a teacher without write permission cannot edit a draft', () => {
    render(rubric('DRAFT', [20, 20, 20, 20, 20]));
    canWrite.set(false);
    fixture.detectChanges();

    page.save();

    expect(page.editable()).toBe(false);
    expect(rubrics.save).not.toHaveBeenCalled();
  });
  describe('leaving with unsaved edits', () => {
    const draft = (): RubricVersion => rubric('DRAFT', [20, 20, 20, 20, 20]);

    it('leaves right away without edits, and a published version never asks', () => {
      render(draft());
      expect(page.canLeave()).toBe(true);

      TestBed.resetTestingModule();
      render(rubric('PUBLISHED', [20, 20, 20, 20, 20]));
      page.setName('Otro nombre');
      expect(page.canLeave()).toBe(true);
    });

    it('asks before leaving with edits and stays when the teacher cancels', async () => {
      const host = render(draft());
      page.setCriterion('AUTONOMY', 'Otro criterio');

      const answer = page.canLeave();
      fixture.detectChanges();
      expect(answer).toBeInstanceOf(Promise);
      expect(host.querySelector('[role="alertdialog"]')?.textContent).toContain(
        'courses.calibration.leave.title',
      );

      page.stayOnPage();
      await expect(answer).resolves.toBe(false);
      expect(page.dimensions()[0].criterion).toBe('Otro criterio');
    });

    it('leaves when the teacher confirms', async () => {
      render(draft());
      page.setWeight('CLARITY', '25');

      const answer = page.canLeave();
      page.leavePage();

      await expect(answer).resolves.toBe(true);
    });

    it('a saved draft leaves without asking', () => {
      render(draft());
      page.setName('Rúbrica nueva');

      page.save();

      expect(page.canLeave()).toBe(true);
    });

    it('asks the browser before closing the tab with edits', () => {
      render(draft());
      const clean = new Event('beforeunload', { cancelable: true });
      page.onBeforeUnload(clean);
      expect(clean.defaultPrevented).toBe(false);

      page.setName('Rúbrica nueva');
      const dirty = new Event('beforeunload', { cancelable: true });
      page.onBeforeUnload(dirty);
      expect(dirty.defaultPrevented).toBe(true);
    });
  });
});
