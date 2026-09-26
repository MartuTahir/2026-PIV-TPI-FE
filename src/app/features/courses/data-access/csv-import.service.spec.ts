import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { CSV_IMPORT_ENDPOINT, CSV_TEMPLATE_ENDPOINT, CsvImportResult } from './csv-import.models';
import { CsvImportService } from './csv-import.service';

class HttpGenericServiceStub {
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  getResponse: Observable<unknown> = of(new Blob(['nombre,email\n'], { type: 'text/csv' }));
  postEndpoint = '';
  postBody: unknown;
  postOptions: RequestOptions | undefined;
  postResponse: Observable<unknown> = of({});

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    return this.getResponse as Observable<T>;
  }

  getBlob(endpoint: string, options?: RequestOptions): Observable<Blob> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    return this.getResponse as Observable<Blob>;
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    this.postOptions = options;
    return this.postResponse as Observable<T>;
  }
}

describe('CsvImportService', () => {
  let service: CsvImportService;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(CsvImportService);
  });

  describe('downloadTemplate', () => {
    it('downloads the roster template as a Blob through the generic HTTP service', () => {
      let result: Blob | undefined;
      service.downloadTemplate().subscribe(blob => (result = blob));

      expect(httpService.getEndpoint).toBe(CSV_TEMPLATE_ENDPOINT);
      expect(httpService.getOptions).toBeUndefined();
      expect(result).toBeInstanceOf(Blob);
    });

    it('surfaces the backend error with its message', () => {
      httpService.getResponse = throwError(
        () =>
          new HttpErrorResponse({
            error: { message: 'Template not found' },
            status: 404,
            statusText: 'Not Found',
          }),
      );

      service.downloadTemplate().subscribe({
        error: (error: Error) => expect(error.message).toBe('Template not found'),
      });
    });

    it('falls back to the HTTP status when the error body has no message', () => {
      httpService.getResponse = throwError(
        () => new HttpErrorResponse({ error: 'boom', status: 502, statusText: 'Bad Gateway' }),
      );

      service.downloadTemplate().subscribe({
        error: (error: Error) => expect(error.message).toBe('502 Bad Gateway'),
      });
    });

    it('falls back to the HTTP status when the error body has no message field', () => {
      httpService.getResponse = throwError(
        () =>
          new HttpErrorResponse({
            error: { code: 'TPL_MISSING' },
            status: 402,
            statusText: 'Payment Required',
          }),
      );

      service.downloadTemplate().subscribe({
        error: (error: Error) => expect(error.message).toBe('402 Payment Required'),
      });
    });

    it('uses the raw message when a non-HTTP error is thrown', () => {
      httpService.getResponse = throwError(() => new Error('Network unreachable'));

      service.downloadTemplate().subscribe({
        error: (error: Error) => expect(error.message).toBe('Network unreachable'),
      });
    });
  });

  describe('importRoster', () => {
    function buildFile(): File {
      return new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });
    }

    it('posts the selected file as multipart form data', () => {
      const file = buildFile();
      service.importRoster(file).subscribe();

      expect(httpService.postEndpoint).toBe(CSV_IMPORT_ENDPOINT);
      expect(httpService.postBody).toBeInstanceOf(FormData);
      const appended = (httpService.postBody as FormData).get('file') as File;
      expect(appended).toBeInstanceOf(File);
      expect(appended.name).toBe('padron.csv');
    });

    it('returns the import result converted by the interceptor pipeline', () => {
      httpService.postResponse = of({
        processedCount: 10,
        addedCount: 7,
        duplicatesCount: 2,
        rejectedCount: 1,
        errors: [{ row: 3, message: 'email duplicado' }],
      } satisfies CsvImportResult);

      let result: CsvImportResult | undefined;
      service.importRoster(buildFile()).subscribe(value => (result = value));

      expect(result).toEqual({
        processedCount: 10,
        addedCount: 7,
        duplicatesCount: 2,
        rejectedCount: 1,
        errors: [{ row: 3, message: 'email duplicado' }],
      });
    });

    it('treats an empty body as a successful import with zeroed counts', () => {
      httpService.postResponse = of(undefined);

      let result: CsvImportResult | undefined;
      service.importRoster(buildFile()).subscribe(value => (result = value));

      expect(result).toEqual({
        processedCount: 0,
        addedCount: 0,
        duplicatesCount: 0,
        rejectedCount: 0,
        errors: [],
      });
    });

    it('surfaces a backend error with its message', () => {
      httpService.postResponse = throwError(
        () =>
          new HttpErrorResponse({
            error: { message: 'CSV inválido' },
            status: 422,
            statusText: 'Unprocessable Entity',
          }),
      );

      service.importRoster(buildFile()).subscribe({
        error: (error: Error) => expect(error.message).toBe('CSV inválido'),
      });
    });
  });
});
