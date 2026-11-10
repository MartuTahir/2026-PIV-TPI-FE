import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseImportAssetsService } from '../../data-access/course-import/course-import-assets.service';
import { CourseImportDrawerComponent } from './course-import-drawer.component';

/** A document that parses without errors: one unit, one section, the cohort's required fields. */
const VALID_DOCUMENT = {
  format: 'tpi.course-create/v1',
  subject: { name: 'Programación IV' },
  cohort: {
    displayName: 'Cohorte 2027',
    startDate: '2027-03-01',
    endDate: '2027-07-15',
    modality: 'PRESENTIAL',
  },
  units: [
    {
      ref: 'u1',
      name: 'Unidad uno',
      sections: [{ ref: 's1', name: 'Componentes' }],
    },
  ],
};

const PROMPT = '# Instrucciones para la IA';
const TEMPLATE = '{"format":"tpi.course-create/v1"}';

describe('CourseImportDrawerComponent', () => {
  let fixture: ComponentFixture<CourseImportDrawerComponent>;
  let component: CourseImportDrawerComponent;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const setup = (): void => {
    fixture = TestBed.createComponent(CourseImportDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseImportDrawerComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: CourseImportAssetsService,
          useValue: {
            prompt: (): Observable<string> => of(PROMPT),
            template: (): Observable<string> => of(TEMPLATE),
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('applies a valid document once and asks to close', () => {
    setup();
    const apply = vi.spyOn(component.apply, 'emit');
    const close = vi.spyOn(component.openChange, 'emit');

    component.onJsonChange(JSON.stringify(VALID_DOCUMENT));
    component.review();
    fixture.detectChanges();
    component.applyImport();

    expect(apply).toHaveBeenCalledTimes(1);
    const emitted = apply.mock.calls[0][0];
    expect(emitted.cohort.displayName).toBe('Cohorte 2027');
    expect(emitted.cohort.visibility).toBe('PRIVATE');
    expect(close).toHaveBeenCalledWith(false);
  });

  it('keeps the apply action disabled until the document is valid', () => {
    setup();
    const apply = vi.spyOn(component.apply, 'emit');

    component.onJsonChange('{"format": "tpi.course-create/v1"');
    component.review();
    fixture.detectChanges();

    expect(root().querySelector('#applyImport')).toBeNull();
    component.applyImport();
    expect(apply).not.toHaveBeenCalled();
  });

  it('lists each problem with the path the teacher wrote, and keeps it on screen', () => {
    setup();
    const wrong = { ...VALID_DOCUMENT, cohort: { ...VALID_DOCUMENT.cohort, modality: 'NOPE' } };

    component.onJsonChange(JSON.stringify(wrong));
    component.review();
    fixture.detectChanges();

    const rows = [...root().querySelectorAll('.issues li')];
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.some(row => row.querySelector('.issue-path')?.textContent?.includes('modality')),
    ).toBe(true);
    expect(root().querySelector('#applyImport')).toBeNull();
  });

  it('ends the issue list with the hidden count as a plain list item, not an issue', () => {
    setup();
    const many = { ...VALID_DOCUMENT, units: Array.from({ length: 60 }, () => ({})) };

    component.onJsonChange(JSON.stringify(many));
    component.review();
    fixture.detectChanges();

    const more = root().querySelector('.issues > li.issue-more');
    expect(more).not.toBeNull();
    expect(more?.classList.contains('issue')).toBe(false);
    expect(more?.querySelector('.issue-path')).toBeNull();
    expect(more?.textContent?.trim()).toMatch(/\d+/);
  });

  it('reads a document wrapped in a Markdown code fence', () => {
    setup();
    const fenced = '```json\n' + JSON.stringify(VALID_DOCUMENT) + '\n```';

    component.onJsonChange(fenced);
    component.review();

    expect(component.result()?.ok).toBe(true);
  });

  it('keeps the picked file name while the review is of the file text', async () => {
    setup();
    const file = new File([JSON.stringify(VALID_DOCUMENT)], 'curso.json', {
      type: 'application/json',
    });

    await component.onFilesSelected([file]);
    component.review();

    expect(component.fileName()).toBe('curso.json');
  });

  it('shows the pasted-text label when the text was edited after picking the file', async () => {
    setup();
    const pastedText = TestBed.inject(I18nPort).t('courses.import.ui.load.pastedText');
    const file = new File([JSON.stringify(VALID_DOCUMENT)], 'curso.json', {
      type: 'application/json',
    });

    await component.onFilesSelected([file]);
    component.onJsonChange(JSON.stringify({ ...VALID_DOCUMENT, format: 'otro' }));
    component.review();

    expect(component.fileName()).toBe(pastedText);
    expect(component.result()?.ok).toBe(false);
  });

  it('clears the file name when the textarea is cleared', async () => {
    setup();
    const file = new File([JSON.stringify(VALID_DOCUMENT)], 'curso.json', {
      type: 'application/json',
    });

    await component.onFilesSelected([file]);
    component.onJsonChange('');

    expect(component.fileName()).toBe('');
  });

  it('shows the prompt read-only when the AI tab opens', async () => {
    setup();

    component.selectTab('ai');
    await fixture.whenStable();
    fixture.detectChanges();

    const preview = root().querySelector('[role="tabpanel"]:not([hidden]) pre.preview');
    expect(preview?.textContent?.trim()).toBe(PROMPT);
    expect(root().querySelector('textarea.preview')).toBeNull();
  });

  it('puts the template tab between Load JSON and With AI, with a read-only preview', async () => {
    setup();

    expect(component.tabs().map(tab => tab.id)).toEqual(['load', 'template', 'ai']);

    component.selectTab('template');
    await fixture.whenStable();
    fixture.detectChanges();

    const panel = root().querySelector('[role="tabpanel"]:not([hidden])');
    expect(panel?.querySelector('pre.preview')?.textContent?.trim()).toBe(TEMPLATE);
    expect(panel?.querySelector('#downloadTemplate')).not.toBeNull();
    expect(panel?.querySelector('#copyTemplate')).not.toBeNull();
  });

  it('copies the prompt with the clipboard', async () => {
    setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    await component.copyPrompt();

    expect(writeText).toHaveBeenCalledWith(PROMPT);
    expect(component.feedback()).toBe('Copiado al portapapeles');
  });

  it('falls back to the textarea copy when the clipboard refuses', async () => {
    setup();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });

    await component.copyPrompt();

    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(component.feedback()).toBe('Copiado al portapapeles');
  });

  it('says so on screen when the prompt cannot be loaded', async () => {
    setup();
    const assets = TestBed.inject(CourseImportAssetsService);
    vi.spyOn(assets, 'prompt').mockReturnValue(throwError(() => new Error('404')));
    const writeText = vi.fn();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    await component.copyPrompt();
    fixture.detectChanges();

    expect(writeText).not.toHaveBeenCalled();
    expect(root().querySelector('.feedback')?.textContent?.trim()).toBe(
      'No se pudo obtener el archivo. Probá de nuevo.',
    );
  });
});
