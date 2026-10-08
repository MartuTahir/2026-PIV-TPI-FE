import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';
import { camelToSnake, transformKeys } from '../../../../../core/utils/case-converter.util';

import {
  ReportConfig,
  ReportRunRequest,
  ReportTemplate,
} from '../../../data-access/reports.models';
import { DEFAULT_PAGE_SIZE, configRunRequest } from './report-builder.models';
import { ReportBuilderService } from './report-builder.service';

interface CapturedPost {
  endpoint: string;
  body: unknown;
  options: RequestOptions | undefined;
}

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  readonly capturedPosts: CapturedPost[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  post<T, B>(endpoint: string, body: B, options?: RequestOptions): Observable<T> {
    this.capturedPosts.push({ endpoint, body, options });
    return of(body as unknown as T);
  }
}

const CONFIG: ReportConfig = {
  courseId: 'CURS-2W2',
  metrics: ['APPROVAL_RATE'],
  groupBy: ['WEEK'],
  riskLevels: [],
  from: '2026-09-01',
  to: '2026-09-30',
};

const skipsCaseConversion = (context: HttpContext | undefined): boolean =>
  context?.get(SKIP_CASE_CONVERSION) === true;

describe('ReportBuilderService', () => {
  let httpService: HttpGenericServiceStub;
  let service: ReportBuilderService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(ReportBuilderService);
  });

  it('metricsResource_called_queriesTheMetricsCatalog', () => {
    // GIVEN / WHEN
    service.metricsResource();

    // THEN: HttpGenericService prepends "/api"
    expect(httpService.capturedRequestFns[0]()).toBe('/backoffice/reports/metrics');
  });

  it('templatesResource_called_queriesTheCallerTemplates', () => {
    // GIVEN / WHEN
    service.templatesResource();

    // THEN
    expect(httpService.capturedRequestFns[0]()).toBe('/backoffice/reports/templates');
  });

  it('runResource_withoutRequest_doesNotCallTheBackend', () => {
    // GIVEN
    const request = signal<ReportRunRequest | undefined>(undefined);

    // WHEN
    service.runResource(request);

    // THEN: an undefined request keeps the resource idle
    expect(httpService.capturedRequestFns[0]()).toBeUndefined();
  });

  it('runResource_withRequest_postsItThroughTheCaseConverter', () => {
    // GIVEN
    const runRequest = configRunRequest(CONFIG);
    const request = signal<ReportRunRequest | undefined>(runRequest);

    // WHEN
    service.runResource(request);
    const sent = httpService.capturedRequestFns[0]() as HttpResourceRequest;

    // THEN
    expect(sent.url).toBe('/backoffice/reports/run');
    expect(sent.method).toBe('POST');
    expect(sent.body).toEqual(runRequest);
    expect(skipsCaseConversion(sent.context)).toBe(false);
    // What the case converter sends: the names ReportRunRequestDto and ReportConfigDto read (BE #115).
    expect(transformKeys(sent.body, camelToSnake)).toEqual({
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
  });

  it('runResource_requestChanges_sendsTheNewRequest', () => {
    // GIVEN
    const request = signal<ReportRunRequest | undefined>(configRunRequest(CONFIG));
    service.runResource(request);

    // WHEN
    request.set(configRunRequest(CONFIG, 2));
    const sent = httpService.capturedRequestFns[0]() as HttpResourceRequest;

    // THEN
    expect((sent.body as ReportRunRequest).page).toBe(2);
  });

  it('saveTemplate_called_postsTheTemplateThroughTheCaseConverter', () => {
    // GIVEN
    const template: ReportTemplate = {
      id: null,
      name: 'Aprobación semanal',
      courseId: 'CURS-2W2',
      config: CONFIG,
      favorite: false,
    };
    let saved: ReportTemplate | undefined;

    // WHEN
    service.saveTemplate(template).subscribe(result => (saved = result));

    // THEN
    expect(httpService.capturedPosts.length).toBe(1);
    expect(httpService.capturedPosts[0].endpoint).toBe('/backoffice/reports/templates');
    expect(httpService.capturedPosts[0].body).toEqual(template);
    expect(skipsCaseConversion(httpService.capturedPosts[0].options?.context)).toBe(false);
    expect(saved).toEqual(template);
  });
});
