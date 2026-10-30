import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../core/models/problem-details.model';
import {
  authInterceptor,
  SKIP_ERROR_TOAST,
} from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { ToastService } from '../../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../../core/services/token-store.service';

import {
  ReportConfig,
  ReportRunRequest,
  ReportTemplate,
} from '../../../data-access/reports.models';
import { DEFAULT_PAGE_SIZE, configRunRequest } from './report-builder.models';
import { ReportBuilderService } from './report-builder.service';

const API_RUN = '/api/backoffice/reports/run';
const API_TEMPLATES = '/api/backoffice/reports/templates';

const CONFIG: ReportConfig = {
  courseId: 'CURS-2W2',
  metrics: ['APPROVAL_RATE'],
  groupBy: ['WEEK'],
  riskLevels: [],
  from: '2026-09-01',
  to: '2026-09-30',
};

/** A run response exactly as the Backoffice report engine sends it on the snake_case wire (Backoffice #115). */
const SNAKE_RUN_RESPONSE = {
  metrics: ['APPROVAL_RATE'],
  group_by: ['WEEK'],
  rows: [{ dimensions: { COURSE: 'CURS-2W2' }, values: { WEEKLY_ACTIVITY: 12 } }],
  unavailable_metrics: ['AVG_SCORE'],
  page: 0,
  size: DEFAULT_PAGE_SIZE,
  total_elements: 1,
  freshness: {
    as_of: '2026-09-30T12:00:00Z',
    stale: false,
    threshold_minutes: 60,
    sources: [
      {
        source_team: 'THEME-02',
        status: 'OK',
        last_event_at: '2026-09-30T11:55:00Z',
        minutes_since_last_event: 5,
      },
    ],
  },
};

describe('ReportBuilderService', () => {
  let service: ReportBuilderService;
  let httpTesting: HttpTestingController;
  let toast: { error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    toast = { error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        ReportBuilderService,
        provideFakeI18n(),
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
        {
          provide: Router,
          useValue: {
            url: '/admin/reports',
            navigate: vi.fn().mockResolvedValue(true),
            navigateByUrl: vi.fn().mockResolvedValue(true),
          },
        },
        { provide: TokenStoreService, useValue: { patchClaims: vi.fn() } },
        { provide: ToastService, useValue: toast },
      ],
    });

    service = TestBed.inject(ReportBuilderService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('metricsResource_called_queriesTheMetricsCatalog', () => {
    // WHEN
    TestBed.runInInjectionContext(() => service.metricsResource());
    TestBed.tick();

    // THEN
    const req = httpTesting.expectOne('/api/backoffice/reports/metrics');
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush([]);
  });

  it('templatesResource_called_queriesTheCallerTemplates', () => {
    // WHEN
    TestBed.runInInjectionContext(() => service.templatesResource());
    TestBed.tick();

    // THEN
    const req = httpTesting.expectOne(API_TEMPLATES);
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush([]);
  });

  it('runResource_withoutRequest_doesNotCallTheBackend', () => {
    // WHEN
    TestBed.runInInjectionContext(() =>
      service.runResource(signal<ReportRunRequest | undefined>(undefined)),
    );
    TestBed.tick();

    // THEN: an undefined request keeps the resource idle
    httpTesting.expectNone(API_RUN);
  });

  it('runResource_withRequest_postsTheConfigInSnakeCaseAndReadsTheRunBack', async () => {
    // GIVEN
    const request = signal<ReportRunRequest | undefined>(configRunRequest(CONFIG));

    // WHEN
    const resource = TestBed.runInInjectionContext(() => service.runResource(request));
    TestBed.tick();

    // THEN: the wire carries the names ReportRunRequestDto/ReportConfigDto read (Backoffice #115)
    const req = httpTesting.expectOne(API_RUN);
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(req.request.body).toEqual({
      template_id: null,
      config: {
        course_id: 'CURS-2W2',
        metrics: ['APPROVAL_RATE'],
        group_by: ['WEEK'],
        risk_levels: [],
        from: '2026-09-01',
        to: '2026-09-30',
      },
      page: 0,
      size: DEFAULT_PAGE_SIZE,
    });

    // AND the snake_case response is read back in camelCase, keeping the UPPER_SNAKE data keys
    req.flush(SNAKE_RUN_RESPONSE);
    await TestBed.inject(ApplicationRef).whenStable();
    const value = resource.value();
    expect(value?.unavailableMetrics).toEqual(['AVG_SCORE']);
    expect(value?.totalElements).toBe(1);
    expect(value?.freshness?.asOf).toBe('2026-09-30T12:00:00Z');
    expect(value?.rows[0].dimensions.COURSE).toBe('CURS-2W2');
    expect(value?.rows[0].values.WEEKLY_ACTIVITY).toBe(12);
  });

  it('runResource_requestChanges_sendsTheNewRequest', () => {
    // GIVEN
    const request = signal<ReportRunRequest | undefined>(configRunRequest(CONFIG));
    TestBed.runInInjectionContext(() => service.runResource(request));
    TestBed.tick();
    const initial = httpTesting.expectOne(API_RUN);
    expect(initial.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    initial.flush(SNAKE_RUN_RESPONSE);

    // WHEN
    request.set(configRunRequest(CONFIG, 2));
    TestBed.tick();

    // THEN
    const req = httpTesting.expectOne(API_RUN);
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect((req.request.body as { page: number }).page).toBe(2);
    req.flush(SNAKE_RUN_RESPONSE);
  });

  it('saveTemplate_postsTheTemplateInSnakeCase', () => {
    // GIVEN
    const template: ReportTemplate = {
      id: null,
      name: 'Reporte semanal',
      courseId: 'CURS-2W2',
      config: CONFIG,
      favorite: false,
    };
    const snakeConfig = {
      course_id: 'CURS-2W2',
      metrics: ['APPROVAL_RATE'],
      group_by: ['WEEK'],
      risk_levels: [],
      from: '2026-09-01',
      to: '2026-09-30',
    };
    let saved: ReportTemplate | undefined;

    // WHEN
    service.saveTemplate(template).subscribe(result => (saved = result));

    // THEN
    const req = httpTesting.expectOne(API_TEMPLATES);
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(req.request.body).toEqual({
      id: null,
      name: 'Reporte semanal',
      course_id: 'CURS-2W2',
      config: snakeConfig,
      favorite: false,
    });

    req.flush({
      id: 7,
      name: 'Reporte semanal',
      course_id: 'CURS-2W2',
      config: snakeConfig,
      favorite: false,
    });
    expect(saved?.id).toBe(7);
    expect(saved?.courseId).toBe('CURS-2W2');
  });

  it('saveTemplate_doesNotToastUnknownProblemDetailBeforeThePageShowsSafeCopy', () => {
    let failure: unknown;
    const template: ReportTemplate = {
      id: null,
      name: 'Reporte seguro',
      courseId: 'CURS-2W2',
      config: CONFIG,
      favorite: false,
    };

    service.saveTemplate(template).subscribe({
      error: (error: unknown) => (failure = error),
    });

    const req = httpTesting.expectOne(API_TEMPLATES);
    req.flush(
      {
        type: 'about:blank',
        status: 500,
        title: 'Internal Server Error',
        detail: 'SECRET: report database query details',
      },
      { status: 500, statusText: 'Internal Server Error' },
    );

    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(failure).toBeInstanceOf(ApiError);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
