import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, Mock, vi } from 'vitest';

import { SystemSettingsService } from '../../../../../../core/config/system-settings';
import { createSystemSettingsStub } from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import {
  fakeHttpResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { InstitutionalGoldenSetsService } from '../../../12-golden-set-cases/data-access/institutional-golden-sets.service';
import { CalibrationProfileService } from '../../../12-golden-set-profile/data-access/calibration-profile.service';
import { CalibrationRunsService } from '../../../13-golden-set-runs/data-access/calibration-runs.service';
import { RubricTemplatesService } from '../../../21-rubric-templates/data-access/rubric-templates.service';
import { NewCasesModalComponent } from '../../../../../course-calibration/ui/new-cases-modal/new-cases-modal.component';
import { InstitutionalLaunchPageComponent } from './institutional-launch-page.component';

const TEMPLATES = [
  {
    id: 't1',
    name: 'Institucional',
    version: 2,
    state: 'PUBLISHED',
    dimensions: [
      { key: 'CLARITY', label: 'Claridad' },
      { key: 'AUTONOMY', label: 'Autonomía' },
    ],
  },
  { id: 't2', name: 'Borrador', version: 1, state: 'DRAFT', dimensions: [] },
  { id: 't3', name: 'Otra', version: 1, state: 'PUBLISHED', dimensions: [] },
];
const SETS = [
  { id: 'g1', name: 'Casos base', version: 1, state: 'PUBLISHED', cases: [{}, {}] },
  { id: 'g2', name: 'Casos nuevos', version: 2, state: 'PUBLISHED', cases: [{}] },
];
const run = (id: string, state: string, extra: Record<string, unknown> = {}) => ({
  id,
  state,
  rubric_version_id: 't1',
  golden_set_version_id: 'g1',
  model_deployment_id: 'd1',
  created_at: '2026-10-30T12:00:00Z',
  ...extra,
});

describe('InstitutionalLaunchPageComponent', () => {
  let fixture: ComponentFixture<InstitutionalLaunchPageComponent>;
  let page: InstitutionalLaunchPageComponent;
  let runs: { startRun: Mock; selectForCalibration: Mock; [key: string]: unknown };
  let profileApi: { configure: Mock; profileResource: () => unknown };
  let calls: string[];

  const WRITER = ['startInstitutionalCalibration', 'authorInstitutionalRubric'];

  function render(history: unknown[] = [], allowed: readonly string[] = WRITER): HTMLElement {
    calls = [];
    runs = {
      runsResource: () => fakeHttpResource<unknown>({ items: history }),
      runResource: () =>
        fakeHttpResource<unknown>({
          ...run('r1', 'PASSED'),
          errors_by_dimension: { CLARITY: 1.24, AUTONOMY: 3.1 },
        }),
      candidatesResource: () =>
        fakeHttpResource<unknown>({
          items: [
            { id: 'd1', credential_name: 'Anthropic', model_id: 'claude-sonnet-5-5' },
            { id: 'd2', credential_name: 'Groq', model_id: 'llama' },
          ],
        }),
      calibrationTargetResource: () => fakeHttpResource<unknown>({ id: 'd1' }),
      startRun: vi.fn(() => {
        calls.push('start');
        return of(run('r9', 'QUEUED'));
      }),
      selectForCalibration: vi.fn(() => {
        calls.push('select');
        return of(null);
      }),
    };
    profileApi = {
      profileResource: () =>
        fakeHttpResource<unknown>({ rubric_version_id: 't1', golden_set_version_id: 'g1' }),
      configure: vi.fn(() => {
        calls.push('profile');
        return of(undefined);
      }),
    };
    TestBed.configureTestingModule({
      imports: [InstitutionalLaunchPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: SystemSettingsService, useValue: createSystemSettingsStub() },
        provideRouter([]),
        {
          provide: PermissionsService,
          useValue: { can: (name: string) => allowed.includes(name) },
        },
        { provide: CalibrationRunsService, useValue: runs },
        { provide: CalibrationProfileService, useValue: profileApi },
        {
          provide: RubricTemplatesService,
          useValue: { templatesResource: () => fakeResource({ items: TEMPLATES }) },
        },
        {
          provide: InstitutionalGoldenSetsService,
          useValue: { goldenSetsResource: () => fakeResource({ items: SETS }) },
        },
      ],
    });
    fixture = TestBed.createComponent(InstitutionalLaunchPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => vi.restoreAllMocks());

  it('offers the published templates and cases and starts on the saved profile and model', () => {
    render();

    expect(page.rubricOptions().map(option => option.value)).toEqual(['t1', 't3']);
    expect(page.caseOptions().map(option => option.label)).toEqual([
      'Casos nuevos · v2 · 1 casos',
      'Casos base · v1 · 2 casos',
    ]);
    expect([page.rubricId(), page.casesId(), page.modelId()]).toEqual(['t1', 'g1', 'd1']);
  });

  it('launches straight away when the profile and the model did not change', () => {
    render();
    page.page.set(1);

    page.launch();

    expect(calls).toEqual(['start']);
    expect(page.detailOpen()).toBe(true);
    expect(page.page()).toBe(0);
  });

  it('saves the profile and the model first when the admin changed them', () => {
    render();
    page.rubricId.set('t3');
    page.modelId.set('d2');

    page.launch();

    expect(profileApi.configure).toHaveBeenCalledWith({
      rubricVersionId: 't3',
      goldenSetVersionId: 'g1',
    });
    expect(runs.selectForCalibration).toHaveBeenCalledWith('d2');
    expect(calls).toEqual(['profile', 'select', 'start']);
  });

  it('tells a read-only admin, disables the actions and never calls the back', () => {
    const host = render([run('r1', 'PASSED')], ['authorInstitutionalRubric']);

    expect(host.textContent).toContain('puede ver las calibraciones de la plataforma');
    const actions = [...host.querySelectorAll('button')].filter(button =>
      /Lanzar calibración|Casos de prueba nuevos/.test(button.textContent ?? ''),
    );
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.every(button => button.disabled)).toBe(true);
    page.launch();
    page.writeCases(3, 'manual');
    page.relaunchSelected();

    expect(calls).toEqual([]);
    expect(page.relaunchOpen()).toBe(false);
  });

  it('opens the new cases by hand, with the platform AI or with another AI, like a course', () => {
    render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    page.writeCases(4, 'platform');
    expect(navigate).toHaveBeenCalledWith(['/admin/llm/golden-set', 'new-cases'], {
      queryParams: { rubric: page.rubricId(), count: 4, who: 'platform' },
    });
  });

  it('offers the AI authors in the new cases dialog', () => {
    render();
    const modal = fixture.debugElement.query(By.directive(NewCasesModalComponent));
    expect((modal.componentInstance as NewCasesModalComponent).withAi()).toBe(true);
  });

  it('warns that the profile and the model were already saved when a later step fails', () => {
    render();
    page.rubricId.set('t3');
    runs.startRun.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'FORBIDDEN' } })),
    );

    page.launch();

    expect(page.launchError()).toContain('ya quedaron guardados');
  });

  it('explains a refused launch in plain words', () => {
    render();
    runs.startRun.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'CALIBRATION_VERSIONS_NOT_PUBLISHED' },
          }),
      ),
    );

    page.launch();

    expect(page.launchError()).toContain('ya no están publicados');
  });

<<<<<<< HEAD
  it('lets the admin pick how many runs show per page and keeps the page in range', () => {
=======
  it('lets the admin pick how many runs show per page and goes back to the first page', () => {
>>>>>>> origin/develop
    const history = Array.from({ length: 12 }, (_, index) => run(`r${index + 1}`, 'PASSED'));
    render(history);

    page.page.set(2);
    expect(page.rows()).toHaveLength(2);
    page.pageSize.set(10);
<<<<<<< HEAD
    expect(page.page()).toBe(1);
    expect(page.rows()).toHaveLength(2);
    page.page.set(0);
=======
    expect(page.page()).toBe(0);
>>>>>>> origin/develop
    expect(page.rows()).toHaveLength(10);
    page.pageSize.set(20);
    expect(page.rows()).toHaveLength(12);
  });

  it('pages the history by five and opens a run with its error per criterion', () => {
    const history = Array.from({ length: 7 }, (_, index) =>
      run(`r${index + 1}`, 'PASSED', { mae_final: 2.4 }),
    );
    render(history);

    expect(page.page()).toBe(0);
    expect(page.rows()).toHaveLength(5);
    page.page.set(1);
    expect(page.rows()).toHaveLength(2);
    page.page.set(0);
    expect(page.rows()).toHaveLength(5);
    expect(page.rows()[0]['rubric']).toBe('Institucional · v2');
    // 12:00 UTC is 09:00 in Córdoba, with the day and the year of SYS-03 and a 24-hour clock
    expect(page.rows()[0]['date']).toBe('30/10/2026 09:00');
    page.openRun('r1');
    // One institutional run, with its error per criterion.
    expect(page.detail()?.runs?.[0]?.byCriterion).toEqual([
      { key: 'AUTONOMY', points: 3.1, name: 'Autonomía' },
      { key: 'CLARITY', points: 1.2, name: 'Claridad' },
    ]);
  });
});
