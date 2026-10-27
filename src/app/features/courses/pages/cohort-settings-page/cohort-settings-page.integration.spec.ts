import {
  HttpErrorResponse,
  HttpResourceRef,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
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
  getCohortById =
    vi.fn<(id: string, options?: { quiet?: boolean }) => Observable<CourseCohortDetail>>();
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
              hasValue: () => false,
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
              hasValue: () => true,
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

    // The cohort shell shows the load error itself: the read skips the global toast.
    expect(service.getCohortById).toHaveBeenCalledExactlyOnceWith('cohort-1', { quiet: true });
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
        aiEnabled: true,
        authoringEnabled: payload.authoringEnabled,
      }),
    );
    await open();
    facade.setCohort({ ...cohort, aiEnabled: true, authoringEnabled: false });
    harness.detectChanges();

    const switches = section('ai').querySelectorAll<HTMLInputElement>('generic-switch input');
    expect(switches.length).toBe(2);
    expect(switches[0].checked).toBe(true);
    expect(switches[1].checked).toBe(false);
    expect(switches[1].disabled).toBe(false);

    switches[1].click();
    harness.detectChanges();
    expect(saveStatus()).toBe('Tenés 1 cambio sin guardar');
    expect(section('ai').textContent).toContain('Autoría: habilitada');

    saveBarButton('Guardar cambios').click();
    await settle();

    expect(service.updateCohortConfiguration).toHaveBeenCalledWith('cohort-1', {
      authoringEnabled: true,
    });
    expect(saveStatus()).toBe('Cambios guardados');
    expect(switches[0].checked).toBe(true);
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
    // It wipes the edits of every section, so it asks first.
    expect(saveStatus()).toBe('Tenés 2 cambios sin guardar');
    dialogButton('app-cohort-settings-form generic-confirm-modal', 'Descartar')!.click();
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

/**
 * Authoring and AI saves at the real HTTP boundary: the page must send only the changed
 * fields through the case converter and must never start a calibration request by itself.
 */
describe('CohortSettingsPageComponent (authoring HTTP boundary)', () => {
  let harness: RouterTestingHarness;
  let controller: HttpTestingController;
  let service: CoursesService;
  let facade: CohortContextFacade;

  const cohort: CourseCohortDetail = {
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'DRAFT',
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

  function switches(): HTMLInputElement[] {
    return [...section('ai').querySelectorAll<HTMLInputElement>('generic-switch input')];
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function open(overrides: Partial<CourseCohortDetail> = {}): Promise<void> {
    facade.setCohort({ ...cohort, ...overrides });
    facade.setMembership({
      courseCohortId: cohort.id,
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    await harness.navigateByUrl('/courses/cohort-1/settings', CohortSettingsPageComponent);
    await settle();
    await answerCohortReread(overrides);
  }

  /**
   * Answers the cohort reread the page starts on entry to refresh the calibration status.
   * Its detail also reads the teaching staff, so both reads are answered before the save
   * under test; anything else stays pending and fails the test through `controller.verify()`.
   */
  async function answerCohortReread(overrides: Partial<CourseCohortDetail> = {}): Promise<void> {
    const detail = { ...cohort, ...overrides };
    const reread = controller.expectOne('/api/course/course-cohorts/cohort-1');
    expect(reread.request.method).toBe('GET');
    reread.flush({
      id: detail.id,
      course_base_id: detail.courseBaseId,
      course_base_name: detail.courseBaseName,
      status: detail.status,
      start_date: detail.startDate,
      end_date: detail.endDate,
      professor_role: detail.professorRole,
      settings: detail.settings,
      ai_enabled: detail.aiEnabled,
      authoring_enabled: detail.authoringEnabled,
      calibration_status: detail.calibrationStatus,
    });

    for (const role of ['PROFESSOR', 'PROFESSOR_READ_ONLY']) {
      const staff = controller.expectOne(
        `/api/course/course-cohorts/cohort-1/participants?role=${role}&size=50`,
      );
      expect(staff.request.method).toBe('GET');
      staff.flush({ content: [] });
    }
    await settle();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'courses/:cohortId/settings', component: CohortSettingsPageComponent },
          { path: 'courses', component: GeneralPageStub },
        ]),
        CohortContextFacade,
        CoursesService,
        { provide: CohortFacade, useValue: { reload: vi.fn() } },
        {
          provide: ExternalGroupsService,
          useValue: {
            watch: () => ({
              hasValue: () => false,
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
              hasValue: () => true,
              isLoading: () => false,
              error: () => null,
              reload: vi.fn(),
            }),
          },
        },
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CoursesService);
    vi.spyOn(service, 'getCohortRosterResource').mockReturnValue({
      value: signal(undefined),
      isLoading: signal(false),
      error: signal<unknown>(null),
      reload: vi.fn(),
    } as unknown as HttpResourceRef<undefined>);
    // The Git section reads its own configuration; this boundary is about the cohort PATCH only.
    vi.spyOn(service, 'getCohortGitConfigResource').mockReturnValue({
      value: signal(undefined),
      hasValue: () => false,
      isLoading: signal(false),
      error: signal<unknown>(null),
      reload: vi.fn(),
    } as unknown as HttpResourceRef<undefined>);
    facade = TestBed.inject(CohortContextFacade);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    controller.verify();
    document.querySelectorAll('generic-confirm-modal').forEach(modal => modal.remove());
  });

  it('saves authoring only and applies the canonical response without a calibration request', async () => {
    await open({ aiEnabled: true, authoringEnabled: false });
    const authoring = switches()[1];
    expect(authoring.checked).toBe(false);

    authoring.click();
    harness.detectChanges();
    saveBarButton('Guardar cambios').click();

    const request = controller.expectOne('/api/course/course-cohorts/cohort-1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ authoring_enabled: true });
    controller.verify();

    request.flush({
      id: 'cohort-1',
      course_base_id: 'base-1',
      course_base_name: 'Programación IV',
      status: 'DRAFT',
      start_date: '2026-04-01',
      end_date: '2026-09-30',
      ai_enabled: true,
      authoring_enabled: true,
    });
    await settle();

    expect(facade.cohort()?.aiEnabled).toBe(true);
    expect(facade.cohort()?.authoringEnabled).toBe(true);
    expect(facade.cohort()?.endDate).toBe('2026-09-30');
    expect(saveStatus()).toBe('Cambios guardados');
    controller.verify();
  });

  it('keeps the authoring preference and calibration UX on an AI 202 response', async () => {
    await open({ aiEnabled: false, authoringEnabled: true, calibrationStatus: 'PENDING' });
    const ai = switches()[0];
    expect(ai.checked).toBe(false);

    ai.click();
    harness.detectChanges();
    saveBarButton('Guardar cambios').click();

    const request = controller.expectOne('/api/course/course-cohorts/cohort-1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ ai_enabled: true });
    controller.verify();

    request.flush(
      {
        id: 'cohort-1',
        course_base_id: 'base-1',
        course_base_name: 'Programación IV',
        status: 'DRAFT',
        start_date: '2026-04-01',
        end_date: '2026-07-31',
        ai_enabled: false,
        authoring_enabled: true,
        calibration_status: 'PENDING',
        next_step: 'calibrate',
      },
      { status: 202, statusText: 'Accepted' },
    );
    await settle();

    const page = harness.routeDebugElement!.componentInstance as CohortSettingsPageComponent;
    expect(page.aiEnabled()).toBe(false);
    expect(page.authoringEnabled()).toBe(true);
    expect(facade.authoringAvailable()).toBe(false);
    expect(page.calibrationRequirement()).toBe('unmet');
    expect(page.aiCalibrationHint()).toBe(
      'Sin una calibración aprobada, al guardar se registra el pedido de IA y se enciende cuando la calibración quede activa.',
    );
    expect(page.saveSuccess()).toBe(true);
    expect(page.saveError()).toBe('');
    expect(switches()[1].checked).toBe(true);
    controller.verify();
  });
});
