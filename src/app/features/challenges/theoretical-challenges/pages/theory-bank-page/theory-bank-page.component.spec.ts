import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { describe, expect, it, vi, beforeEach } from 'vitest';

import { BankPage, TheoryItemSummary, TheoryItemType } from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';

import { ALL_TYPES, TheoryBankPageComponent } from './theory-bank-page.component';

describe('TheoryBankPageComponent', () => {
  const bankPage = (
    content: TheoryItemSummary[],
    page = 0,
    totalElements = content.length,
    totalPages = totalElements === 0 ? 0 : 1,
  ): BankPage<TheoryItemSummary> => ({ content, page, size: 10, totalElements, totalPages });

  const question = (itemId: number): TheoryItemSummary => ({
    itemId,
    itemVersionId: itemId * 10,
    versionNumber: 1,
    statement: `Pregunta ${itemId}`,
    type: 'MULTIPLE_CHOICE',
    authorId: 'prof-1',
    totalVersions: 1,
    createdAt: '2026-09-26T12:00:00Z',
  });

  const selectedType = signal<TheoryItemType | undefined>(undefined);
  const currentPage = signal(0);
  const value = signal<BankPage<TheoryItemSummary> | undefined>(bankPage([]));
  const loading = signal(false);
  const error = signal<Error | undefined>(undefined);
  const filterByType = vi.fn((type: TheoryItemType | undefined) => {
    selectedType.set(type);
    currentPage.set(0);
  });
  const goToPage = vi.fn((page: number) => currentPage.set(page));
  const reload = vi.fn();

  const serviceStub = {
    selectedType,
    currentPage,
    filterByType,
    goToPage,
    items: {
      value,
      hasValue: (): boolean => value() !== undefined,
      isLoading: loading,
      error,
      reload,
    },
  };

  let fixture: ComponentFixture<TheoryBankPageComponent>;

  const render = (): TheoryBankPageComponent => {
    fixture = TestBed.createComponent(TheoryBankPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  const pageText = (): string =>
    (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

  beforeEach(() => {
    selectedType.set(undefined);
    currentPage.set(0);
    value.set(bankPage([]));
    loading.set(false);
    error.set(undefined);
    filterByType.mockClear();
    goToPage.mockClear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: TheoryBankService, useValue: serviceStub }],
    });
  });

  it('offers "every type" first and one option per question type', () => {
    const page = render();

    expect(page.typeOptions[0]).toEqual({ value: ALL_TYPES, label: 'Todos los tipos' });
    expect(page.typeOptions.length).toBe(9);
    expect(page.selectedTypeValue()).toBe(ALL_TYPES);
  });

  it('filters by the chosen type and clears the filter with "every type"', () => {
    const page = render();

    page.onTypeChange('ORDERING');
    expect(filterByType).toHaveBeenCalledWith('ORDERING');
    expect(page.selectedTypeValue()).toBe('ORDERING');

    page.onTypeChange(ALL_TYPES);
    expect(filterByType).toHaveBeenCalledWith(undefined);
  });

  it('explains an empty result differently when a filter is applied', () => {
    const page = render();
    expect(page.emptyTitle()).toBe('Todavía no cargaste ninguna pregunta');

    page.onTypeChange('NUMERIC');
    expect(page.emptyTitle()).toBe('No tenés preguntas de tipo numérica');
  });

  it('counts every question of the bank, not only the ones of the current page', () => {
    value.set(bankPage([question(25), question(24)], 0, 25, 3));
    const page = render();

    expect(page.totalItems()).toBe(25);
    expect(page.pageItems().length).toBe(2);
    expect(pageText()).toContain('25 preguntas');
  });

  it('shows the page the backend sent and asks it for another one', () => {
    value.set(bankPage([question(25), question(24)], 0, 25, 3));
    render();

    expect(pageText()).toContain('Página 1 de 3');
    const next = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find(button => button.textContent?.includes('Siguiente'));
    next?.click();

    expect(goToPage).toHaveBeenCalledWith(1);
  });

  it('moves to the last page when the current one is past the end', () => {
    currentPage.set(3);
    value.set(bankPage([], 3, 21, 3));

    render();

    expect(goToPage).toHaveBeenCalledWith(2);
  });

  it('stays on an empty first page when the bank has no questions', () => {
    render();

    expect(goToPage).not.toHaveBeenCalled();
    expect(pageText()).toContain('Todavía no cargaste ninguna pregunta');
  });

  it('navigates to create question and edit question routes', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi
      .spyOn(router, 'navigate')
      .mockImplementation(() => Promise.resolve(true));
    const page = render();

    page.goToCreateQuestion();
    expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/questions/new']);

    page.onRowClick({ itemId: 42 });
    expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/questions', 42, 'edit']);
  });
});
