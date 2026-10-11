import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, Subject, of, throwError } from 'rxjs';

import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CsvImportResult } from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import {
  ManualEnrollmentRequest,
  ManualEnrollmentResult,
  RosterUploadOutcome,
} from '../../data-access/roster-upload.models';
import { RosterUploadService } from '../../data-access/roster-upload.service';
import { RosterUploadModalComponent } from './roster-upload-modal.component';

function manualResult(overrides: Partial<ManualEnrollmentResult> = {}): ManualEnrollmentResult {
  return {
    processedCount: 1,
    addedCount: 1,
    duplicateCount: 0,
    rejectedCount: 0,
    errors: [],
    status: 'APPROVED',
    originChannel: 'MANUAL_PROFESOR',
    ...overrides,
  };
}

class UploadServiceStub {
  manual: Observable<ManualEnrollmentResult> = of(manualResult());
  csv: Observable<CsvImportResult> = of({
    processedCount: 4,
    addedCount: 3,
    duplicateCount: 1,
    rejectedCount: 0,
    errors: [],
  });
  lastManualEmail = '';
  lastFile: File | null = null;

  enrollManually(
    _cohortId: string,
    payload: ManualEnrollmentRequest,
  ): Observable<ManualEnrollmentResult> {
    this.lastManualEmail = payload.institutionalEmail;
    return this.manual;
  }

  importCsv(_cohortId: string, file: File): Observable<CsvImportResult> {
    this.lastFile = file;
    return this.csv;
  }
}

class CsvImportServiceStub {
  templateResponse: Observable<Blob> = of(new Blob(['csv data'], { type: 'text/csv' }));
  lastCohortId = '';

  downloadTemplate(cohortId: string): Observable<Blob> {
    this.lastCohortId = cohortId;
    return this.templateResponse;
  }
}

class FacadeStub {
  cohort = (): { id: string } => ({ id: 'cohort-1' });
  isReadOnly = (): boolean => false;
}

function submitEvent(): Event {
  return new Event('submit');
}

function csvFile(name = 'padron.csv', size = 1024): File {
  return new File(['x'.repeat(size)], name, { type: 'text/csv' });
}

describe('RosterUploadModalComponent', () => {
  let fixture: ComponentFixture<RosterUploadModalComponent>;
  let component: RosterUploadModalComponent;
  let upload: UploadServiceStub;
  let csvImport: CsvImportServiceStub;
  let savedBlobs: { blob: Blob; filename: string }[];

  function build(): void {
    upload = new UploadServiceStub();
    csvImport = new CsvImportServiceStub();
    savedBlobs = [];

    TestBed.configureTestingModule({
      imports: [RosterUploadModalComponent],
      providers: [
        { provide: RosterUploadService, useValue: upload },
        { provide: CsvImportService, useValue: csvImport },
        { provide: CohortContextFacade, useValue: new FacadeStub() },
        {
          provide: BLOB_SAVER,
          useValue: (blob: Blob, filename: string): void => {
            savedBlobs.push({ blob, filename });
          },
        },
      ],
    });
    fixture = TestBed.createComponent(RosterUploadModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => build());

  it('starts on the CSV channel and offers both tabs with CSV first', () => {
    expect(component.channel()).toBe('CSV');
    expect(component.tabs.map(tab => tab.id)).toEqual(['CSV', 'MANUAL']);
  });

  it('switches channels and ignores an unknown one', () => {
    component.setChannel('CSV');
    expect(component.channel()).toBe('CSV');

    component.setChannel('OTRO');
    expect(component.channel()).toBe('CSV');
  });

  it('rejects a blank or malformed email before calling the backend', () => {
    component.submitManual(submitEvent());
    expect(component.emailError()).toContain('Ingresá el email');

    component.setEmail('no-es-un-email');
    component.submitManual(submitEvent());
    expect(component.emailError()).toContain('formato válido');
    expect(upload.lastManualEmail).toBe('');
  });

  it('clears the email error as soon as the professor types again', () => {
    component.setEmail('x');
    component.submitManual(submitEvent());
    expect(component.emailError()).not.toBe('');

    component.setEmail('nombre@academia.utn.edu.ar');
    expect(component.emailError()).toBe('');
  });

  it('enrolls a valid email and emits the outcome', () => {
    const emitted: RosterUploadOutcome[] = [];
    component.completed.subscribe(value => emitted.push(value));

    component.setEmail('  alumno@academia.utn.edu.ar  ');
    component.submitManual(submitEvent());
    fixture.detectChanges();

    expect(upload.lastManualEmail).toBe('alumno@academia.utn.edu.ar');
    expect(component.manualState()).toBe('success');
    expect(emitted).toEqual([
      { channel: 'MANUAL', email: 'alumno@academia.utn.edu.ar', result: manualResult() },
    ]);
  });

  it('reports a duplicate instead of an addition when the cohort already held the email', () => {
    upload.manual = of(manualResult({ addedCount: 0, duplicateCount: 1 }));
    const emitted: RosterUploadOutcome[] = [];
    component.completed.subscribe(value => emitted.push(value));

    component.setEmail('alumno@alumnos.frc.utn.edu.ar');
    component.submitManual(submitEvent());
    fixture.detectChanges();

    expect(component.wasManualDuplicate()).toBe(true);
    expect(component.manualCalloutTone()).toBe('gold');
    expect(component.manualCalloutTitle()).toBe('El alumno ya estaba en el padrón');
    expect(component.manualSuccess()).toContain('ya estaba en el padrón');
    // The counters travel with the outcome so the page can skip the refetch.
    const outcome = emitted[0];
    expect(outcome?.channel).toBe('MANUAL');
    expect(outcome?.channel === 'MANUAL' && outcome.result.addedCount).toBe(0);
    expect(outcome?.channel === 'MANUAL' && outcome.result.duplicateCount).toBe(1);
  });

  it('clears the input only after the backend confirms the load', () => {
    upload.manual = of(manualResult({ addedCount: 0, duplicateCount: 1 }));

    component.setEmail('alumno@alumnos.frc.utn.edu.ar');
    component.submitManual(submitEvent());

    expect(component.email()).toBe('');
  });

  it('surfaces the backend message when the manual request fails', () => {
    upload.manual = throwError(() => new Error('El email ya está en el padrón.'));

    component.setEmail('alumno@academia.utn.edu.ar');
    component.submitManual(submitEvent());

    expect(component.manualState()).toBe('error');
    expect(component.manualError()).toBe('El email ya está en el padrón.');
  });

  it('accepts a CSV file and exposes its size', () => {
    component.acceptFile(csvFile('padron.csv', 2048));

    expect(component.selectedFile()?.name).toBe('padron.csv');
    expect(component.fileSizeLabel(component.selectedFile()!)).toBe('2.0 KB');
    expect(component.fileError()).toBe('');
  });

  it('rejects a non-CSV file and clears the selection', () => {
    component.acceptFile(new File(['x'], 'padron.txt'));

    expect(component.selectedFile()).toBeNull();
    expect(component.fileError()).toContain('.csv');
  });

  it('rejects a CSV above the size limit', () => {
    component.acceptFile(csvFile('padron.csv', 6 * 1024 * 1024));

    expect(component.selectedFile()).toBeNull();
    expect(component.fileError()).toContain('5 MB');
  });

  it('does not submit the CSV without a selected file', () => {
    component.submitCsv();
    expect(component.csvState()).toBe('idle');
  });

  it('imports the CSV and emits the result', () => {
    const emitted: RosterUploadOutcome[] = [];
    component.completed.subscribe(value => emitted.push(value));

    component.acceptFile(csvFile());
    component.submitCsv();

    expect(upload.lastFile?.name).toBe('padron.csv');
    expect(component.csvState()).toBe('success');
    expect(component.csvSuccess()).toContain('3 alumnos');
    expect(emitted[0]?.channel).toBe('CSV');
  });

  it('surfaces the backend message when the CSV import fails', () => {
    upload.csv = throwError(() => new Error('El servicio de padrón no está disponible.'));

    component.acceptFile(csvFile());
    component.submitCsv();

    expect(component.csvState()).toBe('error');
    expect(component.csvError()).toBe('El servicio de padrón no está disponible.');
  });

  it('marks itself busy while a request is in flight', () => {
    const pending = new Subject<ManualEnrollmentResult>();
    upload.manual = pending.asObservable();

    component.setEmail('alumno@academia.utn.edu.ar');
    component.submitManual(submitEvent());

    expect(component.isManualLoading()).toBe(true);
    expect(component.isAnyLoading()).toBe(true);

    pending.complete();
    fixture.detectChanges();

    expect(component.isAnyLoading()).toBe(false);
  });

  it('downloads the CSV template and saves it via BLOB_SAVER', () => {
    component.downloadTemplate();

    expect(csvImport.lastCohortId).toBe('cohort-1');
    expect(savedBlobs.length).toBe(1);
    expect(savedBlobs[0]?.filename).toContain('.csv');
  });

  it('surfaces template error if download fails', () => {
    csvImport.templateResponse = throwError(() => new Error('Error al descargar'));

    component.downloadTemplate();

    expect(component.templateError()).toBe('Error al descargar');
  });

  it('closes summary and emits cancelled', () => {
    let cancelledEmitted = false;
    component.cancelled.subscribe(() => (cancelledEmitted = true));

    component.acceptFile(csvFile());
    component.submitCsv();
    expect(component.csvSummary()).not.toBeNull();

    component.closeCsvSummary();
    expect(component.csvSummary()).toBeNull();
    expect(cancelledEmitted).toBe(true);
  });
});
