import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { emptyTemplateDimensions, RubricTemplatesService } from './rubric-templates.service';

describe('RubricTemplatesService (wire contract)', () => {
  let http: HttpTestingController;
  let service: RubricTemplatesService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(RubricTemplatesService);
  });

  afterEach(() => http.verify());

  it('creates a draft with the five dimensions, keeping their keys as the backend names them', () => {
    service.create({ name: 'Institucional', dimensions: emptyTemplateDimensions() }).subscribe();

    const request = http.expectOne('/api/llm/admin/rubric-templates');
    expect(request.request.method).toBe('POST');
    const body = request.request.body as { name: string; dimensions: { key: string }[] };
    expect(body.name).toBe('Institucional');
    expect(body.dimensions.map(dimension => dimension.key)).toEqual([
      'AUTONOMY',
      'CLARITY',
      'PROGRESSION',
      'COMPLIANCE',
      'EFFICIENCY',
    ]);
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({});
  });

  it('saves a draft with its revision as If-Match', () => {
    service.save('t1', 7, { name: 'Institucional', dimensions: [] }).subscribe();

    const request = http.expectOne('/api/llm/admin/rubric-templates/t1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.headers.get('If-Match')).toBe('7');
    request.flush({});
  });

  it('publishes a draft and starts the next version of a published template', () => {
    service.publish('t1').subscribe();
    service.nextVersion('t2').subscribe();

    const publish = http.expectOne('/api/llm/admin/rubric-templates/t1/publish');
    const next = http.expectOne('/api/llm/admin/rubric-templates/t2/next-version');
    expect(publish.request.method).toBe('POST');
    expect(next.request.method).toBe('POST');
    publish.flush(null);
    next.flush({});
  });

  it('starts a new draft with the five institutional dimensions empty', () => {
    expect(emptyTemplateDimensions()).toEqual(
      ['AUTONOMY', 'CLARITY', 'PROGRESSION', 'COMPLIANCE', 'EFFICIENCY'].map(key => ({
        key,
        label: null,
        criterion: '',
        anchors: null,
        weight: null,
      })),
    );
  });
});
