import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CourseContentService } from './course-content.service';

/** An answer of tpi-course for a file content, exactly as it travels. */
const FILE_CONTENT_ON_THE_WIRE = {
  id: 'k1',
  course_cohort_id: 'c1',
  course_section_id: null,
  type: 'FILE',
  title: 'Informe',
  external_url: null,
  file_name: 'informe.pdf',
  content_type: 'application/pdf',
  size: 1000,
  status: 'READY',
  created_datetime: '2026-01-01T00:00:00Z',
};

/**
 * Pins the content wire contract with the real caseConverterInterceptor: the
 * models and the service use the snake_case names of tpi-course as they are, so
 * the interceptor must leave every request and every answer untouched.
 */
describe('course content wire contract (snake_case)', () => {
  let controller: HttpTestingController;
  let service: CourseContentService;
  let fetchedWith: RequestInit | undefined;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    fetchedWith = undefined;
    const stubbedFetch = (_url: string, init?: RequestInit): Promise<Response> => {
      fetchedWith = init;
      return Promise.resolve({ ok: true, status: 200 } as Response);
    };
    globalThis.fetch = stubbedFetch as typeof fetch;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CourseContentService);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    controller.verify();
  });

  it('sends a link with the snake_case names and reads the answer as it comes', async () => {
    const result = firstValueFrom(
      service.publish('c1', { type: 'LINK', title: 'Guía', url: 'https://example.com/guia' }),
    );

    const request = controller.expectOne('/api/course/course-cohorts/c1/contents');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      type: 'LINK',
      title: 'Guía',
      external_url: 'https://example.com/guia',
    });
    request.flush({
      content: {
        ...FILE_CONTENT_ON_THE_WIRE,
        type: 'LINK',
        external_url: 'https://example.com/guia',
        file_name: null,
        content_type: null,
        size: null,
      },
    });

    const content = await result;
    expect(content.external_url).toBe('https://example.com/guia');
    expect(content.course_cohort_id).toBe('c1');
    expect('externalUrl' in content).toBe(false);
  });

  it('sends an external video in a section with course_section_id', async () => {
    const result = firstValueFrom(
      service.publish(
        'c1',
        { type: 'VIDEO_EXTERNAL', title: 'Clase 1', url: 'https://youtu.be/abc123' },
        's1',
      ),
    );

    const request = controller.expectOne('/api/course/course-cohorts/c1/contents');
    expect(request.request.body).toEqual({
      type: 'VIDEO_EXTERNAL',
      title: 'Clase 1',
      external_url: 'https://youtu.be/abc123',
      course_section_id: 's1',
    });
    request.flush({
      content: { ...FILE_CONTENT_ON_THE_WIRE, type: 'VIDEO_EXTERNAL', course_section_id: 's1' },
    });

    expect((await result).course_section_id).toBe('s1');
  });

  it('publishes a file: snake_case request, snake_case upload data and snake_case confirmation', async () => {
    const file = new File(['hola'], 'informe.pdf');
    const result = firstValueFrom(service.publish('c1', { type: 'FILE', title: 'Informe', file }));

    const create = controller.expectOne('/api/course/course-cohorts/c1/contents');
    expect(create.request.body).toEqual({
      type: 'FILE',
      title: 'Informe',
      file_name: 'informe.pdf',
      content_type: 'application/pdf',
      size: file.size,
    });
    create.flush({
      content: { ...FILE_CONTENT_ON_THE_WIRE, status: 'PENDING' },
      upload: {
        upload_url: 'https://s3.example.com/signed',
        content_type: 'application/pdf',
        expires_at: '2026-01-01T00:05:00Z',
      },
    });

    // The bytes go straight to the storage with fetch: the interceptor never sees them.
    await new Promise(resolve => setTimeout(resolve));
    expect(fetchedWith?.method).toBe('PUT');
    expect(fetchedWith?.body).toBe(file);

    const confirm = controller.expectOne('/api/course/course-contents/k1/confirm');
    expect(confirm.request.body).toBeNull();
    confirm.flush(FILE_CONTENT_ON_THE_WIRE);

    const confirmed = await result;
    expect(confirmed.file_name).toBe('informe.pdf');
    expect(confirmed.created_datetime).toBe('2026-01-01T00:00:00Z');
    expect('fileName' in confirmed).toBe(false);
  });

  it('reads the download URL with the snake_case names of the contract', async () => {
    const result = firstValueFrom(service.getDownloadUrl('k1', true));

    const request = controller.expectOne(
      '/api/course/course-contents/k1/download-url?disposition=inline',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ url: 'https://s3.example.com/read', expires_at: '2026-01-01T00:30:00Z' });

    const link = await result;
    expect(link.url).toBe('https://s3.example.com/read');
    expect(link.expires_at).toBe('2026-01-01T00:30:00Z');
    expect('expiresAt' in link).toBe(false);
  });

  it('deletes content by id', async () => {
    const result = firstValueFrom(service.deleteContent('k1'));

    const request = controller.expectOne('/api/course/course-contents/k1');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);

    expect(await result).toBeNull();
  });
});
