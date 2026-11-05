import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CaseDraft } from '../../data-access/bundle-draft';
import { courseAuthoringScope } from '../../data-access/authoring-scope';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import { RubricAuthoringService } from '../../data-access/rubric-authoring-api';
import { NewCasesPageComponent } from './new-cases-page.component';

const packs = {
  items: [
    {
      id: 'p1',
      name: 'Entrega TP1',
      version: 2,
      state: 'PUBLISHED',
      revision: 1,
      dimensions: [
        { key: 'claridad', label: 'Claridad', criterion: 'x', weight: 100, anchors: null },
      ],
    },
  ],
};

const written = (item: CaseDraft): CaseDraft => ({
  ...item,
  hint: 'MEDIUM',
  messages: item.messages.map(message => ({ ...message, text: 'Hola' })),
  scores: item.scores.map(() => 50),
});

describe('NewCasesPageComponent', () => {
  let fixture: ComponentFixture<NewCasesPageComponent>;
  let page: NewCasesPageComponent;
  let confirmCases: ReturnType<typeof vi.fn>;
  let packsValue: ReturnType<typeof signal<typeof packs>>;

  beforeEach(() => {
    packsValue = signal(packs);
    confirmCases = vi.fn(() =>
      of({ golden_set_version_id: 'g9', calibration_run_id: 'r9', state: 'QUEUED' }),
    );
    TestBed.configureTestingModule({
      imports: [NewCasesPageComponent],
      providers: [
        // The page reads its course through the scope, as the course routes provide it.
        courseAuthoringScope(),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(convertToParamMap({ rubric: 'p1', count: '3' })),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
        {
          provide: CourseRubricPacksService,
          useValue: {
            packsResource: (): Record<string, unknown> => ({
              value: packsValue,
              error: signal(undefined),
              isLoading: signal(false),
              reload: vi.fn(),
            }),
          },
        },
        { provide: RubricAuthoringService, useValue: { confirmCases } },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(NewCasesPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    page.cases.update(list => list.map(written));
  });

  afterEach(() => vi.restoreAllMocks());

  const key = (call: number): string => confirmCases.mock.calls[call][3] as string;

  it('keeps what was written when the rubrics reload with the same rubric', () => {
    page.name.set('Mi nombre');
    packsValue.set({ items: packs.items.map(item => ({ ...item })) });
    fixture.detectChanges();
    expect(page.name()).toBe('Mi nombre');
    expect(page.cases().every(item => item.messages[0].text === 'Hola')).toBe(true);
  });

  it('keeps the idempotency key while the content is the same', () => {
    confirmCases.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.save();
    page.save();
    expect(confirmCases).toHaveBeenCalledTimes(2);
    expect(key(0)).toBe(key(1));
  });

  it('takes a new key when the name or a case changes', () => {
    confirmCases.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.save();
    page.name.set('Otro nombre');
    page.save();
    page.updateCase({ index: 0, value: { ...page.cases()[0], justifications: ['Porque sí'] } });
    page.save();
    expect(new Set([key(0), key(1), key(2)]).size).toBe(3);
  });

  it('takes a new key after the server refused the previous one with other content', () => {
    confirmCases.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'LLM_IDEMPOTENCY_KEY_REUSED' } }),
      ),
    );
    page.save();
    page.save();
    expect(key(0)).not.toBe(key(1));
  });

  it('explains a taken name and lets the teacher fix it', () => {
    confirmCases.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'LLM_GOLDEN_SET_NAME_TAKEN' } }),
      ),
    );
    page.save();
    expect(page.error()).toContain('Ya hay casos de prueba con ese nombre');
    page.name.set('Casos nuevos');
    page.save();
    expect(page.error()).toBe('');
    expect(confirmCases.mock.calls[1][2]).toMatchObject({ origin: 'MANUAL', name: 'Casos nuevos' });
  });
});

describe('NewCasesPageComponent with AI', () => {
  const bundle = {
    schema_version: 1 as const,
    golden_cases: [0, 1, 2].map(() => ({
      level_hint: 'HIGH' as const,
      transcript: [
        { role: 'STUDENT' as const, content: 'Hola' },
        { role: 'TUTOR' as const, content: 'Chau' },
      ],
      reference_scores: { claridad: 80 },
      score_justifications: { claridad: 'Bien' },
    })),
  };
  let api: Record<string, ReturnType<typeof vi.fn>>;

  function setup(who: string): NewCasesPageComponent {
    api = {
      previewCasesPrompt: vi.fn(() =>
        of({ user_prompt: 'Prompt', template_version: 'v1', case_count: 3 }),
      ),
      casesExternalTemplate: vi.fn(() =>
        of({ schema_version: 1, instructions_text: 'Instrucciones', json_template: bundle }),
      ),
      validateCasesExternal: vi.fn(() => of({ valid: true, errors: [], bundle })),
      requestCasesProposal: vi.fn(() => of({ id: 'j1', status: 'QUEUED', attempts: 0 })),
      casesProposal: vi.fn(() =>
        of({ id: 'j1', status: 'COMPLETED', attempts: 1, result: bundle }),
      ),
      confirmCases: vi.fn(() =>
        of({ golden_set_version_id: 'g9', calibration_run_id: 'r9', state: 'QUEUED' }),
      ),
    };
    TestBed.configureTestingModule({
      imports: [NewCasesPageComponent],
      providers: [
        courseAuthoringScope(),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(
              convertToParamMap({ rubric: 'p1', count: '3', who }),
            ),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
        {
          provide: CourseRubricPacksService,
          useValue: {
            packsResource: (): Record<string, unknown> => ({
              value: signal(packs),
              error: signal(undefined),
              isLoading: signal(false),
              reload: vi.fn(),
            }),
          },
        },
        { provide: RubricAuthoringService, useValue: api },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(NewCasesPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => vi.restoreAllMocks());

  it('loads the prompt with the rubric and confirms the platform proposal as AI_ASSISTED', () => {
    const page = setup('platform');
    expect(page.prompt()).toBe('Prompt');
    page.statement.set('Enunciado');
    page.generate();
    expect(api['requestCasesProposal'].mock.calls[0][2]).toEqual({
      user_prompt: 'Prompt',
      case_count: 3,
      challenge_context: { statement: 'Enunciado' },
    });
    expect(page.loaded()).toBe(true);
    expect(page.cases()[0].scores).toEqual([80]);
    page.save();
    expect(api['confirmCases'].mock.calls[0][2]).toMatchObject({ origin: 'AI_ASSISTED' });
  });

  it('leaves out the statement when it is empty', () => {
    const page = setup('platform');
    page.generate();
    expect(api['requestCasesProposal'].mock.calls[0][2]).toEqual({
      user_prompt: 'Prompt',
      case_count: 3,
    });
  });

  it('says another request is running (409) and asks nothing more', () => {
    const page = setup('platform');
    api['requestCasesProposal'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'AUTHORING_JOB_ACTIVE' } }),
      ),
    );
    page.generate();
    expect(page.askError()).toContain('otro pedido en curso');
    expect(page.loaded()).toBe(false);
  });

  it('explains a failed job', () => {
    const page = setup('platform');
    api['casesProposal'].mockReturnValue(
      of({ id: 'j1', status: 'FAILED', attempts: 1, failure_code: 'BUDGET_EXHAUSTED' }),
    );
    page.generate();
    expect(page.askError()).toContain('presupuesto de IA');
  });

  it('shows a server error of the request', () => {
    const page = setup('platform');
    api['requestCasesProposal'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );
    page.generate();
    expect(page.askError()).toContain('No se pudo completar');
  });

  it('builds the template for another AI, validates the paste and confirms as EXTERNAL_AI', () => {
    const page = setup('external');
    expect(page.copyText()).toContain('Instrucciones');
    page.setPasted('{}');
    page.validatePasted();
    expect(page.pasteCheck()).toEqual({ valid: true });
    expect(page.loaded()).toBe(false);
    page.reviewPasted();
    expect(page.loaded()).toBe(true);
    page.save();
    expect(api['confirmCases'].mock.calls[0][2]).toMatchObject({ origin: 'EXTERNAL_AI' });
  });

  it('builds the text to copy again with the prompt the teacher edited', () => {
    const page = setup('external');
    page.prompt.set('  Mi prompt  ');
    page.refreshTemplate();
    expect(api['casesExternalTemplate'].mock.calls[1][2]).toBe('Mi prompt');
  });

  it('lists the problems of a pasted text in words', () => {
    const page = setup('external');
    api['validateCasesExternal'].mockReturnValue(
      of({ valid: false, errors: [{ path: '$.dimensions', code: 'UNKNOWN_FIELD', message: 'x' }] }),
    );
    page.setPasted('{}');
    page.validatePasted();
    const check = page.pasteCheck();
    expect(check && !check.valid && check.problems.length).toBe(1);
    page.reviewPasted();
    expect(page.loaded()).toBe(false);
  });

  it('shows a failure of the validation', () => {
    const page = setup('external');
    api['validateCasesExternal'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );
    page.setPasted('{}');
    page.validatePasted();
    expect(page.pasteCheck()).toMatchObject({ valid: false });
  });

  it('shows a failure to load the prompt', () => {
    const page = setup('external');
    api['previewCasesPrompt'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );
    page.loadPrompt();
    expect(page.loadError()).toContain('todavía no está habilitada');
  });
});
