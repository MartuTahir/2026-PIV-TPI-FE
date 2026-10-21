import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BankPage,
  BankSort,
  TheoryItemSummary,
  TheoryItemType,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import { ApiError } from '../../../../../core/models/problem-details.model';

import {
  ALL_TYPES,
  DEFAULT_SORT,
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
  const resetFilters = vi.fn();
  const useCourse = vi.fn();
  const selectedCategory = signal<string | undefined>(undefined);
  const filterByCategory = vi.fn((category: string | undefined) => {
    selectedCategory.set(category);
    currentPage.set(0);
  });

  /** HU110: the professor's categories and the calls on them. */
  const categories = signal<ItemCategory[] | undefined>([]);
  const categoryStub = {
    categories: {
      value: categories,
      hasValue: (): boolean => categories() !== undefined,
      isLoading: signal(false),
      error: signal<Error | undefined>(undefined),
    },
    create: vi.fn(),
    rename: vi.fn(),
    delete: vi.fn(),
    assign: vi.fn(),
    reload: vi.fn(),
  };

  /** A route whose parent carries the course, as the course shell mounts the bank. */
  const courseRoute = (
    cohortId: string | null,
  ): { pathFromRoot: { paramMap: Observable<ParamMap> }[] } => ({
    pathFromRoot: [{ paramMap: of(convertToParamMap(cohortId ? { cohortId } : {})) }],
  });

  const serviceStub = {
    selectedType,
    currentPage,
    search,
    sort,
    filterByType,
    goToPage,
    searchStatements,
    sortBy,
    resetFilters,
    useCourse,
    selectedCategory,
    filterByCategory,
    reload,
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
    resetFilters.mockClear();
    reload.mockClear();
    useCourse.mockClear();
    selectedCategory.set(undefined);
    filterByCategory.mockClear();
    categories.set([]);
    categoryStub.create.mockReset();
    categoryStub.rename.mockReset();
    categoryStub.delete.mockReset();
    categoryStub.assign.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: TheoryBankService, useValue: serviceStub },
        { provide: ItemCategoryService, useValue: categoryStub },
        // HU111: the bank is opened from the tab of a course.
        { provide: ActivatedRoute, useValue: courseRoute('course-1') },
      ],
    });
  });

  it('offers "every type" first and one option per question type', () => {
    const page = render();

    expect(page.typeOptions()[0]).toEqual({ value: ALL_TYPES, label: 'Todos los tipos' });
    // "Todos los tipos" plus the 15 question types of the bank.
    expect(page.typeOptions().length).toBe(16);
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

    it('does not search while typing until clicking Buscar or pressing Enter', () => {
      render();

      typeSearch('encap');
      expect(searchStatements).not.toHaveBeenCalled();

      const host = fixture.nativeElement as HTMLElement;
      const searchBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(btn =>
        btn.textContent?.includes('Buscar'),
      );
      searchBtn?.click();

      expect(searchStatements).toHaveBeenCalledWith('encap');
    });

    it('searches immediately when pressing Enter on search input', () => {
      render();

      typeSearch('polimorfismo');
      expect(searchStatements).not.toHaveBeenCalled();

      const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
        'input[type="search"]',
      );
      box?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      fixture.detectChanges();

      expect(searchStatements).toHaveBeenCalledWith('polimorfismo');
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

      for (const option of page.sortOptions()) {
        if (option.value !== DEFAULT_SORT) {
          expect(parseSortOption(option.value)).toBeDefined();
        }
      }
      expect(page.sortOptions().map(option => option.value)).toEqual([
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

  it('HU111 - lists the bank of the course and creates and edits inside it', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi
      .spyOn(router, 'navigate')
      .mockImplementation(() => Promise.resolve(true));
    const page = render();

    expect(useCourse).toHaveBeenCalledWith('course-1');

    page.goToCreateQuestion();
    expect(navigateSpy).toHaveBeenCalledWith([
      '/courses',
      'course-1',
      'question-bank',
      'questions',
      'new',
    ]);

    page.onRowClick({ itemId: 42 });
    expect(navigateSpy).toHaveBeenCalledWith([
      '/courses',
      'course-1',
      'question-bank',
      'questions',
      '42',
      'edit',
    ]);

    page.goToGenerator();
    expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/generator'], {
      queryParams: { course: 'course-1' },
    });
  });

  it('HU111 - outside a course it lists the whole bank and offers no way to create', () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: courseRoute(null) });
    const router = TestBed.inject(Router);
    const navigateSpy = vi
      .spyOn(router, 'navigate')
      .mockImplementation(() => Promise.resolve(true));
    const page = render();

    expect(useCourse).toHaveBeenCalledWith(undefined);
    expect(pageText()).not.toContain('Nueva pregunta');
    expect(pageText()).toContain('Las preguntas se crean desde el banco de cada curso.');

    page.goToCreateQuestion();
    expect(navigateSpy).not.toHaveBeenCalled();

    page.onRowClick({ itemId: 42 });
    expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/questions', '42', 'edit']);
  });

  it('keeps the header to the title, the count and the actions', () => {
    fixture = TestBed.createComponent(TheoryBankPageComponent);
    fixture.detectChanges();

    expect(pageText()).toContain('Banco de preguntas');
    expect(pageText()).not.toContain('Las preguntas que cargaste');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-subtitle')).toBeNull();
  });

  it('shows a success banner when created query param is present and lets user dismiss it', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(TheoryBankPageComponent);
    fixture.componentRef.setInput('created', '42');
    fixture.detectChanges();

    expect(pageText()).toContain('Pregunta #42 creada');
    expect(pageText()).not.toContain('ya está guardada');
    expect(resetFilters).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();

    const host = fixture.nativeElement as HTMLElement;
    const dismissBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(btn =>
      btn.textContent?.includes('Cerrar'),
    );
    expect(dismissBtn).toBeDefined();
    dismissBtn?.click();
    fixture.detectChanges();

    expect(pageText()).not.toContain('Pregunta #42 creada');
    expect(navigateSpy).toHaveBeenCalledWith([], {
      queryParams: { created: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  describe('stale-while-revalidate loading and error states', () => {
    it('shows skeleton rows on initial load when no cached data exists', () => {
      value.set(undefined);
      loading.set(true);
      render();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('.bank-skeleton')).not.toBeNull();
      expect(host.querySelector('generic-table')).toBeNull();
    });

    it('keeps table rendered without flashing spinner when re-fetching with existing data', () => {
      value.set(bankPage([question(10)]));
      loading.set(false);
      render();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('generic-table')).not.toBeNull();

      loading.set(true);
      fixture.detectChanges();

      expect(host.querySelector('generic-table')).not.toBeNull();
      expect(host.querySelector('.bank-skeleton')).toBeNull();
    });

    it('keeps table rendered seamlessly even when httpResource temporarily resets value to undefined during refetch', () => {
      value.set(bankPage([question(10)]));
      loading.set(false);
      render();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('generic-table')).not.toBeNull();

      // Simulate Angular's httpResource resetting its value to undefined on request param change:
      value.set(undefined);
      loading.set(true);
      fixture.detectChanges();

      expect(host.querySelector('generic-table')).not.toBeNull();
      expect(host.querySelector('.bank-skeleton')).toBeNull();
    });

    it('shows update error callout while keeping stale data if re-fetching fails', () => {
      value.set(bankPage([question(10)]));
      error.set(new Error('Network error'));
      render();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('generic-table')).not.toBeNull();
      expect(pageText()).toContain('No pudimos actualizar las preguntas');
    });
  });

  it('renders usage and last-edited date inside nowrap spans via genericTableCell templates', () => {
    value.set(bankPage([{ ...question(10), usedInContents: 11 }]));
    render();

    const host = fixture.nativeElement as HTMLElement;
    const nowrapSpans = Array.from(host.querySelectorAll('.nowrap-cell')).map(el =>
      el.textContent?.trim(),
    );
    expect(nowrapSpans).toContain('Usada en 11 cuestionarios');
    expect(nowrapSpans.length).toBe(2);
  });
  describe('HU110 - categories of the bank', () => {
    const signals: ItemCategory = { id: 7, name: 'Angular moderno – signals', itemCount: 8 };
    const subjects: ItemCategory = { id: 8, name: 'Angular moderno – subjects', itemCount: 1 };

    /** A 409 the way the interceptor hands it over. */
    const conflict = (detail: string): ApiError =>
      new ApiError(
        {
          type: 'about:blank',
          title: 'Conflict',
          status: 409,
          detail,
          instance: '/theoretical-challenge/item-categories',
          requestId: 'r1',
        },
        null,
      );

    it('CA4 - filters by every question, the uncategorized ones and each category with its count', () => {
      categories.set([signals, subjects]);
      const page = render();

      expect(page.categoryOptions().map(option => option.label)).toEqual([
        'Todas',
        'Sin categoría',
        'Angular moderno – signals (8)',
        'Angular moderno – subjects (1)',
      ]);
      page.onCategoryChange('7');
      expect(filterByCategory).toHaveBeenLastCalledWith('7');
      page.onCategoryChange('ALL');
      expect(filterByCategory).toHaveBeenLastCalledWith(undefined);
    });

    it('CA4 - each row shows its categories as text, or "Sin categoría"', () => {
      value.set(
        bankPage([{ ...question(1), categories: [{ id: 7, name: signals.name }] }, question(2)]),
      );
      const page = render();

      expect(page.tableRows().map(row => row['categories'])).toEqual([
        signals.name,
        'Sin categoría',
      ]);
    });

    it('Escenario 3 - a category filter with no questions does not invite to start the bank', () => {
      selectedCategory.set('7');
      const page = render();

      expect(page.emptyTitle()).toBe('No hay preguntas con esta categoría');
    });

    it('CA1 / Escenario 4 - a repeated name stays on the form and the drawer stays open', () => {
      categoryStub.create.mockReturnValue(
        throwError(() => conflict('name: item.category.name_taken')),
      );
      const page = render();
      page.managerOpen.set(true);
      page.newCategoryName.set('signals');

      page.createCategory('signals');

      expect(page.createError()).toBe('Ya tenés una categoría con ese nombre');
      expect(page.managerOpen()).toBe(true);
      expect(page.newCategoryName()).toBe('signals');
    });

    it('CA1 - a created category empties the field and is announced', () => {
      categoryStub.create.mockReturnValue(of({ id: 9, name: 'Signals', itemCount: 0 }));
      const page = render();
      page.newCategoryName.set('Signals');

      page.createCategory('Signals');

      expect(page.newCategoryName()).toBe('');
      expect(page.categoryStatus()).toBe('Se creó la categoría Signals');
    });

    it('CA1 - a rename closes its form and reloads the rows with the new name', () => {
      categoryStub.rename.mockReturnValue(of({ ...signals, name: 'Señales' }));
      const page = render();
      page.renamingId.set(7);

      page.renameCategory({ id: 7, name: 'Señales' });

      expect(categoryStub.rename).toHaveBeenCalledWith(7, 'Señales');
      expect(page.renamingId()).toBeNull();
      expect(reload).toHaveBeenCalled();
    });

    it('CA5 / Escenario 2 - deleting the filtered category goes back to every question', () => {
      categoryStub.delete.mockReturnValue(of(undefined));
      selectedCategory.set('8');
      const page = render();
      page.deleting.set(subjects);

      page.deleteCategory();

      expect(categoryStub.delete).toHaveBeenCalledWith(8);
      expect(filterByCategory).toHaveBeenLastCalledWith(undefined);
      expect(page.categoryStatus()).toContain('Sus preguntas siguen en el banco');
      expect(page.deleting()).toBeNull();
    });

    it('CA2 - the categories of a row are chosen from its action and saved without the editor', () => {
      categories.set([signals, subjects]);
      value.set(bankPage([{ ...question(4), categories: [{ id: 7, name: signals.name }] }]));
      categoryStub.assign.mockReturnValue(of([]));
      const page = render();

      page.onRowAction({ id: 'categories', label: 'Categorías' }, { itemId: 4 });
      expect(page.assigning()?.itemId).toBe(4);
      expect(page.assignedIds()).toEqual([7]);

      page.assignedIds.set([7, 8]);
      page.saveAssignment();

      expect(categoryStub.assign).toHaveBeenCalledWith(4, [7, 8]);
      expect(page.assigning()).toBeNull();
      expect(reload).toHaveBeenCalled();
    });
  });
});
