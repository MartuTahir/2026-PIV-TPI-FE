import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CsvImportResult } from './csv-import.models';
import { CsvImportService } from './csv-import.service';

/**
 * Pins the roster-import wire contract with the real `caseConverterInterceptor`:
 * the single-email body leaves as `institutional_email`, the multipart upload
 * passes through untouched, and the snake_case import summary is read as
 * camelCase.
 */
describe('CsvImportService (courses wire contract)', () => {
  let service: CsvImportService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CsvImportService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('adds a roster entry with the institutional_email wire key', () => {
    service.addRosterEntry('cohort-1', 'ana@utn.edu.ar').subscribe();

    const req = http.expectOne('/api/course/course-cohorts/cohort-1/student-roster/entries');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ institutional_email: 'ana@utn.edu.ar' });
    req.flush(null);
  });

  it('sends the CSV upload as multipart and converts the snake_case summary', () => {
    const file = new File(['institutional_email\n'], 'padron.csv', { type: 'text/csv' });
    let result: CsvImportResult | undefined;
    service.importRoster('cohort-1', file).subscribe(value => (result = value));

    const req = http.expectOne('/api/course/course-cohorts/cohort-1/student-template');
    expect(req.request.body).toBeInstanceOf(FormData);
    req.flush({
      processed_count: 3,
      added_count: 2,
      duplicate_count: 1,
      rejected_count: 0,
      errors: [{ row_number: 4, field: 'institutional_email', message: 'email duplicado' }],
    });

    expect(result).toEqual({
      processedCount: 3,
      addedCount: 2,
      duplicatesCount: 1,
      rejectedCount: 0,
      errors: [{ row: 4, rowNumber: 4, field: 'institutional_email', message: 'email duplicado' }],
    });
  });
});
