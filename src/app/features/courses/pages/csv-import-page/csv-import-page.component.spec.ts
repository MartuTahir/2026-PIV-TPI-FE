import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi, type Mock } from 'vitest';

import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { BLOB_SAVER, saveBlob } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortRole } from '../../data-access/course-cohort.models';
import { CsvImportResult } from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import { RosterUploadError, RosterUploadService } from '../../data-access/roster-upload.service';
import { CsvImportPanelComponent } from '../../ui/csv-import-panel/csv-import-panel.component';
import { CsvImportPageComponent } from './csv-import-page.component';

const es = spanishI18n();

function problemDetail(detail: string, status = 400): ProblemDetails {
  return {
    type: 'https://api.utn.edu.ar/problems/validation',
    title: 'Error',
    status,
    detail,
    instance: '/course/course-cohorts/cohort-123/student-template',
    requestId: 'req-1',
  };
}

class CohortContextFacadeStub {
  readonly cohort: WritableSignal<CourseCohortDetail | null> = signal<CourseCohortDetail | null>({
    id: 'cohort-123',
    courseBaseId: 'cb-1',
    courseBaseName: 'Programación',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    professorRole: CohortRole.Professor,
  });
  readonly isReadOnly = signal<boolean>(false);
  readonly canWrite = signal<boolean>(true);
}

class CsvImportServiceStub {
  addEntryResponse: Observable<void> = of(undefined);
  addedEmails: string[] = [];

  addRosterEntry(_cohortId: string, email: string): Observable<void> {
    this.addedEmails.push(email);
    return this.addEntryResponse;
  }
}

class RosterUploadServiceStub {
  importResponse: Observable<CsvImportResult> = of({
    processedCount: 5,
    addedCount: 5,
    duplicateCount: 0,
    rejectedCount: 0,
    errors: [],
  });

  importCsv(_cohortId: string, _file: File): Observable<CsvImportResult> {
    return this.importResponse;
  }
}

describe('CsvImportPageComponent', () => {
  let fixture: ComponentFixture<CsvImportPageComponent>;
  let component: CsvImportPageComponent;
  let service: CsvImportServiceStub;
  let upload: RosterUploadServiceStub;
  let facadeStub: CohortContextFacadeStub;
  let saveSpy: Mock;

  beforeEach(async () => {
    service = new CsvImportServiceStub();
    upload = new RosterUploadServiceStub();
    facadeStub = new CohortContextFacadeStub();
    saveSpy = vi.fn().mockImplementation((blob: Blob, name: string) => ({ blob, name }));

    await TestBed.configureTestingModule({
      imports: [CsvImportPageComponent],
      providers: [
        provideRouter([]),
        { provide: CsvImportService, useValue: service },
        { provide: RosterUploadService, useValue: upload },
        { provide: CohortContextFacade, useValue: facadeStub },
        { provide: BLOB_SAVER, useValue: saveSpy },
        provideSpanishI18n(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CsvImportPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-123');
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('offers the one-column template generated in the browser', async () => {
    component.downloadTemplate();

    const blob = saveSpy.mock.calls[0][0] as Blob;
    expect(blob).toBeInstanceOf(Blob);
    expect(await blob.text()).toBe('institutional_email\n');
    expect(saveSpy.mock.calls[0][1]).toBe('plantilla-padron.csv');
    expect(component.isBusy()).toBe(false);
    expect(es.t(component.errorMessage())).toBe('');
  });

  it('offers the template without requiring a cohort identifier', async () => {
    fixture.componentRef.setInput('cohortId', undefined);

    component.downloadTemplate();

    expect(await (saveSpy.mock.calls[0][0] as Blob).text()).toBe('institutional_email\n');
  });

  it('reports the processed amount after a successful upload', () => {
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);

    expect(component.successMessage()).toBe('Se procesaron 5 filas (5 agregadas).');
    expect(component.isBusy()).toBe(false);
    expect(es.t(component.errorMessage())).toBe('');
  });

  it('opens the summary modal with the import result after a successful upload', () => {
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);
    fixture.detectChanges();

    expect(component.isSummaryOpen()).toBe(true);
    expect(component.importResult()).toEqual({
      processedCount: 5,
      addedCount: 5,
      duplicateCount: 0,
      rejectedCount: 0,
      errors: [],
    });
    expect(fixture.debugElement.query(By.css('app-csv-import-summary'))).not.toBeNull();
  });

  it('keeps the summary closed when the upload fails', () => {
    upload.importResponse = throwError(() => new Error('CSV inválido'));
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);
    fixture.detectChanges();

    expect(component.isSummaryOpen()).toBe(false);
    expect(fixture.debugElement.query(By.css('app-csv-import-summary'))).toBeNull();
  });

  it('shows the message the upload service picked when the upload fails', () => {
    upload.importResponse = throwError(
      () => new RosterUploadError('El servicio de padrón no está disponible.'),
    );
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);

    expect(component.errorMessage()).toBe('El servicio de padrón no está disponible.');
    expect(component.isBusy()).toBe(false);
  });

  it('shows the import fallback instead of the text of an unexpected error', () => {
    upload.importResponse = throwError(
      () => new Error('Http failure response for /api/course/course-cohorts/cohort-123: 0'),
    );
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);

    expect(component.errorMessage()).toBe(
      'Ocurrió un problema durante la lectura del archivo CSV. Comprobá que el archivo no esté dañado e intentá de nuevo.',
    );
  });

  it('never shows the ApiError detail of a rejected upload', () => {
    upload.importResponse = throwError(
      () =>
        new ApiError(
          problemDetail('El archivo CSV tiene un encabezado inválido.', 400),
          'validation',
        ),
    );
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);

    expect(component.errorMessage()).toBe(
      'Ocurrió un problema durante la lectura del archivo CSV. Comprobá que el archivo no esté dañado e intentá de nuevo.',
    );
    expect(component.isBusy()).toBe(false);
  });

  it('blocks upload when professor has read-only access', () => {
    facadeStub.isReadOnly.set(true);
    fixture.detectChanges();

    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });
    component.submitRoster(file);

    expect(es.t(component.errorMessage())).toContain('permisos');
    expect(component.isBusy()).toBe(false);
  });

  it('reacts to the panel download and upload events', () => {
    const panel = fixture.debugElement.query(By.directive(CsvImportPanelComponent));
    expect(panel).not.toBeNull();

    panel.triggerEventHandler('downloadTemplate', undefined);
    expect(saveSpy.mock.calls[0][1]).toBe('plantilla-padron.csv');

    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });
    panel.triggerEventHandler('uploadFile', file);
    expect(component.successMessage()).toBe('Se procesaron 5 filas (5 agregadas).');
  });

  describe('single email entry', () => {
    it('reports the student as invited when the cohort is active', () => {
      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(service.addedEmails).toEqual(['ana@frc.utn.edu.ar']);
      expect(component.successTitle()).toBe('Alumno invitado');
      expect(component.successMessage()).toBe(
        'Le enviamos la invitación a ana@frc.utn.edu.ar. Podés seguir su estado en Invitaciones.',
      );
      expect(component.isAddingEmail()).toBe(false);
    });

    it('reports the student as added, invitation pending, when the cohort is a draft', () => {
      const cohort = facadeStub.cohort();
      facadeStub.cohort.set(cohort ? { ...cohort, status: 'DRAFT' } : null);

      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(component.successTitle()).toBe('Alumno agregado');
      expect(component.successMessage()).toBe(
        'Agregamos a ana@frc.utn.edu.ar al padrón. La invitación se envía cuando actives el curso.',
      );
    });

    it('goes back to the import title after a CSV upload', () => {
      component.addSingleEmail('ana@frc.utn.edu.ar');
      component.submitRoster(new File(['email\n'], 'padron.csv', { type: 'text/csv' }));

      expect(component.successTitle()).toBe('Padrón importado');
    });

    it('reports a duplicate roster email as such', () => {
      service.addEntryResponse = throwError(
        () =>
          new ApiError(
            {
              type: 'https://api.utn.edu.ar/problems/duplicate-roster-entry',
              title: 'duplicate-roster-entry',
              status: 409,
              detail: 'Email already in the roster',
              instance: '/course/course-cohorts/cohort-123/student-roster/entries',
              requestId: 'req-409',
            },
            'duplicate-roster-entry',
          ),
      );

      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(es.t(component.errorMessage())).toBe('Ese mail ya está en el padrón del curso.');
      expect(component.isAddingEmail()).toBe(false);
    });

    it('never shows the ApiError detail of a rejected addition', () => {
      service.addEntryResponse = throwError(
        () =>
          new ApiError(problemDetail('institutional_email must match pattern', 400), 'validation'),
      );

      component.addSingleEmail('ana@externa.com');

      expect(component.errorMessage()).toBe(
        'No pudimos agregar a esta persona. Revisá el correo y volvé a intentarlo.',
      );
    });

    it('uses the shared status text when the addition is forbidden', () => {
      service.addEntryResponse = throwError(
        () =>
          new ApiError(
            { ...problemDetail('Access is denied', 403), code: 'COURSE_ACCESS_DENIED' },
            null,
          ),
      );

      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(component.errorMessage()).toBe(
        'No tenés permiso para hacer esto. Si creés que es un error, consultalo con un docente o un administrador.',
      );
    });

    it('shows the addition fallback for an unexpected error', () => {
      service.addEntryResponse = throwError(() => new Error('Unexpected token < in JSON'));

      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(component.errorMessage()).toBe(
        'No pudimos agregar a esta persona. Revisá el correo y volvé a intentarlo.',
      );
    });

    it('blocks the addition when professor has read-only access', () => {
      facadeStub.isReadOnly.set(true);

      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(es.t(component.errorMessage())).toContain('permisos');
      expect(service.addedEmails).toEqual([]);
    });

    it('reacts to the panel addEmail event', () => {
      const panel = fixture.debugElement.query(By.directive(CsvImportPanelComponent));
      panel.triggerEventHandler('addEmail', 'ana@frc.utn.edu.ar');

      expect(service.addedEmails).toEqual(['ana@frc.utn.edu.ar']);
    });
  });

  it('hides the summary when closeSummary is called', () => {
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);
    fixture.detectChanges();
    expect(component.isSummaryOpen()).toBe(true);

    component.closeSummary();
    expect(component.isSummaryOpen()).toBe(false);
  });

  it('renders a keyboard-operable close button that returns to the cohort roster', () => {
    const router = TestBed.inject(Router);
    let navigatedUrl: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigatedUrl = [...commands];
      return Promise.resolve(true);
    };

    const closeButton = fixture.debugElement
      .queryAll(By.css('generic-button'))
      .find(btn => (btn.nativeElement as HTMLElement).textContent?.includes('Cerrar'));
    expect(closeButton).toBeDefined();
    expect((closeButton?.nativeElement as HTMLElement).getAttribute('aria-label')).toContain(
      'Cerrar ventana de importación',
    );

    closeButton?.triggerEventHandler('click', undefined);

    expect(navigatedUrl).toEqual(['/courses', 'cohort-123', 'roster']);
  });
});

describe('BLOB_SAVER', () => {
  it('defaults to the saveBlob implementation when not provided', () => {
    TestBed.configureTestingModule({});
    const saver = TestBed.inject(BLOB_SAVER);

    expect(saver).toBe(saveBlob);
  });
});

describe('saveBlob', () => {
  let createObjectURLSpy: Mock;
  let revokeObjectURLSpy: Mock;
  let clickSpy: Mock;
  let originalCreate: typeof URL.createObjectURL;
  let originalRevoke: typeof URL.revokeObjectURL;
  let originalClick: typeof HTMLAnchorElement.prototype.click;

  beforeEach(() => {
    originalCreate = URL.createObjectURL;
    originalRevoke = URL.revokeObjectURL;
    originalClick = HTMLAnchorElement.prototype.click;
    createObjectURLSpy = vi.fn().mockReturnValue('blob:mock-url');
    revokeObjectURLSpy = vi.fn();
    clickSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURLSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURLSpy,
    });
    Object.defineProperty(HTMLAnchorElement.prototype, 'click', {
      configurable: true,
      value: clickSpy,
    });
  });

  afterEach(() => {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: originalCreate });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: originalRevoke });
    Object.defineProperty(HTMLAnchorElement.prototype, 'click', {
      configurable: true,
      value: originalClick,
    });
  });

  it('triggers an anchor download and revokes the object URL', () => {
    const blob = new Blob(['nombre,email\n'], { type: 'text/csv' });

    saveBlob(blob, 'plantilla-padron.csv');

    expect(createObjectURLSpy).toHaveBeenCalledWith(blob);
    expect(clickSpy).toHaveBeenCalled();
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-url');
  });
});
