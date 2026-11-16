import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ExportService } from '../../../../core/services/export.service';
import { ToastService } from '../../../../core/services/toast.service';
import { CourseCalibrationBundleService } from '../../data-access/calibration-bundle-api';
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
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(BundleLoaderComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'c1');
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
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

  it('shows the errors of an invalid file with their place and path, and copies them', async () => {
    api.validate.mockReturnValue(
      of({
        valid: false,
        errors: [{ path: '/dimensions/0/weight', message: 'falta el peso' }],
        warnings: [],
      }),
    );
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    await load();

    expect(api.validate).toHaveBeenCalledWith('c1', JSON.parse(FILE_TEXT));
    expect(element.textContent).toContain('calibrationFlow.bundle.errorsTitle');
    expect(element.textContent).toContain('falta el peso');
    expect(element.querySelector('.path')?.textContent).toContain('/dimensions/0/weight');
    expect(element.textContent).not.toContain('calibrationFlow.bundle.create');

    click('calibrationFlow.bundle.copyErrors');
    await flush();
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('- /dimensions/0/weight: falta el peso'),
    );
    expect(toast.success).toHaveBeenCalled();
  });

  it('offers to create the draft when the file is valid, showing the warnings without blocking', async () => {
    api.validate.mockReturnValue(
      of({ valid: true, errors: [], warnings: [{ path: '/golden_cases/0', message: 'sin nota' }] }),
    );
    await load();
    expect(element.textContent).toContain('sin nota');
    expect(element.textContent).toContain('calibrationFlow.bundle.validTitle');
    expect(page.valid()).toBe(true);
  });

  it('tells a file that is not JSON without calling the server', async () => {
    await load('{no es json');
    expect(api.validate).not.toHaveBeenCalled();
    expect(element.textContent).toContain('calibrationFlow.bundle.notJson');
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
