import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { of, throwError } from 'rxjs';
import { afterEach, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';

import { provideFakeLanguageCatalog } from '../../data-access/language-catalog-testing';
import {
  RubricAuthoringService,
  RubricWriteError,
} from '../../data-access/rubric-authoring.service';
import {
  TEST_CATALOG,
  TEST_DOCUMENT_WITH_CRITERIA,
  TEST_PRESET,
  validationOf,
} from '../../data-access/rubric-document-testing';
import { RubricDocument } from '../../data-access/rubric-document.models';
import { RubricEditorComponent } from '../../ui/rubric-editor/rubric-editor.component';
import { RubricAuthoringTabComponent } from './rubric-authoring-tab.component';

describe('RubricAuthoringTabComponent', () => {
  interface FakeResource {
    hasValue: ReturnType<typeof vi.fn>;
    value: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    reload: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
  }
  const resource = (value?: unknown): FakeResource => ({
    hasValue: vi.fn(() => value !== undefined),
    value: vi.fn(() => value),
    error: vi.fn((): unknown => undefined),
    reload: vi.fn(),
    set: vi.fn(),
  });
  const toast = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };
  let api: {
    document: FakeResource;
    catalog: FakeResource;
    presets: FakeResource;
    select: ReturnType<typeof vi.fn>;
    reload: ReturnType<typeof vi.fn>;
    validate: ReturnType<typeof vi.fn>;
    saveDocument: ReturnType<typeof vi.fn>;
    refreshDocument: ReturnType<typeof vi.fn>;
  };
  let fixture: ComponentFixture<RubricAuthoringTabComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const editor = (): RubricEditorComponent =>
    fixture.debugElement.query(By.directive(RubricEditorComponent))
      .componentInstance as RubricEditorComponent;

  const render = (): void => {
    fixture = TestBed.createComponent(RubricAuthoringTabComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
  };
  /** Lets the pause after an edit go by and the dry run answer. */
  const settle = (): void => {
    fixture.detectChanges();
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    toast.success.mockClear();
    toast.warning.mockClear();
    toast.error.mockClear();
    api = {
      document: resource(TEST_DOCUMENT_WITH_CRITERIA),
      catalog: resource(TEST_CATALOG),
      presets: resource({ language: 'JAVA', presets: [TEST_PRESET] }),
      select: vi.fn(),
      reload: vi.fn(),
      validate: vi.fn((document: RubricDocument) => of(validationOf(document))),
      saveDocument: vi.fn(() => of({})),
      refreshDocument: vi.fn(() => of(TEST_DOCUMENT_WITH_CRITERIA)),
    };
    TestBed.configureTestingModule({
      providers: [
        provideFakeLanguageCatalog(),
        { provide: RubricAuthoringService, useValue: api },
        { provide: ToastService, useValue: toast },
        provideSpanishI18n(),
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('selects the challenge when mounted and clears the selection when destroyed', () => {
    render();

    expect(api.select).toHaveBeenCalledWith('challenge-1');

    fixture.destroy();

    expect(api.select.mock.calls.at(-1)).toEqual([undefined]);
  });

  it('renders the editor once the document and the catalog are loaded', () => {
    render();

    expect(host().querySelector('app-rubric-editor')).not.toBeNull();
    expect(fixture.componentInstance.isLoading()).toBe(false);
  });

  it('renders the loading state while the reads are pending', () => {
    api.document = resource();

    render();

    expect(host().querySelector('app-rubric-editor')).toBeNull();
    expect(fixture.componentInstance.isLoading()).toBe(true);
    expect(host().textContent).toContain('Cargando');
  });

  it('offers to retry when a read failed', () => {
    api.catalog = resource();
    api.catalog.error.mockReturnValue(new Error('boom'));

    render();
    host().querySelector<HTMLElement>('generic-callout generic-button button')?.click();

    expect(host().textContent).toContain('No se pudo cargar la rúbrica');
    expect(api.reload.mock.calls.length).toBe(1);
  });

  describe('dry run', () => {
    it('checks the rubric once the professor pauses and keeps the answer', () => {
      render();

      settle();

      expect(api.validate.mock.calls.length).toBe(1);
      expect(fixture.componentInstance.validation().status).toBe('valid');
    });

    it('does not check on every edit, only after the pause', () => {
      render();
      settle();
      api.validate.mockClear();

      editor().changeArea('correctness', 30);
      fixture.detectChanges();
      editor().changeArea('correctness', 35);
      settle();

      expect(api.validate.mock.calls.length).toBe(1);
    });

    it('keeps the problems of a 422 and refuses to save until they are fixed', () => {
      api.validate.mockReturnValue(
        throwError(
          () =>
            new RubricWriteError(422, 'invalid', undefined, [
              { field: 'criteria.items[0].params.max_statements', code: 'RUBRIC_OUT_OF_RANGE' },
            ]),
        ),
      );
      render();

      settle();

      expect(fixture.componentInstance.validation().status).toBe('invalid');
      expect(fixture.componentInstance.canSaveChanges()).toBe(false);
    });

    it('says the check failed, without blocking, when the backend cannot answer', () => {
      api.validate.mockReturnValue(throwError(() => new RubricWriteError(503, 'down')));
      render();

      settle();

      expect(fixture.componentInstance.validation().status).toBe('failed');
    });
  });

  describe('save', () => {
    const edit = (): void => {
      render();
      settle();
      editor().changeArea('correctness', 30);
      settle();
    };

    it('validates, publishes the document, reads it again and tells the professor', () => {
      edit();
      const calls: string[] = [];
      api.validate.mockImplementation((document: RubricDocument) => {
        calls.push('validate');
        return of(validationOf(document));
      });
      api.saveDocument.mockImplementation(() => {
        calls.push('save');
        return of({});
      });
      api.refreshDocument.mockImplementation(() => {
        calls.push('refresh');
        return of(TEST_DOCUMENT_WITH_CRITERIA);
      });

      fixture.componentInstance.saveChanges();

      expect(calls).toEqual(['validate', 'save', 'refresh']);
      expect(
        (api.saveDocument.mock.calls[0][0] as RubricDocument).base.weights.correctness < 60,
      ).toBe(true);
      expect(toast.success.mock.calls.length).toBe(1);
      expect(fixture.componentInstance.saving()).toBe(false);
    });

    it('does nothing while it is already saving', () => {
      edit();
      fixture.componentInstance.saving.set(true);

      fixture.componentInstance.saveChanges();

      expect(api.saveDocument).not.toHaveBeenCalled();
    });

    it('marks the problems on the rubric when the backend rejects the document', () => {
      edit();
      api.saveDocument.mockReturnValue(
        throwError(
          () =>
            new RubricWriteError(422, 'invalid', undefined, [
              { field: 'criteria.pending_policy', code: 'RUBRIC_UNKNOWN_VALUE' },
            ]),
        ),
      );

      fixture.componentInstance.saveChanges();

      expect(fixture.componentInstance.validation().status).toBe('invalid');
      expect(toast.error.mock.calls.length).toBe(1);
      expect(fixture.componentInstance.saving()).toBe(false);
    });

    it('reads the stored rubric again and warns when it changed meanwhile', () => {
      edit();
      api.saveDocument.mockReturnValue(throwError(() => new RubricWriteError(409, 'conflict')));

      fixture.componentInstance.saveChanges();

      expect(api.document.reload.mock.calls.length).toBe(1);
      expect(toast.warning.mock.calls.length).toBe(1);
    });

    it('shows the reason of a 400 next to the generic message', () => {
      edit();
      api.saveDocument.mockReturnValue(
        throwError(
          () =>
            new RubricWriteError(400, 'bad', {
              type: undefined,
              title: undefined,
              detail: 'Unknown language',
              retryAfter: undefined,
            }),
        ),
      );

      fixture.componentInstance.saveChanges();

      expect(toast.error.mock.calls[0][1]).toBe('Unknown language');
    });

    it('reloads the document when publishing worked but reading it again failed', () => {
      edit();
      api.refreshDocument.mockReturnValue(throwError(() => new Error('offline')));

      fixture.componentInstance.saveChanges();

      expect(api.document.reload.mock.calls.length).toBe(1);
      expect(toast.success.mock.calls.length).toBe(1);
    });
  });

  it('discards the edits through the editor', () => {
    render();
    settle();
    editor().changeArea('correctness', 30);
    fixture.detectChanges();
    expect(fixture.componentInstance.isDirty()).toBe(true);

    fixture.componentInstance.discardChanges();
    fixture.detectChanges();

    expect(fixture.componentInstance.isDirty()).toBe(false);
  });
});
