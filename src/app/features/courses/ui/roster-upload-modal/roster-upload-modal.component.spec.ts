import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, Subject, of, throwError } from 'rxjs';

import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CsvImportResult } from '../../data-access/csv-import.models';
import {
  ManualEnrollmentRequest,
  ManualEnrollmentResult,
  RosterUploadOutcome,
} from '../../data-access/roster-upload.models';
import { RosterUploadError, RosterUploadService } from '../../data-access/roster-upload.service';
import { RosterUploadModalComponent } from './roster-upload-modal.component';

const es = spanishI18n();

function manualResult(overrides: Partial<ManualEnrollmentResult> = {}): ManualEnrollmentResult {
  return {
    processedCount: 1,
    addedCount: 1,
    duplicateCount: 0,
    rejectedCount: 0,
    errors: [],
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

/** Cancelable `dragover` as the browser fires it while a file hovers the dropzone. */
function dragOverEvent(): Event {
  return new Event('dragover', { bubbles: true, cancelable: true });
}

/** Cancelable `drop` carrying a file, mirroring the browser's dataTransfer. */
function dropEvent(file: File): Event {
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { files: [file] } });
  return event;
}

describe('RosterUploadModalComponent', () => {
  let fixture: ComponentFixture<RosterUploadModalComponent>;
  let component: RosterUploadModalComponent;
  let upload: UploadServiceStub;

  function build(): void {
    upload = new UploadServiceStub();
    TestBed.configureTestingModule({
      imports: [RosterUploadModalComponent],
      providers: [
        provideSpanishI18n(),
        { provide: RosterUploadService, useValue: upload },
        { provide: CohortContextFacade, useValue: new FacadeStub() },
      ],
    });
    fixture = TestBed.createComponent(RosterUploadModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => build());

  it('starts on the CSV channel and offers both tabs with CSV first', () => {
    expect(component.channel()).toBe('CSV');
    expect(component.tabs().map(tab => tab.id)).toEqual(['CSV', 'MANUAL']);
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
    expect(es.t(component.manualCalloutTitle())).toBe('El alumno ya estaba en el padrón');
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

  it('shows the message the upload service picked when the manual request fails', () => {
    upload.manual = throwError(() => new RosterUploadError('No tenés permiso para hacer esto.'));

    component.setEmail('alumno@academia.utn.edu.ar');
    component.submitManual(submitEvent());

    expect(component.manualState()).toBe('error');
    expect(component.manualError()).toBe('No tenés permiso para hacer esto.');
  });

  it('never shows the text of an unexpected error on the manual request', () => {
    upload.manual = throwError(() => new Error('Http failure response for /api/course: 500'));

    component.setEmail('alumno@academia.utn.edu.ar');
    component.submitManual(submitEvent());

    expect(component.manualError()).toBe(
      'No pudimos agregar a esta persona. Revisá el correo y volvé a intentarlo.',
    );
  });

  it('accepts a CSV file and exposes its size', () => {
    component.acceptFile(csvFile('padron.csv', 2048));

    expect(component.selectedFile()?.name).toBe('padron.csv');
    expect(component.fileSizeLabel(component.selectedFile()!)).toBe('2.0 KB');
    expect(component.fileError()).toBe('');
  });

  it('marks the dropzone as dragging and cancels the browser default on dragover', () => {
    const dropzone = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.dropzone');

    // dispatchEvent returns false when a cancelable event had preventDefault()
    // called: without it the browser would navigate to the dropped file.
    const notPrevented = dropzone!.dispatchEvent(dragOverEvent());

    expect(notPrevented).toBe(false);
    expect(component.isDragging()).toBe(true);
  });

  it('accepts a CSV file dropped on the visible dropzone', () => {
    const dropzone = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.dropzone');

    const notPrevented = dropzone!.dispatchEvent(dropEvent(csvFile('padron.csv', 2048)));

    expect(notPrevented).toBe(false);
    expect(component.isDragging()).toBe(false);
    expect(component.selectedFile()?.name).toBe('padron.csv');
    expect(component.fileError()).toBe('');
  });

  it('keeps the file input reachable instead of hiding it from the tab order', () => {
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '.dropzone input[type="file"]',
    );

    expect(input!.disabled).toBe(false);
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

  it('shows the message the upload service picked when the CSV import fails', () => {
    upload.csv = throwError(() => new RosterUploadError('El servicio no está respondiendo bien.'));

    component.acceptFile(csvFile());
    component.submitCsv();

    expect(component.csvState()).toBe('error');
    expect(component.csvError()).toBe('El servicio no está respondiendo bien.');
  });

  it('never shows the text of an unexpected error on the CSV import', () => {
    upload.csv = throwError(() => new Error('500 Internal Server Error'));

    component.acceptFile(csvFile());
    component.submitCsv();

    expect(component.csvError()).toBe(
      'Ocurrió un error al procesar el archivo de alumnos. Revisá las columnas requeridas y volvé a cargarlo.',
    );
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
});
