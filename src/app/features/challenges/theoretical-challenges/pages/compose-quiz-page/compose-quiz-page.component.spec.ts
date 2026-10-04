import { HttpErrorResponse, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { HttpGenericService } from '../../../../../core/http';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import { BankPage, TheoryItem, TheoryItemSummary } from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { TheoryItemFormComponent } from '../../ui/theory-item-form/theory-item-form.component';
import { ComposeQuizPageComponent, SelectedQuestion } from './compose-quiz-page.component';

describe('ComposeQuizPageComponent', () => {
  const bankPage = (
    content: TheoryItemSummary[],
    page = 0,
    totalElements = content.length,
    totalPages = totalElements === 0 ? 0 : 1,
  ): BankPage<TheoryItemSummary> => ({ content, page, size: 10, totalElements, totalPages });

  const question = (
    itemVersionId: number,
    type: TheoryItemSummary['type'],
    statement: string,
  ): TheoryItemSummary => ({
    itemId: itemVersionId,
    itemVersionId,
    versionNumber: 1,
    statement,
    type,
    authorId: 'prof-1',
    totalVersions: 1,
    createdAt: '2026-09-26T12:00:00Z',
    usedInContents: 0,
  });

  const bankValue = signal<BankPage<TheoryItemSummary> | undefined>(undefined);
  const bankLoading = signal(false);
  const bankError = signal<Error | undefined>(undefined);
  const bankReload = vi.fn();

  const httpStub = {
    resource: vi.fn((_request: () => HttpResourceRequest) => ({
      value: bankValue,
      hasValue: (): boolean => bankValue() !== undefined,
      isLoading: bankLoading,
      error: bankError,
      reload: bankReload,
    })),
  };

  /** The bank request the page is currently asking for. */
  const bankRequest = (): HttpResourceRequest => {
    const requestFn = httpStub.resource.mock.calls[0]?.[0];
    if (!requestFn) {
      throw new Error('The page did not create the bank resource');
    }
    return requestFn();
  };

  /** Shortcut to the questions of the current bank page. */
  const bankItems = (): TheoryItemSummary[] => bankValue()?.content ?? [];

  const catalogCompose = vi.fn();
  const catalogReload = vi.fn();
  const catalogStub = {
    compose: catalogCompose,
    reload: catalogReload,
  };

  const createItem = vi.fn();
  const bankServiceStub = { createItem };

  const routerNavigate = vi.fn();
  const routerStub = { navigate: routerNavigate };

  const CHALLENGE = '8f14e45f-ceea-467a-9a36-dedd4b3b7e11';

  const render = (challengeId: string | null = CHALLENGE): ComposeQuizPageComponent => {
    const fixture = TestBed.createComponent(ComposeQuizPageComponent);
    fixture.componentRef.setInput('challengeId', challengeId ?? undefined);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  beforeEach(() => {
    bankValue.set(
      bankPage([
        question(10, 'MULTIPLE_CHOICE', 'Pregunta 1'),
        question(20, 'TRUE_FALSE', 'Pregunta 2'),
      ]),
    );
    bankLoading.set(false);
    bankError.set(undefined);

    httpStub.resource.mockClear();
    catalogCompose.mockClear();
    createItem.mockReset();
    bankReload.mockClear();
    catalogReload.mockClear();
    routerNavigate.mockClear();

    TestBed.configureTestingModule({
      providers: [
        { provide: HttpGenericService, useValue: httpStub },
        { provide: ContentCatalogService, useValue: catalogStub },
        { provide: TheoryBankService, useValue: bankServiceStub },
        { provide: Router, useValue: routerStub },
      ],
    });
  });

  describe('browsing the bank one page at a time (HU58)', () => {
    it('asks the backend for the first page of every type', () => {
      render();

      expect(bankRequest()).toEqual({
        url: '/theoretical-challenge/items',
        params: { page: 0, size: 10 },
      });
    });

    it('asks for another page and filters by type from the first page', () => {
      const page = render();

      page.goToBankPage(2);
      expect(bankRequest().params).toEqual({ page: 2, size: 10 });

      page.onTypeChange('ORDERING');
      expect(page.selectedTypeValue()).toBe('ORDERING');
      expect(bankRequest().params).toEqual({ page: 0, size: 10, type: 'ORDERING' });

      page.onTypeChange('ALL');
      expect(bankRequest().params).toEqual({ page: 0, size: 10 });
    });

    it('keeps the chosen questions when another page arrives', () => {
      const page = render();
      page.addItem(bankItems()[0]);

      page.goToBankPage(1);
      bankValue.set(bankPage([question(30, 'NUMERIC', 'Pregunta 3')], 1, 11, 2));
      page.addItem(bankItems()[0]);

      expect(page.selected().map(selection => selection.key)).toEqual(['bank-10', 'bank-30']);
    });

    it('does not offer again a question already chosen on this page', () => {
      const page = render();

      page.addItem(bankItems()[1]);

      expect(page.availableItems().map(item => item.itemVersionId)).toEqual([10]);
    });

    it('shows the pager only when the bank has more than one page', () => {
      const fixture = TestBed.createComponent(ComposeQuizPageComponent);
      fixture.componentRef.setInput('challengeId', CHALLENGE);
      bankValue.set(bankPage([question(10, 'MULTIPLE_CHOICE', 'Pregunta 1')], 0, 15, 2));
      fixture.componentInstance.showBank();
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ');
      expect(text).toContain('Página 1 de 2');
    });

    it('tells an empty filter apart from an empty bank', () => {
      const page = render();

      page.onTypeChange('NUMERIC');
      bankValue.set(bankPage([]));

      expect(page.bankIsEmpty()).toBe(false);
      expect(page.pageItems()).toEqual([]);
    });

    it('treats the bank as empty only without a filter and without chosen questions', () => {
      bankValue.set(bankPage([]));
      const page = TestBed.createComponent(ComposeQuizPageComponent).componentInstance;

      expect(page.bankIsEmpty()).toBe(true);
    });
  });

  it('updates total cents and enables save button when sum is exactly 100', () => {
    const page = render();

    // Agregamos dos preguntas al contenido
    page.addItem(bankItems()[0]);
    page.addItem(bankItems()[1]);

    expect(page.totalCents()).toBe(0);
    expect(page.canSave()).toBe(false);

    // Seteamos los puntos parciales
    page.setPoints(0, '60');
    expect(page.totalCents()).toBe(6000);
    expect(page.canSave()).toBe(false);

    // Sumamos exactamente 100 (HU60 CA2)
    page.setPoints(1, '40.00');
    expect(page.totalCents()).toBe(10000); // 100 * 100
    expect(page.canSave()).toBe(true);

    expect(page.sumLabel()).toBe('100,00');
    expect(page.sumTone()).toBe('green');
  });

  it('saves the composed quiz and navigates away on success', () => {
    const page = render();
    catalogCompose.mockReturnValue(of({})); // Simulamos exito

    page.addItem(bankItems()[0]);
    page.setPoints(0, '100');

    page.save();

    expect(catalogCompose).toHaveBeenCalledWith(
      CHALLENGE,
      [{ itemVersionId: 10, orden: 1, puntaje: 100 }],
      100,
    );
    expect(catalogReload).toHaveBeenCalled();
    expect(routerNavigate).toHaveBeenCalledWith(['/challenges/theoretical/quizzes']);
  });

  it('requires a valid challengeId from the route and explains why saving is disabled (HU69, HU70)', () => {
    // 1. Without challengeId from route
    const pageWithoutId = render(null);
    expect(pageWithoutId.canSave()).toBe(false);
    expect(pageWithoutId.disabledReason()).toContain('Falta el identificador del desafío (UUID)');

    // 2. With challengeId but no questions selected
    const page = render(CHALLENGE);
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe(
      'Agregá al menos una pregunta para componer el cuestionario.',
    );

    // 3. Question added without points
    page.addItem(bankItems()[0]);
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe('Falta el puntaje de la pregunta 1.');

    // 4. Points sum < 100
    page.setPoints(0, '70');
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe('Faltan 30,00 puntos para llegar a 100,00.');

    // 5. Points sum > 100
    page.setPoints(0, '120');
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe(
      'El puntaje supera el total por 20,00 puntos (debe ser exactamente 100,00).',
    );

    // 6. Exactly 100
    page.setPoints(0, '100');
    expect(page.canSave()).toBe(true);
    expect(page.disabledReason()).toBeNull();
  });

  it('shows an error if saving fails', () => {
    const page = render();
    catalogCompose.mockReturnValue(
      throwError(() => new HttpErrorResponse({ error: { message: 'Fallo al componer' } })),
    );

    page.addItem(bankItems()[0]);
    page.setPoints(0, '100');

    page.save();

    expect(page.submitting()).toBe(false);
    expect(page.submitError()).toBe('Fallo al componer');
    expect(routerNavigate).not.toHaveBeenCalled();
  });

  describe('points that do not add up to 100,00 on the service (HU49)', () => {
    const rejectWithSum = (sum: string): void => {
      catalogCompose.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: {
                status: 422,
                message: `puntaje: content.points.total-mismatch; suma: ${sum}`,
              },
            }),
        ),
      );
    };

    it('says how much the points add up to and how much is missing', () => {
      rejectWithSum('90.00');
      const page = render();
      page.addItem(bankItems()[0]);
      page.setPoints(0, '100');

      page.save();

      expect(page.submitting()).toBe(false);
      expect(page.submitError()).toBe(
        'Los puntajes suman 90,00 y tienen que sumar exactamente 100,00: faltan 10,00.',
      );
      expect(routerNavigate).not.toHaveBeenCalled();
    });

    it('says how much is left over when the points add up to more', () => {
      rejectWithSum('100.01');
      const page = render();
      page.addItem(bankItems()[0]);
      page.setPoints(0, '100');

      page.save();

      expect(page.submitError()).toBe(
        'Los puntajes suman 100,01 y tienen que sumar exactamente 100,00: sobran 0,01.',
      );
    });

    it('shows the message in the footer, next to the live sum', () => {
      rejectWithSum('99.99');
      const fixture = TestBed.createComponent(ComposeQuizPageComponent);
      fixture.componentRef.setInput('challengeId', CHALLENGE);
      fixture.detectChanges();
      const page = fixture.componentInstance;
      page.addItem(bankItems()[0]);
      page.setPoints(0, '100');

      page.save();
      fixture.detectChanges();

      const footer = (fixture.nativeElement as HTMLElement).querySelector('.compose-footer');
      const footerText = footer?.textContent?.replace(/\s+/g, ' ') ?? '';
      expect(footerText).toContain('Suma: 100,00 / 100,00');
      expect(footerText).toContain(
        'Los puntajes suman 99,99 y tienen que sumar exactamente 100,00: faltan 0,01.',
      );
    });
  });

  describe('adding custom questions', () => {
    let fixture: ComponentFixture<ComposeQuizPageComponent>;

    const renderFixture = (): ComposeQuizPageComponent => {
      fixture = TestBed.createComponent(ComposeQuizPageComponent);
      fixture.componentRef.setInput('challengeId', CHALLENGE);
      fixture.detectChanges();
      return fixture.componentInstance;
    };

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

    const text = (): string => host().textContent?.replace(/\s+/g, ' ') ?? '';

    const button = (label: string): HTMLButtonElement => {
      const found = Array.from(host().querySelectorAll<HTMLButtonElement>('button')).find(
        candidate => candidate.textContent?.trim() === label,
      );
      if (!found) {
        throw new Error(`Button not found: ${label}`);
      }
      return found;
    };

    const click = (label: string): void => {
      button(label).click();
      fixture.detectChanges();
    };

    const draftTypeSelect = (): HTMLSelectElement => {
      const select = host().querySelector<HTMLSelectElement>('.custom-question select');
      if (!select) {
        throw new Error('The new question menu is not open');
      }
      return select;
    };

    const pickDraftType = (type: string): void => {
      const select = draftTypeSelect();
      select.value = type;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };

    const typeQuantity = (value: string): void => {
      const quantity = host().querySelector<HTMLInputElement>('.quantity-input input');
      if (!quantity) {
        throw new Error('The quantity input is missing');
      }
      quantity.value = value;
      quantity.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    /** The editors of the new questions, in the order of the content. */
    const draftForms = (): TheoryItemFormComponent[] =>
      fixture.debugElement
        .queryAll(By.directive(TheoryItemFormComponent))
        .map(element => element.componentInstance as TheoryItemFormComponent);

    const created = (itemVersionId: number, statement: string): TheoryItem => ({
      ...question(itemVersionId, 'TRUE_FALSE', statement),
      payload: {},
      criterion: { correctValue: true },
    });

    it('shows only the two ways to add questions until the custom one is opened', () => {
      renderFixture();

      expect(button('Agregar pregunta personalizada')).toBeTruthy();
      expect(button('Agregar pregunta del banco')).toBeTruthy();
      expect(host().querySelector('.custom-question')).toBeNull();

      click('Agregar pregunta personalizada');

      expect(text()).toContain('Ítems disponibles');
      expect(draftTypeSelect().options[0]?.textContent?.trim()).toBe('Seleccione el ítem teórico');
      const disabled = Array.from(draftTypeSelect().options).filter(option => option.disabled);
      expect(disabled.map(option => option.value)).toEqual([
        'SHORT_ANSWER',
        'NUMERIC',
        'MISSING_WORD',
        'RANDOM_MATCHING',
      ]);
    });

    it('opens the bank from its own button', () => {
      renderFixture();

      click('Agregar pregunta del banco');

      expect(text()).toContain('Banco de preguntas');
      expect(text()).toContain('Pregunta 1');
    });

    it('adds one empty question as soon as its type is picked with a quantity of 1', () => {
      const page = renderFixture();
      click('Agregar pregunta personalizada');

      expect(host().textContent).not.toContain('Confirmar');
      pickDraftType('TRUE_FALSE');

      expect(page.selected()).toEqual([
        { kind: 'draft', key: 'draft-1', type: 'TRUE_FALSE', pointsInput: '' },
      ]);
      expect(page.isExpanded('draft-1')).toBe(true);
      expect(text()).toContain('Sin completar');
      expect(draftTypeSelect().value).toBe('');
    });

    it('waits for "Confirmar" to add several questions of the picked type', () => {
      const page = renderFixture();
      click('Agregar pregunta personalizada');
      typeQuantity('3');

      pickDraftType('ORDERING');
      expect(page.selected()).toEqual([]);

      click('Confirmar');

      expect(page.selected().map(selection => selection.kind)).toEqual(['draft', 'draft', 'draft']);
      expect(page.expandedDrafts().size).toBe(0);
      expect(page.quantityInput()).toBe('1');
    });

    it('does not let an invalid quantity be confirmed', () => {
      const page = renderFixture();
      click('Agregar pregunta personalizada');
      typeQuantity('0');
      pickDraftType('ORDERING');

      expect(page.quantityError()).toBe('Ingresá un número entero entre 1 y 20.');
      expect(button('Confirmar').disabled).toBe(true);

      typeQuantity('21');
      expect(page.canConfirmDrafts()).toBe(false);
    });

    it('keeps "Guardar" disabled while a new question is not filled in', () => {
      const page = renderFixture();
      page.addItem(bankItems()[0]);
      page.addDrafts('TRUE_FALSE', 2);
      page.setPoints(0, '50');
      page.setPoints(1, '25');
      page.setPoints(2, '25');
      fixture.detectChanges();

      expect(page.disabledReason()).toBe(
        'Completá las preguntas 2 y 3; debajo de cada una dice qué le falta.',
      );

      draftForms()[0]?.statement.set('TCP es orientado a conexión');
      fixture.detectChanges();
      expect(page.disabledReason()).toBe('Completá la pregunta 3: Falta el enunciado.');

      draftForms()[1]?.statement.set('UDP garantiza el orden');
      fixture.detectChanges();
      expect(page.canSave()).toBe(true);
      expect(text()).toContain('UDP garantiza el orden');
    });

    it('saves the new questions in the bank first and composes with their versions', () => {
      createItem
        .mockReturnValueOnce(of(created(101, 'TCP es orientado a conexión')))
        .mockReturnValueOnce(of(created(102, 'UDP garantiza el orden')));
      catalogCompose.mockReturnValue(of({}));
      const page = renderFixture();
      page.addDrafts('TRUE_FALSE', 1);
      page.addItem(bankItems()[0]);
      page.addDrafts('TRUE_FALSE', 1);
      fixture.detectChanges();
      draftForms()[0]?.statement.set('TCP es orientado a conexión');
      draftForms()[1]?.statement.set('UDP garantiza el orden');
      draftForms()[1]?.tfCorrectValue.set(false);
      page.setPoints(0, '30');
      page.setPoints(1, '30');
      page.setPoints(2, '40');
      fixture.detectChanges();

      page.save();

      expect(createItem).toHaveBeenCalledTimes(2);
      expect(createItem.mock.calls[1]?.[0]).toEqual({
        statement: 'UDP garantiza el orden',
        itemType: 'TRUE_FALSE',
        type: 'TRUE_FALSE',
        payload: {},
        criterion: { correctValue: false },
      });
      expect(catalogCompose).toHaveBeenCalledWith(
        CHALLENGE,
        [
          { itemVersionId: 101, orden: 1, puntaje: 30 },
          { itemVersionId: 10, orden: 2, puntaje: 30 },
          { itemVersionId: 102, orden: 3, puntaje: 40 },
        ],
        100,
      );
      expect(routerNavigate).toHaveBeenCalledWith(['/challenges/theoretical/quizzes']);
    });

    it('stops at the question the bank rejects and keeps the ones already saved', () => {
      createItem
        .mockReturnValueOnce(of(created(101, 'TCP es orientado a conexión')))
        .mockReturnValueOnce(
          throwError(
            () =>
              new HttpErrorResponse({
                status: 400,
                error: { message: 'statement: Statement must not be blank' },
              }),
          ),
        );
      const page = renderFixture();
      page.addDrafts('TRUE_FALSE', 2);
      fixture.detectChanges();
      draftForms()[0]?.statement.set('TCP es orientado a conexión');
      draftForms()[1]?.statement.set('UDP garantiza el orden');
      page.setPoints(0, '50');
      page.setPoints(1, '50');
      fixture.detectChanges();

      page.save();
      fixture.detectChanges();

      expect(catalogCompose).not.toHaveBeenCalled();
      expect(page.selected().map(selection => selection.kind)).toEqual(['bank', 'draft']);
      expect(page.submitError()).toBe(
        'No se pudo guardar la pregunta 2 en tu banco: revisá los campos marcados.',
      );
      expect(page.isExpanded('draft-2')).toBe(true);
      expect(text()).toContain('El enunciado no puede estar vacío');
    });

    it('says a deferred type is the problem, since the inline form has no type field (HU13)', () => {
      createItem.mockReturnValueOnce(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { status: 422, message: 'type: item.type.deferred' },
            }),
        ),
      );
      const page = renderFixture();
      page.addDrafts('TRUE_FALSE', 1);
      fixture.detectChanges();
      draftForms()[0]?.statement.set('TCP es orientado a conexión');
      page.setPoints(0, '100');
      fixture.detectChanges();

      page.save();
      fixture.detectChanges();

      expect(catalogCompose).not.toHaveBeenCalled();
      expect(page.submitError()).toBe(
        'No se pudo guardar la pregunta 1 en tu banco: ' +
          'Este tipo de pregunta está diferido y todavía no se puede usar',
      );
    });
  });

  describe('points of each question (CI-69)', () => {
    it('rejects a negative value and points to the penalty inside the question', () => {
      const page = render();
      page.addItem(bankItems()[0]);
      page.addItem(bankItems()[1]);
      page.setPoints(0, '120');
      page.setPoints(1, '-20');

      expect(page.canSave()).toBe(false);
      expect(page.disabledReason()).toBe(
        'El puntaje de la pregunta 2 tiene que ser mayor a 0. Para que una pregunta reste al ' +
          'errarla, activá su penalización.',
      );
      expect(page.pointsFieldError('-20')).toBe('Mayor a 0');
    });

    it('rejects a question worth 0 the same way', () => {
      const page = render();
      page.addItem(bankItems()[0]);
      page.addItem(bankItems()[1]);
      page.setPoints(0, '100');
      page.setPoints(1, '0');

      expect(page.disabledReason()).toContain(
        'El puntaje de la pregunta 2 tiene que ser mayor a 0.',
      );
      expect(page.pointsFieldError('0')).toBe('Mayor a 0');
    });

    it('rejects points the service cannot store and says how to write them', () => {
      const page = render();
      page.addItem(bankItems()[0]);
      page.setPoints(0, '99,999');

      expect(page.disabledReason()).toBe(
        'El puntaje de la pregunta 1 no es válido: usá hasta 3 enteros y 2 decimales, por ejemplo 33,33.',
      );
      expect(page.pointsFieldError('abc')).toBe('No válido');
      expect(page.pointsFieldError('33.33')).toBe('');
    });

    it('splits the 100,00 evenly among every question, the first ones taking the leftover cents', () => {
      const page = render();
      page.addItem(bankItems()[0]);
      page.addItem(bankItems()[1]);
      page.addDrafts('TRUE_FALSE', 1);
      page.setPoints(0, '-20');

      page.splitPointsEvenly();

      expect(page.selected().map(selection => selection.pointsInput)).toEqual([
        '33,34',
        '33,33',
        '33,33',
      ]);
      expect(page.totalCents()).toBe(10000);
    });
  });

  describe('grade scale (HU71)', () => {
    /** The page with the two bank questions chosen, on a scale of 10. */
    const onScaleOfTen = (): ComposeQuizPageComponent => {
      const page = render();
      page.onGradeScaleChange('10');
      page.addItem(bankItems()[0]);
      page.addItem(bankItems()[1]);
      return page;
    };

    const pointsTyped = (page: ComposeQuizPageComponent): string[] =>
      page.selected().map(selection => selection.pointsInput);

    it('starts on 100 and offers both scales', () => {
      const page = render();

      expect(page.gradeScale()).toBe(100);
      expect(page.gradeScaleOptions).toEqual([
        { value: '100', label: '0 a 100' },
        { value: '10', label: '0 a 10' },
      ]);
    });

    it('asks for 10,00 on a scale of 10 and explains what is missing or left over', () => {
      const page = onScaleOfTen();

      page.setPoints(0, '4');
      page.setPoints(1, '3');
      expect(page.disabledReason()).toBe('Faltan 3,00 puntos para llegar a 10,00.');

      page.setPoints(1, '8');
      expect(page.disabledReason()).toBe(
        'El puntaje supera el total por 2,00 puntos (debe ser exactamente 10,00).',
      );

      page.setPoints(1, '6');
      expect(page.canSave()).toBe(true);
      expect(page.sumLabel()).toBe('10,00');
      expect(page.sumTone()).toBe('green');
    });

    it('shows the scale and the live sum against 10,00 (escenario 1)', () => {
      const fixture = TestBed.createComponent(ComposeQuizPageComponent);
      fixture.componentRef.setInput('challengeId', CHALLENGE);
      fixture.detectChanges();
      const page = fixture.componentInstance;
      page.onGradeScaleChange('10');
      page.addItem(bankItems()[0]);
      page.setPoints(0, '10');
      fixture.detectChanges();

      const shown = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ');
      expect(shown).toContain('Escala de nota');
      expect(shown).toContain('Los puntajes tienen que sumar 10,00.');
      expect(shown).toContain('Suma: 10,00 / 10,00');
    });

    it('saves the points multiplied by 10 along with the scale (escenario 1)', () => {
      catalogCompose.mockReturnValue(of({}));
      const page = onScaleOfTen();
      page.setPoints(0, '3,33');
      page.setPoints(1, '6.67');

      page.save();

      expect(catalogCompose).toHaveBeenCalledWith(
        CHALLENGE,
        [
          { itemVersionId: 10, orden: 1, puntaje: 33.3 },
          { itemVersionId: 20, orden: 2, puntaje: 66.7 },
        ],
        10,
      );
    });

    it('splits the 10,00 evenly on a scale of 10', () => {
      const page = onScaleOfTen();
      page.addDrafts('TRUE_FALSE', 1);

      page.splitPointsEvenly();

      expect(pointsTyped(page)).toEqual(['3,34', '3,33', '3,33']);
      expect(page.totalCents()).toBe(1000);
    });

    it('moves the points already typed when the scale changes, so the sum still closes', () => {
      const page = render();
      page.addItem(bankItems()[0]);
      page.addItem(bankItems()[1]);
      page.setPoints(0, '50');
      page.setPoints(1, '50');

      page.onGradeScaleChange('10');
      expect(pointsTyped(page)).toEqual(['5,00', '5,00']);
      expect(page.canSave()).toBe(true);

      page.onGradeScaleChange('100');
      expect(pointsTyped(page)).toEqual(['50,00', '50,00']);
      expect(page.canSave()).toBe(true);
    });

    it('rounds a point that loses a decimal and lets the live sum show the gap', () => {
      const page = render();
      page.addItem(bankItems()[0]);
      page.addItem(bankItems()[1]);
      page.addDrafts('TRUE_FALSE', 1);
      page.splitPointsEvenly();
      expect(pointsTyped(page)).toEqual(['33,34', '33,33', '33,33']);

      page.onGradeScaleChange('10');

      expect(pointsTyped(page)).toEqual(['3,33', '3,33', '3,33']);
      expect(page.sumLabel()).toBe('9,99');
      expect(page.sumTone()).toBe('gold');
    });

    it('leaves empty or invalid points as typed when the scale changes', () => {
      const page = onScaleOfTen();
      page.setPoints(1, 'abc');

      page.onGradeScaleChange('100');

      expect(pointsTyped(page)).toEqual(['', 'abc']);
    });

    it('does nothing when the same scale is chosen again', () => {
      const page = render();
      page.addItem(bankItems()[0]);
      page.setPoints(0, '50');

      page.onGradeScaleChange('100');

      expect(pointsTyped(page)).toEqual(['50']);
    });

    it('tells the 422 of HU49 in the scale of 10: the service sums on 100', () => {
      catalogCompose.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: {
                status: 422,
                message: 'puntaje: content.points.total-mismatch; suma: 90.00',
              },
            }),
        ),
      );
      const page = onScaleOfTen();
      page.setPoints(0, '5');
      page.setPoints(1, '5');

      page.save();

      expect(page.submitError()).toBe(
        'Los puntajes suman 9,00 y tienen que sumar exactamente 10,00: faltan 1,00.',
      );
    });
  });

  describe('what a new question is missing', () => {
    it('lists under the question what each field still needs', () => {
      const fixture = TestBed.createComponent(ComposeQuizPageComponent);
      fixture.componentRef.setInput('challengeId', CHALLENGE);
      const page = fixture.componentInstance;
      page.addDrafts('MULTIPLE_CHOICE', 1);
      fixture.detectChanges();

      const problems = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.draft-problems li'),
      ).map(item => item.textContent?.trim());
      expect(problems).toEqual(['Falta el enunciado.', 'Las opciones 1 y 2 están vacías.']);
      expect(page.disabledReason()).toBe(
        'Completá la pregunta 1: Falta el enunciado. Las opciones 1 y 2 están vacías.',
      );
    });

    it('names the right options that do not add up to 100 in a weighted multiple choice', () => {
      const fixture = TestBed.createComponent(ComposeQuizPageComponent);
      fixture.componentRef.setInput('challengeId', CHALLENGE);
      const page = fixture.componentInstance;
      page.addDrafts('MULTIPLE_CHOICE', 1);
      fixture.detectChanges();
      const form = fixture.debugElement.query(By.directive(TheoryItemFormComponent))
        .componentInstance as TheoryItemFormComponent;
      form.statement.set('¿Cuáles son lenguajes de la JVM?');
      form.updateMcOption(0, 'Kotlin');
      form.updateMcOption(1, 'Go');
      form.setMcMode('WEIGHTED');
      form.updateMcWeight(0, 60);
      form.updateMcWeight(1, -20);
      fixture.detectChanges();

      expect(page.draftProblems('draft-1')).toEqual([
        'Las opciones correctas suman 60 % y tienen que sumar 100 %.',
      ]);
    });
  });

  describe('ordering and removing questions in the content', () => {
    let fixture: ComponentFixture<ComposeQuizPageComponent>;

    const renderWithQuestions = (): ComposeQuizPageComponent => {
      fixture = TestBed.createComponent(ComposeQuizPageComponent);
      fixture.componentRef.setInput('challengeId', CHALLENGE);
      const page = fixture.componentInstance;
      page.addItem(bankItems()[0]);
      page.addItem(bankItems()[1]);
      page.addDrafts('TRUE_FALSE', 1);
      fixture.detectChanges();
      return page;
    };

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

    const keys = (page: ComposeQuizPageComponent): string[] =>
      page.selected().map(selection => selection.key);

    it('puts a dropped question in the position it was dropped', () => {
      const page = renderWithQuestions();

      page.dropQuestion({ previousIndex: 0, currentIndex: 2 } as CdkDragDrop<SelectedQuestion[]>);

      expect(keys(page)).toEqual(['bank-20', 'draft-1', 'bank-10']);
    });

    it('offers a grip under the buttons that also moves the question with the arrow keys', () => {
      const page = renderWithQuestions();
      const handles = host().querySelectorAll<HTMLElement>('.selected-row .drag-handle');
      expect(handles.length).toBe(3);
      expect(handles[0]?.getAttribute('aria-label')).toContain('Mover la pregunta 1');

      handles[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      fixture.detectChanges();
      expect(keys(page)).toEqual(['bank-20', 'bank-10', 'draft-1']);

      host()
        .querySelectorAll<HTMLElement>('.selected-row .drag-handle')[2]
        ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      fixture.detectChanges();
      expect(keys(page)).toEqual(['bank-20', 'draft-1', 'bank-10']);
    });

    it('keeps the focus on the grip after moving a question with the keyboard', async () => {
      const page = renderWithQuestions();
      document.body.appendChild(host());
      const first = host().querySelectorAll<HTMLElement>('.selected-row .drag-handle')[0];
      first?.focus();

      first?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(keys(page)).toEqual(['bank-20', 'bank-10', 'draft-1']);
      const moved = host().querySelectorAll<HTMLElement>('.selected-row .drag-handle')[1];
      expect(document.activeElement).toBe(moved);

      const last = host().querySelectorAll<HTMLElement>('.selected-row .drag-handle')[2];
      last?.focus();
      last?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(keys(page)).toEqual(['bank-20', 'draft-1', 'bank-10']);
      expect(document.activeElement).toBe(
        host().querySelectorAll<HTMLElement>('.selected-row .drag-handle')[1],
      );
      host().remove();
    });

    it('closes an open editor with the cross and removes a question with the trash can', () => {
      const page = renderWithQuestions();
      expect(page.isExpanded('draft-1')).toBe(true);

      host().querySelector<HTMLButtonElement>('.close-editor button')?.click();
      fixture.detectChanges();
      expect(page.isExpanded('draft-1')).toBe(false);

      host().querySelector<HTMLButtonElement>('.remove-question button')?.click();
      fixture.detectChanges();
      expect(keys(page)).toEqual(['bank-20', 'draft-1']);
    });
  });
});
