import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { CourseContent, CourseContentCreated } from './course-content.models';
import { CourseContentService } from './course-content.service';

interface Capture {
  endpoint: string;
  body: unknown;
  options: RequestOptions | undefined;
}

function content(overrides: Partial<CourseContent> = {}): CourseContent {
  return {
    id: 'k1',
    courseCohortId: 'c1',
    courseSectionId: null,
    type: 'FILE',
    title: 'Informe',
    externalUrl: null,
    fileName: 'informe.pdf',
    contentType: 'application/pdf',
    size: 1000,
    status: 'PENDING',
    createdDatetime: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

class HttpGenericServiceStub {
  resourceRequest: string | HttpResourceRequest | undefined;
  posts: Capture[] = [];
  gets: string[] = [];
  getOptions: (RequestOptions | undefined)[] = [];
  deletes: string[] = [];
  deleteOptions: (RequestOptions | undefined)[] = [];
  createResponse: Observable<CourseContentCreated> = of({
    content: content(),
    upload: {
      uploadUrl: 'https://s3.example.com/signed',
      contentType: 'application/pdf',
      expiresAt: '2026-01-01T00:05:00Z',
    },
  });
  confirmResponse: Observable<CourseContent> = of(content({ status: 'READY' }));
  deleteResponse: Observable<void> = of(undefined);

  resource<T>(
    urlFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.resourceRequest = urlFn();
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.gets.push(endpoint);
    this.getOptions.push(options);
    return of({ url: 'https://s3.example.com/read', expiresAt: '2026-01-01T00:30:00Z' } as T);
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.posts.push({ endpoint, body, options });
    return (
      endpoint.endsWith('/confirm') ? this.confirmResponse : this.createResponse
    ) as Observable<T>;
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.deletes.push(endpoint);
    this.deleteOptions.push(options);
    return this.deleteResponse as Observable<T>;
  }
}

interface FetchCall {
  url: string;
  init: RequestInit;
}

async function failureOf(source: Observable<unknown>): Promise<unknown> {
  try {
    await firstValueFrom(source);
  } catch (error) {
    return error;
  }
  return undefined;
}

function urlOf(request: string | HttpResourceRequest | undefined): string | undefined {
  return typeof request === 'object' ? request.url : request;
}

describe('CourseContentService', () => {
  let http: HttpGenericServiceStub;
  let service: CourseContentService;
  let fetchCalls: FetchCall[];
  let fetchResponse: { ok: boolean; status: number };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    http = new HttpGenericServiceStub();
    fetchCalls = [];
    fetchResponse = { ok: true, status: 200 };
    // The service always calls fetch with a string URL, so that is the only shape stubbed.
    const stubbedFetch = (url: string, init?: RequestInit): Promise<Response> => {
      fetchCalls.push({ url, init: init ?? {} });
      return Promise.resolve(fetchResponse as Response);
    };
    globalThis.fetch = stubbedFetch as typeof fetch;
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        CourseContentService,
        { provide: HttpGenericService, useValue: http },
      ],
    });
    service = TestBed.inject(CourseContentService);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('listContents', () => {
    it('lists the cohort own content by default', () => {
      service.listContents(() => 'c1');

      expect(urlOf(http.resourceRequest)).toBe('/course/course-cohorts/c1/contents');
      expect(typeof http.resourceRequest).toBe('string');
    });

    it('lists without the global toast for a screen that shows the failure itself', () => {
      service.listContents(
        () => 'c1',
        () => 's1',
        () => false,
        { quiet: true },
      );
      const request = http.resourceRequest as HttpResourceRequest;
      expect(request.url).toBe('/course/course-cohorts/c1/contents?course_section_id=s1');
      expect(request.context?.get(SKIP_ERROR_TOAST)).toBe(true);

      service.listSectionContents(
        () => 'c1',
        () => 's1',
        { quiet: true },
      );
      expect((http.resourceRequest as HttpResourceRequest).context?.get(SKIP_ERROR_TOAST)).toBe(
        true,
      );
    });

    it('lists the content of a section with the courseSectionId query', () => {
      service.listContents(
        () => 'c1',
        () => 's1',
      );

      expect(urlOf(http.resourceRequest)).toBe(
        '/course/course-cohorts/c1/contents?course_section_id=s1',
      );
    });

    it('lists the cohort and all its sections with include_sections', () => {
      service.listContents(
        () => 'c1',
        () => undefined,
        () => true,
      );

      expect(urlOf(http.resourceRequest)).toBe(
        '/course/course-cohorts/c1/contents?include_sections=true',
      );
    });

    it('is paused while there is no cohort id', () => {
      service.listContents(() => undefined);

      expect(http.resourceRequest).toBeUndefined();
    });
  });

  describe('listSectionContents', () => {
    it('lists the content of a section through its cohort', () => {
      service.listSectionContents(
        () => 'c1',
        () => 's1',
      );

      expect(urlOf(http.resourceRequest)).toBe(
        '/course/course-cohorts/c1/contents?course_section_id=s1',
      );
    });

    it('is paused while there is no cohort or section id', () => {
      service.listSectionContents(
        () => undefined,
        () => 's1',
      );

      expect(http.resourceRequest).toBeUndefined();

      service.listSectionContents(
        () => 'c1',
        () => undefined,
      );

      expect(http.resourceRequest).toBeUndefined();
    });
  });

  describe('publishing a link or an external video', () => {
    it('publishes a link in one step, without touching the storage', async () => {
      http.createResponse = of({ content: content({ type: 'LINK', status: 'READY' }) });

      const result = await firstValueFrom(
        service.publish('c1', { type: 'LINK', title: 'Guía', url: 'https://example.com/guia' }),
      );

      expect(result.type).toBe('LINK');
      expect(http.posts.length).toBe(1);
      expect(http.posts[0].endpoint).toBe('/course/course-cohorts/c1/contents');
      expect(http.posts[0].body).toEqual({
        type: 'LINK',
        title: 'Guía',
        externalUrl: 'https://example.com/guia',
      });
      expect(fetchCalls.length).toBe(0);
    });

    it('publishes an external video in a section', async () => {
      http.createResponse = of({ content: content({ type: 'VIDEO_EXTERNAL', status: 'READY' }) });

      await firstValueFrom(
        service.publish(
          'c1',
          { type: 'VIDEO_EXTERNAL', title: 'Clase 1', url: 'https://youtu.be/abc123' },
          's1',
        ),
      );

      expect(http.posts[0].body).toEqual({
        type: 'VIDEO_EXTERNAL',
        title: 'Clase 1',
        externalUrl: 'https://youtu.be/abc123',
        courseSectionId: 's1',
      });
    });
  });

  describe('publishing a file', () => {
    it('asks for the URL, uploads the bytes straight to the storage and confirms', async () => {
      const file = new File(['hola'], 'informe.pdf');

      const result = await firstValueFrom(
        service.publish('c1', { type: 'FILE', title: 'Informe', file }),
      );

      expect(http.posts[0].endpoint).toBe('/course/course-cohorts/c1/contents');
      expect(http.posts[0].body).toEqual({
        type: 'FILE',
        title: 'Informe',
        fileName: 'informe.pdf',
        contentType: 'application/pdf',
        size: file.size,
      });
      expect(fetchCalls.length).toBe(1);
      expect(fetchCalls[0].url).toBe('https://s3.example.com/signed');
      expect(fetchCalls[0].init.method).toBe('PUT');
      expect(fetchCalls[0].init.body).toBe(file);
      expect(fetchCalls[0].init.headers).toEqual({ 'Content-Type': 'application/pdf' });
      expect(fetchCalls[0].init.credentials).toBe('omit');
      expect(http.posts[1].endpoint).toBe('/course/course-contents/k1/confirm');
      expect(http.posts[1].body).toBeNull();
      expect(result.status).toBe('READY');
      // The publishing forms show the failure themselves.
      expect(http.posts.map(post => post.options?.context?.get(SKIP_ERROR_TOAST))).toEqual([
        true,
        true,
      ]);
    });

    it('declares the type from the extension, not from what the browser reports', async () => {
      const csv = new File(['a,b'], 'notas.csv', { type: 'application/vnd.ms-excel' });
      http.createResponse = of({
        content: content({ fileName: 'notas.csv' }),
        upload: {
          uploadUrl: 'https://s3.example.com/s',
          contentType: 'text/csv',
          expiresAt: 'x',
        },
      });

      await firstValueFrom(service.publish('c1', { type: 'FILE', title: 'Notas', file: csv }));

      expect((http.posts[0].body as { contentType: string }).contentType).toBe('text/csv');
      expect(fetchCalls[0].init.headers).toEqual({ 'Content-Type': 'text/csv' });
    });

    it('declares text/markdown contentType when publishing a .md file', async () => {
      const md = new File(['# Titulo'], 'guia.md', { type: '' });
      http.createResponse = of({
        content: content({ fileName: 'guia.md' }),
        upload: {
          uploadUrl: 'https://s3.example.com/s',
          contentType: 'text/markdown',
          expiresAt: 'x',
        },
      });

      await firstValueFrom(service.publish('c1', { type: 'FILE', title: 'Guia', file: md }));

      expect((http.posts[0].body as { contentType: string }).contentType).toBe('text/markdown');
      expect(fetchCalls[0].init.headers).toEqual({ 'Content-Type': 'text/markdown' });
    });

    it('publishes the file in a section', async () => {
      await firstValueFrom(
        service.publish(
          'c1',
          { type: 'FILE', title: 'Informe', file: new File(['x'], 'a.pdf') },
          's1',
        ),
      );

      expect((http.posts[0].body as { courseSectionId: string }).courseSectionId).toBe('s1');
    });

    it('deletes the pending record and does not confirm when the upload is refused', async () => {
      fetchResponse = { ok: false, status: 403 };

      const error = await failureOf(
        service.publish('c1', { type: 'FILE', title: 'Informe', file: new File(['x'], 'a.pdf') }),
      );

      expect((error as Error).message).toContain('403');
      expect(http.deletes).toEqual(['/course/course-contents/k1']);
      expect(http.posts.some(post => post.endpoint.endsWith('/confirm'))).toBe(false);
    });

    it('still reports the upload error when the cleanup fails too', async () => {
      fetchResponse = { ok: false, status: 403 };
      http.deleteResponse = throwError(() => new Error('cleanup failed'));

      const error = await failureOf(
        service.publish('c1', { type: 'FILE', title: 'Informe', file: new File(['x'], 'a.pdf') }),
      );

      expect((error as Error).message).toContain('403');
    });

    it('does not call the backend for a file whose type is not accepted', async () => {
      const error = await failureOf(
        service.publish('c1', { type: 'FILE', title: 'Virus', file: new File(['x'], 'virus.exe') }),
      );

      expect(error).toBeInstanceOf(Error);
      expect(http.posts.length).toBe(0);
      expect(fetchCalls.length).toBe(0);
    });

    it('fails when the backend does not return an upload URL', async () => {
      http.createResponse = of({ content: content() });

      const error = await failureOf(
        service.publish('c1', { type: 'FILE', title: 'Informe', file: new File(['x'], 'a.pdf') }),
      );

      expect(error).toBeInstanceOf(Error);
      expect(fetchCalls.length).toBe(0);
    });
  });

  describe('case conversion', () => {
    it('leaves the translation to the global interceptor', async () => {
      service.listContents(() => 'c1');
      await firstValueFrom(
        service.publish('c1', { type: 'FILE', title: 'Informe', file: new File(['x'], 'a.pdf') }),
      );
      await firstValueFrom(service.getDownloadUrl('k1', true));
      await firstValueFrom(service.deleteContent('k1'));

      expect(typeof http.resourceRequest).toBe('string');
      expect(
        http.posts.every(post => post.options?.context?.get(SKIP_CASE_CONVERSION) !== true),
      ).toBe(true);
      expect(http.getOptions[0]?.context?.get(SKIP_CASE_CONVERSION)).toBe(false);
      // Every screen that reads a file shows the failure itself.
      expect(http.getOptions[0]?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
      expect(http.deleteOptions[0]).toBeUndefined();
    });

    it('sends camelCase names in the payload', async () => {
      await firstValueFrom(
        service.publish(
          'c1',
          { type: 'FILE', title: 'Informe', file: new File(['x'], 'a.pdf') },
          's1',
        ),
      );

      const body = http.posts[0].body as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual(
        ['contentType', 'courseSectionId', 'fileName', 'size', 'title', 'type'].sort(),
      );
    });
  });

  describe('reading and deleting', () => {
    it('asks for an inline or an attachment URL', async () => {
      const inline = await firstValueFrom(service.getDownloadUrl('k1', true));
      await firstValueFrom(service.getDownloadUrl('k1', false));

      expect(inline.url).toBe('https://s3.example.com/read');
      expect(http.gets).toEqual([
        '/course/course-contents/k1/download-url?disposition=inline',
        '/course/course-contents/k1/download-url?disposition=attachment',
      ]);
    });

    it('deletes content by id', async () => {
      await firstValueFrom(service.deleteContent('k1'));
      await firstValueFrom(service.deleteContent('k2', { quiet: true }));

      expect(http.deletes).toEqual(['/course/course-contents/k1', '/course/course-contents/k2']);
      expect(http.deleteOptions[0]).toBeUndefined();
      // A cleanup whose failure the flow absorbs or reports skips the global toast.
      expect(http.deleteOptions[1]?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });
  });

  describe('GitHub repositories', () => {
    const quiet = (request: string | HttpResourceRequest | undefined): boolean | undefined =>
      typeof request === 'object' ? request.context?.get(SKIP_ERROR_TOAST) : undefined;

    it('reads the root, or a folder by its encoded path, without the global toast', () => {
      service.repositoryFolder(
        () => 'k1',
        () => '',
      );
      expect(urlOf(http.resourceRequest)).toBe('/course/course-contents/k1/repository/tree');
      expect(quiet(http.resourceRequest)).toBe(true);

      service.repositoryFolder(
        () => 'k1',
        () => 'src/mi carpeta',
      );
      expect(urlOf(http.resourceRequest)).toBe(
        '/course/course-contents/k1/repository/tree?path=src%2Fmi%20carpeta',
      );
    });

    it('reads a file only when there is one to read', () => {
      service.repositoryFile(
        () => 'k1',
        () => null,
      );
      expect(http.resourceRequest).toBeUndefined();

      service.repositoryFile(
        () => 'k1',
        () => 'README.md',
      );
      expect(urlOf(http.resourceRequest)).toBe(
        '/course/course-contents/k1/repository/file?path=README.md',
      );
      expect(quiet(http.resourceRequest)).toBe(true);
    });

    it('refreshes a private repository with the token in the body', async () => {
      await firstValueFrom(service.refreshRepository('k1', 'github_pat_x'));

      expect(http.posts[0].body).toEqual({ repositoryToken: 'github_pat_x' });
    });

    it('sends the token of a private repository only when there is one', async () => {
      http.createResponse = of({ content: content({ type: 'GITHUB_REPO', status: 'READY' }) });

      await firstValueFrom(
        service.publish('c1', {
          type: 'GITHUB_REPO',
          title: 'TP',
          url: 'https://github.com/utn/tp',
          repositoryToken: 'github_pat_x',
        }),
      );

      expect(http.posts[0].body).toEqual({
        type: 'GITHUB_REPO',
        title: 'TP',
        externalUrl: 'https://github.com/utn/tp',
        repositoryToken: 'github_pat_x',
      });
    });

    it('refreshes a repository with an empty body, without the global toast', async () => {
      await firstValueFrom(service.refreshRepository('k1'));

      const [refresh] = http.posts;
      expect(refresh.endpoint).toBe('/course/course-contents/k1/repository/refresh');
      expect(refresh.body).toBeNull();
      expect(refresh.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });
  });
});
