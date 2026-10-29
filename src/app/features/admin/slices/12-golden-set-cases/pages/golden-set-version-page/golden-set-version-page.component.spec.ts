import { signal } from '@angular/core';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  GoldenSetCase,
  GoldenSetDetail,
} from '../../../../../course-calibration/data-access/calibration.models';
import { llmProblem } from '../../../../../course-calibration/data-access/calibration-error.testing';
import {
  FakeResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { InstitutionalGoldenSetsService } from '../../data-access/institutional-golden-sets.service';
import { GoldenSetVersionPageComponent } from './golden-set-version-page.component';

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
  return { id: 'gs1', family_id: 'f1', name: 'Institucional', version: 1, state, cases };
}

describe('GoldenSetVersionPageComponent', () => {
  let fixture: ComponentFixture<GoldenSetVersionPageComponent>;
  let page: GoldenSetVersionPageComponent;
  let resource: FakeResource<GoldenSetDetail | undefined>;
  let service: {
    deleteCase: ReturnType<typeof vi.fn>;
    publish: ReturnType<typeof vi.fn>;
    nextVersion: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.fn>;

  const writeGranted = signal(true);

  beforeEach(() => writeGranted.set(true));

  function render(version: GoldenSetDetail): HTMLElement {
    resource = fakeResource<GoldenSetDetail | undefined>(version);
    service = {
      deleteCase: vi.fn(() => of(undefined)),
      publish: vi.fn(() => of(undefined)),
      nextVersion: vi.fn(() => of({ ...version, id: 'gs2', version: 2, state: 'DRAFT' })),
    };
    toast = { success: vi.fn() };
    TestBed.configureTestingModule({
      imports: [GoldenSetVersionPageComponent],
      providers: [
        provideFakeI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => writeGranted() } },
        provideRouter([]),
        {
          provide: InstitutionalGoldenSetsService,
          useValue: {
            ...service,
            detailResource: (): FakeResource<GoldenSetDetail | undefined> => resource,
          },
        },
        { provide: ToastService, useValue: toast },
      ],
    });
    navigate = vi.fn(() => Promise.resolve(true));
    TestBed.inject(Router).navigateByUrl = navigate as unknown as Router['navigateByUrl'];
    fixture = TestBed.createComponent(GoldenSetVersionPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('versionId', 'gs1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders a draft read-only and rejects publish/remove handlers without write permission', () => {
    const host = render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    writeGranted.set(false);
    fixture.detectChanges();
    expect(page.editable()).toBe(false);
    expect(host.querySelector('a[href$="/new"]')).toBeNull();
    page.requestPublish();
    page.askRemove(goldenCase(0));
    page.confirmPending();
    expect(page.confirmOpen()).toBe(false);
    expect(service.publish).not.toHaveBeenCalled();
    expect(service.deleteCase).not.toHaveBeenCalled();
  });

  it('cancels a pending publication when write permission is revoked', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    page.requestPublish();
    expect(page.confirmOpen()).toBe(true);
    writeGranted.set(false);
    page.confirmPending();
    expect(service.publish).not.toHaveBeenCalled();
    expect(page.confirmOpen()).toBe(false);
  });

  it('does not create the next version without write permission', () => {
    render(detail('PUBLISHED', [goldenCase(0)]));
    writeGranted.set(false);
    page.createNextVersion();
    expect(page.canCreateNext()).toBe(false);
    expect(service.nextVersion).not.toHaveBeenCalled();
  });

  it('lists the cases with whether each has every reference score', () => {
    const host = render(detail('DRAFT', [goldenCase(0), goldenCase(1, false)]));

    expect(host.querySelectorAll('li.case').length).toBe(2);
    expect(host.textContent).toContain('Pregunta 0');
    expect(host.textContent).toContain('courses.calibration.goldenSetEditor.scoresComplete');
    expect(host.textContent).toContain('courses.calibration.goldenSetEditor.scoresMissing');
    expect(page.incomplete()).toBe(1);
    expect(page.casesBase()).toBe('/admin/llm/golden-set/cases/gs1/cases');
  });

  it('does not publish with fewer than 3 cases or while a case is missing scores', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1)]));
    page.requestPublish();
    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.caseCount');

    resource.value.set(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2, false)]));
    page.requestPublish();
    expect(page.problem()).toBe('courses.calibration.goldenSetEditor.errors.incompleteScores');

    expect(page.confirmOpen()).toBe(false);
    expect(service.publish).not.toHaveBeenCalled();
  });

  it('publishing is confirmed, because it expires the institutional calibrations', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));

    page.requestPublish();
    expect(page.confirmOpen()).toBe(true);
    expect(service.publish).not.toHaveBeenCalled();

    page.confirmPending();

    expect(service.publish).toHaveBeenCalledWith('gs1');
    expect(toast.success).toHaveBeenCalledWith('admin.goldenSetCases.version.published');
    expect(resource.reload).toHaveBeenCalled();
  });

  it('removing a case is confirmed as destructive and then the version refreshes', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1)]));

    page.askRemove(goldenCase(1));
    expect(page.removing()?.id).toBe('case-1');

    page.cancelPending();
    expect(service.deleteCase).not.toHaveBeenCalled();

    page.askRemove(goldenCase(1));
    page.confirmPending();

    expect(service.deleteCase).toHaveBeenCalledWith('gs1', 'case-1');
    expect(resource.reload).toHaveBeenCalled();
  });

  it('a 409 says the version changed under the admin; a 403 that they cannot', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    service.publish.mockReturnValue(throwError(() => llmProblem(409)));
    page.requestPublish();
    page.confirmPending();
    expect(page.problem()).toBe('admin.goldenSetCases.errors.stale');

    service.publish.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    page.requestPublish();
    page.confirmPending();
    expect(page.problem()).toBe('admin.goldenSetCases.errors.forbidden');
  });

  it('a published version is read-only and offers the next version', () => {
    const host = render(detail('PUBLISHED', [goldenCase(0), goldenCase(1), goldenCase(2)]));

    expect(page.editable()).toBe(false);
    expect(host.textContent).toContain('courses.calibration.goldenSetEditor.readOnlyPublished');
    expect(host.textContent).toContain('courses.calibration.goldenSetEditor.createNext');

    page.createNextVersion();

    expect(service.nextVersion).toHaveBeenCalledWith('gs1');
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/cases/gs2');
  });

  it('a superseded version reads as superseded, not as published', () => {
    const host = render(detail('SUPERSEDED', [goldenCase(0), goldenCase(1), goldenCase(2)]));

    expect(page.tone()).toBe('neutral');
    expect(host.textContent).toContain('admin.goldenSetCases.version.readOnlySuperseded');
    expect(host.textContent).not.toContain('goldenSetEditor.readOnlyPublished');
    expect(page.canCreateNext()).toBe(false);
  });

  it('a confirmation while another action runs keeps the dialog open', () => {
    render(detail('DRAFT', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    const inFlight = new Subject<void>();
    service.deleteCase.mockReturnValue(inFlight);
    page.askRemove(goldenCase(0));
    page.confirmPending();
    expect(page.busy()).toBe(true);

    page.askRemove(goldenCase(1));
    page.confirmPending();

    expect(page.confirmOpen()).toBe(true);
    expect(service.deleteCase).toHaveBeenCalledTimes(1);

    inFlight.next();
    page.confirmPending();
    expect(service.deleteCase).toHaveBeenLastCalledWith('gs1', 'case-1');
  });

  it('a 409 on the next version says the family may already have a draft', () => {
    render(detail('PUBLISHED', [goldenCase(0), goldenCase(1), goldenCase(2)]));
    service.nextVersion.mockReturnValue(throwError(() => llmProblem(409)));

    page.createNextVersion();

    expect(page.problem()).toBe('admin.goldenSetCases.errors.nextConflict');
  });

  it('offers one add-case action: the empty state one until the version has cases', () => {
    const host = render(detail('DRAFT', []));
    const addCase = `a[href="${page.casesBase()}/new"]`;

    expect(host.querySelectorAll(addCase).length).toBe(1);
    expect(host.querySelector(`generic-empty-state ${addCase}`)).not.toBeNull();

    resource.value.set(detail('DRAFT', [goldenCase(0)]));
    fixture.detectChanges();

    expect(host.querySelectorAll(addCase).length).toBe(1);
    expect(host.querySelector(`.actions ${addCase}`)).not.toBeNull();
  });

  it('a failed load offers a retry', () => {
    const host = render(detail('DRAFT', []));
    resource.value.set(undefined);
    resource.error.set(new Error('down'));
    fixture.detectChanges();

    expect(host.textContent).toContain('admin.goldenSetCases.version.loadError');
    host.querySelector<HTMLButtonElement>('generic-empty-state button')?.click();
    expect(resource.reload).toHaveBeenCalled();
  });

  it('a version that does not exist (404) says so and leads back, without a retry', () => {
    const host = render(detail('DRAFT', []));
    resource.value.set(undefined);
    resource.error.set(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();

    expect(host.textContent).toContain('admin.goldenSetCases.version.notFound');
    expect(host.textContent).not.toContain('admin.goldenSetCases.version.loadError');
    expect(host.querySelector('generic-empty-state button')).toBeNull();
    const back = host.querySelector<HTMLAnchorElement>('generic-empty-state a');
    expect(back?.getAttribute('href')).toBe('/admin/llm/golden-set/cases');
  });
});
