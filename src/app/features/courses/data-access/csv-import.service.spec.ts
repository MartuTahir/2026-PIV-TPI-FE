import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { ApiError } from '../../../core/models/problem-details.model';
import { CsvImportService } from './csv-import.service';

class HttpGenericServiceStub {
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  getResponse: Observable<unknown> = of(new Blob(['nombre,email\n'], { type: 'text/csv' }));

  getBlob(endpoint: string, options?: RequestOptions): Observable<Blob> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    return this.getResponse as Observable<Blob>;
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
});
