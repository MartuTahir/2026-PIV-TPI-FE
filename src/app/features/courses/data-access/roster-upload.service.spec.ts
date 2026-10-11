import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { ApiError } from '../../../core/models/problem-details.model';

import { CsvImportResult } from './csv-import.models';
import { MANUAL_DUPLICATE_MESSAGE, ManualEnrollmentResult } from './roster-upload.models';
import { RosterUploadService } from './roster-upload.service';

class HttpStub {
  lastPostEndpoint = '';
  lastPostBody: unknown = null;
  postResponse: Observable<unknown> = of({});

  post<T, B>(endpoint: string, body: B): Observable<T> {
    this.lastPostEndpoint = endpoint;
    this.lastPostBody = body;
    return this.postResponse as Observable<T>;
  }
}

/** Capture the rejection so the mapping can be asserted on the message. */
async function messageOf(result: Observable<unknown>): Promise<string> {
  try {
    await new Promise<void>((resolve, reject) =>
      result.subscribe({ next: () => resolve(), error: reject }),
    );
    return '';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe('RosterUploadService', () => {
  let service: RosterUploadService;
  let http: HttpStub;

  beforeEach(() => {
    http = new HttpStub();
    TestBed.configureTestingModule({
      providers: [RosterUploadService, { provide: HttpGenericService, useValue: http }],
    });
    service = TestBed.inject(RosterUploadService);
  });

  it('posts the manual enrollment to the cohort student-roster entries', () => {
    service.enrollManually('cohort-1', { institutionalEmail: 'a@utn.edu.ar' }).subscribe();

    // The listing path (`/students`) is a GET; the enrollment operation lives
    // under `/student-roster/entries`, so posting to the bare path would never
    // reach the service.
    expect(http.lastPostEndpoint).toBe('/course/course-cohorts/cohort-1/student-roster/entries');
    expect(http.lastPostEndpoint).not.toBe('/course/course-cohorts/cohort-1/students');
    expect(http.lastPostBody).toEqual({ institutionalEmail: 'a@utn.edu.ar' });
  });

  it('escapes the cohort id in the manual endpoint', () => {
    service.enrollManually('a/b', { institutionalEmail: 'a@utn.edu.ar' }).subscribe();

    expect(http.lastPostEndpoint).toBe('/course/course-cohorts/a%2Fb/student-roster/entries');
  });

  it('fails fast without a cohort id', async () => {
    expect(
      await messageOf(service.enrollManually('', { institutionalEmail: 'a@utn.edu.ar' })),
    ).toContain('identificador de la cohorte');
    expect(await messageOf(service.importCsv('', new File(['x'], 'p.csv')))).toContain(
      'identificador de la cohorte',
    );
  });

  it('sends the CSV as multipart form data', () => {
    const file = new File(['a,b'], 'padron.csv', { type: 'text/csv' });

    service.importCsv('cohort-1', file).subscribe();

    expect(http.lastPostEndpoint).toBe('/course/course-cohorts/cohort-1/student-template');
    expect(http.lastPostBody).toBeInstanceOf(FormData);
    expect((http.lastPostBody as FormData).get('file')).toBeInstanceOf(File);
  });

  it('maps a 403 to a permission message', async () => {
    http.postResponse = new Observable(subscriber =>
      subscriber.error(new HttpErrorResponse({ status: 403, statusText: 'Forbidden' })),
    );

    expect(
      await messageOf(service.enrollManually('c', { institutionalEmail: 'a@b.com' })),
    ).toContain('permisos');
  });

  it('maps a 400 to a rejection message', async () => {
    http.postResponse = new Observable(subscriber =>
      subscriber.error(new HttpErrorResponse({ status: 400, statusText: 'Bad Request' })),
    );

    expect(
      await messageOf(service.enrollManually('c', { institutionalEmail: 'a@b.com' })),
    ).toContain('rechazó');
  });

  it('maps a 500 to a retryable availability message', async () => {
    http.postResponse = new Observable(subscriber =>
      subscriber.error(new HttpErrorResponse({ status: 500, statusText: 'Server Error' })),
    );

    expect(await messageOf(service.importCsv('c', new File(['x'], 'p.csv')))).toContain(
      'no está disponible',
    );
  });

  it('prefers the backend detail when the error body carries one', async () => {
    http.postResponse = new Observable(subscriber =>
      subscriber.error(
        new HttpErrorResponse({
          status: 400,
          statusText: 'Bad Request',
          error: { detail: 'El email ya existe en la cohorte.' },
        }),
      ),
    );

    expect(await messageOf(service.enrollManually('c', { institutionalEmail: 'a@b.com' }))).toBe(
      'El email ya existe en la cohorte.',
    );
  });

  it('falls back to a generic message for a non-error rejection', async () => {
    http.postResponse = new Observable(subscriber => subscriber.error('boom'));

    expect(
      await messageOf(service.enrollManually('c', { institutionalEmail: 'a@b.com' })),
    ).toBeTruthy();
  });

  it('returns the parsed CSV result untouched', () => {
    const result: CsvImportResult = {
      processedCount: 2,
      addedCount: 2,
      duplicateCount: 0,
      rejectedCount: 0,
      errors: [],
    };
    http.postResponse = of(result);

    let received: CsvImportResult | undefined;
    service.importCsv('c', new File(['x'], 'p.csv')).subscribe(value => (received = value));

    expect(received).toEqual(result);
  });

  it('normalizes duplicatesCount and rowNumber from backend DTO', () => {
    http.postResponse = of({
      processedCount: 5,
      addedCount: 2,
      duplicatesCount: 2,
      rejectedCount: 1,
      errors: [{ rowNumber: 4, field: 'email', message: 'duplicado' }],
    });

    let received: CsvImportResult | undefined;
    service.importCsv('c', new File(['x'], 'p.csv')).subscribe(value => (received = value));

    expect(received?.duplicateCount).toBe(2);
    expect(received?.errors[0].row).toBe(4);
  });

  describe('manual alta metrics', () => {
    const addedMetrics: ManualEnrollmentResult = {
      processedCount: 1,
      addedCount: 1,
      duplicateCount: 0,
      rejectedCount: 0,
      errors: [],
    };

    it('reports one row read and added from the created entry', () => {
      http.postResponse = of({
        id: 'entry-1',
        studentNumber: '12345',
        institutionalEmail: 'a@alumnos.frc.utn.edu.ar',
      });

      let received: ManualEnrollmentResult | undefined;
      service
        .enrollManually('c', { institutionalEmail: 'a@alumnos.frc.utn.edu.ar' })
        .subscribe(value => (received = value));

      expect(received).toEqual(addedMetrics);
    });

    it('turns the 400 duplicate answer into a zero-addition load instead of a failure', () => {
      http.postResponse = new Observable(subscriber =>
        subscriber.error(
          new HttpErrorResponse({
            status: 400,
            statusText: 'Bad Request',
            error: { code: 'BAD_REQUEST', message: MANUAL_DUPLICATE_MESSAGE, status: 400 },
          }),
        ),
      );

      let received: ManualEnrollmentResult | undefined;
      service
        .enrollManually('c', { institutionalEmail: 'a@alumnos.frc.utn.edu.ar' })
        .subscribe(value => (received = value));

      expect(received?.addedCount).toBe(0);
      expect(received?.duplicateCount).toBe(1);
      expect(received?.errors).toEqual([]);
    });

    it('recognizes duplicate when error body provides detail instead of message', () => {
      http.postResponse = new Observable(subscriber =>
        subscriber.error(
          new HttpErrorResponse({
            status: 400,
            statusText: 'Bad Request',
            error: { detail: MANUAL_DUPLICATE_MESSAGE },
          }),
        ),
      );

      let received: ManualEnrollmentResult | undefined;
      service
        .enrollManually('c', { institutionalEmail: 'a@alumnos.frc.utn.edu.ar' })
        .subscribe(value => (received = value));

      expect(received?.addedCount).toBe(0);
      expect(received?.duplicateCount).toBe(1);
    });

    it('recognizes duplicate when error is an ApiError', () => {
      http.postResponse = new Observable(subscriber =>
        subscriber.error(
          new ApiError(
            {
              type: 'about:blank',
              title: MANUAL_DUPLICATE_MESSAGE,
              status: 400,
              detail: MANUAL_DUPLICATE_MESSAGE,
              instance: '/endpoint',
              requestId: 'req-1',
            },
            null,
          ),
        ),
      );

      let received: ManualEnrollmentResult | undefined;
      service
        .enrollManually('c', { institutionalEmail: 'a@alumnos.frc.utn.edu.ar' })
        .subscribe(value => (received = value));

      expect(received?.addedCount).toBe(0);
      expect(received?.duplicateCount).toBe(1);
    });

    it('keeps a non-duplicate 400 as a failure', async () => {
      http.postResponse = new Observable(subscriber =>
        subscriber.error(
          new HttpErrorResponse({
            status: 400,
            statusText: 'Bad Request',
            error: { code: 'BAD_REQUEST', message: 'institutional_email must be valid' },
          }),
        ),
      );

      expect(await messageOf(service.enrollManually('c', { institutionalEmail: 'x@y.com' }))).toBe(
        'institutional_email must be valid',
      );
    });

    it('reports the alta even when the backend body is empty', () => {
      http.postResponse = of(undefined);

      let received: ManualEnrollmentResult | undefined;
      service
        .enrollManually('c', { institutionalEmail: 'a@alumnos.frc.utn.edu.ar' })
        .subscribe(value => (received = value));

      expect(received).toEqual(addedMetrics);
    });
  });
});
