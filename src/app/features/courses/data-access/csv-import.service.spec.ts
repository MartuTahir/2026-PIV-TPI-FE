import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { ApiError } from '../../../core/models/problem-details.model';
import { CsvImportResult } from './csv-import.models';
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
  const cohortId = 'cohort-123';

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
      service.downloadTemplate(cohortId).subscribe(blob => (result = blob));

      expect(httpService.getEndpoint).toBe('/course/course-cohorts/cohort-123/student-template');
      expect(httpService.getOptions).toBeUndefined();
      expect(result).toBeInstanceOf(Blob);
    });

    it('rejects with error when cohortId is missing', () => {
      let errorMessage = '';
      service.downloadTemplate('').subscribe({
        error: (err: Error) => (errorMessage = err.message),
      });

      expect(errorMessage).toBe('Falta el identificador de la cohorte.');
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

      service.downloadTemplate(cohortId).subscribe({
        error: (error: Error) => expect(error.message).toBe('Template not found'),
      });
    });

    it('surfaces an ApiError with problem detail', () => {
      httpService.getResponse = throwError(
        () =>
          new ApiError(
            {
              type: 'https://api.example.com/errors/validation',
              title: 'Validación fallida',
              status: 400,
              detail: 'La cohorte no admite importación de padrón.',
              instance: '/course/course-cohorts/cohort-123/student-template',
              requestId: 'req-1',
            },
            'validation',
          ),
      );

      service.downloadTemplate(cohortId).subscribe({
        error: (error: Error) =>
          expect(error.message).toBe('La cohorte no admite importación de padrón.'),
      });
    });

    it('falls back to the HTTP status when the error body has no message', () => {
      httpService.getResponse = throwError(
        () => new HttpErrorResponse({ error: 'boom', status: 502, statusText: 'Bad Gateway' }),
      );

      service.downloadTemplate(cohortId).subscribe({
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

      service.downloadTemplate(cohortId).subscribe({
        error: (error: Error) => expect(error.message).toBe('402 Payment Required'),
      });
    });

    it('uses the raw message when a non-HTTP error is thrown', () => {
      httpService.getResponse = throwError(() => new Error('Network unreachable'));

      service.downloadTemplate(cohortId).subscribe({
        error: (error: Error) => expect(error.message).toBe('Network unreachable'),
      });
    });
  });

  describe('importRoster', () => {
    function buildFile(): File {
      return new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });
    }

    it('posts the selected file as multipart form data to the cohort template endpoint', () => {
      const file = buildFile();
      service.importRoster(cohortId, file).subscribe();

      expect(httpService.postEndpoint).toBe('/course/course-cohorts/cohort-123/student-template');
      expect(httpService.postBody).toBeInstanceOf(FormData);
      const appended = (httpService.postBody as FormData).get('file') as File;
      expect(appended).toBeInstanceOf(File);
      expect(appended.name).toBe('padron.csv');
    });

    it('rejects with error when cohortId is missing', () => {
      let errorMessage = '';
      service.importRoster('', buildFile()).subscribe({
        error: (err: Error) => (errorMessage = err.message),
      });

      expect(errorMessage).toBe('Falta el identificador de la cohorte.');
    });

    it('returns the import result converted from backend DTO', () => {
      httpService.postResponse = of({
        processedCount: 10,
        addedCount: 7,
        duplicateCount: 2,
        rejectedCount: 1,
        errors: [{ rowNumber: 3, field: 'email', message: 'email duplicado' }],
      });

      let result: CsvImportResult | undefined;
      service.importRoster(cohortId, buildFile()).subscribe(value => (result = value));

      expect(result).toEqual({
        processedCount: 10,
        addedCount: 7,
        duplicatesCount: 2,
        rejectedCount: 1,
        errors: [{ row: 3, rowNumber: 3, field: 'email', message: 'email duplicado' }],
      });
    });

    it('treats an empty body as a successful import with zeroed counts', () => {
      httpService.postResponse = of(undefined);

      let result: CsvImportResult | undefined;
      service.importRoster(cohortId, buildFile()).subscribe(value => (result = value));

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

      service.importRoster(cohortId, buildFile()).subscribe({
        error: (error: Error) => expect(error.message).toBe('CSV inválido'),
      });
    });

    it('surfaces an ApiError problem detail on import error', () => {
      httpService.postResponse = throwError(
        () =>
          new ApiError(
            {
              type: 'https://api.example.com/errors/validation',
              title: 'CSV inválido',
              status: 400,
              detail: 'El archivo supera el tamaño máximo permitido.',
              instance: '/course/course-cohorts/cohort-123/student-template',
              requestId: 'req-2',
            },
            'validation',
          ),
      );

      service.importRoster(cohortId, buildFile()).subscribe({
        error: (error: Error) =>
          expect(error.message).toBe('El archivo supera el tamaño máximo permitido.'),
      });
    });
  });

  describe('addRosterEntry', () => {
    it('posts the email as an object for the interceptor to convert', () => {
      service.addRosterEntry(cohortId, 'ana@frc.utn.edu.ar').subscribe();

      expect(httpService.postEndpoint).toBe(
        '/course/course-cohorts/cohort-123/student-roster/entries',
      );
      expect(httpService.postBody).toEqual({ institutionalEmail: 'ana@frc.utn.edu.ar' });
      expect(httpService.postOptions).toBeUndefined();
    });

    it('rejects with error when cohortId is missing', () => {
      let errorMessage = '';
      service.addRosterEntry('', 'ana@frc.utn.edu.ar').subscribe({
        error: (err: Error) => (errorMessage = err.message),
      });

      expect(errorMessage).toBe('Falta el identificador de la cohorte.');
    });
  });
});
