import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { CourseGoldenSetImportsService } from '../../data-access/course-calibration-api';
import { csvTemplate } from '../../data-access/golden-set-import';
import { GoldenSetImportModalComponent } from './golden-set-import-modal.component';

describe('GoldenSetImportModalComponent', () => {
  let fixture: ComponentFixture<GoldenSetImportModalComponent>;
  let modal: GoldenSetImportModalComponent;
  let imports: {
    create: ReturnType<typeof vi.fn>;
    validate: ReturnType<typeof vi.fn>;
    commit: ReturnType<typeof vi.fn>;
  };

  function render(existingCases = 0): void {
    imports = {
      create: vi.fn(() => of({ id: 'b1', state: 'PENDING', rows: 1 })),
      validate: vi.fn(() => of({ id: 'b1', state: 'READY', rows: 0 })),
      commit: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      imports: [GoldenSetImportModalComponent],
      providers: [provideFakeI18n(), { provide: CourseGoldenSetImportsService, useValue: imports }],
    });
    fixture = TestBed.createComponent(GoldenSetImportModalComponent);
    modal = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'c1');
    fixture.componentRef.setInput('versionId', 'gs1');
    fixture.componentRef.setInput('existingCases', existingCases);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  }

  it('checks the rows before anything is sent', () => {
    render();
    modal.useTemplate();
    expect(modal.canImport()).toBe(false);

    modal.check();

    expect(modal.rows()).toHaveLength(1);
    expect(modal.rows()[0]['result']).toBe('courses.calibration.import.rowOk');
    expect(modal.canImport()).toBe(true);
    expect(imports.create).not.toHaveBeenCalled();
  });

  it('creates, validates and commits the batch, then tells how many cases it added', () => {
    render();
    const imported = vi.fn();
    modal.imported.subscribe(imported);
    modal.useTemplate();
    modal.check();

    modal.importRows();

    expect(imports.create).toHaveBeenCalledWith(
      'c1',
      'gs1',
      'CSV',
      expect.any(Array),
      expect.any(String),
    );
    expect(imports.validate).toHaveBeenCalledWith('c1', 'b1');
    expect(imports.commit).toHaveBeenCalledWith('c1', 'b1');
    expect(imported).toHaveBeenCalledWith(1);
    expect(modal.open()).toBe(false);
  });

  it('does not commit a batch the service rejected', () => {
    render();
    imports.validate.mockReturnValue(of({ id: 'b1', state: 'FAILED', rows: 0 }));
    modal.useTemplate();
    modal.check();

    modal.importRows();

    expect(imports.commit).not.toHaveBeenCalled();
    expect(modal.problem()).toBe('courses.calibration.import.rejected');
    expect(modal.busy()).toBe(false);
  });

  it('keeps the same key when retrying a batch whose answer was lost', () => {
    render();
    imports.create.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
    modal.useTemplate();
    modal.check();

    modal.importRows();
    expect(modal.problem()).toBe('courses.calibration.import.failed');
    modal.importRows();

    const [first, second] = imports.create.mock.calls.map(call => call[4] as string);
    expect(second).toBe(first);
  });

  it('refuses rows with problems or more cases than the draft can hold', () => {
    render(4);
    modal.setText(csvTemplate() + 'Ana,Enunciado,"STUDENT: hola",80,70,75,90,60\n');
    modal.check();
    expect(modal.tooMany()).toBe(true);
    expect(modal.canImport()).toBe(false);

    modal.setFormat('JSON');
    modal.setText('[{"author":"","transcript":[]}]');
    modal.check();
    expect(modal.rowsWithIssues()).toBe(1);
    expect(modal.canImport()).toBe(false);
  });

  it('reads a picked JSON file and checks it', async () => {
    render();
    const file = new File(
      [
        JSON.stringify([
          {
            author: 'Ana',
            challengeContext: { statement: 'Enunciado' },
            transcript: [{ role: 'STUDENT', content: 'hola', position: 0 }],
            reference_scores: {
              AUTONOMY: 1,
              CLARITY: 2,
              PROGRESSION: 3,
              COMPLIANCE: 4,
              EFFICIENCY: 5,
            },
          },
        ]),
      ],
      'casos.json',
    );

    modal.readFile([file]);
    await vi.waitFor(() => expect(modal.checked()).not.toBeNull());

    expect(modal.format()).toBe('JSON');
    expect(modal.canImport()).toBe(true);
  });

  it('closes without keeping the text', () => {
    render();
    modal.useTemplate();

    modal.cancel();

    expect(modal.text()).toBe('');
    expect(modal.open()).toBe(false);
  });
});
