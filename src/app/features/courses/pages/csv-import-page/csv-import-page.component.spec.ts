import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi, type Mock } from 'vitest';

import { BLOB_SAVER, saveBlob } from '../../data-access/blob-saver';
import { CsvImportResult } from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import { CsvImportPanelComponent } from '../../ui/csv-import-panel/csv-import-panel.component';
import { CsvImportPageComponent } from './csv-import-page.component';

class CsvImportServiceStub {
  templateResponse: Observable<Blob> = of(new Blob(['nombre,email\n'], { type: 'text/csv' }));
  importResponse: Observable<CsvImportResult> = of({
    processedCount: 5,
    addedCount: 5,
    duplicatesCount: 0,
    rejectedCount: 0,
    errors: [],
  });

  downloadTemplate(): Observable<Blob> {
    return this.templateResponse;
  }

  importRoster(_file: File): Observable<CsvImportResult> {
    return this.importResponse;
  }
}

describe('CsvImportPageComponent', () => {
  let fixture: ComponentFixture<CsvImportPageComponent>;
  let component: CsvImportPageComponent;
  let service: CsvImportServiceStub;
  let saveSpy: Mock;

  beforeEach(async () => {
    service = new CsvImportServiceStub();
    saveSpy = vi.fn().mockImplementation((blob: Blob, name: string) => ({ blob, name }));

    await TestBed.configureTestingModule({
      imports: [CsvImportPageComponent],
      providers: [
        provideRouter([]),
        { provide: CsvImportService, useValue: service },
        { provide: BLOB_SAVER, useValue: saveSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CsvImportPageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('downloads the template and saves it locally', () => {
    component.downloadTemplate();

    expect(saveSpy.mock.calls[0][0]).toBeInstanceOf(Blob);
    expect(saveSpy.mock.calls[0][1]).toBe('plantilla-padron.csv');
    expect(component.isBusy()).toBe(false);
    expect(component.errorMessage()).toBe('');
  });

  it('surfaces the backend error when the template download fails', () => {
    service.templateResponse = throwError(() => new Error('Plantilla no disponible'));

    component.downloadTemplate();

    expect(component.errorMessage()).toBe('Plantilla no disponible');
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

  it('reacts to the panel download and upload events', () => {
    const panel = fixture.debugElement.query(By.directive(CsvImportPanelComponent));
    expect(panel).not.toBeNull();

    panel.triggerEventHandler('downloadTemplate', undefined);
    expect(saveSpy.mock.calls[0][1]).toBe('plantilla-padron.csv');

    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });
    panel.triggerEventHandler('uploadFile', file);
    expect(component.successMessage()).toBe('Se procesaron 5 filas (5 agregadas).');
  });

  it('hides the summary when closeSummary is called', () => {
    const file = new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' });

    component.submitRoster(file);
    fixture.detectChanges();
    expect(component.isSummaryOpen()).toBe(true);

    component.closeSummary();
    expect(component.isSummaryOpen()).toBe(false);
  });

  it('renders a keyboard-operable close button that returns to the course list', () => {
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

    expect(navigatedUrl).toEqual(['/courses']);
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
