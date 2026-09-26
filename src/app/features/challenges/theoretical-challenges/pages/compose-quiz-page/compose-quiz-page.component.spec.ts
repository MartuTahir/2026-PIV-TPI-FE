import { HttpErrorResponse, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { HttpGenericService } from '../../../../../core/http';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import { BankPage, TheoryItemSummary } from '../../data-access/theory-bank.models';
import { ComposeQuizPageComponent } from './compose-quiz-page.component';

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
  });

  const bankValue = signal<BankPage<TheoryItemSummary> | undefined>(undefined);
  const bankLoading = signal(false);
  const bankError = signal<Error | undefined>(undefined);

  const httpStub = {
    resource: vi.fn((_request: () => HttpResourceRequest) => ({
      value: bankValue,
      hasValue: (): boolean => bankValue() !== undefined,
      isLoading: bankLoading,
      error: bankError,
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
    catalogReload.mockClear();
    routerNavigate.mockClear();

    TestBed.configureTestingModule({
      providers: [
        { provide: HttpGenericService, useValue: httpStub },
        { provide: ContentCatalogService, useValue: catalogStub },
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

      expect(page.selected().map(selection => selection.item.itemVersionId)).toEqual([10, 30]);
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

    expect(catalogCompose).toHaveBeenCalledWith(CHALLENGE, [
      { itemVersionId: 10, orden: 1, puntaje: 100 },
    ]);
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
      'Agregá al menos una pregunta de tu banco para componer el cuestionario.',
    );

    // 3. Question added with 0 points
    page.addItem(bankItems()[0]);
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe(
      'Todas las preguntas seleccionadas deben tener un puntaje mayor a 0.',
    );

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
});
