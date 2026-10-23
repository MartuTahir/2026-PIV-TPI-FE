import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';

import { provideFakeLanguageCatalog } from '../../data-access/language-catalog-testing';
import {
  GradingEvaluator,
  LlmGradingRubric,
  LlmGradingRubricRequest,
} from '../../data-access/llm-grading-rubric.models';
import {
  LlmGradingRubricService,
  LlmRubricWriteError,
} from '../../data-access/llm-grading-rubric.service';
import { EvaluationRubricResponse } from '../../data-access/rubric-authoring.models';
import {
  RubricAuthoringService,
  RubricWriteError,
} from '../../data-access/rubric-authoring.service';
import { RubricEditorComponent } from '../../ui/rubric-editor/rubric-editor.component';
import { LlmGradingRubricTabComponent } from '../llm-grading-rubric-tab/llm-grading-rubric-tab.component';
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
  /** Template the backend offers as editable starting content; its weights total exactly 100. */
  const templateRubric: LlmGradingRubricRequest = {
    criteria: [
      {
        criterionId: 'functional_correctness',
        label: 'Functional correctness',
        description: 'Satisfy the stated requirements.',
        weight: 70,
      },
      {
        criterionId: 'code_quality',
        label: 'Code quality',
        description: 'Clear naming.',
        weight: 30,
      },
    ],
    instructionSections: [],
  };
  const storedLlmRubric: LlmGradingRubric = {
    ...templateRubric,
    rubricVersionId: 'version-1',
    challengeId: 'challenge-1',
    rubricVersion: 2,
    promptTemplateVersion: 'practical-grading-v1',
  };
  let api: {
    profiles: FakeResource;
    rubric: FakeResource;
    select: ReturnType<typeof vi.fn>;
    reload: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let evaluatorResource: FakeResource;
  let llm: {
    templateResource: ReturnType<typeof vi.fn>;
    rubric: ReturnType<typeof vi.fn>;
    evaluator: ReturnType<typeof vi.fn>;
    attemptCriteria: ReturnType<typeof vi.fn>;
    readRubric: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    selectEvaluator: ReturnType<typeof vi.fn>;
  };
  let fixture: ComponentFixture<RubricAuthoringTabComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const render = (aiEnabled = false): void => {
    fixture = TestBed.createComponent(RubricAuthoringTabComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.componentRef.setInput('aiEnabled', aiEnabled);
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
    evaluatorResource = resource();
    llm = {
      templateResource: vi.fn(() => resource()),
      rubric: vi.fn(() => resource()),
      evaluator: vi.fn(() => evaluatorResource),
      attemptCriteria: vi.fn(() => resource()),
      readRubric: vi.fn(() => of(null)),
      save: vi.fn(() => of(storedLlmRubric)),
      selectEvaluator: vi.fn(() => of({ challengeId: 'challenge-1', evaluator: 'LLM' })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideFakeLanguageCatalog(),
        { provide: RubricAuthoringService, useValue: api },
        { provide: LlmGradingRubricService, useValue: llm },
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

  it('shows the reason of a 400 exactly as the backend gives it', () => {
    const detail =
      "Unknown style check 'NAME_NOT_DESCRIPTIVE'; allowed: NAMING, LONG_METHOD, DUPLICATE_LITERAL";
    api.save.mockReturnValue(
      throwError(
        () =>
          new RubricWriteError(400, 'invalid', {
            type: 'https://tpi.utn.frc/errors/invalid-evaluation-rubric',
            title: 'invalid-evaluation-rubric',
            detail,
            retryAfter: undefined,
          }),
      ),
    );
    render();

    fixture.componentInstance.save(request);

    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo guardar la rúbrica. Revisá los datos y volvé a intentar.',
      detail,
    );
    expect(fixture.componentInstance.saving()).toBe(false);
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

  describe('LLM evaluator of the challenge', () => {
    const evaluatorOf = (evaluator: GradingEvaluator): FakeResource =>
      resource({ challengeId: 'challenge-1', evaluator });

    it('keeps the internal editor and sends no LLM read when the course has AI disabled', () => {
      render(false);

      expect(host().querySelector('generic-segmented')).toBeNull();
      expect(host().querySelector('app-rubric-editor')).not.toBeNull();
      expect(host().querySelector('app-llm-grading-rubric-tab')).toBeNull();
      expect(fixture.componentInstance.showLlm()).toBe(false);
    });

    it('offers the evaluator switch when the course has AI enabled', () => {
      evaluatorResource = evaluatorOf('INTERNAL');

      render(true);

      expect(host().querySelector('generic-segmented')).not.toBeNull();
      expect(host().querySelector('app-rubric-editor')).not.toBeNull();
      expect(host().querySelector('app-llm-grading-rubric-tab')).toBeNull();
    });

    it('swaps the internal editor for the LLM rubric when the evaluator is LLM', () => {
      evaluatorResource = evaluatorOf('LLM');

      render(true);

      expect(host().querySelector('app-llm-grading-rubric-tab')).not.toBeNull();
      expect(host().querySelector('app-rubric-editor')).toBeNull();
      expect(fixture.componentInstance.showLlm()).toBe(true);
    });

    it('does not switch the evaluator while the editor has unsaved changes', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      render(true);
      (
        fixture.debugElement.query(By.directive(RubricEditorComponent))
          .componentInstance as RubricEditorComponent
      ).chooseProfile('custom');
      fixture.detectChanges();

      fixture.componentInstance.chooseEvaluator('LLM');
      fixture.detectChanges();

      expect(fixture.componentInstance.costOpen()).toBe(false);
      expect(fixture.componentInstance.selection()).toBe('INTERNAL');
      expect(host().textContent).toContain('Guardá o descartá los cambios de la rúbrica primero');
      expect(host().querySelector('app-rubric-editor')).not.toBeNull();
    });

    it('asks for confirmation, with the cost notice, before activating LLM', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      render(true);

      fixture.componentInstance.chooseEvaluator('LLM');
      fixture.detectChanges();

      expect(fixture.componentInstance.costOpen()).toBe(true);
      expect(llm.selectEvaluator).not.toHaveBeenCalled();
      expect(host().textContent).toContain('consume una inferencia');
    });

    it('never stores the template: without a stored rubric it opens the LLM editor to review it', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      render(true);

      fixture.componentInstance.confirmLlm();
      fixture.detectChanges();

      expect(llm.readRubric).toHaveBeenCalledWith('challenge-1');
      expect(llm.save).not.toHaveBeenCalled();
      expect(llm.selectEvaluator).not.toHaveBeenCalled();
      expect(fixture.componentInstance.preparingLlm()).toBe(true);
      expect(fixture.componentInstance.selection()).toBe('LLM');
      expect(fixture.componentInstance.evaluatorSaving()).toBe(false);
      expect(host().querySelector('app-llm-grading-rubric-tab')).not.toBeNull();
      expect(host().querySelector('app-rubric-editor')).toBeNull();
      expect(host().textContent).toContain('Revisá la rúbrica LLM antes de activarla');
    });

    it('activates LLM once the teacher saves the rubric being prepared', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      render(true);
      fixture.componentInstance.confirmLlm();
      fixture.detectChanges();
      const llmTab = fixture.debugElement.query(By.directive(LlmGradingRubricTabComponent))
        .componentInstance as LlmGradingRubricTabComponent;

      llmTab.saved.emit(storedLlmRubric);

      expect(llm.selectEvaluator).toHaveBeenCalledWith('challenge-1', 'LLM');
      expect(evaluatorResource.set).toHaveBeenCalledWith({
        challengeId: 'challenge-1',
        evaluator: 'LLM',
      });
      expect(fixture.componentInstance.preparingLlm()).toBe(false);
      expect(toast.success).toHaveBeenCalledWith(
        'Evaluador LLM activado para los intentos nuevos.',
      );
    });

    it('does not touch the evaluator when a rubric is saved outside an activation', () => {
      evaluatorResource = evaluatorOf('LLM');
      render(true);

      fixture.componentInstance.llmRubricSaved();

      expect(llm.selectEvaluator).not.toHaveBeenCalled();
    });

    it('leaves a preparation without writing anything when INTERNAL is chosen again', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      render(true);
      fixture.componentInstance.confirmLlm();
      fixture.detectChanges();

      fixture.componentInstance.chooseEvaluator('INTERNAL');
      fixture.detectChanges();

      expect(fixture.componentInstance.preparingLlm()).toBe(false);
      expect(fixture.componentInstance.selection()).toBe('INTERNAL');
      expect(llm.selectEvaluator).not.toHaveBeenCalled();
      expect(host().querySelector('app-rubric-editor')).not.toBeNull();
    });

    it('goes back to the evaluator in force when the activation after the save is refused', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      llm.selectEvaluator.mockReturnValue(
        throwError(() => new LlmRubricWriteError(403, 'AI is not enabled for this course')),
      );
      render(true);
      fixture.componentInstance.confirmLlm();

      fixture.componentInstance.llmRubricSaved();
      fixture.detectChanges();

      expect(fixture.componentInstance.preparingLlm()).toBe(false);
      expect(fixture.componentInstance.selection()).toBe('INTERNAL');
      expect(host().textContent).toContain('No se pudo cambiar el evaluador');
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('keeps INTERNAL and explains the failure when the stored rubric cannot be read', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      llm.readRubric.mockReturnValue(throwError(() => new LlmRubricWriteError(500, 'unavailable')));
      render(true);

      fixture.componentInstance.confirmLlm();
      fixture.detectChanges();

      expect(llm.selectEvaluator).not.toHaveBeenCalled();
      expect(fixture.componentInstance.preparingLlm()).toBe(false);
      expect(fixture.componentInstance.selection()).toBe('INTERNAL');
      expect(fixture.componentInstance.evaluatorSaving()).toBe(false);
      expect(host().textContent).toContain('No se pudo cambiar el evaluador');
    });

    it('only writes the evaluator when the challenge already has a stored rubric', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      llm.readRubric.mockReturnValue(of(storedLlmRubric));
      render(true);

      fixture.componentInstance.confirmLlm();

      expect(llm.save).not.toHaveBeenCalled();
      expect(fixture.componentInstance.preparingLlm()).toBe(false);
      expect(llm.selectEvaluator).toHaveBeenCalledTimes(1);
      expect(llm.selectEvaluator).toHaveBeenCalledWith('challenge-1', 'LLM');
    });

    it('shows neither editor while the evaluator is still being read', () => {
      render(true);

      expect(fixture.componentInstance.evaluatorLoading()).toBe(true);
      expect(host().querySelector('app-rubric-editor')).toBeNull();
      expect(host().querySelector('app-llm-grading-rubric-tab')).toBeNull();
    });

    it('shows neither editor while the course has not said whether it has AI', () => {
      fixture = TestBed.createComponent(RubricAuthoringTabComponent);
      fixture.componentRef.setInput('challengeId', 'challenge-1');
      fixture.componentRef.setInput('aiEnabled', undefined);
      fixture.detectChanges();

      expect(fixture.componentInstance.aiPending()).toBe(true);
      expect(host().querySelector('generic-segmented')).toBeNull();
      expect(host().querySelector('app-rubric-editor')).toBeNull();
      expect(host().querySelector('app-llm-grading-rubric-tab')).toBeNull();
      expect(fixture.componentInstance.canSaveChanges()).toBe(false);
    });

    it('shows no editor and cannot save when the evaluator could not be read', () => {
      evaluatorResource = resource();
      evaluatorResource.error.mockReturnValue(new Error('offline'));

      render(true);

      expect(fixture.componentInstance.evaluatorUnknown()).toBe(true);
      expect(host().querySelector('app-rubric-editor')).toBeNull();
      expect(host().querySelector('app-llm-grading-rubric-tab')).toBeNull();
      expect(host().querySelector('generic-callout')).not.toBeNull();
      expect(fixture.componentInstance.canSaveChanges()).toBe(false);
    });

    it('leaves the confirmation without writing anything', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      render(true);

      fixture.componentInstance.chooseEvaluator('LLM');
      fixture.componentInstance.cancelLlm();

      expect(fixture.componentInstance.costOpen()).toBe(false);
      expect(fixture.componentInstance.selection()).toBe('INTERNAL');
      expect(llm.readRubric).not.toHaveBeenCalled();
      expect(llm.selectEvaluator).not.toHaveBeenCalled();
    });

    it('switches back to INTERNAL without confirmation', () => {
      evaluatorResource = evaluatorOf('LLM');
      llm.selectEvaluator.mockReturnValue(
        of({ challengeId: 'challenge-1', evaluator: 'INTERNAL' }),
      );
      render(true);

      fixture.componentInstance.chooseEvaluator('INTERNAL');

      expect(fixture.componentInstance.costOpen()).toBe(false);
      expect(llm.selectEvaluator).toHaveBeenCalledTimes(1);
      expect(llm.selectEvaluator).toHaveBeenCalledWith('challenge-1', 'INTERNAL');
      expect(llm.readRubric).not.toHaveBeenCalled();
      expect(llm.save).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('El desafío vuelve al motor interno.');
    });

    it('explains that LLM needs a saved rubric when the evaluator write is refused', () => {
      evaluatorResource = evaluatorOf('INTERNAL');
      llm.selectEvaluator.mockReturnValue(
        throwError(() => new LlmRubricWriteError(400, 'no rubric')),
      );
      llm.readRubric.mockReturnValue(of(storedLlmRubric));
      render(true);

      fixture.componentInstance.confirmLlm();
      fixture.detectChanges();

      expect(host().textContent).toContain('necesita una rúbrica guardada');
      expect(fixture.componentInstance.selection()).toBe('INTERNAL');
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('ignores a change to the evaluator already selected', () => {
      evaluatorResource = evaluatorOf('LLM');
      render(true);

      fixture.componentInstance.chooseEvaluator('LLM');

      expect(fixture.componentInstance.costOpen()).toBe(false);
      expect(llm.selectEvaluator).not.toHaveBeenCalled();
    });

    it('delegates the header save and discard to the LLM rubric', () => {
      evaluatorResource = evaluatorOf('LLM');
      render(true);
      const llmTab = fixture.debugElement.query(By.directive(LlmGradingRubricTabComponent))
        .componentInstance as LlmGradingRubricTabComponent;
      const save = vi.spyOn(llmTab, 'save');
      const reset = vi.spyOn(llmTab, 'reset');
      vi.spyOn(llmTab, 'canSave').mockReturnValue(true);

      fixture.componentInstance.saveChanges();
      fixture.componentInstance.discardChanges();

      expect(save).toHaveBeenCalledTimes(1);
      expect(reset).toHaveBeenCalledTimes(1);
    });
  });
});
