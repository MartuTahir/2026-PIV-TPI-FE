import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';

import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';

import { GenericButton } from '@2026-p4-fe/ui';

import {
  TheoryItem,
  TheoryItemImpact,
  TheoryItemRequest,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../core/services/toast.service';
import { TheoryItemFormComponent } from '../../ui/theory-item-form/theory-item-form.component';

import { QuestionEditorPageComponent } from './question-editor-page.component';

describe('QuestionEditorPageComponent', () => {
  const getItem = vi.fn();
  const createItem = vi.fn();
  const updateItem = vi.fn();
  const deleteItem = vi.fn();
  const previewImpact = vi.fn();
  const reload = vi.fn();
  const serviceStub = { getItem, createItem, updateItem, deleteItem, reload, previewImpact };

  /** HU110: the professor's categories and the call that saves those of a question. */
  const CATEGORIES: ItemCategory[] = [
    { id: 7, name: 'Angular moderno – signals', itemCount: 0 },
    { id: 8, name: 'Angular moderno – subjects', itemCount: 0 },
  ];
  const assign = vi.fn();
  const reloadCategories = vi.fn();
  const categoryStub = {
    categories: { value: (): ItemCategory[] => CATEGORIES, hasValue: (): boolean => true },
    assign,
    reload: reloadCategories,
  };

  /** What a save confirms: the editor says it in a toast and goes back to the bank. */
  const toastSuccess = vi.fn();
  const toastStub = { success: toastSuccess, error: vi.fn() };

  let fixture: ComponentFixture<QuestionEditorPageComponent>;
  let navigateSpy: MockInstance<Router['navigate']>;

  const EXISTING_ITEM: TheoryItem = {
    itemId: 7,
    itemVersionId: 70,
    versionNumber: 1,
    statement: 'What does HTTP stand for?',
    type: 'MULTIPLE_CHOICE',
    payload: { options: ['HyperText Transfer Protocol', 'High Transfer Protocol'] },
    criterion: { correctIndex: 0 },
    authorId: 'prof-1',
    totalVersions: 1,
    createdAt: '2026-09-01T10:00:00Z',
  };

  /** HU51: what the backend answers for an edit that changes no grade. */
  const ERRATUM: TheoryItemImpact = {
    editClassification: 'ERRATUM',
    estimatedSubmissions: 0,
    requeuedAnswers: 0,
    affectedContents: [],
  };

  /** HU51: a key change answered by twenty students, in two contents of different courses (CI-72). */
  const RECALCULATION: TheoryItemImpact = {
    editClassification: 'RECALCULATION',
    estimatedSubmissions: 20,
    requeuedAnswers: 0,
    affectedContents: [
      { contentId: 'c-1', courseCohortId: '786b5411-3abe-42a7-a49d-f42f64d6d001', submissions: 12 },
      { contentId: 'c-2', courseCohortId: null, submissions: 8 },
    ],
  };

  /** Builds a backend 400 whose message follows the `field: i18n.key` convention. */
  const badRequest = (message: string): HttpErrorResponse =>
    new HttpErrorResponse({ status: 400, error: { status: 400, message } });

  const render = (itemId?: string, from?: string): QuestionEditorPageComponent => {
    fixture = TestBed.createComponent(QuestionEditorPageComponent);
    if (itemId) {
      fixture.componentRef.setInput('itemId', itemId);
    }
    if (from) {
      fixture.componentRef.setInput('from', from);
    }
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  /** The shared statement and type-specific form rendered by the page. */
  const form = (): TheoryItemFormComponent =>
    fixture.debugElement.query(By.directive(TheoryItemFormComponent))
      .componentInstance as TheoryItemFormComponent;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  /** Visible text of the page with template line breaks collapsed. */
  const pageText = (): string => host().textContent?.replace(/\s+/g, ' ') ?? '';

  const query = <T extends Element>(selector: string, scope: ParentNode = host()): T => {
    const element = scope.querySelector<T>(selector);
    if (!element) {
      throw new Error(`Element not found: ${selector}`);
    }
    return element;
  };

  const typeInto = (element: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
    element.value = value;
    element.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  const typeByPlaceholder = (placeholder: string, value: string): void =>
    typeInto(query<HTMLInputElement>(`input[placeholder="${placeholder}"]`), value);

  const selectValue = (select: HTMLSelectElement, value: string): void => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  const chooseType = (type: string): void =>
    selectValue(query<HTMLSelectElement>('generic-select select'), type);

  const buttonsWithText = (text: string, scope: ParentNode = host()): HTMLButtonElement[] =>
    Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).filter(button =>
      button.textContent?.includes(text),
    );

  const clickButton = (text: string, scope: ParentNode = host()): void => {
    const [button] = buttonsWithText(text, scope);
    if (!button) {
      throw new Error(`Button not found: ${text}`);
    }
    button.click();
    fixture.detectChanges();
  };

  const submitForm = (): void => {
    query<HTMLFormElement>('form.editor-form').dispatchEvent(
      new Event('submit', { cancelable: true }),
    );
    fixture.detectChanges();
  };

  /** The params of the course route above the editor, as the course shell mounts it. */
  let courseParams: BehaviorSubject<ParamMap>;

  const sentRequest = (spy: typeof createItem): TheoryItemRequest => {
    const lastCall = spy.mock.calls.at(-1);
    // createItem(request, cohortId) and updateItem(itemId, request): the request is the object.
    return lastCall?.find(arg => typeof arg === 'object') as TheoryItemRequest;
  };

  beforeEach(() => {
    getItem.mockReset().mockReturnValue(of(EXISTING_ITEM));
    createItem.mockReset().mockReturnValue(of({ ...EXISTING_ITEM, itemId: 99 }));
    updateItem.mockReset();
    deleteItem.mockReset().mockReturnValue(of(undefined));
    previewImpact.mockReset().mockReturnValue(of(ERRATUM));
    reload.mockReset();
    assign
      .mockReset()
      .mockImplementation((_itemId: number, ids: number[]) =>
        of(CATEGORIES.filter(category => ids.includes(category.id))),
      );
    reloadCategories.mockReset();
    toastSuccess.mockReset();
    courseParams = new BehaviorSubject(convertToParamMap({ cohortId: 'course-1' }));

    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: TheoryBankService, useValue: serviceStub },
        { provide: ItemCategoryService, useValue: categoryStub },
        { provide: ToastService, useValue: toastStub },
        // HU111: the editor is mounted inside a course, under /courses/:cohortId/question-bank.
        { provide: ActivatedRoute, useValue: { pathFromRoot: [{ paramMap: courseParams }] } },
      ],
    });
    navigateSpy = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockImplementation(() => Promise.resolve(true));
  });

  describe('one editor per question type (CA1)', () => {
    it('creates a multiple-choice question with its options and the marked correct option', () => {
      render();
      typeInto(query('generic-textarea textarea'), '  Which one is a JVM language?  ');
      clickButton('+ Agregar Opción');
      typeByPlaceholder('Texto de la opción 1', 'Python');
      typeByPlaceholder('Texto de la opción 2', 'Go');
      typeByPlaceholder('Texto de la opción 3', 'Kotlin');
      clickButton('Marcar correcta', query('.options-list .option-row:nth-child(3)'));

      submitForm();

      expect(createItem).toHaveBeenCalledTimes(1);
      expect(sentRequest(createItem)).toEqual({
        statement: 'Which one is a JVM language?',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['Python', 'Go', 'Kotlin'] },
        criterion: { correctIndex: 2 },
      });
    });

    it('keeps the correct index inside the options when the last option is removed', () => {
      render();
      clickButton('+ Agregar Opción');
      clickButton('Marcar correcta', query('.options-list .option-row:nth-child(3)'));
      expect(form().mcCorrectIndex()).toBe(2);

      const deleteButton = query<HTMLButtonElement>(
        '.options-list .option-row:nth-child(3) button[aria-label="Eliminar la opción 3"]',
      );
      expect(deleteButton.textContent?.trim()).toBe('Eliminar');
      deleteButton.click();
      fixture.detectChanges();

      expect(form().mcOptions().length).toBe(2);
      expect(form().mcCorrectIndex()).toBe(1);
    });

    it('creates a true/false question with the chosen answer as its key', () => {
      render();
      typeInto(query('generic-textarea textarea'), 'TCP is connection-oriented');
      chooseType('TRUE_FALSE');
      clickButton('Falso', query('generic-segmented'));

      submitForm();

      expect(sentRequest(createItem)).toEqual({
        statement: 'TCP is connection-oriented',
        type: 'TRUE_FALSE',
        payload: {},
        criterion: { correctValue: false },
      });
    });

    it('creates a matching question with both columns and the assigned pairs', () => {
      render();
      typeInto(query('generic-textarea textarea'), 'Match each protocol with its port');
      chooseType('MATCHING');
      typeByPlaceholder('Concepto 1', 'HTTP');
      typeByPlaceholder('Concepto 2', 'SSH');
      typeByPlaceholder('Definición 1', '22');
      typeByPlaceholder('Definición 2', '80');

      const pairSelects = host().querySelectorAll<HTMLSelectElement>('select.pair-select');
      expect(pairSelects.length).toBe(2);
      selectValue(pairSelects[0], '80');
      selectValue(pairSelects[1], '22');

      submitForm();

      expect(sentRequest(createItem)).toEqual({
        statement: 'Match each protocol with its port',
        type: 'MATCHING',
        payload: { left: ['HTTP', 'SSH'], right: ['22', '80'] },
        criterion: {
          pairs: [
            { left: 'HTTP', right: '80' },
            { left: 'SSH', right: '22' },
          ],
        },
      });
    });

    it('keeps a pair in sync when its left element is renamed', () => {
      render();
      chooseType('MATCHING');
      typeByPlaceholder('Concepto 1', 'HTTP');
      typeByPlaceholder('Definición 1', '80');
      selectValue(query<HTMLSelectElement>('select.pair-select'), '80');

      typeByPlaceholder('Concepto 1', 'HTTPS');

      expect(form().matchingPairs()).toEqual([{ left: 'HTTPS', right: '80' }]);
    });

    it('creates an ordering question with four elements in their correct order', () => {
      render();
      typeInto(query('generic-textarea textarea'), 'Order the TCP handshake steps');
      chooseType('ORDERING');
      clickButton('+ Agregar Elemento');
      clickButton('+ Agregar Elemento');
      typeByPlaceholder('Elemento en la posición 1', 'SYN');
      typeByPlaceholder('Elemento en la posición 2', 'SYN-ACK');
      typeByPlaceholder('Elemento en la posición 3', 'ACK');
      typeByPlaceholder('Elemento en la posición 4', 'Data');

      submitForm();

      const order = ['SYN', 'SYN-ACK', 'ACK', 'Data'];
      expect(sentRequest(createItem)).toEqual({
        statement: 'Order the TCP handshake steps',
        type: 'ORDERING',
        payload: { items: order },
        criterion: { order },
      });
    });

    it('reorders the ordering list with the move up and move down buttons', () => {
      render();
      chooseType('ORDERING');
      clickButton('+ Agregar Elemento');
      typeByPlaceholder('Elemento en la posición 1', 'A');
      typeByPlaceholder('Elemento en la posición 2', 'B');
      typeByPlaceholder('Elemento en la posición 3', 'C');

      const upButtons = (): HTMLButtonElement[] =>
        Array.from(
          host().querySelectorAll<HTMLButtonElement>('button[aria-label^="Subir el elemento"]'),
        );
      const downButtons = (): HTMLButtonElement[] =>
        Array.from(
          host().querySelectorAll<HTMLButtonElement>('button[aria-label^="Bajar el elemento"]'),
        );

      expect(upButtons()[0].disabled).toBe(true);
      expect(downButtons()[2].disabled).toBe(true);

      upButtons()[2].click();
      fixture.detectChanges();
      expect(form().orderingItems()).toEqual(['A', 'C', 'B']);

      downButtons()[0].click();
      fixture.detectChanges();
      expect(form().orderingItems()).toEqual(['C', 'A', 'B']);
    });

    it('goes back to the bank with created param once the question is created', () => {
      render();
      typeInto(query('generic-textarea textarea'), 'Any statement');

      submitForm();

      expect(createItem).toHaveBeenCalledWith(expect.anything(), 'course-1');
      expect(toastSuccess).toHaveBeenCalledWith('Pregunta creada');
      expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'course-1', 'question-bank'], {
        queryParams: { created: 99 },
      });
    });

    it('"Crear y cargar otra" creates the question and stays with a blank form of the same type', () => {
      const page = render();
      chooseType('TRUE_FALSE');
      page.selectedCategoryIds.set([7]);
      form().statement.set('First statement');
      fixture.detectChanges();

      clickButton('Crear y cargar otra');

      expect(createItem).toHaveBeenCalledTimes(1);
      // Beside the buttons and not in a toast, which would cover them for the next question.
      expect(query('.created-note').textContent?.trim()).toBe('Pregunta creada');
      expect(toastSuccess).not.toHaveBeenCalled();
      expect(navigateSpy).not.toHaveBeenCalled();
      expect(form().statement()).toBe('');
      expect(page.selectedType()).toBe('TRUE_FALSE');
      expect(page.selectedCategoryIds()).toEqual([7]);
      expect(page.hasUnsavedChanges()).toBe(false);
    });

    it('does not offer "Crear y cargar otra" when editing a question', () => {
      render('7');

      expect(buttonsWithText('Crear y cargar otra')).toHaveLength(0);
    });

    it('starts a new question as a copy of another one, which is not an unsaved change', () => {
      getItem.mockReturnValue(
        of({ ...EXISTING_ITEM, categories: [{ id: 8, name: CATEGORIES[1].name }] }),
      );
      const page = render(undefined, '7');

      expect(getItem).toHaveBeenCalledWith(7);
      expect(form().statement()).toBe('What does HTTP stand for?');
      expect(page.selectedCategoryIds()).toEqual([8]);
      expect(pageText()).toContain('Copia de una pregunta existente');
      expect(pageText()).not.toContain('#7');
      expect(page.hasUnsavedChanges()).toBe(false);

      submitForm();

      expect(createItem).toHaveBeenCalledWith(
        expect.objectContaining({ statement: 'What does HTTP stand for?', categoryIds: [8] }),
        'course-1',
      );
      expect(updateItem).not.toHaveBeenCalled();
    });

    it('starts from scratch, and says so, when the question to copy cannot be loaded', () => {
      getItem.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      render(undefined, '7');

      expect(pageText()).toContain('No pudimos cargar la pregunta a duplicar');
      expect(form().statement()).toBe('');
    });

    it('HU111 - outside a course it creates nothing, since a question belongs to a course', () => {
      courseParams.next(convertToParamMap({}));
      render();
      typeInto(query('generic-textarea textarea'), 'Any statement');

      submitForm();

      expect(createItem).not.toHaveBeenCalled();
    });
  });

  describe('fixed layout with a scrolling form', () => {
    for (const [mode, itemId] of [
      ['new', undefined],
      ['edit', '7'],
    ] as const) {
      it(`scrolls only the form fields and keeps the actions outside them (${mode})`, () => {
        render(itemId);
        const body = query<HTMLElement>('form.editor-form .editor-body');

        expect(body.querySelector('generic-select')).not.toBeNull();
        expect(body.querySelector('app-theory-item-form')).not.toBeNull();
        expect(body.querySelector('.form-actions-footer')).toBeNull();
        expect(query('form.editor-form > .form-actions-footer')).not.toBeNull();
        expect(host().querySelector('.editor-body .editor-header')).toBeNull();
      });

      it(`puts the type and the statement on the left and the answer on the right (${mode})`, () => {
        render(itemId);
        const itemForm = query<HTMLElement>('app-theory-item-form');
        const lead = query<HTMLElement>('.item-form-lead', itemForm);
        const answer = query<HTMLElement>('.item-form-answer', itemForm);

        expect(itemForm.classList.contains('columns')).toBe(true);
        expect(lead.querySelector('generic-select')).not.toBeNull();
        expect(lead.querySelector('generic-textarea')).not.toBeNull();
        expect(answer.querySelector('.options-list')).not.toBeNull();
      });
    }
  });

  describe('no redundant text', () => {
    it('titles a new question plainly and lets the type selector speak for itself', () => {
      render();

      expect(query('.page-title').textContent?.trim()).toBe('Nueva pregunta');
      expect(pageText()).not.toContain('autocorregibles');
      expect(pageText().match(/tipo de pregunta/gi)?.length).toBe(1);
      expect(buttonsWithText('Crear pregunta')).toHaveLength(1);
    });

    it('names the version an edit will create instead of explaining it', () => {
      render('7');

      expect(query('.page-title').textContent?.trim()).toBe('Editar pregunta');
      expect(pageText()).not.toContain('HU10');
      expect(pageText()).not.toContain('inmutable');
      expect(buttonsWithText('Guardar como v2')).toHaveLength(1);
    });
  });

  describe('editing creates a new version (CA2)', () => {
    it('loads the question into the editor and locks its type', () => {
      render('7');

      expect(getItem).toHaveBeenCalledWith(7);
      expect(form().statement()).toBe('What does HTTP stand for?');
      expect(form().mcOptions()).toEqual(['HyperText Transfer Protocol', 'High Transfer Protocol']);
      expect(query<HTMLSelectElement>('generic-select select').disabled).toBe(true);
      expect(pageText()).toContain('El tipo de una pregunta guardada no se puede cambiar.');
      expect(pageText()).toContain('v1 de 1');
    });

    it('sends the edit with PUT and shows the new version number', () => {
      updateItem.mockReturnValue(
        of({
          ...EXISTING_ITEM,
          itemVersionId: 71,
          versionNumber: 2,
          totalVersions: 2,
          statement: 'What does HTTPS stand for?',
        }),
      );
      render('7');

      typeInto(query('generic-textarea textarea'), 'What does HTTPS stand for?');
      submitForm();

      expect(updateItem).toHaveBeenCalledWith(7, {
        statement: 'What does HTTPS stand for?',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['HyperText Transfer Protocol', 'High Transfer Protocol'] },
        criterion: { correctIndex: 0 },
      });
      expect(createItem).not.toHaveBeenCalled();
      expect(toastSuccess).toHaveBeenCalledWith('Pregunta guardada como v2');
      expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'course-1', 'question-bank'], {
        queryParams: { highlight: '7' },
      });
    });

    it('loads the key of an ordering question from its criterion', () => {
      getItem.mockReturnValue(
        of({
          ...EXISTING_ITEM,
          type: 'ORDERING',
          payload: { items: ['B', 'A', 'C'] },
          criterion: { order: ['A', 'B', 'C'] },
        }),
      );
      render('7');

      expect(form().orderingItems()).toEqual(['A', 'B', 'C']);
    });

    it('hides ownership details also when the auth interceptor wraps the 404 in an ApiError', () => {
      getItem.mockReturnValue(
        throwError(
          () =>
            new ApiError(
              {
                type: 'https://tpi.utn.frc/errors/not-found',
                title: 'Not Found',
                status: 404,
                detail: 'Item not found with id: 7',
                instance: '/api/theoretical-challenge/items/7',
                requestId: 'r-1',
              },
              null,
            ),
        ),
      );
      render('7');

      expect(query('generic-callout').textContent).toContain('La pregunta no existe o no es tuya.');
    });

    [403, 404].forEach(status =>
      it('hides ownership details when loading fails with ' + status, () => {
        getItem.mockReturnValue(
          throwError(
            () =>
              new HttpErrorResponse({
                status,
                error: { status, message: 'Item not found with id: 7' },
              }),
          ),
        );
        render('7');

        expect(query('generic-callout').textContent).toContain(
          'La pregunta no existe o no es tuya.',
        );
      }),
    );

    it('ERR-057 - explains a failed load with our own copy, never the server text', () => {
      // A problem whose parts are all field paths leaves no general message, so the load
      // falls back to the copy of the page.
      getItem.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 500,
              error: { status: 500, message: 'statement: item.statement.required' },
            }),
        ),
      );
      render('7');

      expect(query('generic-callout').textContent).toContain(
        'No pudimos cargar los datos de la pregunta. Verificá el identificador o probá de nuevo.',
      );
    });

    it('ERR-057 - an uncataloged load failure shows localized copy, not the raw detail', () => {
      getItem.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 500,
              error: { status: 500, message: 'Item could not be fetched by id: 7' },
            }),
        ),
      );
      render('7');

      expect(query('generic-callout').textContent).not.toContain('Item could not be fetched');
    });
  });

  describe('backend errors next to the failing field (CA4, CA5)', () => {
    it('shows a blank statement error under the statement with its i18n text', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('statement: item.statement.required')),
      );
      const page = render();

      submitForm();

      const statementError = query('generic-textarea .tpi-err');
      expect(statementError.textContent?.trim()).toBe('El enunciado no puede estar vacío');
      expect(query('generic-textarea textarea').getAttribute('aria-invalid')).toBe('true');
      expect(page.isSaving()).toBe(false);
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('shows each field error of a multi-field 400 next to its own field', () => {
      createItem.mockReturnValue(
        throwError(() =>
          badRequest(
            'statement: item.statement.required; ' +
              'payload.options: item.payload.multiple_choice.options_min_size',
          ),
        ),
      );
      render();

      submitForm();

      expect(query('generic-textarea .tpi-err').textContent?.trim()).toBe(
        'El enunciado no puede estar vacío',
      );
      expect(query('.field-error-banner p').textContent?.trim()).toBe(
        'Debe ingresar al menos 2 opciones',
      );
    });

    it('shows an unpaired left element error in the pairs section and stays on the page', () => {
      createItem.mockReturnValue(
        throwError(() =>
          badRequest('criterion.pairs: item.criterion.matching.unpaired_left_element'),
        ),
      );
      render();
      chooseType('MATCHING');
      typeByPlaceholder('Concepto 1', 'HTTP');
      typeByPlaceholder('Concepto 2', 'SSH');
      typeByPlaceholder('Definición 1', '80');

      submitForm();

      const pairsSection = query('.pairs-definition-section');
      expect(query('.field-error-banner p', pairsSection).textContent?.trim()).toBe(
        'Todos los elementos izquierdos deben estar emparejados',
      );
      expect(navigateSpy).not.toHaveBeenCalled();
      expect(pageText()).not.toContain('Pregunta creada exitosamente');
    });

    it('shows a repeated left element error in the left column', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload.left: item.payload.matching.duplicate_left_elements')),
      );
      render();
      chooseType('MATCHING');

      submitForm();

      const [leftColumn, rightColumn] = Array.from(host().querySelectorAll('.matching-col'));
      expect(query('.field-error-banner p', leftColumn).textContent?.trim()).toBe(
        'Existen elementos duplicados en la columna izquierda',
      );
      expect(rightColumn.querySelector('.field-error-banner p')).toBeNull();
    });

    it('shows a repeated right element error in the right column', () => {
      createItem.mockReturnValue(
        throwError(() =>
          badRequest('payload.right: item.payload.matching.duplicate_right_elements'),
        ),
      );
      render();
      chooseType('MATCHING');

      submitForm();

      const [leftColumn, rightColumn] = Array.from(host().querySelectorAll('.matching-col'));
      expect(query('.field-error-banner p', rightColumn).textContent?.trim()).toBe(
        'Existen elementos duplicados en la columna derecha',
      );
      expect(leftColumn.querySelector('.field-error-banner p')).toBeNull();
    });

    it('shows a non-text matching element error in the matching section', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload: item.payload.matching.elements_must_be_text')),
      );
      render();
      chooseType('MATCHING');

      submitForm();

      expect(query('.field-error-banner p').textContent?.trim()).toBe(
        'Todos los elementos deben ser texto',
      );
    });

    it('shows a true/false payload error in the true/false section', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload: item.payload.true_false.must_be_object')),
      );
      render();
      chooseType('TRUE_FALSE');

      submitForm();

      expect(query('.field-error-banner p').textContent?.trim()).toBe(
        'La configuración de verdadero o falso no es válida',
      );
    });

    it('shows an ordering error above the ordering list', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload.items: item.payload.ordering.items_min_size')),
      );
      render();
      chooseType('ORDERING');

      submitForm();

      expect(query('.field-error-banner p').textContent?.trim()).toBe(
        'Debe ingresar al menos 2 elementos para ordenar',
      );
    });

    it('shows a 400 of an edit next to the field as well', () => {
      updateItem.mockReturnValue(
        throwError(() =>
          badRequest(
            'criterion.correct_index: item.criterion.multiple_choice.correct_index_out_of_range',
          ),
        ),
      );
      render('7');

      submitForm();

      expect(query('.field-error-banner p').textContent?.trim()).toBe(
        'La opción correcta seleccionada no es válida',
      );
      expect(pageText()).toContain('v1 de 1');
    });

    it('clears the previous errors when saving again', () => {
      createItem.mockReturnValueOnce(
        throwError(() => badRequest('statement: item.statement.required')),
      );
      render();
      submitForm();
      expect(host().querySelector('generic-textarea .tpi-err')).not.toBeNull();

      typeInto(query('generic-textarea textarea'), 'Now it has a statement');
      submitForm();

      expect(host().querySelector('generic-textarea .tpi-err')).toBeNull();
    });

    it('shows an error without a field as generic localized copy, not the raw string (UUID-013)', () => {
      createItem.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: 'Internal failure' })),
      );
      render();

      submitForm();

      expect(query('generic-callout').textContent).toContain(
        'El servicio no está respondiendo bien en este momento. No es algo que hayas hecho vos; probá de nuevo en unos minutos.',
      );
      expect(query('generic-callout').textContent).not.toContain('Internal failure');
    });

    // HU48: the 409s name a field the form has no place for, so they must reach the banner.
    const conflict = (message: string): HttpErrorResponse =>
      new HttpErrorResponse({ status: 409, error: { status: 409, message } });

    it('shows a reused option id 409 of an edit as a general message', () => {
      updateItem.mockReturnValue(
        throwError(() => conflict('payload.option_ids: item.edit.option_id_reused')),
      );
      const page = render('7');

      submitForm();

      expect(query('generic-callout').textContent).toContain(
        'Una opción cambió a la vez su texto y si es correcta',
      );
      expect(page.fieldErrors()).toEqual({});
      expect(pageText()).toContain('v1 de 1');
    });

    it('shows the immediate content 409 of an edit as a general message', () => {
      updateItem.mockReturnValue(
        throwError(() => conflict('type: item.edit.teacher_review_in_immediate_content')),
      );
      render('7');

      submitForm();

      expect(query('generic-callout').textContent).toContain(
        'La pregunta está en un contenido de corrección inmediata',
      );
    });

    // HU52 (option C): an open wizard attempt already confirmed the question, so its key cannot change.
    it('shows the wizard attempts in progress 409 of an edit as a general message', () => {
      updateItem.mockReturnValue(
        throwError(() => conflict('quiz_mode: content.wizard.attempts_in_progress')),
      );
      const page = render('7');

      submitForm();

      expect(query('generic-callout').textContent).toContain(
        'Hay alumnos que ya respondieron esta pregunta en un cuestionario del mago',
      );
      expect(query('generic-callout').textContent).not.toContain('content.wizard');
      expect(page.fieldErrors()).toEqual({});
    });

    it('shows a broken wizard rule 409 of an edit as a general message', () => {
      updateItem.mockReturnValue(
        throwError(() => conflict('quiz_mode: content.wizard.single_correct')),
      );
      render('7');

      submitForm();

      expect(query('generic-callout').textContent).toContain(
        'tiene que tener una sola opción correcta, sin puntaje parcial',
      );
    });
  });

  describe('confirming the impact before saving (HU51)', () => {
    const SAVED = { ...EXISTING_ITEM, itemVersionId: 71, versionNumber: 2, totalVersions: 2 };

    /** A backend 409 whose message follows the `field: i18n.key` convention. */
    const conflict = (message: string): HttpErrorResponse =>
      new HttpErrorResponse({ status: 409, error: { status: 409, message } });

    /** The open confirmation dialog, or null. */
    const dialog = (): HTMLElement | null => host().querySelector('[role="alertdialog"]');

    it('asks for the impact of the edit before saving it, with the same body the PUT sends', () => {
      updateItem.mockReturnValue(of(SAVED));
      render('7');

      typeInto(query('generic-textarea textarea'), 'What does HTTPS stand for?');
      submitForm();

      expect(previewImpact).toHaveBeenCalledWith(7, sentRequest(updateItem));
    });

    it('saves an erratum right away, without asking and without the confirmation flag', () => {
      updateItem.mockReturnValue(of(SAVED));
      render('7');

      submitForm();

      expect(dialog()).toBeNull();
      expect(sentRequest(updateItem).recalculationConfirmed).toBeUndefined();
      expect(toastSuccess).toHaveBeenCalledWith('Pregunta guardada como v2');
    });

    it('scenario 1: a key change answered by twenty students warns that it recalculates 20 submissions', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      render('7');

      submitForm();

      expect(dialog()).not.toBeNull();
      expect(dialog()!.textContent).toContain(
        'Esto recalcula 20 entregas; algunas notas pueden bajar.',
      );
      expect(updateItem).not.toHaveBeenCalled();
    });

    it('scenario 2: lists each affected content with its course and submissions, never students', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      render('7');

      submitForm();

      const items = Array.from(dialog()!.querySelectorAll('.impact-content')).map(item =>
        item.textContent?.replace(/\s+/g, ' ').trim(),
      );
      expect(items).toEqual([
        // The cohort id is never shown, not even shortened (UUID-008).
        'Contenido 1 · curso sin identificar 12 entregas',
        'Contenido 2 · curso sin identificar 8 entregas',
      ]);
    });

    it('the warning that grades may go down does not depend on color: a titled callout with text', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      render('7');

      submitForm();

      const callout = query('generic-callout', dialog()!);
      expect(callout.getAttribute('tone')).toBe('warning');
      expect(callout.textContent).toContain('Algunas notas pueden bajar');
    });

    it('starts on Cancel so Enter does not confirm by accident', async () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      render('7');

      submitForm();
      await fixture.whenStable();

      expect(document.activeElement?.textContent).toContain('Cancelar');
    });

    it('confirming saves the edit with the confirmation and the reason', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      updateItem.mockReturnValue(of(SAVED));
      render('7');
      submitForm();

      typeInto(query('textarea', dialog()!), '  la correcta era la B  ');
      clickButton('Recalcular y guardar', dialog()!);

      expect(updateItem).toHaveBeenCalledTimes(1);
      expect(sentRequest(updateItem)).toMatchObject({
        recalculationConfirmed: true,
        reason: 'la correcta era la B',
      });
      expect(dialog()).toBeNull();
      expect(toastSuccess).toHaveBeenCalledWith('Pregunta guardada como v2');
    });

    it('confirming without a reason sends no reason', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      updateItem.mockReturnValue(of(SAVED));
      render('7');
      submitForm();

      clickButton('Recalcular y guardar', dialog()!);

      expect(sentRequest(updateItem).recalculationConfirmed).toBe(true);
      expect(sentRequest(updateItem).reason).toBeUndefined();
    });

    it('cancelling saves nothing and lets the professor save again', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      const page = render('7');
      submitForm();

      clickButton('Cancelar', dialog()!);

      expect(updateItem).not.toHaveBeenCalled();
      expect(dialog()).toBeNull();
      expect(page.isSaving()).toBe(false);
    });

    it('a late impact while the deletion dialog is open opens no second dialog and saves nothing', () => {
      const pending = new Subject<TheoryItemImpact>();
      previewImpact.mockReturnValue(pending);
      const page = render('7');
      submitForm();

      page.openDeleteModal();
      pending.next(RECALCULATION);
      fixture.detectChanges();

      expect(page.isConfirmOpen()).toBe(false);
      // Only the deletion dialog, which is also an alertdialog since develop moved it to GenericConfirmModal.
      expect(host().querySelectorAll('[role="alertdialog"]').length).toBe(1);
      expect(updateItem).not.toHaveBeenCalled();
      expect(page.isSaving()).toBe(false);
    });

    it('a late impact after the professor changed the question writes nothing old (FE-06)', () => {
      const pending = new Subject<TheoryItemImpact>();
      previewImpact.mockReturnValue(pending);
      const page = render('7');
      submitForm();

      typeInto(query('generic-textarea textarea'), 'What does HTTP/2 stand for?');
      pending.next(RECALCULATION);
      fixture.detectChanges();

      expect(page.isConfirmOpen()).toBe(false);
      expect(updateItem).not.toHaveBeenCalled();
      expect(page.isSaving()).toBe(false);
      expect(form().statement()).toBe('What does HTTP/2 stand for?');
    });

    it('a late impact while a confirmed deletion is running saves nothing (HU51-REV-01)', () => {
      const pending = new Subject<TheoryItemImpact>();
      previewImpact.mockReturnValue(pending);
      deleteItem.mockReturnValue(new Subject<void>());
      const page = render('7');
      submitForm();

      page.openDeleteModal();
      page.isDeleteModalOpen.set(false);
      page.confirmDelete();
      pending.next(ERRATUM);
      fixture.detectChanges();

      expect(page.isDeleting()).toBe(true);
      expect(updateItem).not.toHaveBeenCalled();
      expect(page.isConfirmOpen()).toBe(false);
      expect(page.isSaving()).toBe(false);
    });

    it('does not start a save while a deletion is running', () => {
      deleteItem.mockReturnValue(new Subject<void>());
      const page = render('7');
      page.confirmDelete();

      submitForm();

      expect(previewImpact).not.toHaveBeenCalled();
      expect(page.isSaving()).toBe(false);
    });

    it('a late failure of the impact is not written under the deletion dialog', () => {
      const pending = new Subject<TheoryItemImpact>();
      previewImpact.mockReturnValue(pending);
      const page = render('7');
      submitForm();

      page.openDeleteModal();
      pending.error(conflict('course_cohort_id: item.edit.course_archived'));
      fixture.detectChanges();

      expect(page.generalError()).toBeNull();
      expect(page.isSaving()).toBe(false);
    });

    it('shows a 400 on the reason, which the form has no place for, as a general message', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      updateItem.mockReturnValue(throwError(() => badRequest('reason: item.reason.too_long')));
      const page = render('7');
      submitForm();

      page.confirmRecalculation();
      fixture.detectChanges();

      expect(query('generic-callout').textContent).toContain(
        'El motivo del cambio es demasiado largo: hasta 500 caracteres',
      );
      expect(page.isSaving()).toBe(false);
    });

    it('leaving while the impact is pending saves nothing (R4)', () => {
      const pending = new Subject<TheoryItemImpact>();
      previewImpact.mockReturnValue(pending);
      render('7');
      submitForm();

      fixture.destroy();
      pending.next(ERRATUM);

      expect(pending.observed).toBe(false);
      expect(updateItem).not.toHaveBeenCalled();
    });

    it.each([
      [
        409,
        'course_cohort_id: item.edit.course_archived',
        'La pregunta está en un curso archivado',
      ],
      [
        428,
        'recalculation_confirmed: item.edit.recalculation_confirmation_required',
        // ERR-058: a 428 always means the same thing, so it gets its own copy.
        'Esta modificación requiere recalcular los puntajes de intentos previos',
      ],
    ] as const)(
      'shows a %s wrapped by the auth interceptor as a general message (R5)',
      (status, detail, text) => {
        previewImpact.mockReturnValue(
          throwError(
            () =>
              new ApiError(
                {
                  type: 'https://tpi.utn.frc/errors/conflict',
                  title: 'Conflict',
                  status,
                  detail,
                  instance: '/api/theoretical-challenge/items/7/impact',
                  requestId: 'r-1',
                },
                null,
              ),
          ),
        );
        const page = render('7');

        submitForm();

        expect(query('generic-callout').textContent).toContain(text);
        expect(page.fieldErrors()).toEqual({});
      },
    );

    it('Esc cancels the confirmation too', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      const page = render('7');
      submitForm();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(updateItem).not.toHaveBeenCalled();
      expect(page.isSaving()).toBe(false);
    });

    it('shows the archived course 409 of the impact as a general message, before any dialog (CA3)', () => {
      previewImpact.mockReturnValue(
        throwError(() => conflict('course_cohort_id: item.edit.course_archived')),
      );
      render('7');

      submitForm();

      expect(dialog()).toBeNull();
      expect(updateItem).not.toHaveBeenCalled();
      expect(query('generic-callout').textContent).toContain(
        'La pregunta está en un curso archivado: ya no se puede editar',
      );
    });

    it('shows the 428 of a save that lost its confirmation as a general message', () => {
      updateItem.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 428,
              error: {
                status: 428,
                message: 'recalculation_confirmed: item.edit.recalculation_confirmation_required',
              },
            }),
        ),
      );
      render('7');

      submitForm();

      // ERR-058: the 428 no longer shows the parsed parts, it has its own message.
      expect(query('generic-callout').textContent).toContain(
        'Esta modificación requiere recalcular los puntajes de intentos previos',
      );
    });
  });

  describe('logical deletion (CA3)', () => {
    const dialog = (): HTMLElement | null => host().querySelector('[role="alertdialog"]');
    const openDialog = (): HTMLElement => query<HTMLElement>('[role="alertdialog"]');

    it('does not offer deletion for a question that is still being created', () => {
      render();

      expect(buttonsWithText('Dar de baja')).toHaveLength(0);
    });

    it('offers deletion when editing an existing question, as a destructive action', () => {
      render('7');

      expect(buttonsWithText('Dar de baja')).toHaveLength(1);
      const trigger = fixture.debugElement.query(By.css('generic-button.delete-action'))
        .componentInstance as GenericButton;
      expect(trigger.variant()).toBe('danger');
    });

    it('asks for confirmation before deleting, with the kit confirmation and no emoji', () => {
      render('7');

      clickButton('Dar de baja');

      expect(dialog()).not.toBeNull();
      expect(dialog()?.textContent).toContain('¿Dar de baja esta pregunta?');
      expect(dialog()?.textContent).toContain('What does HTTP stand for?');
      expect(pageText()).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(deleteItem).not.toHaveBeenCalled();
    });

    it('does not delete when the professor cancels', () => {
      render('7');
      clickButton('Dar de baja');

      clickButton('Cancelar', openDialog());

      expect(dialog()).toBeNull();
      expect(deleteItem).not.toHaveBeenCalled();
    });

    it('deletes the question and goes back to the bank once confirmed', () => {
      render('7');
      clickButton('Dar de baja');

      clickButton('Dar de baja', openDialog());

      expect(deleteItem).toHaveBeenCalledWith(7);
      expect(dialog()).toBeNull();
      expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'course-1', 'question-bank']);
    });

    it('stays on the page and shows generic localized copy when the deletion fails (UUID-013)', () => {
      deleteItem.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 403, error: 'Forbidden' })),
      );
      render('7');
      clickButton('Dar de baja');

      clickButton('Dar de baja', openDialog());

      expect(dialog()).toBeNull();
      expect(navigateSpy).not.toHaveBeenCalled();
      expect(query('generic-callout').textContent).toContain(
        'No tenés permiso para hacer esto. Si creés que es un error, consultalo con un docente o un administrador.',
      );
      expect(query('generic-callout').textContent).not.toContain('Forbidden');
    });

    it('does not ask again while the deletion is in progress, and says so on the trigger', () => {
      const page = render('7');
      page.isDeleting.set(true);
      fixture.detectChanges();

      page.openDeleteModal();

      expect(page.isDeleteModalOpen()).toBe(false);
      expect(buttonsWithText('Dando de baja...')).toHaveLength(1);
    });
  });

  describe('unsaved edits (canDeactivate)', () => {
    const dialog = (): HTMLElement | null => host().querySelector('[role="alertdialog"]');

    it('lets the professor leave an untouched question without asking', () => {
      const page = render('7');

      expect(page.canLeave('/courses/course-1/question-bank')).toBe(true);
      expect(dialog()).toBeNull();
    });

    it('holds the navigation and asks before dropping edits', () => {
      const page = render('7');
      typeInto(query('generic-textarea textarea'), 'A changed statement');

      expect(page.canLeave('/courses/course-1/question-bank')).toBe(false);
      fixture.detectChanges();

      expect(dialog()?.textContent).toContain('¿Salir sin guardar los cambios?');
    });

    it('stays with the edits when the professor keeps editing', () => {
      const page = render();
      typeInto(query('generic-textarea textarea'), 'Draft statement');
      page.canLeave('/dashboard');
      fixture.detectChanges();

      clickButton('Seguir editando', query<HTMLElement>('[role="alertdialog"]'));

      expect(dialog()).toBeNull();
      expect(form().statement()).toBe('Draft statement');
    });

    it('resumes the held navigation once the professor confirms leaving', () => {
      const router = TestBed.inject(Router);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      const page = render();
      typeInto(query('generic-textarea textarea'), 'Draft statement');
      page.canLeave('/dashboard');
      fixture.detectChanges();

      clickButton('Salir sin guardar', query<HTMLElement>('[role="alertdialog"]'));

      expect(navigateByUrl).toHaveBeenCalledWith('/dashboard', expect.any(Object));
      expect(page.canLeave('/dashboard')).toBe(true);
    });

    it('does not ask after a successful creation', () => {
      const page = render();
      typeInto(query('generic-textarea textarea'), 'Any statement');

      submitForm();

      expect(navigateSpy).toHaveBeenCalled();
      expect(page.canLeave('/courses/course-1/question-bank')).toBe(true);
    });

    it('does not ask after a saved edit, which becomes the new starting point', () => {
      updateItem.mockReturnValue(
        of({ ...EXISTING_ITEM, versionNumber: 2, totalVersions: 2, statement: 'Saved statement' }),
      );
      const page = render('7');
      typeInto(query('generic-textarea textarea'), 'Saved statement');

      submitForm();

      expect(page.hasUnsavedChanges()).toBe(false);
      expect(page.canLeave('/courses/course-1/question-bank')).toBe(true);
    });
  });

  describe('how a multiple choice is graded (HU70, scoring)', () => {
    /** Types the statement and the given options, adding rows as needed. */
    const fillOptions = (...texts: string[]): void => {
      typeInto(query('generic-textarea textarea'), 'Which ones are JVM languages?');
      for (let i = 2; i < texts.length; i++) {
        clickButton('+ Agregar Opción');
      }
      texts.forEach((text, i) => typeByPlaceholder(`Texto de la opción ${i + 1}`, text));
    };

    it('creates a weighted question: right ones add up to 100 and wrong ones subtract -200 in total', () => {
      render();
      fillOptions('Kotlin', 'Scala', 'Go', 'Rust', 'Python');
      form().setMcMode('WEIGHTED');
      [50, 50, -70, -70, -60].forEach((weight, i) => form().updateMcWeight(i, weight));
      form().penalty.set(true);
      fixture.detectChanges();

      expect(form().mcWeightsValid()).toBe(true);
      expect(pageText()).toContain('Marcar todas las incorrectas resta 200 %');

      submitForm();

      expect(sentRequest(createItem)).toEqual({
        statement: 'Which ones are JVM languages?',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['Kotlin', 'Scala', 'Go', 'Rust', 'Python'], multipleAnswers: true },
        criterion: {
          correctIndex: 0,
          weights: [50, 50, -70, -70, -60],
          scoring: { mode: 'WEIGHTED', floor: -100 },
        },
      });
    });

    it('blocks submission when the right options do not add up to 100', () => {
      const page = render();
      fillOptions('A', 'B');
      form().setMcMode('WEIGHTED');
      form().updateMcWeight(0, 60);
      form().updateMcWeight(1, 30);
      fixture.detectChanges();

      submitForm();

      expect(createItem).not.toHaveBeenCalled();
      expect(page.generalError()).toBe(
        'Las opciones correctas suman 90 % y tienen que sumar 100 %.',
      );
    });

    it('blocks submission when a weight is out of range (-100 to 100)', () => {
      const page = render();
      fillOptions('A', 'B');
      form().setMcMode('WEIGHTED');
      form().updateMcWeight(0, 150);
      fixture.detectChanges();

      submitForm();

      expect(createItem).not.toHaveBeenCalled();
      expect(page.generalError()).toBe(
        'El peso de la opción 1 tiene que ser un número entero entre -100 y 100 %.',
      );
    });

    it('blocks submission when a weight has decimals, as the service only stores whole numbers', () => {
      const page = render();
      fillOptions('A', 'B', 'C');
      form().setMcMode('WEIGHTED');
      form().updateMcWeight(0, 50);
      form().updateMcWeight(1, 49.5);
      form().updateMcWeight(2, 0.5);
      fixture.detectChanges();

      submitForm();

      expect(createItem).not.toHaveBeenCalled();
      expect(page.generalError()).toBe(
        'Los pesos de las opciones 2 y 3 tienen que ser números enteros entre -100 y 100 %.',
      );
    });

    it('splits the 100 evenly among the right options, keeping what the wrong ones subtract', () => {
      render();
      fillOptions('A', 'B', 'C', 'D');
      form().setMcMode('WEIGHTED');
      [10, 30, 0, -20].forEach((weight, i) => form().updateMcWeight(i, weight));
      fixture.detectChanges();

      clickButton('Repartir equitativamente');

      expect(form().mcWeights()).toEqual([50, 50, 0, -20]);
      expect(form().mcWeightsValid()).toBe(true);
    });

    it('marking another right option with weights splits the 100 again', () => {
      render();
      fillOptions('A', 'B', 'C');
      form().setMcMode('WEIGHTED');
      fixture.detectChanges();

      clickButton('Marcar correcta', query('.options-list .option-row:nth-child(2)'));
      clickButton('Marcar correcta', query('.options-list .option-row:nth-child(3)'));

      expect(form().mcWeights()).toEqual([34, 33, 33]);
    });

    it('creates an all-or-nothing question that takes away its worth on a wrong option', () => {
      render();
      fillOptions('Kotlin', 'Go', 'Scala');
      form().setMcMode('ALL_OR_NOTHING');
      form().penalty.set(true);
      fixture.detectChanges();
      clickButton('Marcar correcta', query('.options-list .option-row:nth-child(3)'));

      submitForm();

      expect(sentRequest(createItem).payload).toEqual({
        options: ['Kotlin', 'Go', 'Scala'],
        multipleAnswers: true,
      });
      expect(sentRequest(createItem).criterion).toEqual({
        correctIndex: 0,
        correctIndexes: [0, 2],
        scoring: { mode: 'ALL_OR_NOTHING', floor: -100 },
      });
    });

    it('creates a partial question where a wrong option cancels it, without penalty', () => {
      render();
      fillOptions('A', 'B', 'C');
      form().setMcMode('PARTIAL_WRONG_CANCELS');
      form().toggleMcCorrectOption(1);
      fixture.detectChanges();

      submitForm();

      expect(sentRequest(createItem).criterion).toEqual({
        correctIndex: 0,
        correctIndexes: [0, 1],
        scoring: { mode: 'PARTIAL_WRONG_CANCELS', floor: 0 },
      });
    });

    it('sends the scoring of a single-answer question only when it has a penalty', () => {
      render();
      fillOptions('A', 'B');
      form().penalty.set(true);
      fixture.detectChanges();

      submitForm();

      expect(sentRequest(createItem).criterion).toEqual({
        correctIndex: 0,
        scoring: { mode: 'SINGLE', floor: -100 },
      });
      expect(sentRequest(createItem).payload).toEqual({ options: ['A', 'B'] });
    });

    it('orders the right options as numbers, so option 3 and not 11 takes the leftover point', () => {
      render();
      form().toggleMcCorrectOption(2);
      form().setMcMode('WEIGHTED');
      for (let i = 2; i < 11; i++) {
        form().addMcOption();
      }

      form().toggleMcCorrectOption(3);
      form().toggleMcCorrectOption(10);

      const weights = form().mcWeights();
      expect([weights[2], weights[3], weights[10]]).toEqual([34, 33, 33]);
    });

    it('keeps the right options when the mode changes', () => {
      render();
      fillOptions('A', 'B', 'C');
      clickButton('Marcar correcta', query('.options-list .option-row:nth-child(2)'));

      form().setMcMode('ALL_OR_NOTHING');
      expect(form().mcCorrectSet()).toEqual([1]);

      form().setMcMode('WEIGHTED');
      expect(form().mcWeights()).toEqual([0, 100, 0]);
    });

    it('says what is missing when no option is marked right', () => {
      const page = render();
      fillOptions('A', 'B');
      form().setMcMode('ALL_OR_NOTHING');
      form().toggleMcCorrectOption(0);
      fixture.detectChanges();

      expect(form().problems()).toEqual(['Marcá al menos una opción correcta.']);
      submitForm();
      expect(createItem).not.toHaveBeenCalled();
      expect(page.generalError()).toBe('Marcá al menos una opción correcta.');
    });

    it('opens an older question with weights and no scoring as "Pesos por opción"', () => {
      getItem.mockReturnValue(of({ ...EXISTING_ITEM, criterion: { weights: [60, 40] } }));

      render('7');

      expect(form().mcMode()).toBe('WEIGHTED');
      expect(form().mcWeights()).toEqual([60, 40]);
      expect(form().mcWeightsValid()).toBe(true);
      expect(form().penalty()).toBe(false);
    });

    it('opens a saved scoring with its mode, right options and penalty', () => {
      getItem.mockReturnValue(
        of({
          ...EXISTING_ITEM,
          criterion: {
            correctIndex: 0,
            correctIndexes: [0, 1],
            scoring: { mode: 'PARTIAL_WRONG_CANCELS', floor: -100 },
          },
        }),
      );

      render('7');

      expect(form().mcMode()).toBe('PARTIAL_WRONG_CANCELS');
      expect(form().mcCorrectSet()).toEqual([0, 1]);
      expect(form().penalty()).toBe(true);
    });
  });

  describe('true/false penalty', () => {
    it('creates a true/false question that takes away its worth when answered wrong', () => {
      render();
      chooseType('TRUE_FALSE');
      typeInto(query('.tf-statement input'), 'TCP is connection-oriented');
      form().penalty.set(true);
      fixture.detectChanges();

      submitForm();

      expect(sentRequest(createItem).criterion).toEqual({
        correctValue: true,
        scoring: { floor: -100 },
      });
    });

    it('keeps the key it always had when there is no penalty', () => {
      render();
      chooseType('TRUE_FALSE');
      typeInto(query('.tf-statement input'), 'TCP is connection-oriented');

      submitForm();

      expect(sentRequest(createItem).criterion).toEqual({ correctValue: true });
    });
  });
  describe('open answer (HU13)', () => {
    const INSTRUCTIONS =
      'Qué tiene que hacer el alumno, por ejemplo: «Explicalo con un ejemplo propio»';
    const RUBRIC = 'Qué vas a mirar al corregir. El alumno no la ve.';

    const OPEN_ITEM: TheoryItem = {
      ...EXISTING_ITEM,
      statement: 'Explain dependency inversion',
      type: 'OPEN_ANSWER',
      payload: { instructions: 'Use an example of your own' },
      criterion: { rubric: 'Mentions abstractions' },
    };

    const typeInTextarea = (placeholder: string, value: string): void =>
      typeInto(query<HTMLTextAreaElement>(`textarea[placeholder="${placeholder}"]`), value);

    it('offers the open answer among the question types', () => {
      const page = render();

      expect(page.typeOptions()).toContainEqual({
        value: 'OPEN_ANSWER',
        label: 'Respuesta abierta',
      });
    });

    it('creates an open answer with its instructions and rubric', () => {
      render();
      chooseType('OPEN_ANSWER');
      typeInto(query('generic-textarea textarea'), '  Explain dependency inversion  ');
      typeInTextarea(INSTRUCTIONS, '  Use an example of your own  ');
      typeInTextarea(RUBRIC, ' Mentions abstractions ');

      submitForm();

      expect(sentRequest(createItem)).toEqual({
        statement: 'Explain dependency inversion',
        type: 'OPEN_ANSWER',
        payload: { instructions: 'Use an example of your own' },
        criterion: { rubric: 'Mentions abstractions' },
      });
    });

    it('sends no criterion when the rubric is left blank, since it is optional (CA3)', () => {
      render();
      chooseType('OPEN_ANSWER');
      typeInto(query('generic-textarea textarea'), 'Explain dependency inversion');
      typeInTextarea(INSTRUCTIONS, 'Use an example of your own');
      typeInTextarea(RUBRIC, '   ');

      submitForm();

      expect(sentRequest(createItem)).not.toHaveProperty('criterion');
    });

    it('says the instructions are missing before sending (CA1)', () => {
      render();
      chooseType('OPEN_ANSWER');
      typeInto(query('generic-textarea textarea'), 'Explain dependency inversion');

      expect(form().problems()).toEqual(['Falta la consigna.']);

      typeInTextarea(INSTRUCTIONS, 'Use an example of your own');

      expect(form().isComplete()).toBe(true);
    });

    it('opens a saved open answer with its instructions and rubric, and edits it into a new version', () => {
      getItem.mockReturnValue(of(OPEN_ITEM));
      updateItem.mockReturnValue(of({ ...OPEN_ITEM, versionNumber: 2, totalVersions: 2 }));
      render('7');

      expect(query<HTMLTextAreaElement>(`textarea[placeholder="${INSTRUCTIONS}"]`).value).toBe(
        'Use an example of your own',
      );
      expect(query<HTMLTextAreaElement>(`textarea[placeholder="${RUBRIC}"]`).value).toBe(
        'Mentions abstractions',
      );

      typeInTextarea(RUBRIC, '');
      submitForm();

      expect(updateItem).toHaveBeenCalledWith(7, {
        statement: 'Explain dependency inversion',
        type: 'OPEN_ANSWER',
        payload: { instructions: 'Use an example of your own' },
      });
      expect(toastSuccess).toHaveBeenCalledWith('Pregunta guardada como v2');
    });

    it('shows a missing instructions error from the backend under the instructions', () => {
      createItem.mockReturnValue(
        throwError(() =>
          badRequest('payload.instructions: item.payload.open_answer.instructions_required'),
        ),
      );
      render();
      chooseType('OPEN_ANSWER');

      submitForm();

      expect(pageText()).toContain('Falta la consigna');
    });

    it('shows the 422 of a deferred type under the type selector (CA2)', () => {
      createItem.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { status: 422, message: 'type: item.type.deferred' },
            }),
        ),
      );
      render();

      submitForm();

      expect(pageText()).toContain(
        'Este tipo de pregunta está diferido y todavía no se puede usar',
      );
      expect(pageText()).not.toContain('item.type.deferred');
    });
  });

  describe('short answer and numeric questions', () => {
    const SHORT_ITEM: TheoryItem = {
      itemId: 8,
      itemVersionId: 80,
      versionNumber: 1,
      statement: 'Capital of Argentina?',
      type: 'SHORT_ANSWER',
      payload: {},
      criterion: { answers: ['Buenos Aires', 'CABA'] },
      authorId: 'prof-1',
      totalVersions: 1,
      createdAt: '2026-09-01T10:00:00Z',
    };

    const NUMERIC_ITEM: TheoryItem = {
      itemId: 9,
      itemVersionId: 90,
      versionNumber: 1,
      statement: 'Value of PI?',
      type: 'NUMERIC',
      payload: {},
      criterion: { expected_value: 3.14, tolerance: 0.01 },
      authorId: 'prof-1',
      totalVersions: 1,
      createdAt: '2026-09-01T10:00:00Z',
    };

    it('offers SHORT_ANSWER and NUMERIC in typeOptions', () => {
      const page = render();
      expect(page.typeOptions()).toContainEqual({
        value: 'SHORT_ANSWER',
        label: 'Respuesta corta',
      });
      expect(page.typeOptions()).toContainEqual({
        value: 'NUMERIC',
        label: 'Numérica',
      });
    });

    it('creates a short answer question with accepted answers', () => {
      render();
      chooseType('SHORT_ANSWER');
      typeInto(query('generic-textarea textarea'), 'Capital of Argentina?');
      typeByPlaceholder('Variante de respuesta 1', 'Buenos Aires');
      clickButton('+ Agregar Variante');
      typeByPlaceholder('Variante de respuesta 2', 'CABA');

      submitForm();

      expect(sentRequest(createItem)).toEqual({
        statement: 'Capital of Argentina?',
        type: 'SHORT_ANSWER',
        payload: {},
        criterion: { answers: ['Buenos Aires', 'CABA'] },
      });
    });

    it('warns when short answer variants are empty', () => {
      render();
      chooseType('SHORT_ANSWER');
      typeInto(query('generic-textarea textarea'), 'Capital of Argentina?');
      typeByPlaceholder('Variante de respuesta 1', '   ');

      expect(form().problems()).toEqual(['Ingrese al menos una respuesta válida.']);
    });

    it('creates a numeric question with expected value and tolerance', () => {
      render();
      chooseType('NUMERIC');
      typeInto(query('generic-textarea textarea'), 'Value of PI?');
      typeInto(query('input[placeholder="Ej: 42 o 3.14"]'), '3.14');
      typeInto(query('input[placeholder="0"]'), '0.01');

      submitForm();

      expect(sentRequest(createItem)).toEqual({
        statement: 'Value of PI?',
        type: 'NUMERIC',
        payload: {},
        criterion: { expected_value: 3.14, tolerance: 0.01 },
      });
    });

    it('warns when numeric values are missing or invalid', () => {
      render();
      chooseType('NUMERIC');
      typeInto(query('generic-textarea textarea'), 'Value of PI?');
      typeInto(query('input[placeholder="Ej: 42 o 3.14"]'), '');
      typeInto(query('input[placeholder="0"]'), '-1');

      expect(form().problems()).toContain('Ingrese un valor numérico esperado válido.');
      expect(form().problems()).toContain('La tolerancia no puede ser negativa.');
    });

    it('opens and edits a saved short answer item', () => {
      getItem.mockReturnValue(of(SHORT_ITEM));
      updateItem.mockReturnValue(of({ ...SHORT_ITEM, versionNumber: 2, totalVersions: 2 }));
      render('8');

      expect(query<HTMLInputElement>('input[placeholder="Variante de respuesta 1"]').value).toBe(
        'Buenos Aires',
      );
      expect(query<HTMLInputElement>('input[placeholder="Variante de respuesta 2"]').value).toBe(
        'CABA',
      );

      typeByPlaceholder('Variante de respuesta 1', 'BsAs');
      submitForm();

      expect(updateItem).toHaveBeenCalledWith(8, {
        statement: 'Capital of Argentina?',
        type: 'SHORT_ANSWER',
        payload: {},
        criterion: { answers: ['BsAs', 'CABA'] },
      });
    });

    it('opens and edits a saved numeric item', () => {
      getItem.mockReturnValue(of(NUMERIC_ITEM));
      updateItem.mockReturnValue(of({ ...NUMERIC_ITEM, versionNumber: 2, totalVersions: 2 }));
      render('9');

      expect(query<HTMLInputElement>('input[placeholder="Ej: 42 o 3.14"]').value).toBe('3.14');
      expect(query<HTMLInputElement>('input[placeholder="0"]').value).toBe('0.01');

      typeInto(query('input[placeholder="0"]'), '0.02');
      submitForm();

      expect(updateItem).toHaveBeenCalledWith(9, {
        statement: 'Value of PI?',
        type: 'NUMERIC',
        payload: {},
        criterion: { expected_value: 3.14, tolerance: 0.02 },
      });
    });
  });

  describe('missing word questions (HU37)', () => {
    const MW_PLACEHOLDER =
      'Ej: En la arquitectura limpia, las entidades ___ de los frameworks, mientras que los casos de uso ___ la lógica de aplicación.';

    const MISSING_WORD_ITEM: TheoryItem = {
      itemId: 10,
      itemVersionId: 100,
      versionNumber: 1,
      statement: 'Complete the sentence',
      type: 'MISSING_WORD',
      payload: {
        text: 'The sky is ___ and grass is ___',
        gaps: [{ options: ['blue', 'red'] }, { options: ['green', 'yellow'] }],
      },
      criterion: {
        gaps: [{ correct_index: 0 }, { correct_index: 0 }],
      },
      authorId: 'prof-1',
      totalVersions: 1,
      createdAt: '2026-09-01T10:00:00Z',
    };

    it('offers MISSING_WORD in typeOptions', () => {
      const page = render();
      expect(page.typeOptions()).toContainEqual({
        value: 'MISSING_WORD',
        label: 'Palabra faltante',
      });
    });

    it('creates a missing word question with text and gap options', () => {
      render();
      chooseType('MISSING_WORD');
      typeInto(
        query('textarea[placeholder="Escriba aquí la consigna detallada..."]'),
        'Complete the sentence',
      );
      typeInto(query(`textarea[placeholder="${MW_PLACEHOLDER}"]`), 'The sky is ___');
      typeByPlaceholder('Opción 1', 'blue');
      typeByPlaceholder('Opción 2', 'red');

      submitForm();

      expect(sentRequest(createItem)).toEqual({
        statement: 'Complete the sentence',
        type: 'MISSING_WORD',
        payload: {
          text: 'The sky is ___',
          gaps: [{ options: ['blue', 'red'] }],
        },
        criterion: {
          gaps: [{ correct_index: 0 }],
        },
      });
    });

    it('inserts a marker and adds a gap when clicking the button', () => {
      render();
      chooseType('MISSING_WORD');
      clickButton('+ Insertar marcador «___»');

      const textarea = query<HTMLTextAreaElement>(`textarea[placeholder="${MW_PLACEHOLDER}"]`);
      expect(textarea.value).toContain('___');
      expect(form().mwGaps().length).toBeGreaterThanOrEqual(1);
    });

    it('warns when missing word text is missing or markers mismatch gaps', () => {
      render();
      chooseType('MISSING_WORD');
      typeInto(
        query('textarea[placeholder="Escriba aquí la consigna detallada..."]'),
        'Complete the sentence',
      );
      typeInto(query(`textarea[placeholder="${MW_PLACEHOLDER}"]`), 'No markers here');

      expect(form().problems()).toContain('El texto debe contener al menos un marcador «_».');
      expect(form().problems()).toContain(
        'La cantidad de marcadores «_» (0) no coincide con los huecos configurados (1).',
      );
    });

    it('opens and edits a saved missing word item', () => {
      getItem.mockReturnValue(of(MISSING_WORD_ITEM));
      updateItem.mockReturnValue(of({ ...MISSING_WORD_ITEM, versionNumber: 2, totalVersions: 2 }));
      render('10');

      const textarea = query<HTMLTextAreaElement>(`textarea[placeholder="${MW_PLACEHOLDER}"]`);
      expect(textarea.value).toBe('The sky is ___ and grass is ___');

      expect(form().mwGaps().length).toBe(2);

      typeByPlaceholder('Opción 1', 'dark blue');
      submitForm();

      expect(updateItem).toHaveBeenCalledWith(10, {
        statement: 'Complete the sentence',
        type: 'MISSING_WORD',
        payload: {
          text: 'The sky is ___ and grass is ___',
          gaps: [{ options: ['dark blue', 'red'] }, { options: ['green', 'yellow'] }],
        },
        criterion: {
          gaps: [{ correct_index: 0 }, { correct_index: 0 }],
        },
      });
    });
  });
  describe('HU110 - categories of the question', () => {
    it('CA2 - a new question is created with the chosen categories', () => {
      const page = render();
      typeInto(query('generic-textarea textarea'), 'What is a signal?');
      typeByPlaceholder('Texto de la opción 1', 'A reactive value');
      typeByPlaceholder('Texto de la opción 2', 'A DOM event');
      page.selectedCategoryIds.set([7, 8]);

      submitForm();

      expect(createItem).toHaveBeenCalled();
      expect(sentRequest(createItem).categoryIds).toEqual([7, 8]);
      expect(reloadCategories).toHaveBeenCalledTimes(1);
    });

    it('CA1 - deleting a question reloads the category counts before returning to the bank', () => {
      render('7');
      clickButton('Dar de baja');
      clickButton('Dar de baja', query<HTMLElement>('[role="alertdialog"]'));

      expect(deleteItem).toHaveBeenCalledWith(7);
      expect(reloadCategories).toHaveBeenCalledTimes(1);
    });

    it('CA2 - a new question without categories does not send the field', () => {
      render();
      typeInto(query('generic-textarea textarea'), 'What is a signal?');
      typeByPlaceholder('Texto de la opción 1', 'A reactive value');
      typeByPlaceholder('Texto de la opción 2', 'A DOM event');

      submitForm();

      expect(sentRequest(createItem)).not.toHaveProperty('categoryIds');
    });

    it('CA2 / Escenario 1 - saving only the categories keeps the version and creates none', () => {
      getItem.mockReturnValue(of({ ...EXISTING_ITEM, categories: [] }));
      const page = render('7');
      expect(page.hasUnsavedChanges()).toBe(false);

      page.selectedCategoryIds.set([7, 8]);
      expect(page.hasUnsavedChanges()).toBe(true);
      submitForm();

      expect(assign).toHaveBeenCalledWith(7, [7, 8]);
      expect(updateItem).not.toHaveBeenCalled();
      expect(toastSuccess).toHaveBeenCalledWith(
        expect.stringContaining('La pregunta sigue en la versión 1'),
      );
      expect(page.hasUnsavedChanges()).toBe(false);
    });

    it('keeps a category choice changed while the previous one was being saved', () => {
      getItem.mockReturnValue(of({ ...EXISTING_ITEM, categories: [] }));
      const pending = new Subject<ItemCategory[]>();
      assign.mockReturnValue(pending);
      const page = render('7');

      page.selectedCategoryIds.set([7]);
      submitForm();
      page.selectedCategoryIds.set([8]);
      pending.next([CATEGORIES[0]]);

      expect(page.selectedCategoryIds()).toEqual([8]);
      expect(page.categoriesChanged()).toBe(true);
      expect(page.hasUnsavedChanges()).toBe(true);
    });

    it('a recalculating edit with new categories saves them only after the confirmation (HU51)', () => {
      previewImpact.mockReturnValue(of(RECALCULATION));
      updateItem.mockReturnValue(of({ ...EXISTING_ITEM, versionNumber: 2, totalVersions: 2 }));
      const page = render('7');

      typeInto(query('generic-textarea textarea'), 'What does HTTPS stand for?');
      page.selectedCategoryIds.set([7]);
      submitForm();

      expect(updateItem).not.toHaveBeenCalled();
      expect(assign).not.toHaveBeenCalled();
      page.confirmRecalculation();
      expect(sentRequest(updateItem)).toMatchObject({ recalculationConfirmed: true });
      expect(assign).toHaveBeenCalledWith(7, [7]);
    });

    it('says the version was saved when only its categories fail', () => {
      updateItem.mockReturnValue(of({ ...EXISTING_ITEM, versionNumber: 2, totalVersions: 2 }));
      assign.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      const page = render('7');

      typeInto(query('generic-textarea textarea'), 'What does HTTPS stand for?');
      page.selectedCategoryIds.set([7]);
      submitForm();

      expect(updateItem).toHaveBeenCalled();
      expect(page.generalError()).toContain('Pregunta guardada como v2');
      expect(page.generalError()).toContain('las categorías no se guardaron');
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('CA2 - opening a question shows the categories it already has', () => {
      getItem.mockReturnValue(
        of({ ...EXISTING_ITEM, categories: [{ id: 8, name: CATEGORIES[1].name }] }),
      );
      const page = render('7');

      expect(page.selectedCategoryIds()).toEqual([8]);
      expect(page.categoriesChanged()).toBe(false);
    });

    it('CA2 - editing the content and the categories creates the version and then saves them', () => {
      updateItem.mockReturnValue(of({ ...EXISTING_ITEM, versionNumber: 2, totalVersions: 2 }));
      const page = render('7');

      typeInto(query('generic-textarea textarea'), 'What does HTTPS stand for?');
      page.selectedCategoryIds.set([7]);
      submitForm();

      expect(updateItem).toHaveBeenCalledTimes(1);
      expect(sentRequest(updateItem)).not.toHaveProperty('categoryIds');
      expect(assign).toHaveBeenCalledWith(7, [7]);
      expect(toastSuccess).toHaveBeenCalledWith('Pregunta guardada como v2');
    });
  });
});
