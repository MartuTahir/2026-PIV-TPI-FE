import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { unsavedChangesGuard } from '../../../challenges/data-access/unsaved-changes.guard';
import { CourseAlertsService } from '../../../notifications/data-access/services/course-alerts.service';
import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortFacade } from '../../data-access/cohort.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { UpdateCohortConfigurationRequest } from '../../data-access/cohort-settings.models';
import { CoursesService } from '../../data-access/courses.service';
import { CohortParametersPageComponent } from '../cohort-parameters-page/cohort-parameters-page.component';
import { CohortSettingsPageComponent } from './cohort-settings-page.component';
import { disclosureToggle, isDisclosureOpen } from '../../../../testing/disclosure.testing';

/**
 * Page-level tests for the settings screen: the real page, form, sections and kit
 * components behind the real router and leave guard, with only the HTTP services
 * stubbed. They drive the screen through the DOM, as a professor would.
 */
@Component({ standalone: true, template: '<p class="general-page">General</p>' })
class GeneralPageStub {}

class CoursesServiceStub {
  getCohortById = vi.fn<(id: string) => Observable<CourseCohortDetail>>();
  updateCohortConfiguration =
    vi.fn<
      (id: string, payload: UpdateCohortConfigurationRequest) => Observable<CourseCohortDetail>
    >();
  deactivateCourseCohort = vi.fn<(id: string) => Observable<void>>(() => of(undefined));
  archiveCourseCohort = vi.fn();
  activateCourseCohort = vi.fn();
  getCohortRosterResource = vi.fn(
    () =>
      ({
        value: signal(undefined),
        isLoading: signal(false),
        error: signal<unknown>(null),
        reload: vi.fn(),
      }) as unknown as HttpResourceRef<undefined>,
  );
  getCohortParametersResource = vi.fn(
    () =>
      ({
        value: signal(undefined),
        hasValue: () => false,
        isLoading: signal(false),
        error: signal<unknown>(null),
        reload: vi.fn(),
      }) as unknown as HttpResourceRef<undefined>,
  );
  getCohortGitConfigResource = vi.fn(
    () =>
      ({
        value: signal(undefined),
        hasValue: () => false,
        isLoading: signal(false),
        error: signal<unknown>(null),
        reload: vi.fn(),
      }) as unknown as HttpResourceRef<undefined>,
  );
  startCohortGithubInstallation = vi.fn();
}

describe('CohortSettingsPageComponent (integration)', () => {
  let harness: RouterTestingHarness;
  let router: Router;
  let service: CoursesServiceStub;
  let facade: CohortContextFacade;

  const cohort: CourseCohortDetail = {
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-04-01',
    endDate: '2026-07-31',
    professorRole: 'PROFESSOR',
    settings: { displayName: 'Comisión 1', maxStudents: 40, visibility: 'PRIVATE' },
  };

  function root(): HTMLElement {
    return harness.routeNativeElement!;
  }

  function section(id: string): HTMLElement {
    return root().querySelector<HTMLElement>(`app-cohort-settings-section[data-section="${id}"]`)!;
  }

  function saveStatus(): string {
    return root().querySelector('.save-status')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  function saveBarButton(label: string): HTMLButtonElement {
    return [...root().querySelectorAll<HTMLButtonElement>('.save-bar .actions button')].find(
      button => button.textContent?.includes(label),
    )!;
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    harness.detectChanges();
  }

  function displayNameInput(): HTMLInputElement {
    return section('general').querySelector<HTMLInputElement>('generic-input input')!;
  }

  function maxStudentsInput(): HTMLInputElement {
    return section('enrollment').querySelector<HTMLInputElement>('input[type="number"]')!;
  }

  function dialogButton(dialogClass: string, label: string): HTMLButtonElement | undefined {
    const dialog = document.querySelector(`${dialogClass} [role="alertdialog"]`);
    return [...(dialog?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(button =>
      button.textContent?.includes(label),
    );
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function open(
    canWrite = true,
    status: CourseCohortDetail['status'] = 'ACTIVE',
  ): Promise<void> {
    service.getCohortById.mockReturnValue(of({ ...cohort, status }));
    facade.setCohort({ ...cohort, status });
    facade.setMembership({
      courseCohortId: cohort.id,
      role: canWrite ? 'PROFESSOR' : 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite,
    });
    await harness.navigateByUrl('/courses/cohort-1/settings', CohortSettingsPageComponent);
    await settle();
  }

  beforeEach(async () => {
    service = new CoursesServiceStub();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([
          {
            path: 'courses/:cohortId/settings',
            canDeactivate: [unsavedChangesGuard],
            component: CohortSettingsPageComponent,
          },
          { path: 'courses/:cohortId/settings/calibration', component: GeneralPageStub },
          { path: 'courses/:cohortId/general', component: GeneralPageStub },
          { path: 'courses/:cohortId/parameters', component: CohortParametersPageComponent },
          { path: 'courses', component: GeneralPageStub },
        ]),
        CohortContextFacade,
        { provide: CoursesService, useValue: service },
        { provide: CohortFacade, useValue: { reload: vi.fn() } },
        {
          provide: ExternalGroupsService,
          useValue: {
            watch: () => ({
              isLoading: signal(false),
              error: signal<unknown>(null),
              value: signal(undefined),
            }),
            save: vi.fn(() => of(undefined)),
            createBindCode: vi.fn(() => of({ deepLink: '', expiresAt: '' })),
          },
        },
        {
          provide: CourseAlertsService,
          useValue: {
            createRulesResource: () => ({
              value: () => [],
              isLoading: () => false,
              error: () => null,
              reload: vi.fn(),
            }),
          },
        },
      ],
    });
    facade = TestBed.inject(CohortContextFacade);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    document.querySelectorAll('generic-confirm-modal').forEach(modal => modal.remove());
  });

  it('rereads calibration when returning from another child route', async () => {
    await open(true, 'DRAFT');
    await harness.navigateByUrl('/courses/cohort-1/settings/calibration');
    service.getCohortById.mockClear();
    service.getCohortById.mockReturnValueOnce(
      of({ ...cohort, status: 'DRAFT', aiEnabled: true, calibrationStatus: 'APPROVED' }),
    );

    const approved = await harness.navigateByUrl(
      '/courses/cohort-1/settings',
      CohortSettingsPageComponent,
    );
    await settle();

    expect(service.getCohortById).toHaveBeenCalledExactlyOnceWith('cohort-1');
    expect(approved.calibrationRequirement()).toBe('met');
    expect(approved.aiCalibrationHint()).toBe('');

    await harness.navigateByUrl('/courses/cohort-1/settings/calibration');
    service.getCohortById.mockReturnValueOnce(
      of({ ...cohort, status: 'DRAFT', aiEnabled: true, calibrationStatus: 'PENDING' }),
    );
    const suspended = await harness.navigateByUrl(
      '/courses/cohort-1/settings',
      CohortSettingsPageComponent,
    );
    await settle();

    expect(service.getCohortById).toHaveBeenCalledTimes(2);
    expect(suspended.calibrationRequirement()).toBe('unmet');
    expect(suspended.aiCalibrationHint()).toContain('calibración');
  });

  it('treats an accepted AI request as saved while waiting for calibration', async () => {
    service.updateCohortConfiguration.mockReturnValueOnce(
      of({
        ...cohort,
        aiEnabled: false,
        calibrationStatus: 'PENDING',
        aiRequestedAt: '2026-10-24T05:20:15Z',
        nextStep: 'calibrate',
      }),
    );
    await open();
    facade.setCohort({ ...cohort, aiEnabled: false, calibrationStatus: 'PENDING' });
    await settle();
    disclosureToggle(section('ai'))!.click();
    const aiSwitch = section('ai').querySelector<HTMLInputElement>('generic-switch input');
    aiSwitch!.click();
    await settle();
    expect(saveStatus()).toContain('1 cambio sin guardar');
    saveBarButton('Guardar cambios').click();
    await settle();
    const settings = harness.routeDebugElement!.componentInstance as CohortSettingsPageComponent;
    expect(facade.cohort()?.aiEnabled).toBe(false);
    expect(settings.aiRequested()).toBe(true);
    expect(saveStatus()).toBe('Cambios guardados');
    expect(saveBarButton('Guardar cambios').disabled).toBe(true);
    expect(aiSwitch?.checked).toBe(true);
    expect(section('ai').textContent).toContain('Pedido de IA registrado');
    expect(disclosureToggle(section('ai'))?.textContent).toContain('Pedido de IA pendiente');

    aiSwitch!.click();
    await settle();
    service.updateCohortConfiguration.mockReturnValueOnce(
      of({
        ...cohort,
        aiEnabled: false,
        calibrationStatus: 'PENDING',
        aiRequestedAt: null,
      }),
    );
    saveBarButton('Guardar cambios').click();
    await settle();
    expect(service.updateCohortConfiguration).toHaveBeenLastCalledWith('cohort-1', {
      aiEnabled: false,
    });
    expect(facade.cohort()?.aiRequestedAt).toBeNull();
    expect(saveStatus()).toBe('Cambios guardados');
    expect(saveBarButton('Guardar cambios').disabled).toBe(true);
  });

  it('marks the edited section and counts the change in the save bar', async () => {
    await open();
    expect(saveStatus()).toBe('Sin cambios');
    expect(saveBarButton('Guardar cambios').disabled).toBe(true);

    type(displayNameInput(), 'Comisión 2');

    expect(section('general').classList).toContain('is-modified');
    expect(section('schedule').classList).not.toContain('is-modified');
    expect(section('general').querySelector('.tpi-disc-sum')?.textContent).toContain('Modificado');
    expect(saveStatus()).toBe('Tenés 1 cambio sin guardar');
    expect(saveBarButton('Guardar cambios').disabled).toBe(false);
    expect(saveBarButton('Descartar').disabled).toBe(false);
  });

  it('saves only the edited fields and goes back to no changes', async () => {
    service.updateCohortConfiguration.mockImplementation((_id, payload) =>
      of({
        ...cohort,
        settings: { ...cohort.settings, ...(payload.settings as Record<string, unknown>) },
      }),
    );
    await open();
    type(displayNameInput(), 'Comisión 2');

    saveBarButton('Guardar cambios').click();
    await settle();

    expect(service.updateCohortConfiguration).toHaveBeenCalledWith('cohort-1', {
      settings: { displayName: 'Comisión 2' },
    });
    expect(saveStatus()).toBe('Cambios guardados');
    expect(section('general').classList).not.toContain('is-modified');
    expect(saveBarButton('Guardar cambios').disabled).toBe(true);
  });

  it('saves an authoring-only change from the AI section without changing AI', async () => {
    service.updateCohortConfiguration.mockImplementation((_id, payload) =>
      of({
        ...cohort,
        aiEnabled: false,
        authoringEnabled: payload.authoringEnabled,
      }),
    );
    await open();
    facade.setCohort({ ...cohort, aiEnabled: false, authoringEnabled: false });
    harness.detectChanges();

    const switches = section('ai').querySelectorAll<HTMLInputElement>('generic-switch input');
    expect(switches.length).toBe(2);
    expect(switches[0].checked).toBe(false);
    expect(switches[1].checked).toBe(false);

    switches[1].click();
    harness.detectChanges();
    expect(saveStatus()).toBe('Tenés 1 cambio sin guardar');
    expect(section('ai').textContent).toContain('Autoría: requiere IA');

    saveBarButton('Guardar cambios').click();
    await settle();

    expect(service.updateCohortConfiguration).toHaveBeenCalledWith('cohort-1', {
      authoringEnabled: true,
    });
    expect(saveStatus()).toBe('Cambios guardados');
    expect(switches[0].checked).toBe(false);
    expect(switches[1].checked).toBe(true);
  });

  it('opens the closed section with the invalid field instead of saving', async () => {
    await open();
    expect(isDisclosureOpen(section('enrollment'))).toBe(false);

    type(maxStudentsInput(), '999');
    expect(section('enrollment').classList).toContain('is-invalid');

    saveBarButton('Guardar cambios').click();
    await settle();

    expect(service.updateCohortConfiguration).not.toHaveBeenCalled();
    expect(isDisclosureOpen(section('enrollment'))).toBe(true);
    expect(saveStatus()).not.toContain('cambio sin guardar');
  });

  it('keeps the edits and explains the problem when the backend rejects them', async () => {
    service.updateCohortConfiguration.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 400 })),
    );
    await open();
    type(displayNameInput(), 'Comisión 2');

    saveBarButton('Guardar cambios').click();
    await settle();

    expect(root().querySelector('.save-status')?.classList).toContain('is-error');
    expect(displayNameInput().value).toBe('Comisión 2');
    expect(section('general').classList).toContain('is-modified');
  });

  it('discards every change from the save bar', async () => {
    await open();
    type(displayNameInput(), 'Comisión 2');
    type(maxStudentsInput(), '30');
    expect(saveStatus()).toBe('Tenés 2 cambios sin guardar');

    saveBarButton('Descartar').click();
    await settle();

    expect(saveStatus()).toBe('Sin cambios');
    expect(displayNameInput().value).toBe('Comisión 1');
  });

  it('asks before leaving with changes and leaves once confirmed', async () => {
    await open();
    type(displayNameInput(), 'Comisión 2');

    const navigation = router.navigateByUrl('/courses/cohort-1/general');
    await settle();

    expect(await navigation).toBe(false);
    expect(router.url).toBe('/courses/cohort-1/settings');
    dialogButton('generic-confirm-modal.leave-confirmation', 'Salir sin guardar')!.click();
    await settle();
    await settle();

    expect(router.url).toBe('/courses/cohort-1/general');
  });

  it('stays on the page with the edits when the user keeps editing', async () => {
    await open();
    type(displayNameInput(), 'Comisión 2');

    await router.navigateByUrl('/courses/cohort-1/general');
    await settle();
    dialogButton('generic-confirm-modal.leave-confirmation', 'Seguir editando')!.click();
    await settle();

    expect(router.url).toBe('/courses/cohort-1/settings');
    expect(displayNameInput().value).toBe('Comisión 2');
  });

  it('leaves without asking when nothing changed', async () => {
    await open();

    expect(await router.navigateByUrl('/courses/cohort-1/general')).toBe(true);
    expect(router.url).toBe('/courses/cohort-1/general');
  });

  it('moves to the parameters tab without asking when nothing changed', async () => {
    await open();

    expect(await router.navigateByUrl('/courses/cohort-1/parameters')).toBe(true);
    await settle();

    expect(root().querySelector('app-cohort-parameters-editor')).toBeTruthy();
    expect(root().querySelector('app-cohort-settings-form')).toBeNull();
  });

  it('asks before moving to the parameters tab with pending settings', async () => {
    await open();
    type(displayNameInput(), 'Comisión 2');

    expect(await router.navigateByUrl('/courses/cohort-1/parameters')).toBe(false);
    await settle();
    dialogButton('generic-confirm-modal.leave-confirmation', 'Salir sin guardar')!.click();
    await settle();
    await settle();

    expect(router.url).toBe('/courses/cohort-1/parameters');
    expect(root().querySelector('app-cohort-parameters-editor')).toBeTruthy();
  });

  it('runs the danger zone actions on their own, apart from the global save', async () => {
    await open();
    type(displayNameInput(), 'Comisión 2');
    const remove = [...section('danger').querySelectorAll<HTMLButtonElement>('button')].find(
      button => button.textContent?.includes('Dar de baja'),
    )!;

    remove.click();
    await settle();
    dialogButton('generic-confirm-modal:not(.leave-confirmation)', 'Dar de baja curso')!.click();
    await settle();
    await settle();

    expect(service.deactivateCourseCohort).toHaveBeenCalledWith('cohort-1');
    expect(service.updateCohortConfiguration).not.toHaveBeenCalled();
    expect(router.url).toBe('/courses');
  });

  it('shows no save bar and never asks to leave while read-only', async () => {
    await open(false);

    expect(root().querySelector('.save-bar')).toBeNull();
    expect(await router.navigateByUrl('/courses/cohort-1/general')).toBe(true);
  });

  it('shows no save bar for an archived course', async () => {
    await open(true, 'ARCHIVED');

    expect(root().querySelector('.save-bar')).toBeNull();
  });
});
