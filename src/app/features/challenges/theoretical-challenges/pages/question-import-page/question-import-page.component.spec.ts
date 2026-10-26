import { I18nPort } from '../../../../../core/i18n';
import { provideSpanishI18n, provideSwitchableI18n } from '../../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../../core/models/problem-details.model';
import { ExportService } from '../../../../../core/services/export.service';
import {
  QuestionImportResult,
  QuestionImportTemplateFormat,
} from '../../data-access/question-file-import.models';
import { QuestionFileImportService } from '../../data-access/question-file-import.service';
import {
  QuestionFileExportService,
  QuestionExportFormat,
} from '../../data-access/question-file-export.service';
import { TheoryBankService } from '../../data-access/theory-bank.service';

import {
  OPEN_EXISTING_ACTION,
  QuestionImportPageComponent,
} from './question-import-page.component';

describe('QuestionImportPageComponent (HU108)', () => {
  let fixture: ComponentFixture<QuestionImportPageComponent>;
  const importFile = vi.fn<(cohortId: string, file: File) => Observable<QuestionImportResult>>();
  const downloadTemplate = vi.fn<(format: QuestionImportTemplateFormat) => Observable<Blob>>();
  const exportFile = vi.fn<(cohortId: string, format: QuestionExportFormat) => Observable<Blob>>();
  const saveBlob = vi.fn<(blob: Blob, name: string) => void>();
  const reload = vi.fn();

  /** The import page is opened from the bank of a course (HU111). */
  const courseRoute = (
    cohortId: string,
  ): { pathFromRoot: { paramMap: Observable<ParamMap> }[] } => ({
    pathFromRoot: [{ paramMap: of(convertToParamMap({ cohortId })) }],
  });

  const csv = (name = 'preguntas.csv'): File => new File(['type,statement\n'], name);

  /** What the page says about a file of another format. */
  const EXTENSION_TEXT = 'Tiene que ser un archivo .xlsx, .csv, .json, .xml, .gift o .txt.';

  /** HU109: a GIFT where one question has two correct answers, as the backend reports it. */
  const moodleResult = (): QuestionImportResult =>
    result({
      processedCount: 10,
      addedCount: 8,
      duplicateCount: 1,
      rejectedCount: 1,
      added: [],
      duplicates: [{ rowNumber: 3, itemId: 40 }],
      errors: [
        {
          rowNumber: 7,
          field: 'criterion.correct_index',
          code: 'VALIDATION_INVALID_VALUE',
          rule: 'item_import.moodle.multiple_correct',
          questionName: 'Pila LIFO',
        },
        {
          rowNumber: 9,
          field: 'row',
          code: 'VALIDATION_INVALID_VALUE',
          rule: 'item_import.moodle.unheard_of',
          questionName: '¿Qué devuelve pop() en una pila vacía?',
        },
      ],
    });

  /** Imports a file and leaves the result on screen. */
  const importOn = (page: QuestionImportPageComponent, file: File): void => {
    page.onFilesSelected([file]);
    page.submit();
    refresh();
  };

  const result = (overrides: Partial<QuestionImportResult> = {}): QuestionImportResult => ({
    processedCount: 4,
    addedCount: 2,
    duplicateCount: 1,
    rejectedCount: 1,
    added: [
      { rowNumber: 2, itemId: 51 },
      { rowNumber: 3, itemId: 52 },
    ],
    duplicates: [{ rowNumber: 4, itemId: 40 }],
    errors: [
      {
        rowNumber: 5,
        field: 'correct_option',
        code: 'VALIDATION_REQUIRED',
        rule: 'item.criterion.multiple_choice.correct_index_required',
      },
    ],
    ...overrides,
  });

  const render = (): QuestionImportPageComponent => {
    fixture = TestBed.createComponent(QuestionImportPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  const refresh = (): void => {
    fixture.detectChanges();
  };

  const pageText = (): string =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  beforeEach(() => {
    importFile.mockReset();
    downloadTemplate.mockReset();
    exportFile.mockReset();
    saveBlob.mockReset();
    reload.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: QuestionFileImportService, useValue: { importFile, downloadTemplate } },
        { provide: QuestionFileExportService, useValue: { exportFile } },
        { provide: ExportService, useValue: { saveBlob } },
        { provide: TheoryBankService, useValue: { reload } },
        { provide: ActivatedRoute, useValue: courseRoute('course-1') },
      ],
    });
  });

  const templateButtons = (): HTMLElement[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        '.template-actions [data-format]',
      ),
    );

  it('opens the export formats and downloads the selected format for the current course', () => {
    const blob = new Blob(['bank']);
    exportFile.mockReturnValue(of(blob));
    render();
    const root = fixture.nativeElement as HTMLElement;
    const exportButton = Array.from(root.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Exportar',
    );
    exportButton?.click();
    refresh();
    expect(exportFile).not.toHaveBeenCalled();
    const select = root.querySelector<HTMLSelectElement>('#question-export-options select');
    expect(select).not.toBeNull();
    expect(Array.from(select!.options).map(option => option.value)).toEqual([
      'json',
      'xlsx',
      'csv',
      'gift',
      'xml',
    ]);
    select!.value = 'xlsx';
    select!.dispatchEvent(new Event('change', { bubbles: true }));
    refresh();
    const downloadButton = Array.from(
      root.querySelectorAll<HTMLButtonElement>('#question-export-options button'),
    ).find(button => button.textContent?.trim() === 'Descargar');
    downloadButton?.click();

    expect(exportFile).toHaveBeenCalledWith('course-1', 'xlsx');
    expect(saveBlob).toHaveBeenCalledWith(blob, expect.stringMatching(/\.xlsx$/));
    expect(importFile).not.toHaveBeenCalled();
  });

  it('prevents concurrent exports and offers JSON after a format compatibility rejection', () => {
    const pending = new Subject<Blob>();
    exportFile.mockReturnValue(pending);
    const page = render();
    page.selectExportFormat('csv');
    page.downloadBank();
    page.downloadBank();
    expect(exportFile).toHaveBeenCalledTimes(1);
    expect(page.exporting()).toBe(true);

    pending.error(new ApiError({ status: 422, title: 'Internal detail' } as ProblemDetails, null));
    refresh();
    expect(page.exporting()).toBe(false);
    expect(pageText()).toContain('Elegí JSON');
    expect(pageText()).not.toContain('Internal detail');
  });

  it('offers the Excel template first and the CSV second, both from the backend', () => {
    render();

    expect(templateButtons().map(button => button.dataset['format'])).toEqual(['xlsx', 'csv']);
    expect(templateButtons().map(button => button.textContent?.trim())).toEqual([
      'Descargar plantilla de Excel',
      'Descargar en CSV',
    ]);
    expect(pageText()).toContain('CSV UTF-8 (delimitado por comas)');
  });

  it.each(['xlsx', 'csv'] as const)(
    'downloads the %s template and saves it with the name of the backend',
    format => {
      const file = new Blob(['plantilla']);
      downloadTemplate.mockReturnValue(of(file));
      const page = render();

      page.downloadTemplate(format);

      expect(downloadTemplate).toHaveBeenCalledWith(format);
      expect(saveBlob).toHaveBeenCalledWith(file, `plantilla-importacion-preguntas.${format}`);
      expect(page.downloading()).toBeUndefined();
    },
  );

  it('does not start a second download while one is running, and says it is downloading', () => {
    const pending = new Subject<Blob>();
    downloadTemplate.mockReturnValue(pending);
    const page = render();

    page.downloadTemplate('xlsx');
    page.downloadTemplate('csv');
    refresh();

    expect(downloadTemplate).toHaveBeenCalledTimes(1);
    expect(page.downloading()).toBe('xlsx');
    expect(pageText()).toContain('Descargando…');
    pending.complete();
    expect(page.downloading()).toBeUndefined();
  });

  it('says so when the template cannot be downloaded, and clears it on the next try', () => {
    downloadTemplate.mockReturnValue(throwError(() => new Error('sin conexion')));
    const page = render();

    page.downloadTemplate('xlsx');
    refresh();

    expect(saveBlob).not.toHaveBeenCalled();
    expect(pageText()).toContain('No pudimos descargar la plantilla.');

    downloadTemplate.mockReturnValue(of(new Blob(['plantilla'])));
    page.downloadTemplate('xlsx');
    refresh();
    expect(page.templateFailed()).toBe(false);
  });

  it('accepts an Excel file like a CSV', () => {
    const page = render();
    const xlsx = csv('preguntas.xlsx');

    page.onFilesSelected([xlsx]);

    expect(page.selectedFile()).toBe(xlsx);
    expect(page.fileProblem()).toBeUndefined();
  });

  it.each(['banco.xml', 'banco.gift', 'banco.txt'])(
    'HU109 - accepts the Moodle export %s',
    name => {
      const page = render();
      const file = csv(name);

      page.onFilesSelected([file]);

      expect(page.selectedFile()).toBe(file);
      expect(page.fileProblem()).toBeUndefined();
    },
  );

  it('HU109 - tells a professor with the questions in Moodle that the template is not needed', () => {
    render();

    expect(pageText()).toContain('¿Tus preguntas están en Moodle? No necesitás la plantilla');
    expect(pageText()).toContain('.json, .xlsx, .csv, .gift, .xml');
  });

  it('HU109 CA7 - shows each error of a Moodle export with its number and its name in the file', () => {
    importFile.mockReturnValue(of(moodleResult()));
    const page = render();

    importOn(page, csv('banco.gift'));

    expect(page.source()).toBe('moodle');
    expect(page.errorColumns().map(column => column.header)).toEqual([
      'N.º en el archivo',
      'Nombre en Moodle',
      'Motivo',
    ]);
    expect(page.errorRows()).toEqual([
      {
        key: '7-0',
        row: 7,
        name: 'Pila LIFO',
        reason:
          'Tiene más de una respuesta correcta: en el banco una opción múltiple tiene una sola',
      },
      {
        key: '9-1',
        row: 9,
        name: '¿Qué devuelve pop() en una pila vacía?',
        reason: 'La pregunta no se pudo importar.',
      },
    ]);
    const text = pageText();
    expect(text).toContain('Importación terminada, con preguntas para revisar');
    expect(text).toContain('Corregí estas preguntas en Moodle, exportalas de nuevo');
    expect(text).toContain('Estas preguntas del archivo no crearon una nueva');
    // The field of the question says nothing to the professor: the name points to it.
    expect(text).not.toContain('criterion.correct_index');
  });

  it('HU109 - names the tables of a Moodle export by its questions, not by rows', () => {
    importFile.mockReturnValue(of(moodleResult()));
    const page = render();

    importOn(page, csv('banco.xml'));

    const host = fixture.nativeElement as HTMLElement;
    const captions = Array.from(host.querySelectorAll('generic-table caption')).map(caption =>
      caption.textContent?.trim(),
    );
    expect(captions).toEqual([
      'Preguntas del archivo que ya estaban en el banco, con su número en el archivo y un botón para verlas',
      'Preguntas que no se importaron, con su número y su nombre en el archivo y el motivo de cada error',
    ]);
    expect(page.duplicateColumns()[0].header).toBe('N.º en el archivo');
  });

  it('HU109 - goes back to rows and columns when a spreadsheet follows a Moodle export', () => {
    importFile.mockReturnValueOnce(of(moodleResult())).mockReturnValueOnce(of(result()));
    const page = render();
    importOn(page, csv('banco.gift'));

    importOn(page, csv('preguntas.csv'));

    expect(page.source()).toBe('sheet');
    expect(page.errorColumns().map(column => column.header)).toEqual(['Fila', 'Columna', 'Motivo']);
    expect(pageText()).toContain('Importación terminada, con filas para revisar');
  });

  it('rejects a file that is neither Excel nor CSV before sending it, and says why', () => {
    const page = render();

    page.onFilesSelected([csv('preguntas.xls')]);
    refresh();

    expect(page.selectedFile()).toBeUndefined();
    expect(pageText()).toContain(EXTENSION_TEXT);
    expect(importFile).not.toHaveBeenCalled();
  });

  it('drops the previous result when the next picked file cannot be sent', () => {
    importFile.mockReturnValue(of(result()));
    const page = render();
    page.onFilesSelected([csv()]);
    page.submit();
    refresh();
    expect(page.result()).toBeDefined();

    page.onFilesSelected([csv('preguntas.xls')]);
    refresh();

    expect(page.result()).toBeUndefined();
    expect(pageText()).not.toContain('Importación terminada');
    expect(pageText()).toContain(EXTENSION_TEXT);
  });

  it('rejects a file larger than 1 MB before sending it', () => {
    const page = render();
    const big = new File(['x'.repeat(1024 * 1024 + 1)], 'grande.csv');

    page.onFilesSelected([big]);
    refresh();

    expect(page.selectedFile()).toBeUndefined();
    expect(pageText()).toContain('El archivo pasa el máximo de 1 MB.');
  });

  it('sends the picked file to the bank of the course and shows what happened with every row', () => {
    importFile.mockReturnValue(of(result()));
    const page = render();
    const file = csv();

    page.onFilesSelected([file]);
    refresh();
    expect(pageText()).toContain('preguntas.csv');

    page.submit();
    refresh();

    expect(importFile).toHaveBeenCalledWith('course-1', file);
    expect(page.selectedFile()).toBeUndefined();
    const text = pageText();
    expect(text).toContain('Importación terminada, con filas para revisar');
    expect(text).toContain(
      'Se importaron 2 de 4 preguntas. 1 ya estaban en tu banco y 1 no se importaron.',
    );
    expect(text).toContain('Ya estaban en tu banco');
    expect(text).toContain('Pregunta #40');
    expect(text).toContain('No se importaron');
    expect(text).toContain('correct_option');
  });

  it('explains a rejected row with the same text as the question editor', () => {
    importFile.mockReturnValue(
      of(
        result({
          errors: [
            {
              rowNumber: 7,
              field: 'row',
              code: 'VALIDATION_INVALID_VALUE',
              rule: 'item.statement.required',
            },
            {
              rowNumber: 8,
              field: 'type',
              code: 'VALIDATION_INVALID_VALUE',
              rule: 'item.option_id.reused',
            },
          ],
        }),
      ),
    );
    const page = render();
    page.onFilesSelected([csv()]);
    page.submit();

    expect(page.errorRows()).toEqual([
      { key: '7-0', row: 7, column: 'Toda la fila', reason: 'El enunciado no puede estar vacío' },
      { key: '8-1', row: 8, column: 'type', reason: 'La fila no se pudo importar.' },
    ]);
  });

  it('refreshes the bank only when the file created questions', () => {
    importFile.mockReturnValue(of(result({ addedCount: 0, added: [] })));
    const page = render();
    page.onFilesSelected([csv()]);
    page.submit();
    expect(reload).not.toHaveBeenCalled();

    importFile.mockReturnValue(of(result()));
    page.onFilesSelected([csv()]);
    page.submit();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('says why the backend rejected the whole file and imports nothing', () => {
    importFile.mockReturnValue(
      throwError(
        () =>
          new ApiError(
            {
              type: 'about:blank',
              title: 'Bad Request',
              status: 400,
              detail: 'file: item_import.file.encoding',
            } as ProblemDetails,
            null,
          ),
      ),
    );
    const page = render();
    page.onFilesSelected([csv()]);
    page.submit();
    refresh();

    expect(page.result()).toBeUndefined();
    expect(pageText()).toContain('No se importó ninguna pregunta');
    expect(pageText()).toContain('El archivo no está en UTF-8.');
    expect(page.submitting()).toBe(false);
  });

  it('does not send the file twice while the first upload is running', () => {
    const pending = new Subject<QuestionImportResult>();
    importFile.mockReturnValue(pending.asObservable());
    const page = render();
    page.onFilesSelected([csv()]);

    page.submit();
    page.submit();

    expect(importFile).toHaveBeenCalledTimes(1);
    expect(page.submitting()).toBe(true);
    pending.next(result());
    pending.complete();
    expect(page.submitting()).toBe(false);
  });

  it('opens an existing question in the editor of the course and goes back to the bank', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi
      .spyOn(router, 'navigate')
      .mockImplementation(() => Promise.resolve(true));
    const page = render();

    page.openExisting({
      row: { key: '4-40', row: 4, item: 'Pregunta #40', itemId: 40 },
      action: { id: OPEN_EXISTING_ACTION, label: 'Ver pregunta' },
    });
    expect(navigateSpy).toHaveBeenCalledWith([
      '/courses',
      'course-1',
      'question-bank',
      'questions',
      '40',
      'edit',
    ]);

    page.backToBank();
    expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'course-1', 'question-bank']);
  });

  it('switches the summary and the tables to the new language with a result on screen', async () => {
    const switchable = provideSwitchableI18n() as { useValue: I18nPort };
    TestBed.overrideProvider(I18nPort, { useValue: switchable.useValue });
    importFile.mockReturnValue(of(result()));
    const page = render();
    page.onFilesSelected([csv()]);
    page.submit();
    expect(page.summaryTitle()).toBe('Importación terminada, con filas para revisar');

    await TestBed.inject(I18nPort).setLang('en');

    expect(page.summaryTitle()).toBe('Import finished, with rows to review');
    expect(page.summaryText()).toBe(
      '2 of 4 questions were imported. 1 were already in your bank and 1 were not imported.',
    );
    expect(page.errorColumns().map(column => column.header)).toEqual(['Row', 'Column', 'Reason']);
  });

  it('clears the result to import another file', () => {
    importFile.mockReturnValue(of(result()));
    const page = render();
    page.onFilesSelected([csv()]);
    page.submit();

    page.importAnother();

    expect(page.result()).toBeUndefined();
    expect(page.failure()).toBeUndefined();
    expect(page.selectedFile()).toBeUndefined();
  });

  it('names each table with what it holds, not with the heading the screen reader just read', () => {
    importFile.mockReturnValue(of(result()));
    const page = render();
    page.onFilesSelected([csv()]);
    page.submit();
    refresh();

    const host = fixture.nativeElement as HTMLElement;
    const headings = Array.from(host.querySelectorAll('h3.table-title')).map(heading =>
      heading.textContent?.trim(),
    );
    const captions = Array.from(host.querySelectorAll('generic-table caption')).map(caption =>
      caption.textContent?.trim(),
    );
    expect(captions).toEqual([
      'Filas cuya pregunta ya estaba en el banco, con la pregunta y un botón para verla',
      'Filas que no se importaron, con la columna y el motivo de cada error',
    ]);
    expect(captions.some(caption => headings.includes(caption))).toBe(false);
  });

  it('keeps the live region in the page before any message, so screen readers announce what comes', () => {
    render();

    const region = (fixture.nativeElement as HTMLElement).querySelector('.status');
    expect(region).not.toBeNull();
    expect(region?.getAttribute('aria-live')).toBe('polite');
    expect(getComputedStyle(region!).display).not.toBe('none');
  });

  it('moves the focus to the result when the import button leaves the page', async () => {
    importFile.mockReturnValue(of(result()));
    const page = render();
    page.onFilesSelected([csv()]);
    refresh();

    page.submit();
    refresh();
    await fixture.whenStable();

    expect(document.activeElement?.id).toBe('import-result-title');
  });

  it('moves the focus back to the file step after importing another file or removing it', async () => {
    importFile.mockReturnValue(of(result()));
    const page = render();
    page.onFilesSelected([csv()]);
    page.submit();
    refresh();

    page.importAnother();
    refresh();
    await fixture.whenStable();

    expect(document.activeElement?.id).toBe('import-file-title');
  });
});
