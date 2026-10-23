import { HttpErrorResponse } from '@angular/common/http';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../core/models/problem-details.model';

import { GenericButton, GenericSelect } from '@2026-p4-fe/ui';

import { DraftQuestion, DraftView } from '../../data-access/question-generator.models';
import { QuestionGeneratorService } from '../../data-access/question-generator.service';
import { QuestionImportService } from '../../data-access/question-import';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import { DraftQuestionCardComponent } from '../../ui/draft-question-card/draft-question-card.component';
import { ItemCategoryPickerComponent } from '../../ui/item-category-picker/item-category-picker.component';
import { DraftReviewPageComponent, filterQuestions } from './draft-review-page.component';

interface FakeDraftResource {
  value: WritableSignal<DraftView | undefined>;
  isLoading: WritableSignal<boolean>;
  error: WritableSignal<unknown>;
  hasValue: () => boolean;
  reload: Mock;
}

const question = (overrides: Partial<DraftQuestion> = {}): DraftQuestion => ({
  id: 'q-1',
  position: 1,
  type: 'TRUE_FALSE',
  difficulty: 'EASY',
  statement: 'Una pila sigue la política LIFO.',
  correctAnswer: true,
  reviewStatus: 'PENDING',
  regenerationsUsed: 0,
  regenerationsLeft: 3,
  ...overrides,
});

const draftOf = (questions: DraftQuestion[], overrides: Partial<DraftView> = {}): DraftView => ({
  generationRequestId: 'req-1',
  version: 1,
  status: 'IN_REVIEW',
  counts: {
    pending: questions.filter(item => item.reviewStatus === 'PENDING').length,
    approved: questions.filter(item => item.reviewStatus === 'APPROVED').length,
    discarded: questions.filter(item => item.reviewStatus === 'DISCARDED').length,
  },
  questions,
  ...overrides,
});

/** What the page gets in the app: `authInterceptor` wraps every problem+json in an `ApiError`. */
const apiError = (status: number, body: object): ApiError =>
  new ApiError(
    {
      type: 'about:blank',
      title: 'Error',
      detail: '',
      instance: '',
      requestId: '',
      status,
      ...body,
    },
    null,
  );

const conflict = (body: object): HttpErrorResponse =>
  new HttpErrorResponse({ status: 409, error: body });

describe('filterQuestions', () => {
  it('keeps the questions of the filter in position order', () => {
    const questions = [
      question({ id: 'b', position: 2, reviewStatus: 'APPROVED' }),
      question({ id: 'a', position: 1 }),
    ];

    expect(filterQuestions(questions, 'ALL').map(item => item.id)).toEqual(['a', 'b']);
    expect(filterQuestions(questions, 'APPROVED').map(item => item.id)).toEqual(['b']);
  });
});

describe('DraftReviewPageComponent (HU86, HU87)', () => {
  let resource: FakeDraftResource;
  let generator: Record<string, Mock>;
  let importItem: Mock;
  let categories: WritableSignal<ItemCategory[]>;
  let reloadCategories: Mock;

  beforeEach(() => {
    categories = signal<ItemCategory[]>([
      { id: 3, name: 'Pilas', itemCount: 4 },
      { id: 5, name: 'Colas', itemCount: 0 },
    ]);
    reloadCategories = vi.fn();
    const value = signal<DraftView | undefined>(undefined);
    resource = {
      value,
      isLoading: signal(false),
      error: signal<unknown>(undefined),
      hasValue: (): boolean => value() !== undefined,
      reload: vi.fn(),
    };
    generator = {
      reviewQuestion: vi.fn(),
      editQuestion: vi.fn(),
      regenerateQuestion: vi.fn(),
      approveDraft: vi.fn(),
      openDraftVersion: vi.fn(),
    };
    importItem = vi.fn();
    TestBed.configureTestingModule({
      imports: [DraftReviewPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: QuestionGeneratorService,
          useValue: { ...generator, draftResource: (): FakeDraftResource => resource },
        },
        { provide: QuestionImportService, useValue: { importItem } },
        {
          provide: ItemCategoryService,
          useValue: {
            categories: { hasValue: (): boolean => true, value: categories },
            reload: reloadCategories,
          },
        },
      ],
    });
  });

  const render = (draft: DraftView): ComponentFixture<DraftReviewPageComponent> => {
    resource.value.set(draft);
    const fixture = TestBed.createComponent(DraftReviewPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('requestId', 'req-1');
    fixture.detectChanges();
    return fixture;
  };

  const text = (fixture: ComponentFixture<DraftReviewPageComponent>): string =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';

  const click = (fixture: ComponentFixture<DraftReviewPageComponent>, label: string): void => {
    const element = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .find(candidate =>
        (candidate.nativeElement as HTMLElement).textContent?.trim().startsWith(label),
      );
    if (!element) {
      throw new Error(`No button "${label}"`);
    }
    (element.nativeElement as HTMLElement).dispatchEvent(new Event('click'));
    fixture.detectChanges();
  };

  const dialog = (fixture: ComponentFixture<DraftReviewPageComponent>): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('[role="alertdialog"]');

  /** Presses a button of the open confirmation. */
  const answer = (fixture: ComponentFixture<DraftReviewPageComponent>, label: string): void => {
    const button = Array.from(dialog(fixture)?.querySelectorAll('button') ?? []).find(
      candidate => candidate.textContent?.trim() === label,
    );
    if (!button) {
      throw new Error(`No confirmation button "${label}"`);
    }
    button.click();
    fixture.detectChanges();
  };

  const cards = (
    fixture: ComponentFixture<DraftReviewPageComponent>,
  ): DraftQuestionCardComponent[] =>
    fixture.debugElement
      .queryAll(By.directive(DraftQuestionCardComponent))
      .map(element => element.componentInstance as DraftQuestionCardComponent);

  it('CA1 - shows every question with the counts by review state', () => {
    const fixture = render(
      draftOf([question(), question({ id: 'q-2', position: 2, reviewStatus: 'DISCARDED' })]),
    );

    expect(cards(fixture)).toHaveLength(2);
    expect(text(fixture)).toContain('1 pendientes · 0 aprobadas · 1 descartadas');
  });

  describe('the review progress', () => {
    const progress = (fixture: ComponentFixture<DraftReviewPageComponent>): HTMLElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector('generic-progress [role="progressbar"]');

    const mood = (fixture: ComponentFixture<DraftReviewPageComponent>): string | null | undefined =>
      (fixture.nativeElement as HTMLElement)
        .querySelector('.progress [data-mood]')
        ?.getAttribute('data-mood');

    it('counts the approved and the discarded questions as reviewed', () => {
      const fixture = render(
        draftOf([
          question(),
          question({ id: 'q-2', position: 2, reviewStatus: 'APPROVED' }),
          question({ id: 'q-3', position: 3, reviewStatus: 'DISCARDED' }),
          question({ id: 'q-4', position: 4 }),
        ]),
      );

      expect(progress(fixture)?.getAttribute('aria-valuetext')).toBe('2 de 4 preguntas revisadas');
    });

    it('keeps the counts as text next to the bar', () => {
      const fixture = render(draftOf([question(), question({ id: 'q-2', position: 2 })]));

      expect(progress(fixture)).not.toBeNull();
      expect(text(fixture)).toContain('2 pendientes · 0 aprobadas · 0 descartadas');
    });

    it('rests while some question is pending', () => {
      const fixture = render(
        draftOf([question(), question({ id: 'q-2', position: 2, reviewStatus: 'APPROVED' })]),
      );

      expect(mood(fixture)).toBe('idle');
    });

    it('is happy once every question is approved or discarded', () => {
      const fixture = render(
        draftOf([
          question({ reviewStatus: 'APPROVED' }),
          question({ id: 'q-2', position: 2, reviewStatus: 'DISCARDED' }),
        ]),
      );

      expect(mood(fixture)).toBe('happy');
    });

    it('is not shown for a draft without questions', () => {
      const fixture = render(draftOf([]));

      expect(progress(fixture)).toBeNull();
      expect((fixture.nativeElement as HTMLElement).querySelector('.progress')).toBeNull();
    });

    it('goes back when an approved question is edited', () => {
      const approved = question({ reviewStatus: 'APPROVED' });
      generator['editQuestion'].mockReturnValue(
        of({ ...approved, reviewStatus: 'PENDING', edited: true }),
      );
      const fixture = render(draftOf([approved]));
      expect(mood(fixture)).toBe('happy');

      cards(fixture)[0]?.action.emit({
        kind: 'edit',
        edit: { statement: 'Una pila sigue LIFO, ¿verdadero?', correctAnswer: true },
      });
      fixture.detectChanges();

      expect(mood(fixture)).toBe('idle');
      expect(progress(fixture)?.getAttribute('aria-valuetext')).toBe('0 de 1 preguntas revisadas');
    });
  });

  it('HU92 - filters the questions with a labelled select that shows the count of each state', () => {
    const fixture = render(
      draftOf([question(), question({ id: 'q-2', position: 2, reviewStatus: 'DISCARDED' })]),
    );
    const select = fixture.debugElement.query(By.directive(GenericSelect))
      .componentInstance as GenericSelect;

    expect(select.label()).toBe('Mostrar preguntas');
    expect(select.options().map(option => option.label)).toEqual([
      'Todas (2)',
      'Pendientes (1)',
      'Aprobadas (0)',
      'Descartadas (1)',
    ]);

    select.value.set('DISCARDED');
    fixture.detectChanges();

    expect(cards(fixture).map(card => card.question().id)).toEqual(['q-2']);
  });

  it('CA2 - editing an approved question sends it back to pending and updates the counts', () => {
    const approved = question({ reviewStatus: 'APPROVED' });
    generator['editQuestion'].mockReturnValue(
      of({ ...approved, reviewStatus: 'PENDING', edited: true }),
    );
    const fixture = render(draftOf([approved]));

    cards(fixture)[0]?.action.emit({
      kind: 'edit',
      edit: { statement: 'Una pila sigue LIFO, ¿verdadero?', correctAnswer: true },
    });
    fixture.detectChanges();

    expect(generator['editQuestion']).toHaveBeenCalledWith('cohort-1', 'req-1', 'q-1', {
      statement: 'Una pila sigue LIFO, ¿verdadero?',
      correctAnswer: true,
    });
    expect(text(fixture)).toContain('1 pendientes · 0 aprobadas · 0 descartadas');
  });

  it('CA3 - reports regeneration_limit_reached without changing the question', () => {
    generator['regenerateQuestion'].mockReturnValue(
      throwError(() => conflict({ error: 'regeneration_limit_reached', limit: 3 })),
    );
    const fixture = render(draftOf([question()]));

    cards(fixture)[0]?.action.emit({ kind: 'regenerate' });
    fixture.detectChanges();

    expect(text(fixture)).toContain('ya se regeneró 3 veces');
    expect(cards(fixture)[0]?.question().regenerationsLeft).toBe(3);
  });

  it('HU92 - a regeneration in a course without AI says so, behind authInterceptor', () => {
    generator['regenerateQuestion'].mockReturnValue(
      throwError(() => apiError(409, { error: 'ai_disabled', code: 'AI_DISABLED' })),
    );
    const fixture = render(draftOf([question()]));

    cards(fixture)[0]?.action.emit({ kind: 'regenerate' });
    fixture.detectChanges();

    expect(text(fixture)).toContain('no usa IA');
    expect(text(fixture)).not.toContain('cambió');
  });

  it('reads the draft again when the gateway cuts a regeneration (504)', () => {
    generator['regenerateQuestion'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 504 })),
    );
    const fixture = render(draftOf([question()]));

    cards(fixture)[0]?.action.emit({ kind: 'regenerate' });
    fixture.detectChanges();

    expect(resource.reload).toHaveBeenCalled();
  });

  it('CA4 - approving the set with pending questions highlights them and does not approve', () => {
    generator['approveDraft'].mockReturnValue(
      throwError(() => conflict({ error: 'pending_questions', pendingQuestionIds: ['q-2'] })),
    );
    const fixture = render(
      draftOf([
        question({ reviewStatus: 'APPROVED' }),
        question({ id: 'q-2', position: 2, reviewStatus: 'DISCARDED' }),
      ]),
    );

    click(fixture, 'Aprobar el conjunto');
    answer(fixture, 'Aprobar la versión');

    expect(text(fixture)).toContain('no puede quedar ninguna pregunta pendiente');
    expect(
      cards(fixture)
        .find(card => card.question().id === 'q-2')
        ?.highlighted(),
    ).toBe(true);
    expect(text(fixture)).toContain('En revisión');
  });

  it('CA5 - with retired sources, the professor can confirm and approve anyway', () => {
    generator['approveDraft']
      .mockReturnValueOnce(
        throwError(() => conflict({ error: 'retired_sources', affectedQuestionIds: ['q-1'] })),
      )
      .mockReturnValueOnce(
        of(draftOf([question({ reviewStatus: 'APPROVED' })], { status: 'APPROVED' })),
      );
    const fixture = render(draftOf([question({ reviewStatus: 'APPROVED' })]));

    click(fixture, 'Aprobar el conjunto');
    answer(fixture, 'Aprobar la versión');
    expect(cards(fixture)[0]?.highlighted()).toBe(true);
    click(fixture, 'Aprobar igual');
    expect(generator['approveDraft']).toHaveBeenCalledTimes(1);
    expect(dialog(fixture)?.textContent).toContain('material retirado');
    answer(fixture, 'Aprobar igual');

    expect(generator['approveDraft']).toHaveBeenLastCalledWith('cohort-1', 'req-1', {
      acknowledgeRetiredSources: true,
    });
    expect(text(fixture)).toContain('Aprobada');
  });

  it('approves every pending question that can be approved', () => {
    generator['reviewQuestion'].mockImplementation((_c: string, _r: string, id: string) =>
      of(question({ id, position: id === 'q-1' ? 1 : 2, reviewStatus: 'APPROVED' })),
    );
    const fixture = render(
      draftOf([
        question(),
        question({ id: 'q-2', position: 2 }),
        question({ id: 'q-3', position: 3, generationFailed: true }),
      ]),
    );

    click(fixture, 'Aprobar todas las pendientes');
    expect(dialog(fixture)?.textContent).toContain('¿Aprobar 2 preguntas pendientes?');
    answer(fixture, 'Aprobar 2');

    expect(generator['reviewQuestion']).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('1 pendientes · 2 aprobadas');
  });

  it('CA6 - an approved version is read-only and offers a new version', () => {
    generator['openDraftVersion'].mockReturnValue(
      of(draftOf([question({ reviewStatus: 'APPROVED' })], { version: 2 })),
    );
    const fixture = render(
      draftOf([question({ reviewStatus: 'APPROVED' })], { status: 'APPROVED' }),
    );

    expect(cards(fixture)[0]?.editable()).toBe(false);
    click(fixture, 'Abrir una versión nueva');

    expect(text(fixture)).toContain('Versión 2');
    expect(cards(fixture)[0]?.editable()).toBe(true);
  });

  it('HU87 CA5 - a draft in review cannot be imported', () => {
    const fixture = render(draftOf([question({ reviewStatus: 'APPROVED' })]));

    expect(text(fixture)).not.toContain('Importar al banco');
  });

  it('HU87 CA1, CA4, CA6 - imports only the approved questions and summarizes the result', () => {
    importItem
      .mockReturnValueOnce(of({ item: { itemId: 10 }, created: true }))
      .mockReturnValueOnce(of({ item: { itemId: 11 }, created: false }))
      .mockReturnValueOnce(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: { message: 'statement: item.statement.too_long' },
            }),
        ),
      );
    const fixture = render(
      draftOf(
        [
          question({ reviewStatus: 'APPROVED' }),
          question({ id: 'q-2', position: 2, reviewStatus: 'APPROVED' }),
          question({ id: 'q-3', position: 3, reviewStatus: 'APPROVED' }),
          question({ id: 'q-4', position: 4, reviewStatus: 'DISCARDED' }),
        ],
        { status: 'APPROVED' },
      ),
    );

    click(fixture, 'Importar al banco');
    expect(dialog(fixture)?.textContent).toContain('¿Importar 3 preguntas a tu banco?');
    answer(fixture, 'Importar 3');

    expect(importItem).toHaveBeenCalledTimes(3);
    const origins = importItem.mock.calls.map(call => (call[0] as { origin: unknown }).origin);
    expect(origins).toEqual([
      { generationRequestId: 'req-1', position: 1, courseCohortId: 'cohort-1' },
      { generationRequestId: 'req-1', position: 2, courseCohortId: 'cohort-1' },
      { generationRequestId: 'req-1', position: 3, courseCohortId: 'cohort-1' },
    ]);
    // HU111: the bank answers 400 course_mismatch when the query and the origin name other cohorts.
    expect(importItem.mock.calls.map(call => call[1] as unknown)).toEqual([
      'cohort-1',
      'cohort-1',
      'cohort-1',
    ]);
    expect(text(fixture)).toContain('1 creadas en tu banco.');
    expect(text(fixture)).toContain('1 ya estaban importadas.');
    expect(text(fixture)).toContain(
      'Pregunta 3: El banco rechazó la pregunta y no pudimos identificar el motivo. Revisá su contenido e intentá de nuevo.',
    );
  });

  it('HU87 CA2, CA3 - importing again only creates what was missing', () => {
    importItem
      .mockReturnValueOnce(of({ item: { itemId: 10 }, created: false }))
      .mockReturnValueOnce(of({ item: { itemId: 11 }, created: true }));
    const fixture = render(
      draftOf(
        [
          question({ reviewStatus: 'APPROVED' }),
          question({ id: 'q-2', position: 2, reviewStatus: 'APPROVED' }),
        ],
        { status: 'APPROVED' },
      ),
    );

    click(fixture, 'Importar al banco');
    answer(fixture, 'Importar 2');

    expect(text(fixture)).toContain('1 creadas en tu banco.');
    expect(text(fixture)).toContain('1 ya estaban importadas.');
  });

  describe('HU110 and HU111 on import', () => {
    const approvedDraft = (): DraftView =>
      draftOf(
        [
          question({ reviewStatus: 'APPROVED' }),
          question({ id: 'q-2', position: 2, reviewStatus: 'APPROVED' }),
        ],
        { status: 'APPROVED' },
      );

    const picker = (
      fixture: ComponentFixture<DraftReviewPageComponent>,
    ): ItemCategoryPickerComponent =>
      fixture.debugElement.query(By.directive(ItemCategoryPickerComponent))
        .componentInstance as ItemCategoryPickerComponent;

    const bankLink = (
      fixture: ComponentFixture<DraftReviewPageComponent>,
    ): HTMLAnchorElement | undefined =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).find(link =>
        link.textContent?.includes('Ver el banco del curso'),
      );

    const importAll = (fixture: ComponentFixture<DraftReviewPageComponent>): void => {
      click(fixture, 'Importar al banco');
      answer(fixture, 'Importar 2');
    };

    it('imports without categories by default', () => {
      importItem.mockReturnValue(of({ item: { itemId: 10 }, created: true }));
      const fixture = render(approvedDraft());

      expect(text(fixture)).toContain('Categorías (opcional)');
      importAll(fixture);

      for (const [request] of importItem.mock.calls as [object][]) {
        expect(request).not.toHaveProperty('categoryIds');
      }
    });

    it('sends the chosen categories with every imported question, and refreshes their counts', () => {
      importItem.mockReturnValue(of({ item: { itemId: 10 }, created: true }));
      const fixture = render(approvedDraft());

      picker(fixture).selected.set([5, 3]);
      fixture.detectChanges();
      importAll(fixture);

      const sent = (importItem.mock.calls as [{ categoryIds?: number[] }][]).map(
        ([request]) => request.categoryIds,
      );
      expect(sent).toEqual([
        [5, 3],
        [5, 3],
      ]);
      expect(reloadCategories).toHaveBeenCalled();
    });

    it('says which existing questions show in no course bank and which did not get the categories', () => {
      importItem
        .mockReturnValueOnce(of({ item: { itemId: 10 }, created: false, outsideCourse: true }))
        .mockReturnValueOnce(
          of({
            item: { itemId: 11 },
            created: false,
            outsideCourse: false,
            categoriesApplied: false,
          }),
        );
      const fixture = render(approvedDraft());

      picker(fixture).selected.set([3]);
      fixture.detectChanges();
      importAll(fixture);

      expect(text(fixture)).toContain(
        '1 se importaron antes de que el banco fuera por curso: no aparecen en el banco de este curso.',
      );
      expect(text(fixture)).toContain(
        'A 1 de las que ya estaban importadas no les pudimos agregar las categorías elegidas.',
      );
    });

    it('offers the course bank once questions were created', () => {
      importItem
        .mockReturnValueOnce(of({ item: { itemId: 10 }, created: true }))
        .mockReturnValueOnce(of({ item: { itemId: 11 }, created: false, outsideCourse: false }));
      const fixture = render(approvedDraft());

      expect(bankLink(fixture)).toBeUndefined();
      importAll(fixture);

      expect(bankLink(fixture)?.getAttribute('href')).toBe('/courses/cohort-1/question-bank');
    });

    it('does not offer the bank when nothing was created', () => {
      importItem.mockReturnValue(
        of({ item: { itemId: 10 }, created: false, outsideCourse: false }),
      );
      const fixture = render(approvedDraft());

      importAll(fixture);

      expect(bankLink(fixture)).toBeUndefined();
    });
  });

  it('approving the set freezes the draft and opens the import', () => {
    const reviewed = [
      question({ reviewStatus: 'APPROVED' }),
      question({ id: 'q-2', position: 2, reviewStatus: 'DISCARDED' }),
    ];
    generator['approveDraft'].mockReturnValue(of(draftOf(reviewed, { status: 'APPROVED' })));
    const fixture = render(draftOf(reviewed));
    expect(text(fixture)).not.toContain('Importar al banco');

    click(fixture, 'Aprobar el conjunto');
    answer(fixture, 'Aprobar la versión');

    expect(generator['approveDraft']).toHaveBeenCalledTimes(1);
    expect(generator['approveDraft']).toHaveBeenCalledWith('cohort-1', 'req-1', {});
    expect(text(fixture)).toContain('Importar al banco');
    expect(text(fixture)).not.toContain('Aprobar el conjunto');
    expect(text(fixture)).toContain('Abrir una versión nueva');
    expect(cards(fixture).every(card => !card.editable())).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('p[aria-live="polite"]')?.textContent,
    ).toContain('El conjunto quedó aprobado');
  });

  it('does not import twice on a double click while importing', () => {
    importItem.mockReturnValue(new Subject());
    const fixture = render(
      draftOf(
        [
          question({ reviewStatus: 'APPROVED' }),
          question({ id: 'q-2', position: 2, reviewStatus: 'APPROVED' }),
        ],
        { status: 'APPROVED' },
      ),
    );

    click(fixture, 'Importar al banco');
    answer(fixture, 'Importar 2');
    click(fixture, 'Importando');

    expect(importItem).toHaveBeenCalledTimes(1);
  });

  describe('bulk and irreversible actions ask first', () => {
    it('does not approve the pending questions when the professor cancels', () => {
      const fixture = render(draftOf([question(), question({ id: 'q-2', position: 2 })]));

      click(fixture, 'Aprobar todas las pendientes');
      answer(fixture, 'Cancelar');

      expect(dialog(fixture)).toBeNull();
      expect(generator['reviewQuestion']).not.toHaveBeenCalled();
    });

    it('states what the approval of the set keeps before approving it', () => {
      const fixture = render(
        draftOf([
          question({ reviewStatus: 'APPROVED' }),
          question({ id: 'q-2', position: 2, reviewStatus: 'DISCARDED' }),
        ]),
      );

      click(fixture, 'Aprobar el conjunto');

      expect(dialog(fixture)?.textContent).toContain('¿Aprobar la versión 1?');
      expect(dialog(fixture)?.textContent).toContain('1 aprobadas y 1 descartadas');
      expect(generator['approveDraft']).not.toHaveBeenCalled();
      answer(fixture, 'Cancelar');
      expect(generator['approveDraft']).not.toHaveBeenCalled();
    });

    it('marks the approval with retired sources as destructive', () => {
      generator['approveDraft'].mockReturnValue(
        throwError(() => conflict({ error: 'retired_sources', affectedQuestionIds: ['q-1'] })),
      );
      const fixture = render(draftOf([question({ reviewStatus: 'APPROVED' })]));
      click(fixture, 'Aprobar el conjunto');
      answer(fixture, 'Aprobar la versión');

      click(fixture, 'Aprobar igual');

      const confirmButton = fixture.debugElement
        .queryAll(By.directive(GenericButton))
        .filter(element => (element.nativeElement as HTMLElement).closest('[role="alertdialog"]'))
        .map(element => element.componentInstance as GenericButton)
        .find(button => button.variant() === 'danger');
      expect(confirmButton).toBeDefined();
    });

    it('does not import when the professor cancels', () => {
      const fixture = render(
        draftOf([question({ reviewStatus: 'APPROVED' })], { status: 'APPROVED' }),
      );

      click(fixture, 'Importar al banco');
      answer(fixture, 'Cancelar');

      expect(importItem).not.toHaveBeenCalled();
    });

    it('keeps the review of a single question one click, since it can be undone', () => {
      generator['reviewQuestion'].mockReturnValue(of(question({ reviewStatus: 'APPROVED' })));
      const fixture = render(draftOf([question()]));

      cards(fixture)[0]?.action.emit({ kind: 'review', status: 'APPROVED' });
      fixture.detectChanges();

      expect(dialog(fixture)).toBeNull();
      expect(generator['reviewQuestion']).toHaveBeenCalledTimes(1);
    });
  });

  it('explains a draft that is not ready yet', () => {
    resource.error.set(conflict({ error: 'request_not_ready' }));
    const fixture = TestBed.createComponent(DraftReviewPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('requestId', 'req-1');
    fixture.detectChanges();

    expect(text(fixture)).toContain('todavía no está listo para revisar');
  });
});
