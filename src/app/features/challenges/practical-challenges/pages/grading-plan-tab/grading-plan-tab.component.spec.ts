import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';

import {
  GradingPlanDocument,
  GradingPlanItem,
  GradingPlanState,
  PlanPromptEntry,
} from '../../data-access/grading-plan.models';
import { GradingPlanService, GradingPlanWriteError } from '../../data-access/grading-plan.service';
import { GradingPlanTemplatesService } from '../../data-access/grading-plan-templates.service';
import {
  fakeLanguageCatalog,
  provideFakeLanguageCatalog,
} from '../../data-access/language-catalog-testing';
import { JAVA_LANGUAGE } from '../../data-access/language-registry';
import { TEST_PRESET } from '../../data-access/rubric-document-testing';
import { GradingPlanTabComponent } from './grading-plan-tab.component';

describe('GradingPlanTabComponent', () => {
  beforeAll(() => {
    if (!HTMLElement.prototype.scrollIntoView) {
      HTMLElement.prototype.scrollIntoView = () => undefined;
    }
  });

  const resource = (initial?: unknown) => {
    const current = signal(initial);
    return {
      hasValue: vi.fn(() => current() !== undefined),
      value: vi.fn(() => current()),
      error: vi.fn((): unknown => undefined),
      reload: vi.fn(),
      set: vi.fn((value: unknown) => {
        current.set(value);
      }),
    };
  };

  const item = (
    itemId: string,
    weight: number,
    extra: Partial<GradingPlanItem> = {},
  ): GradingPlanItem => ({
    itemId,
    source: 'DETERMINISTIC',
    refType: 'DIMENSION',
    refId: itemId.toUpperCase(),
    weight,
    priority: 1,
    minimum: null,
    configuration: { label: '', description: '', params: {} },
    ...extra,
  });

  const ai = (itemId: string, weight: number): GradingPlanItem =>
    item(itemId, weight, {
      source: 'NON_DETERMINISTIC',
      refType: 'LLM_CRITERION',
      refId: itemId,
      configuration: { label: 'Names', description: 'Clear names', params: {} },
    });

  const documentOf = (
    items: GradingPlanItem[],
    extra: Partial<GradingPlanDocument> = {},
  ): GradingPlanDocument => ({
    schemaVersion: 1,
    language: 'JAVA',
    passingThreshold: 60,
    items,
    instructionSections: [],
    ...extra,
  });

  const criterion = {
    id: 'short_functions',
    name: 'Short functions',
    description: 'Keep functions short.',
    defaultImportance: 'HIGH' as const,
    params: [
      {
        id: 'max_statements',
        type: 'INTEGER' as const,
        name: 'Max',
        help: '',
        min: 5,
        max: 200,
        default: 25,
      },
    ],
    support: [
      { language: 'JAVA', applicability: 'APPLICABLE' as const },
      { language: 'JAVASCRIPT', applicability: 'NOT_APPLICABLE' as const, reason: 'no' },
    ],
  };
  const catalog = { categories: [{ id: 'functions', name: 'Functions', criteria: [criterion] }] };

  const stateOf = (
    document: GradingPlanDocument,
    extra: Partial<GradingPlanState> = {},
  ): GradingPlanState => {
    const version = { planVersionId: 'v-1', version: 1, createdAt: '2026-01-01', document };
    return { candidate: version, active: version, pendingPromptItemIds: [], ...extra };
  };

  const empty: GradingPlanState = { candidate: null, active: null, pendingPromptItemIds: [] };
  const entry: PlanPromptEntry = {
    planVersionId: 'v-1',
    itemId: 'names',
    prompt: {
      rubricVersionId: 'r-1',
      promptTemplateVersion: 't',
      previewSha256: 'abc',
      systemInstructions: 'Grade',
      inputJson: '{}',
      outputSchemaJson: '{}',
      approvalStatus: 'PENDING',
      approvedBy: null,
      approvedAt: null,
    },
  };

  const toast = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };
  let stateResource: ReturnType<typeof resource>;
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<GradingPlanTabComponent>;
  const tab = (): GradingPlanTabComponent => fixture.componentInstance;

  const render = (state: GradingPlanState = empty, language = 'JAVA'): void => {
    stateResource = resource(state);
    service['state'].mockReturnValue(stateResource);
    fixture = TestBed.createComponent(GradingPlanTabComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.componentRef.setInput('aiEnabled', true);
    fixture.componentRef.setInput('language', language);
    fixture.detectChanges();
  };

  const failing = (error: GradingPlanWriteError): Observable<never> => throwError(() => error);

  beforeEach(() => {
    Object.values(toast).forEach(spy => spy.mockClear());
    service = {
      state: vi.fn(),
      catalog: vi.fn(() => resource()),
      presets: vi.fn(() => resource()),
      save: vi.fn(() => of(empty)),
      simulate: vi.fn(() => of({ passingThreshold: 60, cases: [] })),
      read: vi.fn(() => of(empty)),
      prompts: vi.fn(() => of([entry])),
      approvePrompt: vi.fn(() => of(undefined)),
      approveAllPrompts: vi.fn(() => of(empty)),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: GradingPlanService, useValue: service },
        { provide: GradingPlanTemplatesService, useValue: { list: () => resource([]) } },
        provideFakeLanguageCatalog(),
        { provide: ToastService, useValue: toast },
        provideSpanishI18n(),
      ],
    });
  });

  it('starts an empty challenge from a valid plan that is not a change until it is edited', () => {
    render();
    expect(tab().draft()?.items.length).toBe(1);
    expect(tab().total()).toBe(100);
    expect(tab().pendingChanges()).toBe(0);
    expect(tab().isDirty()).toBe(false);
    expect(tab().canSaveChanges()).toBe(false);

    tab().changeItem(0, { minimum: 50 });
    expect(tab().isDirty()).toBe(true);
    expect(tab().canSaveChanges()).toBe(true);
  });

  it('asks before a starting point replaces edited evaluations, and loads it when nothing is lost', () => {
    render();
    const choose = vi.spyOn(tab(), 'choosePreset').mockImplementation(() => undefined);

    tab().requestPreset('preset-a');
    expect(choose).toHaveBeenCalledWith('preset-a');
    choose.mockClear();

    tab().changeItem(0, { minimum: 50 });
    tab().requestPreset('preset-a');
    expect(choose).not.toHaveBeenCalled();
    expect(tab().pendingPreset()).toBe('preset-a');

    // Cancelled: the edits stay and the select shows the starting point in force again.
    tab().cancelPreset();
    expect(tab().pendingPreset()).toBeNull();
    expect(tab().presetChoice()).toBe(tab().presetKey());
    expect(tab().isDirty()).toBe(true);

    tab().requestPreset('preset-a');
    tab().confirmPreset();
    expect(choose).toHaveBeenCalledWith('preset-a');
    expect(tab().pendingPreset()).toBeNull();
  });

  it('asks before taking an evaluation out of the plan, and keeps it if the teacher cancels', () => {
    render();
    const before = tab().draft()?.items.length;

    tab().askRemoveItem(0);

    expect(tab().removalIndex()).toBe(0);
    expect(tab().draft()?.items.length).toBe(before);

    tab().cancelRemoveItem();
    expect(tab().removalIndex()).toBeNull();
    expect(tab().draft()?.items.length).toBe(before);

    tab().askRemoveItem(0);
    tab().confirmRemoveItem();
    expect(tab().removalIndex()).toBeNull();
    expect(tab().draft()?.items.length).toBe((before ?? 0) - 1);
  });

  it('asks nothing while a save is in flight', () => {
    render();
    tab().saving.set(true);

    tab().askRemoveItem(0);

    expect(tab().removalIndex()).toBeNull();
  });

  it('explains the built-in level of the starting point, and says nothing for Personalizada', () => {
    service['presets'].mockReturnValue(resource({ language: 'JAVA', presets: [TEST_PRESET] }));
    render();
    const host = fixture.nativeElement as HTMLElement;

    expect(tab().presetDescription()).toBe('');
    expect(host.querySelector('.preset-description')).toBeNull();

    tab().choosePreset('introductory');
    fixture.detectChanges();

    expect(tab().presetDescription()).toBe(TEST_PRESET.description);
    expect(host.querySelector('.preset-description')?.textContent).toContain(
      TEST_PRESET.description,
    );

    tab().changeThreshold('80');
    fixture.detectChanges();

    expect(host.querySelector('.preset-description')).toBeNull();
  });

  it('keeps the saved plan visible but locked and unsavable while the language catalog failed', () => {
    const catalog = fakeLanguageCatalog();
    catalog.languages.set([]);
    catalog.state.set('error');
    const stored = documentOf([
      item('correctness', 50),
      item('style', 30),
      item('performance', 20),
    ]);
    render(stateOf(stored));

    expect(tab().canSaveChanges()).toBe(false);
    expect(tab().draft()).toEqual(stored);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-language-catalog-notice generic-callout')).not.toBeNull();
    expect(host.querySelector('app-plan-nav')).not.toBeNull();
    host
      .querySelector<HTMLButtonElement>('app-language-catalog-notice generic-button button')
      ?.click();
    expect(catalog.reloads()).toBe(1);
  });

  ['CSHARP', 'TYPESCRIPT', 'JAVA'].forEach(language => {
    describe(`a ${language} challenge the catalog cannot describe`, () => {
      const official = documentOf([
        item('correctness', 40),
        item('performance', 20),
        item('complexity', 10),
        item('style', 30),
      ]);

      beforeEach(() => {
        const catalog = fakeLanguageCatalog();
        catalog.languages.set([]);
        catalog.unavailable.set([{ code: language, name: language, reason: 'Down' }]);
      });

      it('keeps the official dimensions and weights exactly as stored', () => {
        render(stateOf({ ...official, language }), language);

        expect(
          tab()
            .draft()
            ?.items.map(entry => [entry.refId, entry.weight]),
        ).toEqual([
          ['CORRECTNESS', 40],
          ['PERFORMANCE', 20],
          ['COMPLEXITY', 10],
          ['STYLE', 30],
        ]);
        expect(tab().total()).toBe(100);
        // The stored plan is not reported as invalid because the language is unknown.
        expect(tab().issues()).toEqual([]);
        expect(tab().pendingChanges()).toBe(0);
        expect(
          (fixture.nativeElement as HTMLElement).querySelector('app-language-catalog-notice'),
        ).toBeNull();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain(
          'no están disponibles ahora',
        );
      });

      it('cannot be edited or saved, so defaults never replace it', () => {
        render(stateOf({ ...official, language }), language);

        tab().changeItem(0, { minimum: 50 });
        tab().changeThreshold('75');
        tab().choosePreset('standard');
        tab().addDimension('STYLE');
        tab().adjustWeights();

        expect(tab().draft()).toEqual({ ...official, language });
        expect(tab().canSaveChanges()).toBe(false);
        tab().saveChanges();
        expect(service['save']).not.toHaveBeenCalled();
        expect(tab().templateSaveDisabled()).toBe(true);
      });
    });
  });

  it('unlocks the same plan once the catalog describes the language again', () => {
    const catalog = fakeLanguageCatalog();
    const stored = documentOf([item('correctness', 70), item('style', 30)]);
    catalog.languages.set([]);
    catalog.state.set('error');
    render(stateOf(stored));
    expect(tab().languageLocked()).toBe(true);

    catalog.languages.set([JAVA_LANGUAGE]);
    catalog.state.set('ready');
    fixture.detectChanges();

    expect(tab().languageLocked()).toBe(false);
    expect(tab().draft()).toEqual(stored);
    tab().changeItem(0, { minimum: 50 });
    expect(tab().pendingChanges()).toBe(1);
  });

  it('has nothing to save when the stored plan is untouched', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    expect(tab().canSaveChanges()).toBe(false);
    expect(tab().activeVersion()).toBe(1);
  });

  it('blocks the save while the weights do not add up and says why', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().addDimension('STYLE');
    expect(tab().total()).toBe(110);
    expect(tab().isDirty()).toBe(true);
    expect(tab().canSaveChanges()).toBe(false);
    expect(
      tab()
        .summary()
        .map(line => line.text)
        .join(' '),
    ).toContain('110');

    tab().adjustWeights();
    expect(tab().total()).toBe(100);
    expect(tab().canSaveChanges()).toBe(true);
  });

  it('saves with the candidate it started from and reports when it activates', () => {
    const settled = vi.fn();
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().changeItem(0, { minimum: 50 });
    service['save'].mockReturnValue(of(stateOf(documentOf([item('correctness', 100)]))));

    tab().saveChanges({ onSettled: settled });

    const call = service['save'].mock.calls[0];
    expect(call[0]).toBe('challenge-1');
    expect(call[1]).toBe('v-1');
    expect((call[2] as GradingPlanDocument).items[0].minimum).toBe(50);
    expect(stateResource.set).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Plan guardado y activado');
    expect(settled).toHaveBeenCalledWith(true);
  });

  it('sends a null candidate for a challenge that has none yet', () => {
    render();
    tab().changeItem(0, { minimum: 50 });
    tab().saveChanges();
    expect(service['save'].mock.calls[0][1]).toBeNull();
  });

  it('sends the current unsaved draft to simulation and shows the returned result', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().changeThreshold('75');
    tab().activeView.set('simulate');
    const cases = [
      {
        caseId: 'case-1',
        items: [{ itemId: 'correctness', state: 'EVALUATED' as const, score: 80 }],
      },
    ];
    const result = { passingThreshold: 75, cases: [] };
    service['simulate'].mockReturnValue(of(result));

    tab().simulate(cases);

    expect(service['simulate']).toHaveBeenCalledWith('challenge-1', tab().draft(), cases);
    expect(tab().simulationResult()).toEqual(result);
    expect(tab().simulationLoading()).toBe(false);
  });

  it('keeps a read-only plan sidebar visible in the simulation tab', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().activeView.set('simulate');
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('app-plan-nav')).not.toBeNull();
    expect(rendered.querySelector('.plan-layout-testing.plan-layout-rail')).toBeNull();
    expect(rendered.querySelector('app-plan-nav generic-input')).toBeNull();
    expect(rendered.querySelector('app-plan-nav .side-bottom')).toBeNull();
    expect(rendered.querySelector('app-plan-nav .row')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('clears stale simulation results when either the draft or case inputs change', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().simulationResult.set({ passingThreshold: 60, cases: [] });
    tab().changeThreshold('75');
    expect(tab().simulationResult()).toBeNull();
    tab().simulationResult.set({ passingThreshold: 75, cases: [] });
    tab().clearSimulation();
    expect(tab().simulationResult()).toBeNull();
  });

  it('shows an inline error when the simulation endpoint fails', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    service['simulate'].mockReturnValue(failing(new GradingPlanWriteError(503, 'unavailable')));
    tab().simulate([
      {
        caseId: 'case-1',
        items: [{ itemId: 'correctness', state: 'EVALUATED', score: 80 }],
      },
    ]);
    expect(tab().simulationFailed()).toBe(true);
    expect(tab().simulationLoading()).toBe(false);
  });

  it('keeps the edits on a 409 and saves on top of the current candidate if the teacher goes on', () => {
    const settled = vi.fn();
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().changeItem(0, { minimum: 50 });
    service['save'].mockReturnValueOnce(failing(new GradingPlanWriteError(409, 'conflict')));
    const latest = stateOf(documentOf([item('correctness', 100)]));
    service['read'].mockReturnValue(
      of({
        ...latest,
        candidate: { ...latest.candidate!, planVersionId: 'v-2', version: 2 },
      }),
    );

    tab().saveChanges({ onSettled: settled });

    expect(service['read']).toHaveBeenCalledWith('challenge-1');
    expect(tab().conflictNotice()).toBe(true);
    expect(tab().pendingChanges()).toBe(1);
    expect(toast.warning).toHaveBeenCalled();
    expect(settled).toHaveBeenCalledWith(false);

    tab().keepEditing();
    expect(tab().conflictNotice()).toBe(false);
    service['save'].mockReturnValueOnce(of(latest));
    tab().saveChanges();
    expect(service['save'].mock.calls[1][1]).toBe('v-2');
  });

  it('puts Seguir editando first and the destructive Cargar la versión actual last', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().changeItem(0, { minimum: 50 });
    service['save'].mockReturnValueOnce(failing(new GradingPlanWriteError(409, 'conflict')));
    service['read'].mockReturnValue(of(stateOf(documentOf([item('correctness', 90)]))));
    tab().saveChanges();
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.conflict-actions button',
      ),
    );

    expect(buttons.map(button => button.textContent?.trim())).toEqual([
      'Seguir editando',
      'Cargar la versión actual',
    ]);
    expect(buttons[0].classList.contains('tpi-btn-ghost')).toBe(true);
    expect(buttons[1].classList.contains('tpi-btn-ghost')).toBe(true);
    expect(buttons[1].classList.contains('tpi-danger')).toBe(true);
  });

  it('drops the edits and shows the plan the backend holds when the teacher loads it', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().changeItem(0, { minimum: 50 });
    service['save'].mockReturnValueOnce(failing(new GradingPlanWriteError(409, 'conflict')));
    service['read'].mockReturnValue(
      of(stateOf(documentOf([item('correctness', 90), ai('names', 10)]))),
    );
    tab().saveChanges();

    tab().loadCurrent();

    expect(stateResource.set).toHaveBeenCalledTimes(1);
    expect(tab().conflictNotice()).toBe(false);
  });

  it('places a VALIDATION_ERROR on the item and field of its path', () => {
    render(stateOf(documentOf([item('correctness', 60), ai('names', 40)])));
    tab().changeItem(1, { minimum: 50 });
    service['save'].mockReturnValue(
      failing(
        new GradingPlanWriteError(400, 'invalid', undefined, [
          { field: 'document.items[1].minimum', code: 'VALIDATION_OUT_OF_RANGE' },
        ]),
      ),
    );

    tab().saveChanges();

    expect(
      tab()
        .issuesOfItem(1)
        .map(issue => issue.field),
    ).toEqual(['minimum']);
    expect(
      tab()
        .aiItems()
        .find(entry => entry.key === 'item:names')?.hasIssues,
    ).toBe(true);
    expect(tab().systemItems()[0].hasIssues).toBe(false);
    // The summary callout and the marked field say it: no toast repeats them.
    expect(toast.error).not.toHaveBeenCalled();
    expect(tab().saveFailureInline()).toBe(true);

    // Editing clears what the backend said about the previous draft.
    tab().changeItem(1, { minimum: 40 });
    expect(tab().issuesOfItem(1)).toEqual([]);
  });

  it('shows one summary when the backend rejects the plan as a whole', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().changeItem(0, { minimum: 50 });
    service['save'].mockReturnValue(
      failing(
        new GradingPlanWriteError(400, 'invalid', {
          code: 'PRACTICAL_EVALUATION_RUBRIC_INVALID',
          type: undefined,
          title: undefined,
          detail: undefined,
          retryAfter: undefined,
        }),
      ),
    );

    tab().saveChanges();

    expect(tab().rejectedAsWhole()).toBe(true);
    // The callout of the rejected plan is the one message.
    expect(toast.error).not.toHaveBeenCalled();
    expect(tab().saveFailureInline()).toBe(true);
  });

  it('loads the prompts of a candidate that waits and approves the plan prompt once', () => {
    const waiting = stateOf(documentOf([item('correctness', 60), ai('names', 40)]), {
      active: null,
      pendingPromptItemIds: ['names'],
    });
    render(waiting);
    expect(service['prompts']).toHaveBeenCalledWith('challenge-1', 'v-1');
    expect(tab().waiting()).toBe(true);
    expect(tab().showReview()).toBe(true);
    expect(tab().reviewEntries()).toEqual([entry]);
    expect(tab().reviewWeights().get('names')).toBe(40);

    service['approveAllPrompts'].mockReturnValue(
      of(stateOf(documentOf([item('correctness', 60), ai('names', 40)]))),
    );
    tab().approvePrompts([entry]);

    expect(service['approveAllPrompts']).toHaveBeenCalledWith('challenge-1', 'v-1');
    expect(service['approvePrompt']).not.toHaveBeenCalled();
    expect(stateResource.set).toHaveBeenCalled();
    expect(tab().approving()).toBeNull();
  });

  it('reviews the prompts of all the AI items together and approves them in one call', () => {
    const other: PlanPromptEntry = {
      ...entry,
      itemId: 'tone',
      prompt: { ...entry.prompt, rubricVersionId: 'r-2' },
    };
    const approved: PlanPromptEntry = {
      ...entry,
      itemId: 'style',
      prompt: { ...entry.prompt, rubricVersionId: 'r-3', approvalStatus: 'APPROVED' },
    };
    service['prompts'].mockReturnValue(of([approved, entry, other]));
    render(
      stateOf(documentOf([ai('names', 30), ai('style', 30), ai('tone', 40)]), {
        active: null,
        pendingPromptItemIds: ['names', 'tone'],
      }),
    );

    expect(tab().showReview()).toBe(true);
    expect(
      tab()
        .reviewEntries()
        .map(value => value.itemId),
    ).toEqual(['names', 'style', 'tone']);

    service['approveAllPrompts'].mockReturnValue(of(stateOf(documentOf([ai('names', 30)]))));
    tab().approvePrompts([entry, other]);

    expect(service['approveAllPrompts']).toHaveBeenCalledTimes(1);
    expect(service['approveAllPrompts']).toHaveBeenCalledWith('challenge-1', 'v-1');
    expect(service['approvePrompt']).not.toHaveBeenCalled();
    expect(tab().approving()).toBeNull();
  });

  it('hides the review while an AI item on screen is not the saved one', () => {
    render(
      stateOf(documentOf([item('correctness', 60), ai('names', 40)]), {
        active: null,
        pendingPromptItemIds: ['names'],
      }),
    );
    expect(tab().showReview()).toBe(true);

    const edited = tab().draft()!;
    tab().draft.set({
      ...edited,
      items: edited.items.map(value =>
        value.itemId === 'names'
          ? { ...value, configuration: { ...value.configuration, label: 'Edited' } }
          : value,
      ),
    });

    expect(tab().showReview()).toBe(false);
  });

  it('reports a failed prompt approval and reads the plan again', () => {
    const other: PlanPromptEntry = { ...entry, itemId: 'tone' };
    service['prompts'].mockReturnValue(of([entry, other]));
    render(
      stateOf(documentOf([ai('names', 60), ai('tone', 40)]), {
        active: null,
        pendingPromptItemIds: ['names', 'tone'],
      }),
    );
    service['approveAllPrompts'].mockReturnValue(failing(new GradingPlanWriteError(400, 'stale')));

    tab().approvePrompts([entry, other]);

    expect(service['approveAllPrompts']).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalled();
    expect(service['read']).toHaveBeenCalledWith('challenge-1');
    expect(tab().approving()).toBeNull();
  });

  it('falls back to per-item approval when the backend does not know the one-call endpoint', () => {
    const other: PlanPromptEntry = { ...entry, itemId: 'tone', planVersionId: 'v-1' };
    service['prompts'].mockReturnValue(of([entry, other]));
    render(
      stateOf(documentOf([ai('names', 60), ai('tone', 40)]), {
        active: null,
        pendingPromptItemIds: ['names', 'tone'],
      }),
    );
    service['approveAllPrompts'].mockReturnValue(
      failing(
        new GradingPlanWriteError(404, 'missing', {
          code: 'ROUTE_NOT_FOUND',
          type: undefined,
          title: undefined,
          detail: undefined,
          retryAfter: undefined,
        }),
      ),
    );
    service['approvePrompt'].mockReturnValue(of(undefined));
    service['read'].mockReturnValue(of(stateOf(documentOf([ai('names', 60), ai('tone', 40)]))));

    tab().approvePrompts([entry, other]);

    expect(service['approvePrompt']).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalled();
    expect(tab().approving()).toBeNull();
  });

  it('does not fall back when a 404 names a missing challenge', () => {
    const other: PlanPromptEntry = { ...entry, itemId: 'tone', planVersionId: 'v-1' };
    service['prompts'].mockReturnValue(of([entry, other]));
    render(
      stateOf(documentOf([ai('names', 60), ai('tone', 40)]), {
        active: null,
        pendingPromptItemIds: ['names', 'tone'],
      }),
    );
    service['approveAllPrompts'].mockReturnValue(
      failing(
        new GradingPlanWriteError(404, 'missing', {
          code: 'PRACTICAL_CHALLENGE_NOT_FOUND',
          type: undefined,
          title: undefined,
          detail: undefined,
          retryAfter: undefined,
        }),
      ),
    );

    tab().approvePrompts([entry, other]);

    expect(service['approvePrompt']).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
    expect(tab().approving()).toBeNull();
  });

  it('reads the prompts again when the one-call approval fails, so a stale hash is not retried', () => {
    render(
      stateOf(documentOf([item('correctness', 60), ai('names', 40)]), {
        active: null,
        pendingPromptItemIds: ['names'],
      }),
    );
    service['prompts'].mockClear();
    service['approveAllPrompts'].mockReturnValue(failing(new GradingPlanWriteError(400, 'stale')));

    tab().approvePrompts([entry]);

    expect(toast.error).toHaveBeenCalled();
    expect(service['prompts']).toHaveBeenCalledWith('challenge-1', 'v-1');
  });

  it('preserves edits made before and during prompt approval refresh', () => {
    const waiting = stateOf(documentOf([item('correctness', 60), ai('names', 40)]), {
      active: null,
      pendingPromptItemIds: ['names'],
    });
    render(waiting);
    tab().changeThreshold('75');
    const refreshed = stateOf(documentOf([item('correctness', 60), ai('names', 40)]));
    const readResponse = new Subject<GradingPlanState>();
    service['approveAllPrompts'].mockReturnValue(readResponse.asObservable());

    tab().approvePrompts([entry]);
    readResponse.next(refreshed);
    readResponse.complete();

    expect(tab().draft()?.passingThreshold).toBe(75);
    expect(tab().isDirty()).toBe(true);
  });

  describe('the base rules of the prompt', () => {
    const pendingState = (promptInstructions?: string): GradingPlanState =>
      stateOf(documentOf([ai('names', 100)], promptInstructions ? { promptInstructions } : {}), {
        active: null,
        pendingPromptItemIds: ['names'],
      });

    it('counts an edit of the rules as a change and goes back to nothing when restored', () => {
      render(pendingState());
      expect(tab().isDirty()).toBe(false);

      tab().changePromptInstructions('Grade only the supplied criteria.');
      expect(tab().draft()?.promptInstructions).toBe('Grade only the supplied criteria.');
      expect(tab().isDirty()).toBe(true);

      tab().changePromptInstructions(null);
      expect(tab().draft()?.promptInstructions).toBeNull();
      expect(tab().isDirty()).toBe(false);
    });

    it('offers the saved prompt to approve until the rules are edited, then shows the draft', () => {
      render(pendingState());
      expect(tab().showReview()).toBe(true);
      expect(tab().showPromptPanel()).toBe(true);

      tab().changePromptInstructions('Another text.');
      expect(tab().showReview()).toBe(false);
      // The same panel keeps going as the draft, which can be approved at once.
      expect(tab().showPromptPanel()).toBe(true);

      tab().changePromptInstructions(null);
      expect(tab().showReview()).toBe(true);
    });

    it('shows the saved prompt again when the saved plan already carries the same rules', () => {
      render(pendingState('Own rules.'));
      expect(tab().showReview()).toBe(true);
      tab().changePromptInstructions('Own rules.');
      expect(tab().showReview()).toBe(true);
    });

    it('keeps the text and says so when the backend answers a plan without the rules that were sent', () => {
      render(pendingState());
      // The backend ignores the field it does not know and answers the plan it already had.
      service['save'].mockReturnValue(of(pendingState()));

      tab().changePromptInstructions('Own rules.');
      tab().saveChanges();

      expect(tab().draft()?.promptInstructions).toBe('Own rules.');
      expect(tab().isDirty()).toBe(true);
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('approving a draft saves the plan and approves it in one request', () => {
      render(pendingState());
      service['approvePrompt'].mockClear();
      service['save'].mockReturnValue(of(pendingState('Own rules.')));

      tab().changePromptInstructions('Own rules.');
      tab().approvePrompts([entry]);

      expect(service['save']).toHaveBeenCalledTimes(1);
      expect(service['save'].mock.calls[0][3]).toBe(true);
      expect(service['approvePrompt']).not.toHaveBeenCalled();
    });

    it('never approves by itself when it saves: the teacher approves the saved prompt', () => {
      const state = pendingState();
      render(state);
      service['approvePrompt'].mockClear();
      service['save'].mockReturnValue(of(pendingState('Own rules.')));

      tab().changePromptInstructions('Own rules.');
      tab().saveChanges();

      expect(service['save']).toHaveBeenCalledTimes(1);
      expect(service['approvePrompt']).not.toHaveBeenCalled();
    });
  });

  describe('the single plan prompt', () => {
    const withPrompt = (): GradingPlanState =>
      stateOf(documentOf([item('correctness', 60), ai('names', 40)]), {
        active: null,
        pendingPromptItemIds: ['names'],
      });

    it('lists the prompt row in the AI group and hides the panel while a system item is selected', () => {
      render(withPrompt());

      expect(tab().aiItems()[0].key).toBe('prompt');
      expect(tab().systemItems().length).toBe(1);
      expect(tab().showPromptPanel()).toBe(false);

      tab().selectItem('prompt');
      fixture.detectChanges();
      expect(tab().showPromptPanel()).toBe(true);

      tab().selectItem('item:correctness');
      fixture.detectChanges();
      expect(tab().showPromptPanel()).toBe(false);
    });

    it('has no prompt row or panel when the plan has no AI criteria', () => {
      render(stateOf(documentOf([item('correctness', 100)])));

      expect(tab().aiItems()).toEqual([]);
      expect(tab().showPromptPanel()).toBe(false);
    });

    it('opens and reveals the prompt when the blocked exit sends the teacher to it', () => {
      render(withPrompt());
      expect(tab().showPromptPanel()).toBe(false);

      tab().focusPromptReview();
      fixture.detectChanges();

      expect(tab().selectedKey()).toBe('prompt');
      expect(tab().showPromptPanel()).toBe(true);
    });

    it('leaves the plan in the editing view when it opens the prompt', () => {
      render(withPrompt());
      tab().activeView.set('simulate');

      tab().focusPromptReview();
      fixture.detectChanges();

      expect(tab().activeView()).toBe('edit');
      expect(tab().showPromptPanel()).toBe(true);
    });

    it('waits for the plan to load before opening the prompt from a fresh page', () => {
      render(empty);
      tab().focusPromptReview();
      expect(tab().showPromptPanel()).toBe(false);

      stateResource.set(withPrompt());
      fixture.detectChanges();

      expect(tab().selectedKey()).toBe('prompt');
      expect(tab().showPromptPanel()).toBe(true);
    });
  });

  it('adds a catalog criterion with its default parameters and edits them', () => {
    service['catalog'].mockReturnValue(resource(catalog));
    render(stateOf(documentOf([item('correctness', 100)])));
    expect(tab().catalogChoices()[0].criteria[0].blocked).toBeNull();

    tab().addCriterion(criterion);
    const added = tab().draft()!.items[1];
    expect(added.configuration.params).toEqual({ maxStatements: 25 });
    expect(tab().catalogChoices()[0].criteria[0].blocked).toBe('added');
    expect(tab().criterionOf(added)?.name).toBe('Short functions');
    expect(tab().categoryName(added)).toBe('Functions');

    tab().changeParam(1, { id: 'max_statements', value: 999 });
    expect(tab().draft()?.items[1].configuration.params).toEqual({ maxStatements: 999 });
    expect(
      tab()
        .issuesOfItem(1)
        .map(issue => `${issue.field}:${issue.key}`),
    ).toEqual(['param:max_statements:paramRange']);
    expect(tab().canSaveChanges()).toBe(false);
  });

  it('uses the refactoring rubric metadata for a refactoring plan', () => {
    const catalog = fakeLanguageCatalog();
    catalog.languages.set([
      {
        ...JAVA_LANGUAGE,
        refactoring: {
          applicableDimensions: ['correctness', 'complexity', 'style'],
          availableStyleChecks: ['NAMING', 'LONG_METHOD', 'DUPLICATE_LITERAL'],
          defaultStyleChecks: ['NAMING', 'LONG_METHOD', 'DUPLICATE_LITERAL'],
        },
      },
    ]);
    render(stateOf(documentOf([item('correctness', 100)])));
    fixture.componentRef.setInput('challengeType', 'REFACTORING');
    fixture.detectChanges();

    expect(
      tab()
        .dimensionChoices()
        .filter(choice => choice.value === 'COMPLEXITY' || choice.value === 'STYLE')
        .map(choice => choice.blocked),
    ).toEqual([null, null]);
  });

  it('keeps static dimensions blocked for an algorithms plan', () => {
    const catalog = fakeLanguageCatalog();
    catalog.languages.set([
      {
        ...JAVA_LANGUAGE,
        applicableDimensions: ['correctness'],
        refactoring: {
          applicableDimensions: ['correctness', 'complexity', 'style'],
          availableStyleChecks: ['NAMING'],
          defaultStyleChecks: ['NAMING'],
        },
      },
    ]);
    render(stateOf(documentOf([item('correctness', 100)])));

    expect(
      tab()
        .dimensionChoices()
        .filter(choice => choice.value === 'COMPLEXITY' || choice.value === 'STYLE')
        .map(choice => choice.blocked),
    ).toEqual(['notApplicable', 'notApplicable']);
  });

  it('offers a criterion the language cannot grade disabled, with its reason', () => {
    service['catalog'].mockReturnValue(resource(catalog));
    render(stateOf(documentOf([item('correctness', 100)])));
    fixture.componentRef.setInput('language', 'JAVASCRIPT');
    fixture.detectChanges();
    const [choice] = tab().catalogChoices()[0].criteria;
    expect(choice.blocked).toBe('notApplicable');
    expect(choice.reason).toBe('no');
  });

  it('goes back to the saved plan when the changes are discarded', () => {
    render(stateOf(documentOf([item('correctness', 100)])));
    tab().changeItem(0, { weight: 90 });
    expect(tab().pendingChanges()).toBe(1);
    tab().discardChanges();
    expect(tab().pendingChanges()).toBe(0);
  });
});
