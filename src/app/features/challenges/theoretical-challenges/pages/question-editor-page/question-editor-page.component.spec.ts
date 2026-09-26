import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';

import { TheoryItem, TheoryItemRequest } from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';

import { QuestionEditorPageComponent } from './question-editor-page.component';

describe('QuestionEditorPageComponent', () => {
  const getItem = vi.fn();
  const createItem = vi.fn();
  const updateItem = vi.fn();
  const deleteItem = vi.fn();
  const serviceStub = { getItem, createItem, updateItem, deleteItem };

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

  /** Builds a backend 400 whose message follows the `field: i18n.key` convention. */
  const badRequest = (message: string): HttpErrorResponse =>
    new HttpErrorResponse({ status: 400, error: { status: 400, message } });

  const render = (itemId?: string): QuestionEditorPageComponent => {
    fixture = TestBed.createComponent(QuestionEditorPageComponent);
    if (itemId) {
      fixture.componentRef.setInput('itemId', itemId);
    }
    fixture.detectChanges();
    return fixture.componentInstance;
  };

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

  const sentRequest = (spy: typeof createItem): TheoryItemRequest => {
    const lastCall = spy.mock.calls.at(-1);
    return lastCall?.at(-1) as TheoryItemRequest;
  };

  beforeEach(() => {
    getItem.mockReset().mockReturnValue(of(EXISTING_ITEM));
    createItem.mockReset().mockReturnValue(of({ ...EXISTING_ITEM, itemId: 99 }));
    updateItem.mockReset();
    deleteItem.mockReset().mockReturnValue(of(undefined));

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: TheoryBankService, useValue: serviceStub }],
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
        itemType: 'MULTIPLE_CHOICE',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['Python', 'Go', 'Kotlin'] },
        criterion: { correctIndex: 2 },
      });
    });

    it('keeps the correct index inside the options when the last option is removed', () => {
      const page = render();
      clickButton('+ Agregar Opción');
      clickButton('Marcar correcta', query('.options-list .option-row:nth-child(3)'));
      expect(page.mcCorrectIndex()).toBe(2);

      clickButton('✕', query('.options-list .option-row:nth-child(3)'));

      expect(page.mcOptions().length).toBe(2);
      expect(page.mcCorrectIndex()).toBe(1);
    });

    it('creates a true/false question with the chosen answer as its key', () => {
      render();
      typeInto(query('generic-textarea textarea'), 'TCP is connection-oriented');
      chooseType('TRUE_FALSE');
      clickButton('Falso', query('.tf-selector-group'));

      submitForm();

      expect(sentRequest(createItem)).toEqual({
        statement: 'TCP is connection-oriented',
        itemType: 'TRUE_FALSE',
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
        itemType: 'MATCHING',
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
      const page = render();
      chooseType('MATCHING');
      typeByPlaceholder('Concepto 1', 'HTTP');
      typeByPlaceholder('Definición 1', '80');
      selectValue(query<HTMLSelectElement>('select.pair-select'), '80');

      typeByPlaceholder('Concepto 1', 'HTTPS');

      expect(page.matchingPairs()).toEqual([{ left: 'HTTPS', right: '80' }]);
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
        itemType: 'ORDERING',
        type: 'ORDERING',
        payload: { items: order },
        criterion: { order },
      });
    });

    it('reorders the ordering list with the move up and move down buttons', () => {
      const page = render();
      chooseType('ORDERING');
      clickButton('+ Agregar Elemento');
      typeByPlaceholder('Elemento en la posición 1', 'A');
      typeByPlaceholder('Elemento en la posición 2', 'B');
      typeByPlaceholder('Elemento en la posición 3', 'C');

      const upButtons = (): HTMLButtonElement[] =>
        Array.from(host().querySelectorAll<HTMLButtonElement>('button[title="Subir posición"]'));
      const downButtons = (): HTMLButtonElement[] =>
        Array.from(host().querySelectorAll<HTMLButtonElement>('button[title="Bajar posición"]'));

      expect(upButtons()[0].disabled).toBe(true);
      expect(downButtons()[2].disabled).toBe(true);

      upButtons()[2].click();
      fixture.detectChanges();
      expect(page.orderingItems()).toEqual(['A', 'C', 'B']);

      downButtons()[0].click();
      fixture.detectChanges();
      expect(page.orderingItems()).toEqual(['C', 'A', 'B']);
    });

    it('goes to the new question once it is created', () => {
      render();
      typeInto(query('generic-textarea textarea'), 'Any statement');

      submitForm();

      expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/questions', 99, 'edit']);
    });
  });

  describe('editing creates a new version (CA2)', () => {
    it('loads the question into the editor and locks its type', () => {
      const page = render('7');

      expect(getItem).toHaveBeenCalledWith(7);
      expect(page.statement()).toBe('What does HTTP stand for?');
      expect(page.mcOptions()).toEqual(['HyperText Transfer Protocol', 'High Transfer Protocol']);
      expect(query<HTMLSelectElement>('generic-select select').disabled).toBe(true);
      expect(pageText()).toContain('Versión activa: v1');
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
        itemType: 'MULTIPLE_CHOICE',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['HyperText Transfer Protocol', 'High Transfer Protocol'] },
        criterion: { correctIndex: 0 },
      });
      expect(createItem).not.toHaveBeenCalled();
      expect(pageText()).toContain('Versión activa: v2');
      expect(pageText()).toContain('Total histórico: 2 versiones');
      expect(pageText()).toContain('Nueva versión creada: v2');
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
      const page = render('7');

      expect(page.orderingItems()).toEqual(['A', 'B', 'C']);
    });

    it('shows the backend message when the question cannot be loaded', () => {
      getItem.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 404,
              error: { status: 404, message: 'Item not found with id: 7' },
            }),
        ),
      );
      render('7');

      expect(query('generic-callout').textContent).toContain('Item not found with id: 7');
    });
  });

  describe('backend errors next to the failing field (CA4, CA5)', () => {
    it('shows a blank statement error under the statement with its i18n text', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('statement: Statement must not be blank')),
      );
      const page = render();

      submitForm();

      const statementError = query('generic-textarea .error');
      expect(statementError.textContent?.trim()).toBe('El enunciado no puede estar vacío');
      expect(query('generic-textarea textarea').getAttribute('aria-invalid')).toBe('true');
      expect(page.isSaving()).toBe(false);
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('shows each field error of a multi-field 400 next to its own field', () => {
      createItem.mockReturnValue(
        throwError(() =>
          badRequest(
            'statement: Statement must not be blank; ' +
              'payload.options: item.payload.multipleChoice.optionsMinSize',
          ),
        ),
      );
      render();

      submitForm();

      expect(query('generic-textarea .error').textContent?.trim()).toBe(
        'El enunciado no puede estar vacío',
      );
      expect(query('.field-error-banner').textContent?.trim()).toBe(
        'Debe ingresar al menos 2 opciones',
      );
    });

    it('shows an unpaired left element error in the pairs section and stays on the page', () => {
      createItem.mockReturnValue(
        throwError(() =>
          badRequest('criterion.pairs: item.criterion.matching.unpairedLeftElement'),
        ),
      );
      render();
      chooseType('MATCHING');
      typeByPlaceholder('Concepto 1', 'HTTP');
      typeByPlaceholder('Concepto 2', 'SSH');
      typeByPlaceholder('Definición 1', '80');

      submitForm();

      const pairsSection = query('.pairs-definition-section');
      expect(query('.field-error-banner', pairsSection).textContent?.trim()).toBe(
        'Todos los elementos izquierdos deben estar emparejados',
      );
      expect(navigateSpy).not.toHaveBeenCalled();
      expect(pageText()).not.toContain('Pregunta creada exitosamente');
    });

    it('shows a repeated left element error in the left column', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload.left: item.payload.matching.duplicateLeftElements')),
      );
      render();
      chooseType('MATCHING');

      submitForm();

      const [leftColumn, rightColumn] = Array.from(host().querySelectorAll('.matching-col'));
      expect(query('.field-error-banner', leftColumn).textContent?.trim()).toBe(
        'Existen elementos duplicados en la columna izquierda',
      );
      expect(rightColumn.querySelector('.field-error-banner')).toBeNull();
    });

    it('shows a repeated right element error in the right column', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload.right: item.payload.matching.duplicateRightElements')),
      );
      render();
      chooseType('MATCHING');

      submitForm();

      const [leftColumn, rightColumn] = Array.from(host().querySelectorAll('.matching-col'));
      expect(query('.field-error-banner', rightColumn).textContent?.trim()).toBe(
        'Existen elementos duplicados en la columna derecha',
      );
      expect(leftColumn.querySelector('.field-error-banner')).toBeNull();
    });

    it('shows a non-text matching element error in the matching section', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload: item.payload.matching.elementsMustBeText')),
      );
      render();
      chooseType('MATCHING');

      submitForm();

      expect(query('.field-error-banner').textContent?.trim()).toBe(
        'Todos los elementos deben ser texto',
      );
    });

    it('shows a true/false payload error in the true/false section', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload: item.payload.trueFalse.mustBeObject')),
      );
      render();
      chooseType('TRUE_FALSE');

      submitForm();

      expect(query('.field-error-banner').textContent?.trim()).toBe(
        'La configuración de verdadero o falso no es válida',
      );
    });

    it('shows an ordering error above the ordering list', () => {
      createItem.mockReturnValue(
        throwError(() => badRequest('payload.items: item.payload.ordering.itemsMinSize')),
      );
      render();
      chooseType('ORDERING');

      submitForm();

      expect(query('.field-error-banner').textContent?.trim()).toBe(
        'Debe ingresar al menos 2 elementos para ordenar',
      );
    });

    it('shows a 400 of an edit next to the field as well', () => {
      updateItem.mockReturnValue(
        throwError(() =>
          badRequest(
            'criterion.correctIndex: item.criterion.multipleChoice.correctIndexOutOfRange',
          ),
        ),
      );
      render('7');

      submitForm();

      expect(query('.field-error-banner').textContent?.trim()).toBe(
        'La opción correcta seleccionada no es válida',
      );
      expect(pageText()).toContain('Versión activa: v1');
    });

    it('clears the previous errors when saving again', () => {
      createItem.mockReturnValueOnce(
        throwError(() => badRequest('statement: Statement must not be blank')),
      );
      render();
      submitForm();
      expect(host().querySelector('generic-textarea .error')).not.toBeNull();

      typeInto(query('generic-textarea textarea'), 'Now it has a statement');
      submitForm();

      expect(host().querySelector('generic-textarea .error')).toBeNull();
    });

    it('shows an error without a field as a general message', () => {
      createItem.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: 'Internal failure' })),
      );
      render();

      submitForm();

      expect(query('generic-callout').textContent).toContain('Internal failure');
    });
  });

  describe('logical deletion (CA3)', () => {
    const dialog = (): HTMLElement | null => host().querySelector('[role="dialog"]');
    const openDialog = (): HTMLElement => query<HTMLElement>('[role="dialog"]');

    it('does not offer deletion for a question that is still being created', () => {
      render();

      expect(buttonsWithText('Dar de baja')).toHaveLength(0);
    });

    it('offers deletion when editing an existing question', () => {
      render('7');

      expect(buttonsWithText('Dar de baja')).toHaveLength(1);
    });

    it('asks for confirmation before deleting', () => {
      render('7');

      clickButton('Dar de baja');

      expect(dialog()).not.toBeNull();
      expect(dialog()?.textContent).toContain('Confirmar Baja de Pregunta');
      expect(dialog()?.textContent).toContain('What does HTTP stand for?');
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

      clickButton('Confirmar Baja', openDialog());

      expect(deleteItem).toHaveBeenCalledWith(7);
      expect(dialog()).toBeNull();
      expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/bank']);
    });

    it('stays on the page and shows the error when the deletion fails', () => {
      deleteItem.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 403, error: 'Forbidden' })),
      );
      render('7');
      clickButton('Dar de baja');

      clickButton('Confirmar Baja', openDialog());

      expect(dialog()).toBeNull();
      expect(navigateSpy).not.toHaveBeenCalled();
      expect(query('generic-callout').textContent).toContain('Forbidden');
    });

    it('does not let the modal be closed while the deletion is in progress', () => {
      const page = render('7');
      page.openDeleteModal();
      page.isDeleting.set(true);

      page.closeDeleteModal();

      expect(page.isDeleteModalOpen()).toBe(true);
    });
  });

  describe('multiple choice with option weights (HU70 #3472)', () => {
    it('creates a multiple-choice question with weighted options summing to 100%', () => {
      const page = render();
      typeInto(query('generic-textarea textarea'), 'Select JVM languages');
      page.toggleCustomWeights(true);
      fixture.detectChanges();

      typeByPlaceholder('Texto de la opción 1', 'Kotlin');
      typeByPlaceholder('Texto de la opción 2', 'Java');
      clickButton('+ Agregar Opción');
      typeByPlaceholder('Texto de la opción 3', 'Python');

      page.updateMcWeight(0, 50);
      page.updateMcWeight(1, 50);
      page.updateMcWeight(2, 0);
      fixture.detectChanges();

      expect(page.mcPositiveWeightsSum()).toBe(100);
      expect(page.mcWeightsValid()).toBe(true);

      submitForm();

      expect(createItem).toHaveBeenCalledTimes(1);
      expect(sentRequest(createItem)).toEqual({
        statement: 'Select JVM languages',
        itemType: 'MULTIPLE_CHOICE',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['Kotlin', 'Java', 'Python'], multipleAnswers: true },
        criterion: { correctIndex: 0, weights: [50, 50, 0] },
      });
    });

    it('toggles multiple correct options with automatic equal weights and multipleAnswers: true (HU70 #3473)', () => {
      const page = render();
      typeInto(query('generic-textarea textarea'), 'Which are frontend frameworks?');
      page.toggleMultipleAnswers(true);
      fixture.detectChanges();

      typeByPlaceholder('Texto de la opción 1', 'Angular');
      typeByPlaceholder('Texto de la opción 2', 'React');
      clickButton('+ Agregar Opción');
      typeByPlaceholder('Texto de la opción 3', 'Spring Boot');

      // Click "Marcar correcta" on option 2 (React) as well
      page.toggleMcCorrectOption(1);
      fixture.detectChanges();

      expect(page.mcMultipleAnswers()).toBe(true);
      expect(page.mcWeights()).toEqual([50, 50, 0]);
      expect(page.mcPositiveWeightsSum()).toBe(100);

      submitForm();

      expect(createItem).toHaveBeenCalledTimes(1);
      expect(sentRequest(createItem)).toEqual({
        statement: 'Which are frontend frameworks?',
        itemType: 'MULTIPLE_CHOICE',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['Angular', 'React', 'Spring Boot'], multipleAnswers: true },
        criterion: { correctIndex: 0, weights: [50, 50, 0] },
      });
    });

    it('allows negative penalty weights as long as positive weights sum to 100%', () => {
      const page = render();
      typeInto(query('generic-textarea textarea'), 'Question with penalties');
      page.toggleCustomWeights(true);
      fixture.detectChanges();

      page.updateMcWeight(0, 100);
      page.updateMcWeight(1, -25);
      fixture.detectChanges();

      expect(page.mcPositiveWeightsSum()).toBe(100);
      expect(page.mcWeightsValid()).toBe(true);

      submitForm();

      expect(createItem).toHaveBeenCalledTimes(1);
      expect(sentRequest(createItem).criterion).toEqual({ correctIndex: 0, weights: [100, -25] });
    });

    it('blocks submission and shows an error when positive weights do not sum to 100%', () => {
      const page = render();
      typeInto(query('generic-textarea textarea'), 'Invalid weights');
      page.toggleCustomWeights(true);
      fixture.detectChanges();

      page.updateMcWeight(0, 40);
      page.updateMcWeight(1, 30);
      fixture.detectChanges();

      expect(page.mcPositiveWeightsSum()).toBe(70);
      expect(page.mcWeightsValid()).toBe(false);

      submitForm();

      expect(createItem).not.toHaveBeenCalled();
      expect(page.generalError()).toContain(
        'Los pesos positivos deben sumar exactamente 100 % (suma actual: 70 %)',
      );
    });

    it('blocks submission when an option weight is out of range (-100 to 100)', () => {
      const page = render();
      typeInto(query('generic-textarea textarea'), 'Out of range weight');
      page.toggleCustomWeights(true);
      fixture.detectChanges();

      page.updateMcWeight(0, 150);
      page.updateMcWeight(1, 0);
      fixture.detectChanges();

      expect(page.mcHasInvalidWeightRange()).toBe(true);
      expect(page.mcWeightsValid()).toBe(false);

      submitForm();

      expect(createItem).not.toHaveBeenCalled();
      expect(page.generalError()).toContain('Cada peso de opción debe estar entre -100 y 100 %');
    });

    it('loads an existing question with criterion.weights and enables weights mode', () => {
      const WEIGHTED_ITEM: TheoryItem = {
        ...EXISTING_ITEM,
        criterion: { weights: [60, 40] },
      };
      getItem.mockReturnValue(of(WEIGHTED_ITEM));

      const page = render('7');

      expect(page.mcCustomWeights()).toBe(true);
      expect(page.mcWeights()).toEqual([60, 40]);
      expect(page.mcPositiveWeightsSum()).toBe(100);
      expect(page.mcWeightsValid()).toBe(true);
    });
  });
});
