import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { llmProblem } from '../../data-access/calibration-error.testing';
import { GoldenSetVersion, RubricVersion } from '../../data-access/calibration.models';
import {
  CourseCalibrationDraftsService,
  CourseCalibrationVerificationService,
} from '../../data-access/calibration-verification-api';
import {
  CalibrationDraft,
  CalibrationLimits,
} from '../../data-access/calibration-verification.models';
import {
  CourseGoldenSetsService,
  CourseRubricsService,
} from '../../data-access/course-calibration-api';
import { CalibrationWizardPageComponent } from './calibration-wizard-page.component';

const rubric = (id: string, version: number): RubricVersion => ({
  id,
  family_id: 'rf',
  version,
  name: 'Rúbrica',
  state: 'PUBLISHED',
  revision: 1,
});

const goldenSet = (id: string, cases: number): GoldenSetVersion => ({
  id,
  family_id: 'gf',
  name: 'Banco',
  version: 1,
  state: 'PUBLISHED',
  created_at: `2026-10-0${cases}T00:00:00Z`,
  cases: Array.from({ length: cases }, (_, i) => ({ id: `c${i}`, order: i })),
});

const draft = (revision: number): CalibrationDraft => ({
  draft_id: 'd1',
  course_id: 'c1',
  target_type: 'COURSE',
  revision,
  state: 'DRAFT',
  baseline: '{}',
  created_at: '2026-10-20T10:00:00Z',
  updated_at: '2026-10-20T10:00:00Z',
});

const LIMITS: CalibrationLimits = {
  policy_id: 'p1',
  effective_from: '2026-01-01T00:00:00Z',
  max_skill_count: 2,
  max_skill_bytes: 1024,
  max_requests_per_window: 10,
  window_seconds: 3600,
};

describe('CalibrationWizardPageComponent', () => {
  let fixture: ComponentFixture<CalibrationWizardPageComponent>;
  let page: CalibrationWizardPageComponent;
  let drafts: { create: Mock; updateResources: Mock; attachSkill: Mock; startRun: Mock };
  let navigate: Mock;
  let rubricsRes: FakeResource<{ items: RubricVersion[] } | undefined>;
  let goldenSetsRes: FakeResource<{ items: GoldenSetVersion[] } | undefined>;

  function render(
    options: {
      canWrite?: boolean;
      rubricVersionId?: string;
      goldenSetVersionId?: string;
      rubricsError?: unknown;
      goldenSetsError?: unknown;
    } = {},
  ): HTMLElement {
    rubricsRes = fakeResource<{ items: RubricVersion[] } | undefined>(
      options.rubricsError ? undefined : { items: [rubric('r1', 1), rubric('r2', 2)] },
    );
    rubricsRes.error.set(options.rubricsError);
    goldenSetsRes = fakeResource<{ items: GoldenSetVersion[] } | undefined>(
      options.goldenSetsError
        ? undefined
        : { items: [goldenSet('g1', 3), goldenSet('g2', 4), goldenSet('g0', 2)] },
    );
    goldenSetsRes.error.set(options.goldenSetsError);
    drafts = {
      create: vi.fn(() => of(draft(0))),
      updateResources: vi.fn(() => of(draft(1))),
      attachSkill: vi.fn(() => of({ skill_version_id: 's1', revision: 1 })),
      startRun: vi.fn(() => of({ id: 'run-7', course_id: 'c1', state: 'QUEUED' })),
    };
    TestBed.configureTestingModule({
      imports: [CalibrationWizardPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: CourseRubricsService,
          useValue: {
            rubricsResource: () => rubricsRes,
          },
        },
        {
          provide: CourseGoldenSetsService,
          useValue: {
            goldenSetsResource: () => goldenSetsRes,
          },
        },
        { provide: CourseCalibrationDraftsService, useValue: drafts },
        {
          provide: CourseCalibrationVerificationService,
          useValue: { limitsResource: () => fakeResource<CalibrationLimits | undefined>(LIMITS) },
        },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(options.canWrite ?? true) },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as Mock;
    fixture = TestBed.createComponent(CalibrationWizardPageComponent);
    page = fixture.componentInstance;
    if (options.rubricVersionId) {
      fixture.componentRef.setInput('rubricVersionId', options.rubricVersionId);
    }
    if (options.goldenSetVersionId) {
      fixture.componentRef.setInput('goldenSetVersionId', options.goldenSetVersionId);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('picks the newest published versions and only Golden Sets with at least 3 cases', () => {
    render();

    expect(page.rubricId()).toBe('r2');
    expect(page.goldenSetId()).toBe('g2');
    expect(page.goldenSetOptions().map(option => option.value)).toEqual(['g1', 'g2']);
  });

  it('preselects the versions the URL asks for, to calibrate again with changes', () => {
    render({ rubricVersionId: 'r1', goldenSetVersionId: 'g1' });

    expect(page.rubricId()).toBe('r1');
    expect(page.goldenSetId()).toBe('g1');
  });

  it('locks the later steps until the draft exists', () => {
    render();

    expect(page.steps().map(step => step.locked)).toEqual([false, true, true]);

    page.saveResources();

    expect(page.steps().every(step => !step.locked)).toBe(true);
  });

  it('creates the draft with the chosen versions, then saves changes on the same draft', () => {
    render();

    page.saveResources();

    expect(drafts.create).toHaveBeenCalledWith(
      'c1',
      { rubric_version_id: 'r2', golden_set_version_id: 'g2' },
      expect.any(String),
    );
    expect(page.step()).toBe('skills');

    page.goTo(0);
    page.rubricId.set('r1');
    page.saveResources();

    expect(drafts.updateResources).toHaveBeenCalledWith(
      'c1',
      'd1',
      0,
      { rubric_version_id: 'r1', golden_set_version_id: 'g2' },
      expect.any(String),
    );
  });

  it('locks the later steps again while the versions on screen are not saved', () => {
    render();
    page.saveResources();

    page.goTo(0);
    page.rubricId.set('r1');

    expect(page.steps().map(step => step.locked)).toEqual([false, true, true]);
    page.launch();
    expect(drafts.startRun).not.toHaveBeenCalled();

    page.saveResources();

    expect(page.steps().every(step => !step.locked)).toBe(true);
  });

  it('moves on without saving when the versions did not change, keeping the attached skills', () => {
    render();
    page.saveResources();
    page.addSkills([new File(['# a'], 'a.md')]);

    page.goTo(0);
    page.saveResources();

    expect(drafts.updateResources).not.toHaveBeenCalled();
    expect(page.step()).toBe('skills');
    expect(page.skills().length).toBe(1);
  });

  it('warns when the version the URL asks for cannot be calibrated with', () => {
    const element = render({ goldenSetVersionId: 'g0' });

    expect(page.wantedMissing()).toBe(true);
    expect(page.goldenSetId()).toBe('g2');
    expect(element.textContent).toContain('courses.calibration.wizard.wantedMissing');
  });

  it('does not warn when the versions the URL asks for are available', () => {
    render({ rubricVersionId: 'r1', goldenSetVersionId: 'g1' });

    expect(page.wantedMissing()).toBe(false);
  });

  it('attaches Markdown skills within the limits and keeps the new revision', () => {
    render();
    page.saveResources();
    const file = new File(['# Skill'], 'skill.md', { type: 'text/markdown' });

    page.addSkills([file]);

    expect(drafts.attachSkill).toHaveBeenCalledWith('c1', 'd1', 0, file, expect.any(String));
    expect(page.skills().map(skill => skill.name)).toEqual(['skill.md']);
    expect(page.draft()?.revision).toBe(1);
  });

  it('refuses a skill that is not Markdown or is larger than the limit before uploading', () => {
    render();
    page.saveResources();

    page.addSkills([new File(['x'], 'skill.txt')]);
    expect(page.error()).toBe('courses.calibration.wizard.errors.notMarkdown');

    page.addSkills([new File(['x'.repeat(2048)], 'big.md')]);
    expect(page.error()).toBe('courses.calibration.wizard.errors.skillTooLarge');
    expect(drafts.attachSkill).not.toHaveBeenCalled();
  });

  it('counts the skills already attached against the size limit', () => {
    render();
    page.saveResources();
    page.addSkills([new File(['x'.repeat(600)], 'first.md')]);
    expect(drafts.attachSkill).toHaveBeenCalledTimes(1);

    page.addSkills([new File(['x'.repeat(600)], 'second.md')]);

    expect(page.error()).toBe('courses.calibration.wizard.errors.skillTooLarge');
    expect(drafts.attachSkill).toHaveBeenCalledTimes(1);
  });

  it('starts the run of the draft and opens it', () => {
    render();
    page.saveResources();

    page.launch();

    expect(drafts.startRun).toHaveBeenCalledWith('c1', 'd1', expect.any(String));
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'runs',
      'run-7',
    ]);
  });

  it('explains a missing model, a stale draft and a skill over the limits', () => {
    render();
    page.saveResources();

    drafts.startRun.mockReturnValue(
      throwError(() => llmProblem(409, { code: 'CALIBRATION_MODEL_NOT_SELECTED' })),
    );
    page.launch();
    expect(page.error()).toBe('courses.calibration.wizard.errors.CALIBRATION_MODEL_NOT_SELECTED');

    drafts.startRun.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    page.launch();
    expect(page.error()).toBe('courses.calibration.wizard.errors.stale');
    expect(page.stale()).toBe(true);

    drafts.attachSkill.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 413 })));
    page.addSkills([new File(['# a'], 'a.md')]);
    expect(page.error()).toBe('courses.calibration.wizard.errors.payloadTooLarge');
  });

  describe('when the published versions cannot be loaded', () => {
    const FAILED_KEY = 'courses.calibration.wizard.errors.loadFailed';
    const MISSING_KEY = 'courses.calibration.wizard.missing';

    function retryButton(host: HTMLElement): HTMLButtonElement | undefined {
      return Array.from(host.querySelectorAll('button')).find(button =>
        button.textContent?.includes('common.actions.retry'),
      );
    }

    it.each([
      ['rubrics', { rubricsError: new HttpErrorResponse({ status: 500 }) }],
      ['golden sets', { goldenSetsError: new HttpErrorResponse({ status: 403 }) }],
    ] as const)(
      'shows a failure with retry, not "no published versions" (%s)',
      (_name, options) => {
        const host = render(options);

        expect(host.textContent).toContain(FAILED_KEY);
        expect(host.textContent).not.toContain(MISSING_KEY);
        expect(host.querySelector('generic-stepper')).toBeNull();
        expect(retryButton(host)).toBeDefined();
      },
    );

    it('reads again only the list that failed', () => {
      const host = render({ goldenSetsError: new HttpErrorResponse({ status: 500 }) });

      retryButton(host)?.click();

      expect(goldenSetsRes.reload).toHaveBeenCalledOnce();
      expect(rubricsRes.reload).not.toHaveBeenCalled();
    });

    it('reads both lists again when both failed', () => {
      const host = render({
        rubricsError: new HttpErrorResponse({ status: 500 }),
        goldenSetsError: new HttpErrorResponse({ status: 500 }),
      });

      retryButton(host)?.click();

      expect(rubricsRes.reload).toHaveBeenCalledOnce();
      expect(goldenSetsRes.reload).toHaveBeenCalledOnce();
    });

    it('keeps saying "no published versions" when the lists loaded and are really empty', () => {
      const host = render();
      rubricsRes.value.set({ items: [] });
      fixture.detectChanges();

      expect(host.textContent).toContain(MISSING_KEY);
      expect(host.textContent).not.toContain(FAILED_KEY);
    });

    it('tells a read-only teacher why the wizard is not available, not that loading failed', () => {
      const host = render({
        canWrite: false,
        rubricsError: new HttpErrorResponse({ status: 500 }),
      });

      expect(host.textContent).toContain('courses.calibration.wizard.readOnlyTitle');
      expect(host.textContent).not.toContain(FAILED_KEY);
    });
  });

  it('a read-only teacher only sees why the wizard is not available', () => {
    const host = render({ canWrite: false });

    expect(host.textContent).toContain('courses.calibration.wizard.readOnlyTitle');
    expect(host.querySelector('generic-stepper')).toBeNull();
  });
});
