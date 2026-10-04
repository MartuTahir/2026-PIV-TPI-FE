import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpResourceRef,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Observable, Subject } from 'rxjs';

import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import {
  Capability,
  PermissionsService,
} from '../../../../../../core/services/permissions.service';

import {
  ReportConfig,
  ReportMetric,
  ReportRunRequest,
  ReportRunResponse,
  ReportTemplate,
} from '../../../../data-access/reports.models';
import { ReportBuilderService } from '../../data-access/report-builder.service';
import { ReportConfigFormComponent } from '../../ui/report-config-form/report-config-form.component';
import {
  RUN_FAILED_MESSAGE,
  ReportBuilderPageComponent,
  SAVE_FAILED_MESSAGE,
} from './report-builder-page.component';

/** The slice of an HttpResourceRef the page reads, backed by writable signals. */
interface FakeResource<T> {
  value: WritableSignal<T | undefined>;
  isLoading: WritableSignal<boolean>;
  error: WritableSignal<unknown>;
  /** Like the real resource: true only with a value and no error. */
  hasValue: () => boolean;
  reload: () => boolean;
  reloads: number;
}

function fakeResource<T>(value?: T): FakeResource<T> {
  const resource: FakeResource<T> = {
    value: signal<T | undefined>(value),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    hasValue: () => resource.value() !== undefined && !resource.error(),
    reloads: 0,
    reload: () => {
      resource.reloads += 1;
      return true;
    },
  };
  return resource;
}

class ReportBuilderServiceStub {
  readonly metrics = fakeResource<ReportMetric[]>(['APPROVAL_RATE']);
  readonly run = fakeResource<ReportRunResponse>();
  readonly templates = fakeResource<ReportTemplate[]>([]);
  runRequestFn: (() => ReportRunRequest | undefined) | undefined;
  readonly savedTemplates: ReportTemplate[] = [];
  /** Completes or fails the pending save, as the test decides. */
  saveResult = new Subject<ReportTemplate>();

  templatesResource(): HttpResourceRef<ReportTemplate[] | undefined> {
    return this.templates as unknown as HttpResourceRef<ReportTemplate[] | undefined>;
  }

  saveTemplate(template: ReportTemplate): Observable<ReportTemplate> {
    this.savedTemplates.push(template);
    return this.saveResult;
  }

  metricsResource(): HttpResourceRef<ReportMetric[] | undefined> {
    return this.metrics as unknown as HttpResourceRef<ReportMetric[] | undefined>;
  }

  runResource(
    request: () => ReportRunRequest | undefined,
  ): HttpResourceRef<ReportRunResponse | undefined> {
    this.runRequestFn = request;
    return this.run as unknown as HttpResourceRef<ReportRunResponse | undefined>;
  }
}

const CONFIG: ReportConfig = {
  courseId: 'CURS-2W2',
  metrics: ['APPROVAL_RATE'],
  groupBy: [],
  riskLevels: [],
  from: '2026-09-01',
  to: '2026-09-30',
};

const RESPONSE: ReportRunResponse = {
  metrics: ['APPROVAL_RATE'],
  groupBy: [],
  rows: [{ dimensions: {}, values: { APPROVAL_RATE: 75 } }],
  unavailableMetrics: [],
  page: 0,
  size: 50,
  totalElements: 1,
  freshness: { asOf: '2026-10-01T12:00:00Z', stale: false, thresholdMinutes: 15, sources: [] },
};

describe('ReportBuilderPageComponent', () => {
  let fixture: ComponentFixture<ReportBuilderPageComponent>;
  let component: ReportBuilderPageComponent;
  let service: ReportBuilderServiceStub;

  async function render(isAdmin: boolean): Promise<void> {
    service = new ReportBuilderServiceStub();
    await TestBed.configureTestingModule({
      imports: [ReportBuilderPageComponent],
      providers: [
        { provide: ReportBuilderService, useValue: service },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: Capability): boolean => isAdmin && capability === 'editGlobalConfig',
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportBuilderPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const text = (): string => {
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  };

  it('requiresCourse_admin_isFalse', async () => {
    // GIVEN / WHEN
    await render(true);

    // THEN: ADMIN may read the whole platform
    expect(component.requiresCourse).toBe(false);
  });

  it('requiresCourse_nonAdmin_isTrue', async () => {
    // GIVEN / WHEN
    await render(false);

    // THEN
    expect(component.requiresCourse).toBe(true);
  });

  it('render_onLoad_runsNothingUntilTheUserAsks', async () => {
    // GIVEN / WHEN
    await render(true);

    // THEN
    expect(service.runRequestFn?.()).toBeUndefined();
    expect(text()).toContain('Reportes dinámicos');
  });

  it('render_catalogLoading_showsTheSpinner', async () => {
    // GIVEN
    await render(true);

    // WHEN
    service.metrics.isLoading.set(true);
    fixture.detectChanges();

    // THEN: the spinner replaces the form until the catalog arrives
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-spinner')).not.toBeNull();
    expect(element.querySelector('app-report-config-form')).toBeNull();
  });

  it('render_catalogFailed_offersARetry', async () => {
    // GIVEN
    await render(true);
    service.metrics.error.set(new Error('down'));
    fixture.detectChanges();
    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
    ).find(button => button.textContent?.includes('Reintentar')) as HTMLElement;

    // WHEN
    retry.querySelector('button')?.click();

    // THEN
    expect(text()).toContain('No se pudo cargar el catálogo de métricas');
    expect(service.metrics.reloads).toBe(1);
  });

  it('render_emptyCatalog_showsTheEmptyState', async () => {
    // GIVEN
    await render(true);

    // WHEN
    service.metrics.value.set([]);

    // THEN
    expect(text()).toContain('Sin métricas disponibles');
  });

  it('onConfigSubmitted_validConfig_runsTheFirstPageWithoutTemplate', async () => {
    // GIVEN
    await render(true);

    // WHEN
    component.onConfigSubmitted(CONFIG);

    // THEN
    expect(service.runRequestFn?.()).toEqual({
      templateId: null,
      config: CONFIG,
      page: 0,
      size: 50,
    });
  });

  it('onPageRequested_afterARun_keepsTheConfigAndChangesThePage', async () => {
    // GIVEN
    await render(true);
    component.onConfigSubmitted(CONFIG);

    // WHEN
    component.onPageRequested(3);

    // THEN
    expect(service.runRequestFn?.()).toEqual({
      templateId: null,
      config: CONFIG,
      page: 3,
      size: 50,
    });
  });

  it('onPageRequested_beforeAnyRun_runsNothing', async () => {
    // GIVEN
    await render(true);

    // WHEN
    component.onPageRequested(1);

    // THEN
    expect(service.runRequestFn?.()).toBeUndefined();
  });

  it('render_runResult_showsTheResults', async () => {
    // GIVEN
    await render(true);

    // WHEN
    service.run.value.set(RESPONSE);
    fixture.detectChanges();

    // THEN
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-report-results'),
    ).not.toBeNull();
  });

  it('runError_backendErrorApi_showsItsMessage', async () => {
    // GIVEN
    await render(true);

    // WHEN
    service.run.error.set(
      new HttpErrorResponse({
        status: 400,
        error: { status: 400, error: 'Bad Request', message: 'The period is longer than allowed' },
      }),
    );

    // THEN
    expect(component.runError()).toBe('The period is longer than allowed');
    expect(text()).toContain('The period is longer than allowed');
  });

  it('runError_withoutErrorApiBody_usesTheGenericMessage', async () => {
    // GIVEN
    await render(true);

    // WHEN
    service.run.error.set(new HttpErrorResponse({ status: 0 }));

    // THEN
    expect(component.runError()).toBe(RUN_FAILED_MESSAGE);
  });

  it('runError_withoutError_isNull', async () => {
    // GIVEN / WHEN
    await render(true);

    // THEN
    expect(component.runError()).toBeNull();
  });

  const TEMPLATE: ReportTemplate = {
    id: 7,
    name: 'Aprobación semanal',
    courseId: 'CURS-2W2',
    config: CONFIG,
    favorite: true,
  };

  it('render_templatesLoading_showsTheSpinnerInTheTemplatesCard', async () => {
    // GIVEN
    await render(true);

    // WHEN
    service.templates.isLoading.set(true);
    fixture.detectChanges();

    // THEN
    expect((fixture.nativeElement as HTMLElement).querySelector('app-report-templates')).toBeNull();
    expect(text()).toContain('Mis plantillas');
  });

  it('render_templatesFailed_offersARetry', async () => {
    // GIVEN
    await render(true);
    service.templates.error.set(new Error('down'));
    fixture.detectChanges();
    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
    ).find(button => button.textContent?.includes('Reintentar')) as HTMLElement;

    // WHEN
    retry.querySelector('button')?.click();

    // THEN
    expect(text()).toContain('No se pudieron cargar tus plantillas');
    expect(service.templates.reloads).toBe(1);
  });

  it('onTemplateApplied_sameTemplateTwice_refillsTheFormEachTime', async () => {
    // GIVEN
    await render(true);
    component.onTemplateApplied(TEMPLATE);
    const first = component.formPreset();

    // WHEN
    component.onTemplateApplied(TEMPLATE);

    // THEN: equal content but a new object, so the form resets again
    expect(component.formPreset()).toEqual(CONFIG);
    expect(component.formPreset()).not.toBe(first);
  });

  it('onTemplateRunRequested_savedTemplate_runsItByIdWithoutConfig', async () => {
    // GIVEN
    await render(true);

    // WHEN
    component.onTemplateRunRequested(TEMPLATE);

    // THEN
    expect(service.runRequestFn?.()).toEqual({ templateId: 7, config: null, page: 0, size: 50 });
  });

  it('onPageRequested_afterATemplateRun_keepsTheTemplateId', async () => {
    // GIVEN
    await render(true);
    component.onTemplateRunRequested(TEMPLATE);

    // WHEN
    component.onPageRequested(2);

    // THEN: the next page is still the template's, with no inline config
    expect(service.runRequestFn?.()).toEqual({ templateId: 7, config: null, page: 2, size: 50 });
  });

  it('onTemplateApplied_thenSubmit_runsInlineNotByTemplate', async () => {
    // GIVEN: a template that already ran by id is then loaded into the form
    await render(true);
    component.onTemplateRunRequested(TEMPLATE);
    component.onTemplateApplied(TEMPLATE);
    fixture.detectChanges();
    const form = fixture.debugElement.query(By.directive(ReportConfigFormComponent))
      .componentInstance as ReportConfigFormComponent;

    // WHEN: the user edits the loaded definition and runs it
    form.toggleDimension('WEEK', true);
    form.submit();

    // THEN: the edited definition runs inline, the saved template is not run again
    expect(service.runRequestFn?.()).toEqual({
      templateId: null,
      config: { ...CONFIG, groupBy: ['WEEK'] },
      page: 0,
      size: 50,
    });
  });

  it('onTemplateRunRequested_templateWithoutId_runsNothing', async () => {
    // GIVEN
    await render(true);

    // WHEN
    component.onTemplateRunRequested({ ...TEMPLATE, id: null });

    // THEN
    expect(service.runRequestFn?.()).toBeUndefined();
  });

  it('onTemplateSaveRequested_backendSaves_confirmsAndReloadsTheList', async () => {
    // GIVEN
    await render(true);

    // WHEN
    component.onTemplateSaveRequested({
      name: 'Aprobación semanal',
      favorite: true,
      config: CONFIG,
    });
    const savingWhilePending = component.saving();
    service.saveResult.next(TEMPLATE);

    // THEN
    expect(savingWhilePending).toBe(true);
    expect(service.savedTemplates).toEqual([{ ...TEMPLATE, id: null }]);
    expect(component.saving()).toBe(false);
    expect(component.saveMessage()).toBe('Plantilla «Aprobación semanal» guardada.');
    expect(service.templates.reloads).toBe(1);
  });

  it('onTemplateSaveRequested_backendRejects_showsTheErrorApiMessage', async () => {
    // GIVEN
    await render(true);

    // WHEN
    component.onTemplateSaveRequested({ name: 'X', favorite: false, config: CONFIG });
    service.saveResult.error(
      new HttpErrorResponse({ status: 400, error: { message: 'Template name already used' } }),
    );

    // THEN
    expect(component.saving()).toBe(false);
    expect(component.saveError()).toBe('Template name already used');
    expect(text()).toContain('Template name already used');
    expect(service.templates.reloads).toBe(0);
  });

  it('onTemplateSaveRequested_networkFailure_usesTheGenericMessage', async () => {
    // GIVEN
    await render(true);

    // WHEN
    component.onTemplateSaveRequested({ name: 'X', favorite: false, config: CONFIG });
    service.saveResult.error(new HttpErrorResponse({ status: 0 }));

    // THEN
    expect(component.saveError()).toBe(SAVE_FAILED_MESSAGE);
  });

  it('runStatus_eachState_announcesItForScreenReaders', async () => {
    // GIVEN
    await render(true);
    const before = component.runStatus();

    // WHEN
    service.run.isLoading.set(true);
    const whileRunning = component.runStatus();
    service.run.isLoading.set(false);
    service.run.value.set(RESPONSE);

    // THEN
    expect(before).toBe('');
    expect(whileRunning).toBe('Generando el reporte.');
    expect(component.runStatus()).toBe('Reporte generado: 1 fila en total.');
  });
});

/**
 * Same page against the real ReportBuilderService and httpResource. The fakes
 * above never throw, but a real resource in error throws from value(): this
 * suite pins that a failed run is rendered instead of breaking the page.
 */
describe('ReportBuilderPageComponent with real resources', () => {
  let fixture: ComponentFixture<ReportBuilderPageComponent>;
  let http: HttpTestingController;

  const flushMicrotasks = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReportBuilderPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportBuilderPageComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/backoffice/reports/metrics').flush(['APPROVAL_RATE']);
    http.expectOne('/api/backoffice/reports/templates').flush([]);
    await flushMicrotasks();
    TestBed.tick();
    fixture.componentInstance.onConfigSubmitted(CONFIG);
    TestBed.tick();
  });

  afterEach(() => http.verify());

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('run_failsWithErrorApi_showsTheMessageWithoutBreakingThePage', async () => {
    // GIVEN: the backend rejects the run (e.g. a period longer than allowed)
    http
      .expectOne('/api/backoffice/reports/run')
      .flush(
        { status: 400, error: 'Bad Request', message: 'The period is longer than allowed' },
        { status: 400, statusText: 'Bad Request' },
      );
    await flushMicrotasks();

    // WHEN / THEN: rendering a resource in error must not throw
    expect(() => {
      TestBed.tick();
      fixture.detectChanges();
    }).not.toThrow();
    expect(text()).toContain('The period is longer than allowed');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-report-results')).toBeNull();
  });

  it('run_forbidden_showsTheBackendMessageWithoutBreakingThePage', async () => {
    // GIVEN: the caller may not read that course
    http
      .expectOne('/api/backoffice/reports/run')
      .flush(
        { status: 403, error: 'Forbidden', message: 'Access denied: insufficient permissions' },
        { status: 403, statusText: 'Forbidden' },
      );
    await flushMicrotasks();

    // WHEN / THEN
    expect(() => {
      TestBed.tick();
      fixture.detectChanges();
    }).not.toThrow();
    expect(text()).toContain('Access denied: insufficient permissions');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-report-results')).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-report-config-form'),
    ).not.toBeNull();
  });

  it('run_periodTooLong_showsThe422Message', async () => {
    // GIVEN: the engine rejects a period over its maximum with 422, not 400
    http.expectOne('/api/backoffice/reports/run').flush(
      {
        timestamp: '2026-10-03T12:00:00Z',
        status: 422,
        error: 'Unprocessable Entity',
        message: 'The period covers 181 days and the maximum is 180',
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await flushMicrotasks();

    // WHEN
    TestBed.tick();
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('The period covers 181 days and the maximum is 180');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-report-results')).toBeNull();
  });

  it('run_succeeds_rendersTheResults', async () => {
    // GIVEN
    http.expectOne('/api/backoffice/reports/run').flush(RESPONSE);
    await flushMicrotasks();

    // WHEN
    TestBed.tick();
    fixture.detectChanges();

    // THEN
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-report-results'),
    ).not.toBeNull();
  });
});

/**
 * User flows over the real service, httpResource and HttpClient, starting from
 * a loaded page with nothing run yet: what actually travels to the backend and
 * how its answers (201, 403, 404) reach the screen.
 */
describe('ReportBuilderPageComponent flows over real HTTP', () => {
  const RUN_URL = '/api/backoffice/reports/run';
  const TEMPLATES_URL = '/api/backoffice/reports/templates';

  const SAVED_TEMPLATE: ReportTemplate = {
    id: 7,
    name: 'Aprobación semanal',
    courseId: 'CURS-2W2',
    config: CONFIG,
    favorite: true,
  };

  let fixture: ComponentFixture<ReportBuilderPageComponent>;
  let component: ReportBuilderPageComponent;
  let http: HttpTestingController;

  const flushMicrotasks = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

  /** Lets the resources react to a signal change or to a flushed response. */
  async function settle(): Promise<void> {
    TestBed.tick();
    await flushMicrotasks();
    TestBed.tick();
    fixture.detectChanges();
  }

  async function render(interceptors: HttpInterceptorFn[] = []): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ReportBuilderPageComponent],
      providers: [
        provideHttpClient(withInterceptors(interceptors)),
        provideHttpClientTesting(),
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportBuilderPageComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/backoffice/reports/metrics').flush(['APPROVAL_RATE']);
    http.expectOne(TEMPLATES_URL).flush([]);
    await settle();
  }

  afterEach(() => http.verify());

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => element().textContent ?? '';

  it('templateRun_realHttp_postsTemplateIdWithoutConfig', async () => {
    // GIVEN
    await render();

    // WHEN
    component.onTemplateRunRequested(SAVED_TEMPLATE);
    await settle();

    // THEN
    const run = http.expectOne(RUN_URL);
    expect(run.request.method).toBe('POST');
    expect(run.request.body).toEqual({ templateId: 7, config: null, page: 0, size: 50 });
    run.flush(RESPONSE);
    await settle();
    expect(element().querySelector('app-report-results')).not.toBeNull();
  });

  it('run_templateNotFound_showsThe404Message', async () => {
    // GIVEN: the template was deleted, or belongs to someone else
    await render();
    component.onTemplateRunRequested(SAVED_TEMPLATE);
    await settle();

    // WHEN
    http
      .expectOne(RUN_URL)
      .flush(
        { status: 404, error: 'Not Found', message: 'Report template 7 not found' },
        { status: 404, statusText: 'Not Found' },
      );
    await settle();

    // THEN
    expect(text()).toContain('Report template 7 not found');
    expect(element().querySelector('app-report-results')).toBeNull();
  });

  it('onPageRequested_afterATemplateRun_keepsTheTemplateId', async () => {
    // GIVEN: a template run with more than one page
    await render();
    component.onTemplateRunRequested(SAVED_TEMPLATE);
    await settle();
    http.expectOne(RUN_URL).flush({ ...RESPONSE, totalElements: 120 });
    await settle();

    // WHEN
    component.onPageRequested(1);
    await settle();

    // THEN
    const nextPage = http.expectOne(RUN_URL);
    expect(nextPage.request.body).toEqual({ templateId: 7, config: null, page: 1, size: 50 });
    nextPage.flush({ ...RESPONSE, page: 1, totalElements: 120 });
    await settle();
    expect(text()).toContain('Página 2 de 3');
  });

  it('run_withCaseConverterInterceptor_keepsCamelCaseKeys', async () => {
    // GIVEN: the app's global interceptor, which turns bodies into snake_case
    await render([caseConverterInterceptor]);
    const config: ReportConfig = {
      ...CONFIG,
      groupBy: ['RISK_LEVEL'],
      riskLevels: ['RED'],
    };

    // WHEN
    component.onConfigSubmitted(config);
    await settle();

    // THEN: the Backoffice is camelCase end to end
    const run = http.expectOne(RUN_URL);
    const sent = JSON.stringify(run.request.body);
    expect(run.request.body).toEqual({ templateId: null, config, page: 0, size: 50 });
    expect(sent).toContain('"templateId"');
    expect(sent).toContain('"courseId"');
    expect(sent).toContain('"groupBy"');
    expect(sent).toContain('"riskLevels"');
    expect(sent).not.toContain('course_id');
    expect(sent).not.toContain('group_by');
    expect(sent).not.toContain('risk_levels');
    expect(sent).not.toContain('template_id');
    run.flush(RESPONSE);
    await settle();
    expect(element().querySelector('app-report-results')).not.toBeNull();
  });

  it('saveTemplate_withCaseConverterInterceptor_keepsCamelCaseKeys', async () => {
    // GIVEN
    await render([caseConverterInterceptor]);

    // WHEN
    component.onTemplateSaveRequested({
      name: 'Aprobación semanal',
      favorite: true,
      config: CONFIG,
    });

    // THEN
    const save = http.expectOne(
      request => request.method === 'POST' && request.url === TEMPLATES_URL,
    );
    const sent = JSON.stringify(save.request.body);
    expect(sent).toContain('"courseId"');
    expect(sent).toContain('"riskLevels"');
    expect(sent).not.toContain('course_id');
    save.flush(SAVED_TEMPLATE, { status: 201, statusText: 'Created' });
    await settle();
    http.expectOne(TEMPLATES_URL).flush([SAVED_TEMPLATE]);
    await settle();
  });

  it('saveTemplate_realHttp_postsTheTemplateAndReloadsTheList', async () => {
    // GIVEN
    await render();

    // WHEN
    component.onTemplateSaveRequested({
      name: 'Aprobación semanal',
      favorite: true,
      config: CONFIG,
    });

    // THEN: the template travels without id and the backend answers 201 with it
    const save = http.expectOne(
      request => request.method === 'POST' && request.url === TEMPLATES_URL,
    );
    expect(save.request.body).toEqual({ ...SAVED_TEMPLATE, id: null });
    save.flush(SAVED_TEMPLATE, { status: 201, statusText: 'Created' });
    await settle();
    const reload = http.expectOne(TEMPLATES_URL);
    expect(reload.request.method).toBe('GET');
    reload.flush([SAVED_TEMPLATE]);
    await settle();
    expect(text()).toContain('Plantilla «Aprobación semanal» guardada.');
    expect(element().querySelector('app-report-templates')?.textContent).toContain(
      'Aprobación semanal',
    );
  });

  it('onTemplateSaveRequested_forbidden_showsTheMessage', async () => {
    // GIVEN
    await render();

    // WHEN
    component.onTemplateSaveRequested({
      name: 'Aprobación semanal',
      favorite: true,
      config: CONFIG,
    });
    http
      .expectOne(request => request.method === 'POST' && request.url === TEMPLATES_URL)
      .flush(
        { status: 403, error: 'Forbidden', message: 'Access denied: insufficient permissions' },
        { status: 403, statusText: 'Forbidden' },
      );
    await settle();

    // THEN: the error is visible and the list is not asked for again
    expect(component.saving()).toBe(false);
    expect(text()).toContain('Access denied: insufficient permissions');
    expect(text()).not.toContain('guardada');
    http.expectNone(TEMPLATES_URL);
  });
});
