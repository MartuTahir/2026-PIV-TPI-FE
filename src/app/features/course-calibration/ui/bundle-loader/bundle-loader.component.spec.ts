import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ExportService } from '../../../../core/services/export.service';
import { ToastService } from '../../../../core/services/toast.service';
import { CourseCalibrationBundleService } from '../../data-access/calibration-bundle-api';
import { CalibrationGlossaryService, GlossaryTerm } from '../../data-access/calibration-glossary';
import { BundleCreated, BundleValidation } from '../../data-access/calibration-bundle.models';
import { llmProblem } from '../../data-access/calibration-error.testing';
import { BundleLoaderComponent } from './bundle-loader.component';

const CREATED: BundleCreated = {
  draft_id: 'd1',
  rubric_version_id: 'r1',
  golden_set_version_id: 'g1',
  skill_version_ids: [],
  warnings: [],
};
const VALID: BundleValidation = { valid: true, errors: [], warnings: [] };
const FILE_TEXT = JSON.stringify({ schema_version: 2, dimensions: [] });
const flush = (): Promise<void> => new Promise(resolve => setTimeout(resolve));

describe('BundleLoaderComponent', () => {
  let fixture: ComponentFixture<BundleLoaderComponent>;
  let page: BundleLoaderComponent;
  let element: HTMLElement;
  let api: {
    downloadPackage: ReturnType<typeof vi.fn>;
    validate: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  let exporter: { saveBlob: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.spyOn>;

  const file = (text = FILE_TEXT): File =>
    new File([text], 'bundle.json', { type: 'application/json' });
  const load = async (text = FILE_TEXT): Promise<void> => {
    page.pick([file(text)]);
    await flush();
    fixture.detectChanges();
  };
  const click = (label: string): void => {
    const button = [...element.querySelectorAll<HTMLElement>('generic-button')].find(item =>
      item.textContent?.includes(label),
    );
    button?.click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = {
      downloadPackage: vi.fn(() => of(new Blob(['zip']))),
      validate: vi.fn(() => of(VALID)),
      create: vi.fn(() => of(CREATED)),
    };
    exporter = { saveBlob: vi.fn() };
    toast = { success: vi.fn(), warning: vi.fn() };
    TestBed.configureTestingModule({
      imports: [BundleLoaderComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: CourseCalibrationBundleService, useValue: api },
        { provide: ExportService, useValue: exporter },
        { provide: ToastService, useValue: toast },
        {
          provide: CalibrationGlossaryService,
          useValue: {
            term: (id: string) => (): GlossaryTerm => ({
              id,
              name: id,
              brief: `brief ${id}`,
              extended: id,
            }),
          },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(BundleLoaderComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'c1');
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  it('explains loading the file and calibrating with the glossary, beside their steps', () => {
    const hints = [...element.querySelectorAll('.step app-glossary-hint')];

    expect(hints.map(hint => hint.closest('.step')?.querySelector('strong')?.textContent)).toEqual([
      'calibrationFlow.bundle.step3.title',
      'calibrationFlow.bundle.step4.title',
    ]);
    expect(hints.map(hint => hint.querySelector('button')?.getAttribute('aria-label'))).toEqual([
      'calibrationFlow.glossary.helpLabel',
      'calibrationFlow.glossary.helpLabel',
    ]);
  });

  it('downloads the package for the agent and says so when it fails', () => {
    page.download();
    expect(api.downloadPackage).toHaveBeenCalledWith('c1');
    expect(exporter.saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'calibration-package.zip');

    api.downloadPackage.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.download();
    fixture.detectChanges();
    expect(element.textContent).toContain('calibrationFlow.bundle.downloadError');
  });

  it('groups the errors by place with how to fix them, and copies them for the agent', async () => {
    api.validate.mockReturnValue(
      of({
        valid: false,
        errors: [
          { path: '/dimensions/0/levels/medium', message: 'falta el nivel' },
          { path: '/golden_cases/2/reference_scores', message: 'Falta el objeto' },
          { path: '/golden_cases/2/transcript', message: 'conversación corta' },
        ],
        warnings: [],
      }),
    );
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    await load(
      JSON.stringify({ dimensions: [{ key: 'autonomia', name: 'Autonomía' }], golden_cases: [] }),
    );

    expect(page.errorGroups().map(group => group.id)).toEqual(['criterion-0', 'case-3']);
    expect(page.errorGroups()[1].items).toHaveLength(2);
    expect(element.textContent).toContain('calibrationFlow.bundle.errorsTitle');
    expect(element.textContent).toContain('calibrationFlow.bundle.howToFix');
    // The technical lines stay folded, for the agent.
    expect(element.querySelector('.path')?.textContent).toContain('/dimensions/0/levels/medium');
    expect(element.textContent).not.toMatch(/bundle\.create(?!Blocked)/);

    click('calibrationFlow.bundle.copyErrors');
    await flush();
    const copied = writeText.mock.calls[0] as unknown as [string];
    expect(copied[0]).toContain('calibrationFlow.bundle.clipboardHeader');
    expect(copied[0]).toContain('/golden_cases/2/reference_scores');
    expect(copied[0]).toContain('Falta el objeto');
    expect(copied[0]).toContain('calibrationFlow.bundle.clipboardFooter');
    expect(toast.success).toHaveBeenCalled();
  });

  it('says it when the browser cannot copy', async () => {
    api.validate.mockReturnValue(
      of({ valid: false, errors: [{ path: '/x', message: 'y' }], warnings: [] }),
    );
    const writeText = vi.fn(() => Promise.reject(new Error('denied')));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await load();
    click('calibrationFlow.bundle.copyErrors');
    await flush();
    expect(toast.warning).toHaveBeenCalled();
  });

  it('rejects the zip of the package without reading it', async () => {
    page.pick([new File(['zip'], 'calibration-package.zip', { type: 'application/zip' })]);
    await flush();
    fixture.detectChanges();
    expect(api.validate).not.toHaveBeenCalled();
    expect(page.problem()).toBe('zip');
    expect(element.textContent).toContain('calibrationFlow.bundle.zipTitle');
    expect(element.textContent).toContain('calibrationFlow.bundle.chooseAnother');
  });

  it('opens the picker again from the message that asks for another file', async () => {
    page.pick([new File(['zip'], 'paquete.zip')]);
    await flush();
    fixture.detectChanges();
    const open = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    click('calibrationFlow.bundle.chooseAnother');
    expect(open).toHaveBeenCalled();
    open.mockRestore();
  });

  it('follows the four steps as the teacher advances', async () => {
    expect(page.step()).toBe(1);
    page.download();
    expect(page.step()).toBe(2);
    expect(page.downloaded()).toBe(true);
    await load();
    expect(page.step()).toBe(4);
    fixture.detectChanges();
    expect(element.querySelector('.step-current')?.getAttribute('aria-current')).toBe('step');
    expect(element.querySelectorAll('.step-done')).toHaveLength(3);
  });

  it('stays on the third step while the file has errors', async () => {
    api.validate.mockReturnValue(
      of({ valid: false, errors: [{ path: '/x', message: 'y' }], warnings: [] }),
    );
    await load();
    expect(page.step()).toBe(3);
    expect(element.textContent).toContain('calibrationFlow.bundle.createBlocked');
  });

  it('summarizes what a valid file creates', async () => {
    await load(
      JSON.stringify({
        dimensions: [{ name: 'Autonomía' }, { name: 'Razonamiento' }],
        golden_cases: [{}, {}, {}],
        skills: [{}],
      }),
    );
    expect(page.summary()).toEqual({
      criteria: ['Autonomía', 'Razonamiento'],
      cases: 3,
      skills: 1,
    });
    expect(page.criteriaNames()).toBe('Autonomía, Razonamiento');
    expect(element.textContent).toContain('calibrationFlow.bundle.summaryTitle');
    expect(element.textContent).toContain('Autonomía, Razonamiento');
    expect(element.textContent).toContain('calibrationFlow.bundle.summarySkills');
  });

  it('removes the file and goes back to the empty zone', async () => {
    await load();
    expect(page.hasFile()).toBe(true);
    page.clear();
    fixture.detectChanges();
    expect(page.hasFile()).toBe(false);
    expect(element.querySelector('#bundle-file-title')).toBeNull();
  });

  it('reads a file dropped on the zone, and ignores it for someone who cannot write', async () => {
    const zone = element.querySelector<HTMLElement>('.zone')!;
    const over = new Event('dragover', { cancelable: true });
    zone.dispatchEvent(over);
    fixture.detectChanges();
    expect(over.defaultPrevented).toBe(true);
    expect(page.dragging()).toBe(true);

    const drop = new Event('drop', { cancelable: true }) as Event & { dataTransfer: unknown };
    drop.dataTransfer = { files: [file()] };
    zone.dispatchEvent(drop);
    await flush();
    expect(page.dragging()).toBe(false);
    expect(api.validate).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();
    page.clear();
    zone.dispatchEvent(
      Object.assign(new Event('drop', { cancelable: true }), { dataTransfer: { files: [file()] } }),
    );
    await flush();
    expect(api.validate).toHaveBeenCalledTimes(1);
  });

  it('offers to create the draft when the file is valid, showing the warnings without blocking', async () => {
    api.validate.mockReturnValue(
      of({ valid: true, errors: [], warnings: [{ path: '/golden_cases/0', message: 'sin nota' }] }),
    );
    await load();
    expect(element.textContent).toContain('sin nota');
    expect(page.warningGroups()[0].id).toBe('case-1');
    expect(element.textContent).toContain('calibrationFlow.bundle.explain.caseGeneric');
    expect(element.textContent).toContain('calibrationFlow.bundle.validTitle');
    expect(page.valid()).toBe(true);
  });

  it('says a level gap of a criterion in the teacher words, with how to fix it', async () => {
    api.validate.mockReturnValue(
      of({
        valid: true,
        errors: [],
        warnings: [
          {
            path: '/golden_cases',
            code: 'LEVELS_INCOMPLETE',
            message: 'falta un nivel',
            params: { criterion: 'claridad', missing: { LOW: 2 } },
          },
        ],
      }),
    );
    await load();
    expect(element.textContent).toContain('calibrationCopilot.coverage.LOW');
    expect(element.textContent).toContain('calibrationCopilot.coverage.fix');
  });

  it('tells a file that is not JSON without calling the server', async () => {
    await load('{no es json');
    expect(api.validate).not.toHaveBeenCalled();
    expect(element.textContent).toContain('calibrationFlow.bundle.notJson');
    expect(element.textContent).toContain('calibrationFlow.bundle.chooseAnother');
  });

  it('copies a request to generate the file again when it is not JSON', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await load('{no es json');
    click('calibrationFlow.bundle.copyRequest');
    await flush();
    expect(writeText).toHaveBeenCalledWith('calibrationFlow.bundle.clipboardRegenerate');
    expect(toast.success).toHaveBeenCalled();
  });

  it('says a failed check in a banner and checks again on request', async () => {
    api.validate.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    await load();
    expect(element.textContent).toContain('calibrationFlow.bundle.checkError');
    expect(page.valid()).toBe(false);

    click('calibrationFlow.bundle.retryCheck');
    expect(api.validate).toHaveBeenCalledTimes(2);
    expect(page.valid()).toBe(true);
  });

  it('creates the draft with a key and opens its review (201)', async () => {
    await load();
    page.create();
    expect(api.create).toHaveBeenCalledWith('c1', JSON.parse(FILE_TEXT), expect.any(String));
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'review',
      'd1',
    ]);
  });

  it('does not create twice while the first request is in flight', async () => {
    const pending = new Subject<BundleCreated>();
    api.create.mockReturnValue(pending);
    await load();
    page.create();
    page.create();
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(page.creating()).toBe(true);
    pending.next(CREATED);
    pending.complete();
    expect(page.creating()).toBe(false);
  });

  it('shows the errors of a 422 and does not open the review', async () => {
    api.create.mockReturnValue(
      throwError(() =>
        llmProblem(422, { errors: [{ path: '/skills/0', message: 'skill vacía' }] }),
      ),
    );
    await load();
    page.create();
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
    expect(page.valid()).toBe(false);
    expect(element.textContent).toContain('skill vacía');
  });

  it('keeps the same key when a 5xx is retried, and a new one after a new attempt', async () => {
    api.create
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })))
      .mockReturnValue(of(CREATED));
    await load();
    page.create();
    fixture.detectChanges();
    expect(element.textContent).toContain('calibrationFlow.bundle.createError');
    expect(navigate).not.toHaveBeenCalled();

    page.create();
    const [first, second] = api.create.mock.calls;
    expect(second[2]).toBe(first[2]);

    // A different file is another attempt: it gets its own key.
    await load(JSON.stringify({ schema_version: 2, dimensions: [1] }));
    page.create();
    expect(api.create.mock.calls[2][2]).not.toBe(first[2]);
  });

  it('tells a 409 of a reused key apart from a server failure', async () => {
    api.create.mockReturnValue(
      throwError(() => llmProblem(409, { code: 'LLM_IDEMPOTENCY_KEY_REUSED' })),
    );
    await load();
    page.create();
    fixture.detectChanges();
    expect(element.textContent).toContain('calibrationFlow.bundle.createConflict');
  });

  it('does not create drafts for someone who cannot write', async () => {
    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();
    await load();
    page.create();
    expect(api.create).not.toHaveBeenCalled();
  });
});
