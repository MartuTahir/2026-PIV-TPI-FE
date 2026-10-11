import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';

import { CourseContentService } from './course-content.service';

class HttpGenericServiceStub {
  readonly postCalls: { endpoint: string; body: unknown; options?: RequestOptions }[] = [];
  readonly getCalls: { endpoint: string; options?: RequestOptions }[] = [];
  readonly deleteCalls: { endpoint: string; options?: RequestOptions }[] = [];
  readonly responses: unknown[] = [];
  readonly resourceRequests: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    request: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.resourceRequests.push(request);
    return {} as HttpResourceRef<T | undefined>;
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.postCalls.push({ endpoint, body, options });
    return of(this.responses.shift() as T);
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getCalls.push({ endpoint, options });
    return of(this.responses.shift() as T);
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.deleteCalls.push({ endpoint, options });
    return of(undefined as T);
  }
}

describe('CourseContentService', () => {
  let service: CourseContentService;
  let http: HttpGenericServiceStub;

  beforeEach(() => {
    http = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: http }],
    });
    service = TestBed.inject(CourseContentService);
  });

  it('lists section contents through the cohort endpoint and section filter', () => {
    service.listSectionContents(
      () => 'cohort-1',
      () => 'section-1',
    );

    const request = http.resourceRequests[0]() as HttpResourceRequest;
    expect(request.url).toBe('/course/course-cohorts/cohort-1/contents');
    expect(request.params).toEqual({ course_section_id: 'section-1' });
    expect(request.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('lists all visible section contents in one cohort request', () => {
    service.listContents(
      () => 'cohort-1',
      () => true,
    );

    const request = http.resourceRequests[0]() as HttpResourceRequest;
    expect(request.url).toBe('/course/course-cohorts/cohort-1/contents');
    expect(request.params).toEqual({ include_sections: true });
    expect(request.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('requests a fresh inline URL for a PDF', () => {
    http.responses.push({
      url: 'https://storage.test/signed-pdf',
      expires_at: '2026-10-10T12:30:00Z',
    });

    service.getDownloadUrl('content-1').subscribe();

    expect(http.getCalls[0].endpoint).toBe('/course/course-contents/content-1/download-url');
    expect(http.getCalls[0].options?.params).toEqual({ disposition: 'inline' });
    expect(http.getCalls[0].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('publishes external content in wire case', () => {
    http.responses.push({ content: { id: 'content-1' } });

    service
      .publishExternal('cohort-1', {
        type: 'LINK',
        title: 'Guía',
        external_url: 'https://example.test/guide',
        course_section_id: 'section-1',
      })
      .subscribe();

    expect(http.postCalls[0].endpoint).toBe('/course/course-cohorts/cohort-1/contents');
    expect(http.postCalls[0].body).toEqual({
      type: 'LINK',
      title: 'Guía',
      external_url: 'https://example.test/guide',
      course_section_id: 'section-1',
    });
    expect(http.postCalls[0].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('uploads a file to storage before confirming it', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    http.responses.push(
      {
        content: { id: 'content-1' },
        upload: {
          upload_url: 'https://storage.test/signed-upload',
          content_type: 'application/pdf',
          expires_at: '2026-10-10T12:00:00Z',
        },
      },
      { id: 'content-1', status: 'READY' },
    );
    const result = await new Promise<unknown>((resolve, reject) =>
      service.publishFile('cohort-1', 'section-1', new File(['pdf'], 'guide.pdf')).subscribe({
        next: resolve,
        error: reject,
      }),
    );

    const [uploadUrl, uploadOptions] = fetchSpy.mock.calls[0] as [
      string,
      { method: string; headers: Record<string, string> },
    ];
    expect(uploadUrl).toBe('https://storage.test/signed-upload');
    expect(uploadOptions.method).toBe('PUT');
    expect(uploadOptions.headers).toEqual({ 'Content-Type': 'application/pdf' });
    expect(http.postCalls.map(call => call.endpoint)).toEqual([
      '/course/course-cohorts/cohort-1/contents',
      '/course/course-contents/content-1/confirm',
    ]);
    expect(result).toEqual({ id: 'content-1', status: 'READY' });
    vi.unstubAllGlobals();
  });
});
