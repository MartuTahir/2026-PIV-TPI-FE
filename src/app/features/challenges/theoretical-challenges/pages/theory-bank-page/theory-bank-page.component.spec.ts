import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BankPage,
  BankSort,
  TheoryItemSummary,
  TheoryItemType,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';

import {
  ALL_TYPES,
  DEFAULT_SORT,
  SEARCH_DELAY_MS,
  TheoryBankPageComponent,
  parseSortOption,
} from './theory-bank-page.component';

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
    usedInContents: 0,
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
  const search = signal('');
  const sort = signal<BankSort | undefined>(undefined);
  const searchStatements = vi.fn((text: string) => {
    search.set(text.trim());
    currentPage.set(0);
  });
  const sortBy = vi.fn((order: BankSort | undefined) => {
    sort.set(order);
    currentPage.set(0);
  });
  const reload = vi.fn();

  const serviceStub = {
    selectedType,
    currentPage,
    search,
    sort,
    filterByType,
    goToPage,
    searchStatements,
    sortBy,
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
    search.set('');
    sort.set(undefined);
    filterByType.mockClear();
    goToPage.mockClear();
    searchStatements.mockClear();
    sortBy.mockClear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: TheoryBankService, useValue: serviceStub }],
    });
  });

  it('offers "every type" first and one option per question type', () => {
    const page = render();

    expect(page.typeOptions[0]).toEqual({ value: ALL_TYPES, label: 'Todos los tipos' });
    expect(page.typeOptions.length).toBe(10);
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

  describe('search and order on the server', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const typeSearch = (text: string): void => {
      const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
        'input[type="search"]',
      );
      if (!box) {
        throw new Error('Search box not found');
      }
      box.value = text;
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    it('searches once the professor stops typing, not on every keystroke', () => {
      vi.useFakeTimers();
      render();

      typeSearch('en');
      typeSearch('encap');
      expect(searchStatements).not.toHaveBeenCalled();

      vi.advanceTimersByTime(SEARCH_DELAY_MS);
      expect(searchStatements).toHaveBeenCalledTimes(1);
      expect(searchStatements).toHaveBeenCalledWith('encap');
    });

    it('says nothing matched the search and offers to clear it', () => {
      search.set('herencia');
      value.set(bankPage([]));
      const page = render();

      expect(page.emptyTitle()).toBe('Ninguna pregunta coincide con «herencia»');
      expect(pageText()).toContain('Limpiar búsqueda');

      page.clearSearch();
      expect(page.searchInput()).toBe('');
      expect(searchStatements).toHaveBeenCalledWith('');
    });

    it('applies the order chosen and shows it selected', () => {
      const page = render();
      expect(page.selectedSortValue()).toBe(DEFAULT_SORT);

      page.onSortChange('statement,asc');
      expect(sortBy).toHaveBeenCalledWith({ field: 'statement', direction: 'asc' });
      expect(page.selectedSortValue()).toBe('statement,asc');

      page.onSortChange(DEFAULT_SORT);
      expect(sortBy).toHaveBeenLastCalledWith(undefined);
    });

    it('offers only orders the backend understands', () => {
      const page = render();

      for (const option of page.sortOptions) {
        if (option.value !== DEFAULT_SORT) {
          expect(parseSortOption(option.value)).toBeDefined();
        }
      }
      expect(page.sortOptions.map(option => option.value)).toEqual([
        'item_id,desc',
        'item_id,asc',
        'updated_at,desc',
        'updated_at,asc',
        'statement,asc',
        'statement,desc',
        'version_number,desc',
      ]);
      expect(parseSortOption('itemId,asc')).toBeUndefined();
      expect(parseSortOption('updatedAt,desc')).toBeUndefined();
      expect(parseSortOption('versionNumber,desc')).toBeUndefined();
      expect(parseSortOption('unknown,asc')).toBeUndefined();
      expect(parseSortOption('statement,sideways')).toBeUndefined();
    });

    it('leaves the table without its own search box nor sortable columns', () => {
      value.set(bankPage([question(2), question(1)]));
      render();
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelectorAll('input[type="search"]').length).toBe(1);
      expect(host.querySelector('generic-table .search')).toBeNull();
    });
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
