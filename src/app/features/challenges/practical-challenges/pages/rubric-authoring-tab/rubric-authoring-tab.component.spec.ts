import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';

import { provideFakeLanguageCatalog } from '../../data-access/language-catalog-testing';
import { EvaluationRubricResponse } from '../../data-access/rubric-authoring.models';
import {
  RubricAuthoringService,
  RubricWriteError,
} from '../../data-access/rubric-authoring.service';
import { RubricEditorComponent } from '../../ui/rubric-editor/rubric-editor.component';
import { RubricAuthoringTabComponent } from './rubric-authoring-tab.component';

describe('RubricAuthoringTabComponent', () => {
  const stored: EvaluationRubricResponse = {
    mode: 'preset',
    evaluationProfileId: 'profile-introductory',
    profileName: 'introductory',
    profileVersion: 1,
    presetName: 'introductory',
    presetVersion: 1,
    language: 'java',
    correctnessThreshold: 60,
    weights: { correctness: 70, performance: 10, complexity: 10, style: 10 },
    styleChecks: ['NAMING', 'LONG_METHOD', 'DUPLICATE_LITERAL'],
  };
  const request = { mode: 'preset' as const, presetName: 'introductory', presetVersion: 1 };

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
    profiles: FakeResource;
    rubric: FakeResource;
    select: ReturnType<typeof vi.fn>;
    reload: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let fixture: ComponentFixture<RubricAuthoringTabComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const render = (): void => {
    fixture = TestBed.createComponent(RubricAuthoringTabComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
  };

  beforeEach(() => {
    toast.success.mockClear();
    toast.warning.mockClear();
    toast.error.mockClear();
    api = {
      profiles: resource([stored]),
      rubric: resource(stored),
      select: vi.fn(),
      reload: vi.fn(),
      save: vi.fn(() => of(stored)),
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

  it('selects the challenge when mounted and clears the selection when destroyed', () => {
    render();

    expect(api.select).toHaveBeenCalledWith('challenge-1');

    fixture.destroy();

    expect(api.select.mock.calls.at(-1)).toEqual([undefined]);
  });

  it('renders the editor once the catalog and the rubric are loaded', () => {
    render();

    expect(host().querySelector('app-rubric-editor')).not.toBeNull();
    expect(fixture.componentInstance.isLoading()).toBe(false);
  });

  it('renders the loading state while the reads are pending', () => {
    api.rubric = resource();

    render();

    expect(host().querySelector('app-rubric-editor')).toBeNull();
    expect(fixture.componentInstance.isLoading()).toBe(true);
    expect(host().textContent).toContain('Cargando');
  });

  it('renders a retry action that reloads both reads when one of them fails', () => {
    api.profiles = resource();
    api.profiles.error.mockReturnValue(new Error('unavailable'));

    render();
    host().querySelector<HTMLButtonElement>('generic-callout button')?.click();

    expect(fixture.componentInstance.hasError()).toBe(true);
    expect(api.reload).toHaveBeenCalledTimes(1);
  });

  it('stores the saved rubric, unlocks the form and confirms with a toast', () => {
    render();

    fixture.componentInstance.save(request);

    expect(api.save).toHaveBeenCalledWith(request);
    expect(api.rubric.set).toHaveBeenCalledWith(stored);
    expect(fixture.componentInstance.saving()).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('Rúbrica guardada. Aplica a los intentos nuevos.');
  });

  it('ignores a second save while one is in flight', () => {
    api.save.mockReturnValue(new Observable<EvaluationRubricResponse>(() => undefined));
    render();

    fixture.componentInstance.save(request);
    fixture.componentInstance.save(request);

    expect(api.save).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.saving()).toBe(true);
  });

  it('re-reads the rubric and warns when the backend answers a conflict', () => {
    api.save.mockReturnValue(throwError(() => new RubricWriteError(409, 'conflict')));
    render();

    fixture.componentInstance.save(request);

    expect(api.rubric.reload).toHaveBeenCalledTimes(1);
    expect(toast.warning).toHaveBeenCalledWith(
      'La rúbrica cambió mientras la editabas. Cargamos la versión actual: revisala y volvé a guardar.',
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  it('shows an error toast and keeps the form editable on any other failure', () => {
    api.save.mockReturnValue(throwError(() => new RubricWriteError(500, 'down')));
    render();

    fixture.componentInstance.save(request);

    expect(api.rubric.reload).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo guardar la rúbrica. Revisá los datos y volvé a intentar.',
      undefined,
    );
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  describe('save errors never show the backend text (UUID-010)', () => {
    const BACKEND =
      "Unknown style check 'NAME_NOT_DESCRIPTIVE'; allowed: NAMING, LONG_METHOD, DUPLICATE_LITERAL";
    const INVALID_TITLE = 'La rúbrica tiene datos que el corrector no acepta.';
    const INVALID_DETAIL =
      'Revisá que los criterios de estilo elegidos existan para este lenguaje y que, si Estilo pesa en la nota, tenga al menos un criterio activo.';
    const failWith = (error: unknown): void => {
      api.save.mockReturnValue(throwError(() => error));
      render();
      fixture.componentInstance.save(request);
    };
    const shown = (): string => JSON.stringify(toast.error.mock.calls);

    it('explains an invalid rubric in its own words instead of the backend text', () => {
      failWith(
        new RubricWriteError(400, 'invalid', {
          type: 'https://tpi.utn.frc/errors/invalid-evaluation-rubric',
          title: 'invalid-evaluation-rubric',
          detail: BACKEND,
          retryAfter: undefined,
        }),
      );

      expect(toast.error).toHaveBeenCalledWith(INVALID_TITLE, INVALID_DETAIL);
      expect(shown()).not.toContain('NAME_NOT_DESCRIPTIVE');
      expect(fixture.componentInstance.saving()).toBe(false);
    });

    it('never forwards the backend title or type either', () => {
      failWith(
        new RubricWriteError(400, 'invalid', {
          type: 'https://tpi.utn.frc/errors/invalid-evaluation-rubric',
          title: 'invalid-evaluation-rubric',
          detail: BACKEND,
          retryAfter: undefined,
        }),
      );

      expect(shown()).not.toContain('invalid-evaluation-rubric');
      expect(shown()).not.toContain('tpi.utn.frc');
    });

    it('explains a 400 without a backend detail the same way', () => {
      failWith(new RubricWriteError(400, 'invalid'));

      expect(toast.error).toHaveBeenCalledWith(INVALID_TITLE, INVALID_DETAIL);
    });

    it('keeps the language message for an unsupported language, without the backend text', () => {
      failWith(
        new RubricWriteError(400, 'unsupported', {
          type: 'https://tpi.utn.frc/errors/unsupported-language',
          title: 'unsupported-language',
          detail: 'Language KOTLIN is not supported',
          retryAfter: undefined,
        }),
      );

      const [message, detail] = toast.error.mock.calls[0] as [string, unknown];
      expect(message).not.toBe(INVALID_TITLE);
      expect(detail).toBeUndefined();
      expect(shown()).not.toContain('KOTLIN');
    });

    it('does not show the backend text of a server failure', () => {
      failWith(
        new RubricWriteError(500, 'down', {
          type: undefined,
          title: 'Internal Server Error',
          detail: 'NullPointerException at RubricService.java:88',
          retryAfter: undefined,
        }),
      );

      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo guardar la rúbrica. Revisá los datos y volvé a intentar.',
        undefined,
      );
      expect(shown()).not.toContain('NullPointerException');
    });

    it('uses the generic message for an error that is not from the backend', () => {
      failWith(new Error('network down'));

      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo guardar la rúbrica. Revisá los datos y volvé a intentar.',
        undefined,
      );
      expect(shown()).not.toContain('network down');
    });
  });

  it('saves what the editor emits', () => {
    render();
    const editor = fixture.debugElement.query(By.directive(RubricEditorComponent))
      .componentInstance as RubricEditorComponent;

    editor.saved.emit(request);

    expect(api.save).toHaveBeenCalledWith(request);
  });

  describe('state exposed to the page header', () => {
    const editorOf = (): RubricEditorComponent =>
      fixture.debugElement.query(By.directive(RubricEditorComponent))
        .componentInstance as RubricEditorComponent;

    it('has no changes until the editor changes', () => {
      render();

      expect(fixture.componentInstance.pendingChanges()).toBe(0);
      expect(fixture.componentInstance.isDirty()).toBe(false);
      expect(fixture.componentInstance.canSaveChanges()).toBe(true);
    });

    it('reports the editor changes and lets the header save them', () => {
      render();
      editorOf().chooseProfile('custom');
      fixture.detectChanges();

      expect(fixture.componentInstance.pendingChanges()).toBe(1);
      expect(fixture.componentInstance.isDirty()).toBe(true);
      expect(fixture.componentInstance.canSaveChanges()).toBe(true);
    });

    it('saves from the header with the same path as the editor button', () => {
      render();
      editorOf().chooseProfile('custom');
      fixture.detectChanges();

      fixture.componentInstance.saveChanges();

      expect(api.save).toHaveBeenCalledTimes(1);
      expect((api.save.mock.calls[0][0] as { mode: string }).mode).toBe('custom');
      expect(api.rubric.set).toHaveBeenCalledWith(stored);
      expect(toast.success).toHaveBeenCalledTimes(1);
    });

    it('reuses the conflict handling of the editor save', () => {
      api.save.mockReturnValue(throwError(() => new RubricWriteError(409, 'conflict')));
      render();
      editorOf().chooseProfile('custom');
      fixture.detectChanges();

      fixture.componentInstance.saveChanges();

      expect(api.rubric.reload).toHaveBeenCalledTimes(1);
      expect(toast.warning).toHaveBeenCalledTimes(1);
    });

    it('saves the unchanged preset from the header and ignores a duplicate in flight', () => {
      api.save.mockReturnValue(new Observable<EvaluationRubricResponse>(() => undefined));
      render();

      fixture.componentInstance.saveChanges();
      expect(api.save).toHaveBeenCalledWith(request);
      fixture.componentInstance.saveChanges();

      expect(api.save).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.canSaveChanges()).toBe(false);
    });

    it('discards the edits and goes back to the saved rubric', () => {
      render();
      editorOf().chooseProfile('custom');
      fixture.detectChanges();
      expect(fixture.componentInstance.isDirty()).toBe(true);

      fixture.componentInstance.discardChanges();
      fixture.detectChanges();

      expect(fixture.componentInstance.isDirty()).toBe(false);
      expect(editorOf().draft().mode).toBe('preset');
    });

    it('keeps the edits when discarding while a save is in flight', () => {
      api.save.mockReturnValue(new Observable<EvaluationRubricResponse>(() => undefined));
      render();
      editorOf().chooseProfile('custom');
      fixture.detectChanges();
      fixture.componentInstance.saveChanges();

      fixture.componentInstance.discardChanges();

      expect(fixture.componentInstance.isDirty()).toBe(true);
    });
  });
});
