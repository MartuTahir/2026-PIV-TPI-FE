import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, Mock, vi } from 'vitest';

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
import { InstitutionalCalibrationHubPageComponent } from './institutional-calibration-hub-page.component';

const PROFILE = { rubric_version_id: 't1', golden_set_version_id: 'g1', configured_at: 'x' };
const EVALUATOR = { id: 'd1', credential_name: 'Anthropic', model_id: 'claude-sonnet-5-5' };

describe('InstitutionalCalibrationHubPageComponent', () => {
  let fixture: ComponentFixture<InstitutionalCalibrationHubPageComponent>;
  let navigate: Mock;

  function render(
    profile: unknown = PROFILE,
    evaluator: unknown = EVALUATOR,
    allowed: readonly string[] = [
      'viewAiRubricTemplates',
      'viewInstitutionalGoldenSet',
      'authorInstitutionalRubric',
      'startInstitutionalCalibration',
    ],
  ): HTMLElement {
    const profileResource = fakeHttpResource<unknown>(profile);
    if (profile instanceof HttpErrorResponse) profileResource.error.set(profile);
    TestBed.configureTestingModule({
      imports: [InstitutionalCalibrationHubPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: PermissionsService,
          useValue: { can: (name: string) => allowed.includes(name) },
        },
        {
          provide: CalibrationProfileService,
          useValue: { profileResource: () => profileResource },
        },
        {
          provide: RubricTemplatesService,
          useValue: {
            templatesResource: () =>
              fakeResource({ items: [{ id: 't1', name: 'Institucional', version: 2 }] }),
          },
        },
        {
          provide: InstitutionalGoldenSetsService,
          useValue: {
            goldenSetsResource: () =>
              fakeResource({ items: [{ id: 'g1', name: 'Casos base', version: 1 }] }),
          },
        },
        {
          provide: CalibrationRunsService,
          useValue: { activeEvaluatorResource: () => fakeHttpResource<unknown>(evaluator) },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as Mock;
    fixture = TestBed.createComponent(InstitutionalCalibrationHubPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const buttons = (host: HTMLElement): HTMLButtonElement[] => [
    ...host.querySelectorAll<HTMLButtonElement>('.option-action'),
  ];

  afterEach(() => vi.restoreAllMocks());

  it('shows the profile pair and the evaluator in use as the active calibration', () => {
    const host = render();

    expect(host.querySelector('h1')?.textContent).toContain('Calibración');
    expect(host.querySelector('generic-badge')?.textContent).toContain('Activa');
    expect(host.textContent).toContain('Institucional · v2 · Casos base · v1');
    expect(host.textContent).toContain('Anthropic · claude-sonnet-5-5');
    expect(host.textContent).not.toContain('Golden');
  });

  it('reads a missing profile as no calibration, not as a failure', () => {
    const host = render(new HttpErrorResponse({ status: 409 }), null);

    expect(host.querySelector('generic-badge')?.textContent).toContain('Inactiva');
    expect(host.textContent).toContain('No existe calibración');
  });

  it('builds with the teacher flow and opens the launch screen', () => {
    const host = render();
    const [manual, ai, external, launch] = buttons(host);
    const page = fixture.componentInstance;

    expect([manual, ai, external].some(button => button.disabled)).toBe(false);
    external.click();
    expect(page.startOpen()).toBe(true);
    expect(page.startMode()).toBe('external');
    page.start({ source: 'blank', baseId: null });
    expect(navigate).toHaveBeenCalledWith(['/admin/llm/golden-set', 'create'], {
      queryParams: { mode: 'external', from: undefined },
    });
    launch.click();
    expect(navigate).toHaveBeenCalledWith(['/admin/llm/golden-set', 'launch']);
  });

  it('asks for write access before building', () => {
    const [manual] = buttons(render(PROFILE, EVALUATOR, []));

    expect(manual.disabled).toBe(true);
  });

  it('keeps the launch screen open to an admin who can only read, for the history', () => {
    const [, , , launch] = buttons(
      render(PROFILE, EVALUATOR, ['viewAiRubricTemplates', 'authorInstitutionalRubric']),
    );

    expect(launch.disabled).toBe(false);
    launch.click();
    expect(navigate).toHaveBeenCalledWith(['/admin/llm/golden-set', 'launch']);
  });

  it('links the templates and the test cases, each one only with its permission', () => {
    const hrefs = (host: HTMLElement): (string | null)[] =>
      [...host.querySelectorAll('.page-links a')].map(link => link.getAttribute('href'));

    expect(hrefs(render())).toEqual([
      '/admin/llm/golden-set/rubric-templates',
      '/admin/llm/golden-set/cases',
    ]);
    fixture.destroy();
    TestBed.resetTestingModule();
    expect(hrefs(render(PROFILE, EVALUATOR, ['viewInstitutionalGoldenSet']))).toEqual([
      '/admin/llm/golden-set/cases',
    ]);
  });
});
