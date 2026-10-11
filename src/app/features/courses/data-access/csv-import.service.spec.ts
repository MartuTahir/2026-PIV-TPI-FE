import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { ApiError } from '../../../core/models/problem-details.model';
import { CsvImportResult } from './csv-import.models';
import { CsvImportService } from './csv-import.service';

class HttpGenericServiceStub {
  postEndpoint = '';
  postBody: unknown;
  postOptions: RequestOptions | undefined;
  postResponse: Observable<unknown> = of({});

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
