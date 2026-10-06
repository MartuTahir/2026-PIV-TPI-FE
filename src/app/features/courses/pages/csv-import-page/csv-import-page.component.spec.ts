import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi, type Mock } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { BLOB_SAVER, saveBlob } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortRole } from '../../data-access/course-cohort.models';
import { CsvImportResult } from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import { CsvImportPanelComponent } from '../../ui/csv-import-panel/csv-import-panel.component';
import { CsvImportPageComponent } from './csv-import-page.component';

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
  templateResponse: Observable<Blob> = of(new Blob(['nombre,email\n'], { type: 'text/csv' }));
  importResponse: Observable<CsvImportResult> = of({
    processedCount: 5,
    addedCount: 5,
    duplicatesCount: 0,
    rejectedCount: 0,
    errors: [],
  });
  addEntryResponse: Observable<void> = of(undefined);
  addedEmails: string[] = [];

  downloadTemplate(_cohortId: string): Observable<Blob> {
    return this.templateResponse;
  }

  importRoster(_cohortId: string, _file: File): Observable<CsvImportResult> {
    return this.importResponse;
  }

  addRosterEntry(_cohortId: string, email: string): Observable<void> {
    this.addedEmails.push(email);
    return this.addEntryResponse;
  }
}

describe('CsvImportPageComponent', () => {
  let fixture: ComponentFixture<CsvImportPageComponent>;
  let component: CsvImportPageComponent;
  let service: CsvImportServiceStub;
  let facadeStub: CohortContextFacadeStub;
  let saveSpy: Mock;

  beforeEach(async () => {
    service = new CsvImportServiceStub();
    facadeStub = new CohortContextFacadeStub();
    saveSpy = vi.fn().mockImplementation((blob: Blob, name: string) => ({ blob, name }));

    await TestBed.configureTestingModule({
      imports: [CsvImportPageComponent],
      providers: [
        provideRouter([]),
        { provide: CsvImportService, useValue: service },
        { provide: CohortContextFacade, useValue: facadeStub },
        { provide: BLOB_SAVER, useValue: saveSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CsvImportPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-123');
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('downloads the template and saves it locally', () => {
    component.downloadTemplate();

    expect(saveSpy.mock.calls[0][0]).toBeInstanceOf(Blob);
    expect(saveSpy.mock.calls[0][1]).toBe('plantilla-padron-cohort-123.csv');
    expect(component.isBusy()).toBe(false);
    expect(component.errorMessage()).toBe('');
  });

  it('surfaces the backend error when the template download fails', () => {
    service.templateResponse = throwError(() => new Error('Plantilla no disponible'));

    component.downloadTemplate();

    expect(component.errorMessage()).toBe('Plantilla no disponible');
    expect(component.isBusy()).toBe(false);
  });

  it('surfaces ApiError detail when the template download fails', () => {
    service.templateResponse = throwError(
      () =>
        new ApiError(
          problemDetail('No existe la plantilla para la cohorte solicitada.', 404),
          'validation',
        ),
    );

    component.downloadTemplate();

    expect(component.errorMessage()).toBe('No existe la plantilla para la cohorte solicitada.');
    expect(component.isBusy()).toBe(false);
  });

  it('reports the processed amount after a successful upload', () => {
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);

    expect(component.successMessage()).toBe('Se procesaron 5 filas (5 agregadas).');
    expect(component.isBusy()).toBe(false);
    expect(component.errorMessage()).toBe('');
  });

  it('opens the summary modal with the import result after a successful upload', () => {
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);
    fixture.detectChanges();

    expect(component.isSummaryOpen()).toBe(true);
    expect(component.importResult()).toEqual({
      processedCount: 5,
      addedCount: 5,
      duplicatesCount: 0,
      rejectedCount: 0,
      errors: [],
    });
    expect(fixture.debugElement.query(By.css('app-csv-import-summary'))).not.toBeNull();
  });

  it('keeps the summary closed when the upload fails', () => {
    service.importResponse = throwError(() => new Error('CSV inválido'));
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);
    fixture.detectChanges();

    expect(component.isSummaryOpen()).toBe(false);
    expect(fixture.debugElement.query(By.css('app-csv-import-summary'))).toBeNull();
  });

  it('surfaces the backend error when the upload fails', () => {
    service.importResponse = throwError(() => new Error('CSV inválido'));
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);

    expect(component.errorMessage()).toBe('CSV inválido');
    expect(component.isBusy()).toBe(false);
  });

  it('surfaces ApiError detail when upload fails', () => {
    service.importResponse = throwError(
      () =>
        new ApiError(
          problemDetail('El archivo CSV tiene un encabezado inválido.', 400),
          'validation',
        ),
    );
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);

    expect(component.errorMessage()).toBe('El archivo CSV tiene un encabezado inválido.');
    expect(component.isBusy()).toBe(false);
  });

  it('blocks upload when professor has read-only access', () => {
    facadeStub.isReadOnly.set(true);
    fixture.detectChanges();

    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });
    component.submitRoster(file);

    expect(component.errorMessage()).toContain('permisos');
    expect(component.isBusy()).toBe(false);
  });

  it('reacts to the panel download and upload events', () => {
    const panel = fixture.debugElement.query(By.directive(CsvImportPanelComponent));
    expect(panel).not.toBeNull();

    panel.triggerEventHandler('downloadTemplate', undefined);
    expect(saveSpy.mock.calls[0][1]).toBe('plantilla-padron-cohort-123.csv');

    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });
    panel.triggerEventHandler('uploadFile', file);
    expect(component.successMessage()).toBe('Se procesaron 5 filas (5 agregadas).');
  });

  describe('single email entry', () => {
    it('adds the email and reports where the invitation stands', () => {
      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(service.addedEmails).toEqual(['ana@frc.utn.edu.ar']);
      expect(component.successMessage()).toContain('Se agregó ana@frc.utn.edu.ar al padrón');
      expect(component.isAddingEmail()).toBe(false);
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
            null,
          ),
      );

      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(component.errorMessage()).toBe('Ese mail ya está en el padrón de la cohorte.');
      expect(component.isAddingEmail()).toBe(false);
    });

    it('surfaces the backend error when the addition fails', () => {
      service.addEntryResponse = throwError(
        () =>
          new ApiError(problemDetail('El email no pertenece a la institución.', 400), 'validation'),
      );

      component.addSingleEmail('ana@externa.com');

      expect(component.errorMessage()).toBe('El email no pertenece a la institución.');
    });

    it('blocks the addition when professor has read-only access', () => {
      facadeStub.isReadOnly.set(true);

      component.addSingleEmail('ana@frc.utn.edu.ar');

      expect(component.errorMessage()).toContain('permisos');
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
