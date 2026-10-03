import { HttpErrorResponse, HttpResourceRef, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  Capability,
  PermissionsService,
} from '../../../../../../core/services/permissions.service';

import {
  ReportConfig,
  ReportMetric,
  ReportRunRequest,
  ReportRunResponse,
} from '../../../../data-access/reports.models';
import { ReportBuilderService } from '../../data-access/report-builder.service';
import { RUN_FAILED_MESSAGE, ReportBuilderPageComponent } from './report-builder-page.component';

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
  runRequestFn: (() => ReportRunRequest | undefined) | undefined;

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
