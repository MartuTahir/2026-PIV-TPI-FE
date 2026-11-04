import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { Location } from '@angular/common';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericDropdown } from '@2026-p4-fe/ui';

import {
  BankPage,
  BankSort,
  TheoryItem,
  TheoryItemSummary,
  TheoryItemType,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import { ApiError } from '../../../../../core/models/problem-details.model';
import { Capability, PermissionsService } from '../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';
import { TheoryBankTableComponent } from '../../ui/theory-bank-table/theory-bank-table.component';

import {
  ALL_TYPES,
  DEFAULT_SORT,
  CAPACITY_DELAY_MS,
  HIGHLIGHT_MS,
  SEARCH_DELAY_MS,
  TheoryBankPageComponent,
  VIEW_KEY,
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
    useCourse: vi.fn(),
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

  const getItem = vi.fn();
  const deleteItem = vi.fn();
  const toastStub = { success: vi.fn(), error: vi.fn() };

  const serviceStub = {
    getItem,
    deleteItem,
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
    pageSize: signal(8),
    pageSizeMeasured: signal(true),
    cohortId: signal<string | undefined>(undefined),
    setPageSize: vi.fn(),
    items: {
      value,
      hasValue: (): boolean => value() !== undefined,
      isLoading: loading,
      error,
      reload,
    },
  };

  let fixture: ComponentFixture<TheoryBankPageComponent>;

  /** HU120: the course the layout loaded; the generator is offered only with its AI on. */
  const courseCohort = signal<{ id: string; aiEnabled?: boolean } | null>({
    id: 'course-1',
    aiEnabled: true,
  });

  /** Whether the session holds the capability of the generator, which its route asks for too. */
  const mayGenerate = signal(true);

  const render = (query: Record<string, string> = {}): TheoryBankPageComponent => {
    fixture = TestBed.createComponent(TheoryBankPageComponent);
    for (const [name, value] of Object.entries(query)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  /** The table of the bank, presentational, as the page renders it. */
  const table = (): TheoryBankTableComponent =>
    fixture.debugElement.query(By.directive(TheoryBankTableComponent))
      .componentInstance as TheoryBankTableComponent;

  const pageText = (): string =>
    (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

  beforeEach(() => {
    // HU120: every test starts in a course with AI unless it says otherwise.
    courseCohort.set({ id: 'course-1', aiEnabled: true });
    mayGenerate.set(true);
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
    serviceStub.pageSizeMeasured.set(true);
    serviceStub.cohortId.set(undefined);
    serviceStub.setPageSize.mockClear();
    selectedCategory.set(undefined);
    filterByCategory.mockClear();
    categories.set([]);
    categoryStub.create.mockReset();
    categoryStub.rename.mockReset();
    categoryStub.delete.mockReset();
    categoryStub.assign.mockReset();
    getItem.mockReset();
    deleteItem.mockReset();
    toastStub.success.mockReset();
    toastStub.error.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: TheoryBankService, useValue: serviceStub },
        { provide: ItemCategoryService, useValue: categoryStub },
        { provide: ToastService, useValue: toastStub },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: Capability): boolean =>
              capability !== 'generateQuestions' || mayGenerate(),
          },
        },
        // HU111: the bank is opened from the tab of a course.
        { provide: ActivatedRoute, useValue: courseRoute('course-1') },
        {
          provide: CohortContextFacade,
          useValue: {
            cohort: courseCohort,
            isLoading: (): boolean => false,
            error: (): null => null,
          },
        },
      ],
    });
  });

  describe('the new question of a course with or without AI (HU120)', () => {
    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const menu = (): GenericDropdown | null =>
      (fixture.debugElement.query(By.directive(GenericDropdown))?.componentInstance as
        GenericDropdown | undefined) ?? null;
    const newQuestionLink = (): HTMLAnchorElement | null =>
      [...host().querySelectorAll('a')].find(link =>
        link.textContent?.includes('Nueva pregunta'),
      ) ?? null;

    it('asks how to make it in a course with AI: by hand or with the generator', () => {
      courseCohort.set({ id: 'course-1', aiEnabled: true });
      render();

      expect(menu()?.label()).toBe('Nueva pregunta');
      expect(menu()?.menuLabel()).toBe('Cómo crear la pregunta');
      expect(
        menu()
          ?.items()
          .map(item => item.label),
      ).toEqual(['Escribirla a mano', 'Generar con IA']);
      expect(newQuestionLink()).toBeNull();
    });

    it('opens the editor or the generator of this course from the menu', () => {
      courseCohort.set({ id: 'course-1', aiEnabled: true });
      render();
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      const [byHand, withAi] = menu()?.items() ?? [];

      menu()?.itemSelect.emit(withAi);
      expect(navigateByUrl).toHaveBeenCalledWith(
        '/challenges/theoretical/generator?course=course-1',
      );

      menu()?.itemSelect.emit(byHand);
      expect(navigate).toHaveBeenCalledWith([
        '/courses',
        'course-1',
        'question-bank',
        'questions',
        'new',
      ]);
    });

    it('only offers writing it by hand in a course without AI', () => {
      courseCohort.set({ id: 'course-1', aiEnabled: false });
      render();

      expect(menu()).toBeNull();
      expect(newQuestionLink()).not.toBeNull();
      expect(host().textContent).not.toContain('Generar con IA');
    });

    it('does not offer the generator to a session its route would turn away', () => {
      courseCohort.set({ id: 'course-1', aiEnabled: true });
      mayGenerate.set(false);
      render();

      expect(menu()).toBeNull();
      expect(newQuestionLink()).not.toBeNull();
      expect(host().textContent).not.toContain('Generar con IA');
    });

    it('does not offer the AI while the course is not known yet, or when the loaded one is another course', () => {
      courseCohort.set(null);
      render();
      expect(menu()).toBeNull();
      expect(newQuestionLink()).not.toBeNull();

      courseCohort.set({ id: 'course-9', aiEnabled: true });
      fixture.detectChanges();
      expect(menu()).toBeNull();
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

  it('pages with the kit pagination and asks the backend for another page', () => {
    value.set(bankPage([question(25), question(24)], 0, 25, 4));
    const page = render();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-pagination'),
    ).not.toBeNull();
    page.goToPage(1);

    expect(goToPage).toHaveBeenCalledWith(1);
  });

  it('hides the pagination when every question fits in one page', () => {
    value.set(bankPage([question(2), question(1)]));
    render();

    expect((fixture.nativeElement as HTMLElement).querySelector('generic-pagination')).toBeNull();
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

    it('searches as the professor types, once the typing stops', () => {
      vi.useFakeTimers();
      const page = render();

      page.onSearchInput('encap');
      expect(searchStatements).not.toHaveBeenCalled();

      vi.advanceTimersByTime(SEARCH_DELAY_MS);
      expect(searchStatements).toHaveBeenCalledWith('encap');
    });

    it('waits for two letters before searching on its own', () => {
      vi.useFakeTimers();
      const page = render();

      page.onSearchInput('e');
      vi.advanceTimersByTime(SEARCH_DELAY_MS);

      expect(searchStatements).not.toHaveBeenCalled();
    });

    it('searches each pause once, not once per letter', () => {
      vi.useFakeTimers();
      const page = render();

      page.onSearchInput('poli');
      vi.advanceTimersByTime(SEARCH_DELAY_MS / 2);
      page.onSearchInput('polimorfismo');
      vi.advanceTimersByTime(SEARCH_DELAY_MS);

      expect(searchStatements).toHaveBeenCalledTimes(1);
      expect(searchStatements).toHaveBeenCalledWith('polimorfismo');
    });

    it('searches at once with Enter, without waiting', () => {
      vi.useFakeTimers();
      const page = render();

      page.onSearchInput('p');
      page.applySearch();

      expect(searchStatements).toHaveBeenCalledWith('p');
    });

    it('lists the whole bank at once when the search box is emptied', () => {
      search.set('herencia');
      const page = render();

      page.onSearchInput('');

      expect(searchStatements).toHaveBeenCalledWith('');
    });

    it('says nothing matched the search and offers to clear the filters', () => {
      search.set('herencia');
      selectedType.set('NUMERIC');
      value.set(bankPage([]));
      const page = render();

      expect(page.emptyTitle()).toBe('Ninguna pregunta coincide con «herencia»');
      expect(pageText()).toContain('Limpiar filtros');

      page.clearFilters();
      expect(page.searchInput()).toBe('');
      expect(searchStatements).toHaveBeenCalledWith('');
      expect(filterByType).toHaveBeenCalledWith(undefined);
      expect(filterByCategory).toHaveBeenCalledWith(undefined);
      expect(sortBy).not.toHaveBeenCalled();
    });

    it('counts the search and the filters on the clear button, but not the order', () => {
      search.set('herencia');
      selectedCategory.set('7');
      sort.set({ field: 'statement', direction: 'asc' });
      value.set(bankPage([question(1)]));
      const page = render();

      expect(page.activeFilterCount()).toBe(2);
      expect(pageText()).toContain('Limpiar filtros (2)');
    });

    it('offers no clear button when nothing narrows the list', () => {
      value.set(bankPage([question(1)]));
      render();

      expect(pageText()).not.toContain('Limpiar filtros');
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
      // One direction of each order: the opposite one is rarely what is looked for.
      expect(page.sortOptions().map(option => option.value)).toEqual([
        'item_id,desc',
        'updated_at,desc',
        'item_id,asc',
        'statement,asc',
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

      expect(host.querySelectorAll('generic-search-field').length).toBe(1);
      expect(host.querySelector('generic-table .tpi-search-bar')).toBeNull();
    });
  });

  it('HU111 - lists the bank of the course and creates and edits inside it', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi
      .spyOn(router, 'navigate')
      .mockImplementation(() => Promise.resolve(true));
    const page = render();

    expect(useCourse).toHaveBeenCalledWith('course-1');
    expect(page.newQuestionLink()).toEqual([
      '/courses',
      'course-1',
      'question-bank',
      'questions',
      'new',
    ]);

    page.onRowAction({ id: 'edit', item: question(42) });
    expect(navigateSpy).toHaveBeenCalledWith([
      '/courses',
      'course-1',
      'question-bank',
      'questions',
      '42',
      'edit',
    ]);

    page.onRowAction({ id: 'duplicate', item: question(42) });
    expect(navigateSpy).toHaveBeenCalledWith(
      ['/courses', 'course-1', 'question-bank', 'questions', 'new'],
      { queryParams: { from: 42 } },
    );
  });

  it('HU111 - the bank is always that of a course: before the course is read it creates nothing', () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: courseRoute(null) });
    const router = TestBed.inject(Router);
    const navigateSpy = vi
      .spyOn(router, 'navigate')
      .mockImplementation(() => Promise.resolve(true));
    const page = render();

    expect(pageText()).not.toContain('Nueva pregunta');
    expect(page.newQuestionLink()).toEqual(['/courses']);

    page.onRowAction({ id: 'duplicate', item: question(42) });
    expect(navigateSpy).not.toHaveBeenCalledWith(
      expect.arrayContaining(['new']),
      expect.anything(),
    );
    expect(toastStub.error).toHaveBeenCalledWith(
      'Abrí el banco desde un curso para duplicar esta pregunta.',
    );
  });

  it('offers to duplicate every question of the course bank', () => {
    const page = render();

    expect(page.rowActions().find(action => action.id === 'duplicate')?.hidden).toBeFalsy();
  });

  it('HU108 - inside a course it offers importing questions from a file into that bank', () => {
    const page = render();

    expect(pageText()).toContain('Importar/Exportar');
    expect(page.importQuestionsLink()).toEqual(['/courses', 'course-1', 'question-bank', 'import']);
  });

  it('HU108 - outside a course it offers no import, like it offers no creation', () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: courseRoute(null) });
    const page = render();

    expect(pageText()).not.toContain('Importar desde archivo');
    expect(page.importQuestionsLink()).toEqual(['/courses']);
  });

  it('keeps the header to the title, the count and the actions', () => {
    fixture = TestBed.createComponent(TheoryBankPageComponent);
    fixture.detectChanges();

    expect(pageText()).toContain('Banco de preguntas');
    expect(pageText()).not.toContain('Las preguntas que cargaste');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-subtitle')).toBeNull();
  });

  it('marks a question just created, with no banner when nothing is filtered', () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    value.set(bankPage([question(42), question(41)]));

    const page = render({ created: '42' });

    expect(resetFilters).not.toHaveBeenCalled();
    expect(getItem).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
    expect(page.markedId()).toBe(42);
    expect(table().selectedKey()).toBe('42');
    expect(pageText()).not.toContain('Cerrar aviso');
  });

  describe('a question just created while the list is filtered', () => {
    const created = (extra: Partial<TheoryItem> = {}): TheoryItem => ({
      ...question(42),
      type: 'NUMERIC',
      payload: {},
      criterion: {},
      categories: [{ id: 3, name: 'Herencia' }],
      ...extra,
    });

    beforeEach(() => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      value.set(bankPage([question(7)]));
    });

    it('keeps the search, filters and page instead of resetting them', () => {
      search.set('herencia');
      selectedType.set('NUMERIC');
      getItem.mockReturnValue(of(created({ statement: 'La herencia' })));

      const page = render({ created: '42' });

      expect(resetFilters).not.toHaveBeenCalled();
      expect(searchStatements).not.toHaveBeenCalled();
      expect(page.searchInput()).toBe('herencia');
      expect(page.createdNotice()).toBeNull();
    });

    it('says where the question went when the type filter hides it, and keeps the filters', () => {
      selectedType.set('MULTIPLE_CHOICE');
      getItem.mockReturnValue(of(created()));

      const page = render({ created: '42' });
      fixture.detectChanges();

      expect(getItem).toHaveBeenCalledWith(42);
      expect(page.createdNotice()?.where).toContain('Herencia');
      expect(pageText()).toContain('los filtros actuales no la muestran');
      expect(filterByType).not.toHaveBeenCalled();
    });

    it('treats a category filter the question is not in as a mismatch', () => {
      selectedCategory.set('9');
      getItem.mockReturnValue(of(created()));

      expect(render({ created: '42' }).createdNotice()).not.toBeNull();
    });

    it('treats the uncategorized filter as a mismatch for a question with categories', () => {
      selectedCategory.set('NONE');
      getItem.mockReturnValue(of(created()));

      expect(render({ created: '42' }).createdNotice()).not.toBeNull();
    });

    it('treats a search the statement does not contain as a mismatch', () => {
      search.set('polimorfismo');
      getItem.mockReturnValue(of(created()));

      expect(render({ created: '42' }).createdNotice()).not.toBeNull();
    });

    it('compares the search cut to the length the backend accepts, so a long one is no mismatch', () => {
      search.set('a'.repeat(100) + 'zzz');
      getItem.mockReturnValue(of(created({ statement: 'a'.repeat(100) })));

      expect(render({ created: '42' }).createdNotice()).toBeNull();
    });

    it('compares the search ignoring case and accents', () => {
      search.set('HERENCÍA');
      getItem.mockReturnValue(of(created({ statement: 'La herencia' })));

      expect(render({ created: '42' }).createdNotice()).toBeNull();
    });

    it('shows nothing when the question cannot be read', () => {
      selectedType.set('MULTIPLE_CHOICE');
      getItem.mockReturnValue(throwError(() => new Error('boom')));

      expect(render({ created: '42' }).createdNotice()).toBeNull();
    });

    it('"Ver" clears the filters and the order and marks the question', () => {
      selectedType.set('MULTIPLE_CHOICE');
      getItem.mockReturnValue(of(created()));
      const page = render({ created: '42' });
      page.clearHighlight();

      page.showCreated();

      expect(filterByType).toHaveBeenCalledWith(undefined);
      expect(filterByCategory).toHaveBeenCalledWith(undefined);
      expect(searchStatements).toHaveBeenCalledWith('');
      expect(sortBy).toHaveBeenCalledWith(undefined);
      expect(page.createdNotice()).toBeNull();
      expect(page.markedId()).toBe(42);
    });

    it('is a polite live region, so it is announced when it appears', () => {
      selectedType.set('MULTIPLE_CHOICE');
      getItem.mockReturnValue(of(created()));
      render({ created: '42' });
      fixture.detectChanges();

      const notice = (fixture.nativeElement as HTMLElement).querySelector('.created-notice');
      expect(notice?.querySelector('[role="status"]')).not.toBeNull();
    });

    it('goes away by itself once the filters list the new question', () => {
      selectedType.set('MULTIPLE_CHOICE');
      getItem.mockReturnValue(of(created()));
      const page = render({ created: '42' });
      fixture.detectChanges();
      expect(page.createdNotice()).not.toBeNull();

      selectedType.set('NUMERIC');
      fixture.detectChanges();

      expect(page.createdNotice()).toBeNull();
      expect((fixture.nativeElement as HTMLElement).querySelector('.created-notice')).toBeNull();
    });

    it('stays while the filters still hide the new question', () => {
      selectedType.set('MULTIPLE_CHOICE');
      getItem.mockReturnValue(of(created()));
      const page = render({ created: '42' });
      fixture.detectChanges();

      search.set('algo');
      fixture.detectChanges();

      expect(page.createdNotice()).not.toBeNull();
    });

    it('can be dismissed without touching the filters', () => {
      selectedType.set('MULTIPLE_CHOICE');
      getItem.mockReturnValue(of(created()));
      const page = render({ created: '42' });
      fixture.detectChanges();

      const dismiss = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
      ).find(button => button.textContent?.includes('Cerrar aviso')) as HTMLElement;
      dismiss.click();

      expect(page.createdNotice()).toBeNull();
      expect(filterByType).not.toHaveBeenCalled();
    });
  });

  describe('the mark of a question just created', () => {
    beforeEach(() => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      value.set(bankPage([question(42)]));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('ends at the first click on the page', () => {
      const page = render({ created: '42' });
      expect(page.markedId()).toBe(42);

      (fixture.nativeElement as HTMLElement).click();

      expect(page.markedId()).toBeNull();
    });

    it('ends at the first key press', () => {
      const page = render({ created: '42' });

      (fixture.nativeElement as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      );

      expect(page.markedId()).toBeNull();
    });

    it('ends after a few seconds', () => {
      vi.useFakeTimers();
      const page = render({ created: '42' });

      vi.advanceTimersByTime(HIGHLIGHT_MS - 1);
      expect(page.markedId()).toBe(42);
      vi.advanceTimersByTime(1);

      expect(page.markedId()).toBeNull();
    });

    it('is not shown again when a question is opened and closed', () => {
      getItem.mockReturnValue(of({ ...question(4), payload: {}, criterion: {} }));
      const page = render({ created: '42' });

      page.openPreview(question(4));
      page.closePreview();

      expect(page.markedId()).toBeNull();
    });
  });

  it('marks a question just saved and keeps the filters the professor had', () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    search.set('herencia');
    value.set(bankPage([question(7)]));

    const page = render({ highlight: '7' });

    expect(resetFilters).not.toHaveBeenCalled();
    expect(page.markedId()).toBe(7);
  });

  describe('the visible count of questions', () => {
    const count = (): string | undefined =>
      (fixture.nativeElement as HTMLElement).querySelector('.bank-count')?.textContent?.trim();

    beforeEach(() => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    });

    it('shows how many questions the bank has next to the filters', () => {
      value.set(bankPage([question(1), question(2)], 0, 24, 3));

      render();

      expect(count()).toBe('24 preguntas');
    });

    it('says one question in the singular', () => {
      value.set(bankPage([question(1)]));

      render();

      expect(count()).toBe('1 pregunta');
    });

    it('says the count is of the filters when any is active', () => {
      selectedType.set('NUMERIC');
      value.set(bankPage([question(1), question(2)], 0, 2));

      render();

      expect(count()).toBe('2 preguntas con estos filtros');
    });

    it('keeps the live status for screen readers', () => {
      value.set(bankPage([question(1), question(2)]));

      render();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.tpi-sr-only[role="status"]')
          ?.textContent,
      ).toContain('2 preguntas');
    });
  });

  describe('the state of the list lives in the URL', () => {
    it('opens the search, filters, order and page the URL carries', () => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      render({ q: 'herencia', type: 'NUMERIC', category: '7', sort: 'statement,asc', page: '3' });

      expect(searchStatements).toHaveBeenCalledWith('herencia');
      expect(filterByType).toHaveBeenCalledWith('NUMERIC');
      expect(filterByCategory).toHaveBeenCalledWith('7');
      expect(sortBy).toHaveBeenCalledWith({ field: 'statement', direction: 'asc' });
      expect(goToPage).toHaveBeenLastCalledWith(2);
    });

    it('ignores a type the bank does not know', () => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      render({ type: 'NOT_A_TYPE' });

      expect(filterByType).toHaveBeenCalledWith(undefined);
    });

    it('keeps the list as the professor left it when the URL carries nothing', () => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      search.set('herencia');

      const page = render();

      expect(searchStatements).not.toHaveBeenCalled();
      expect(page.searchInput()).toBe('herencia');
    });

    it('writes the list into the URL, replacing the entry instead of navigating', async () => {
      // A navigation would make the layout take the focus out of the search box on every search.
      const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const replaceState = vi.spyOn(TestBed.inject(Location), 'replaceState');
      search.set('herencia');
      currentPage.set(1);

      render();
      await fixture.whenStable();

      expect(replaceState).toHaveBeenLastCalledWith('/?q=herencia&page=2');
      expect(navigateSpy).not.toHaveBeenCalled();
    });
  });

  describe('a question at a glance, without leaving the list', () => {
    beforeEach(() => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    });

    it('opens the question of a row in the side panel and reads its content', async () => {
      getItem.mockReturnValue(
        of({ ...question(4), payload: { options: ['A', 'B'] }, criterion: { correctIndex: 0 } }),
      );
      value.set(bankPage([question(4)]));
      const page = render();

      page.openPreview(question(4));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(getItem).toHaveBeenCalledWith(4);
      expect(page.markedId()).toBe(4);
      expect(page.previewData().map(datum => datum.label)).toEqual([
        'Versión',
        'Uso',
        'Categorías',
        'Última edición',
      ]);
    });

    it('titles the preview panel without the internal number of the question', () => {
      value.set(bankPage([question(4)]));
      const page = render();

      page.openPreview(question(4));
      fixture.detectChanges();

      expect(pageText()).not.toContain('Pregunta #4');
    });

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const footerMenu = (): GenericDropdown =>
      fixture.debugElement.query(By.css('.preview-actions generic-dropdown'))
        .componentInstance as GenericDropdown;
    const navButton = (which: 'previous' | 'next'): HTMLButtonElement =>
      host().querySelector<HTMLButtonElement>(`[data-nav="${which}"] button`)!;
    const pick = (id: string): void =>
      footerMenu().itemSelect.emit(
        footerMenu()
          .items()
          .find(entry => entry.id === id)!,
      );

    it('keeps only Edit and one actions menu in the preview footer', () => {
      const page = render();
      page.openPreview(question(4));
      fixture.detectChanges();

      const footer = host().querySelector('.preview-actions')!;
      const links = Array.from(footer.querySelectorAll<HTMLAnchorElement>('a'));
      expect(links.map(link => link.textContent?.trim())).toEqual(['Editar']);
      expect(links[0].getAttribute('href')).toBe(
        TestBed.inject(Router).serializeUrl(
          TestBed.inject(Router).createUrlTree(page.editLink(question(4))),
        ),
      );
      expect(footer.querySelectorAll('generic-dropdown')).toHaveLength(1);
      expect(footer.querySelectorAll('generic-button')).toHaveLength(0);
      const trigger = footer.querySelector('generic-dropdown button')!;
      expect(trigger.getAttribute('aria-label')).toBe('Más acciones');
    });

    it('lists Duplicate, Categories and a danger Discard in the menu, in that order', () => {
      const page = render();
      page.openPreview(question(4));
      fixture.detectChanges();

      expect(footerMenu().items()).toEqual([
        { id: 'duplicate', label: 'Duplicar', danger: undefined },
        { id: 'categories', label: 'Categorías', danger: undefined },
        { id: 'discard', label: 'Dar de baja', danger: true },
      ]);
    });

    it('duplicates the open question from the menu', () => {
      courseCohort.set({ id: 'course-1', aiEnabled: false });
      const page = render();
      page.openPreview(question(4));
      fixture.detectChanges();

      pick('duplicate');

      expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(page.newQuestionLink(), {
        queryParams: { from: 4 },
      });
    });

    it('opens category assignment from the menu', () => {
      const page = render();
      page.openPreview(question(4));
      fixture.detectChanges();

      pick('categories');

      expect(page.assigning()?.itemId).toBe(4);
      expect(page.previewing()).toBeNull();
    });

    it('asks for confirmation before discarding from the menu', () => {
      const page = render();
      page.openPreview(question(4));
      fixture.detectChanges();

      pick('discard');

      expect(page.discarding()?.itemId).toBe(4);
      expect(deleteItem).not.toHaveBeenCalled();
    });

    it('titles the panel with the type of the question and its version', () => {
      const page = render();
      page.openPreview({ ...question(4), versionNumber: 3, totalVersions: 3 });
      fixture.detectChanges();

      const drawer = host().querySelector('[role="dialog"]')!;
      expect(drawer.getAttribute('aria-label')).toBe(page.previewTypeLabel());
      expect(page.previewTypeLabel()).not.toBe('');
      expect(drawer.textContent).toContain('Versión 3');
    });

    describe('moving between the questions of the page', () => {
      beforeEach(() => {
        value.set(bankPage([question(4), question(5), question(6)]));
      });

      it('disables previous at the first question and next at the last', () => {
        const page = render();
        page.openPreview(question(4));
        fixture.detectChanges();
        expect(navButton('previous').disabled).toBe(true);
        expect(navButton('next').disabled).toBe(false);
        expect(host().querySelector('.preview-position')?.textContent).toContain('Pregunta 1 de 3');

        page.openPreview(question(6));
        fixture.detectChanges();
        expect(navButton('previous').disabled).toBe(false);
        expect(navButton('next').disabled).toBe(true);
      });

      it('changes the previewed question, reloads it and marks its row', () => {
        const page = render();
        page.openPreview(question(5));
        fixture.detectChanges();

        navButton('next').click();
        fixture.detectChanges();
        expect(page.previewing()?.itemId).toBe(6);
        expect(page.markedId()).toBe(6);
        expect(host().querySelector('.preview-position')?.textContent).toContain('Pregunta 3 de 3');

        navButton('previous').click();
        navButton('previous').click();
        expect(page.previewing()?.itemId).toBe(4);
      });

      it('keeps the focus on a nav button when the clicked one reaches its edge', () => {
        const page = render();
        page.openPreview(question(5));
        fixture.detectChanges();

        page.stepPreview(1);
        fixture.detectChanges();

        expect(document.activeElement).toBe(navButton('previous'));
      });

      it('announces the position and the statement of the question it moves to', () => {
        const page = render();
        page.openPreview(question(4));
        fixture.detectChanges();

        navButton('next').click();
        fixture.detectChanges();

        const status = host().querySelector('.preview-position');
        expect(status?.getAttribute('role')).toBe('status');
        expect(status?.textContent).toContain('Pregunta 2 de 3');
        expect(status?.textContent).toContain(question(5).statement);
      });

      it('lands focus on the enabled opposite button in a page of two questions', () => {
        value.set(bankPage([question(4), question(5)]));
        const page = render();
        page.openPreview(question(4));
        fixture.detectChanges();

        navButton('next').click();
        fixture.detectChanges();
        expect(page.previewing()?.itemId).toBe(5);
        expect(navButton('previous').disabled).toBe(false);
        expect(document.activeElement).toBe(navButton('previous'));

        navButton('previous').click();
        fixture.detectChanges();
        expect(page.previewing()?.itemId).toBe(4);
        expect(navButton('next').disabled).toBe(false);
        expect(document.activeElement).toBe(navButton('next'));
      });

      it('does not move past the page', () => {
        const page = render();
        page.openPreview(question(6));

        page.stepPreview(1);

        expect(page.previewing()?.itemId).toBe(6);
      });

      it('does not page the list with the arrow keys while the panel is open', () => {
        value.set(bankPage([question(4), question(5)], 0, 30, 3));
        const page = render();
        page.openPreview(question(4));
        fixture.detectChanges();

        navButton('next').dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
        );

        expect(goToPage).not.toHaveBeenCalled();
        expect(page.previewing()?.itemId).toBe(4);
      });
    });

    it('a click on a row opens the panel instead of the editor', () => {
      value.set(bankPage([question(4)]));
      const page = render();

      table().rowClick.emit(question(4));

      expect(page.previewing()?.itemId).toBe(4);
    });

    it('"Ver" in the row menu opens the panel too, for keyboard users', () => {
      const page = render();

      page.onRowAction({ id: 'view', item: question(4) });

      expect(page.previewing()?.itemId).toBe(4);
    });

    it('retires a question from its row after the confirmation, and says so', () => {
      deleteItem.mockReturnValue(of(undefined));
      const page = render();
      page.openPreview(question(4));

      page.onRowAction({ id: 'discard', item: question(4) });
      expect(page.discarding()?.itemId).toBe(4);
      expect(deleteItem).not.toHaveBeenCalled();

      page.confirmDiscard();

      expect(deleteItem).toHaveBeenCalledWith(4);
      expect(page.previewing()).toBeNull();
      expect(categoryStub.reload).toHaveBeenCalled();
      expect(toastStub.success).toHaveBeenCalledWith('Pregunta dada de baja');
    });

    it('says a generic localized message when the retirement fails, not the raw text (UUID-013)', () => {
      deleteItem.mockReturnValue(throwError(() => new Error('El servicio no respondió')));
      const page = render();

      page.askDiscard(question(4));
      page.confirmDiscard();

      expect(toastStub.error).toHaveBeenCalledWith(
        'Ocurrió un error inesperado. Volvé a intentarlo en unos segundos.',
      );
      expect(toastStub.success).not.toHaveBeenCalled();
      expect(page.discardBusy()).toBe(false);
    });

    it('does not ask to retire another question while one is being retired', () => {
      deleteItem.mockReturnValue(new Observable<void>());
      const page = render();

      page.askDiscard(question(4));
      page.confirmDiscard();
      page.askDiscard(question(5));

      expect(page.discarding()).toBeNull();
    });

    it('opens the categories of the open question, closing its panel', () => {
      const page = render();
      page.openPreview(question(4));

      page.openCategories(question(4));

      expect(page.previewing()).toBeNull();
      expect(page.assigning()?.itemId).toBe(4);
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
  describe('the view and the frame of the bank', () => {
    beforeEach(() => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      try {
        localStorage.removeItem(VIEW_KEY);
      } catch {
        // Without storage the default view is used.
      }
    });

    it('shows the table by default and remembers the cards once chosen', () => {
      value.set(bankPage([question(2), question(1)]));
      const page = render();
      const host = fixture.nativeElement as HTMLElement;
      expect(page.viewMode()).toBe('list');
      expect(host.querySelector('app-theory-bank-table')).not.toBeNull();

      page.setViewMode('cards');
      fixture.detectChanges();

      expect(host.querySelector('app-theory-bank-cards')).not.toBeNull();
      expect(host.querySelector('app-theory-bank-table')).toBeNull();
      expect(localStorage.getItem(VIEW_KEY)).toBe('cards');
    });

    it('shows no counters on top of the bank', () => {
      render();

      expect((fixture.nativeElement as HTMLElement).querySelector('generic-stat')).toBeNull();
    });

    it('lists as many questions as fit the window, in as many columns as fit', () => {
      serviceStub.pageSizeMeasured.set(false);
      const page = render();

      page.onCapacity({ columns: 3, rows: 2, pageSize: 6 });

      expect(serviceStub.setPageSize).toHaveBeenLastCalledWith(6);
      expect(page.cardColumns()).toBe(3);
    });

    it('asks for a new size once the window settles, not on every step of a resize', () => {
      vi.useFakeTimers();
      const page = render();
      serviceStub.setPageSize.mockClear();

      page.onCapacity({ columns: 1, rows: 5, pageSize: 5 });
      page.onCapacity({ columns: 1, rows: 6, pageSize: 6 });
      expect(serviceStub.setPageSize).not.toHaveBeenCalled();

      vi.advanceTimersByTime(CAPACITY_DELAY_MS);
      expect(serviceStub.setPageSize.mock.calls).toEqual([[6]]);
      vi.useRealTimers();
    });

    it('never shows the questions of another course while the new one loads', () => {
      serviceStub.cohortId.set('course-1');
      value.set(bankPage([question(1)]));
      const page = render();
      expect(page.pageItems().length).toBe(1);

      serviceStub.cohortId.set('course-2');
      value.set(undefined);

      expect(page.pageItems()).toEqual([]);
    });

    it('says a one-letter search is too short, as the list keeps the last search', () => {
      const page = render();

      page.onSearchInput('a');
      fixture.detectChanges();

      expect(pageText()).toContain('Escribí al menos 2 letras para buscar.');
    });

    it('opens the categories as a dialog', () => {
      render();
      const button = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
          '.tab-header-actions button',
        ),
      ).find(candidate => candidate.textContent?.trim() === 'Categorías');

      expect(button?.getAttribute('aria-haspopup')).toBe('dialog');
      expect(button?.getAttribute('aria-expanded')).toBe('false');
    });

    it('has no tab bar of the theory challenges on top: the breadcrumb places it', () => {
      render();

      expect((fixture.nativeElement as HTMLElement).querySelector('app-theory-nav')).toBeNull();
    });
  });

  describe('HU110 - categories of the bank', () => {
    const signals: ItemCategory = {
      id: 7,
      name: 'Angular moderno – signals',
      itemCount: 8,
      parentId: null,
    };
    const subjects: ItemCategory = {
      id: 8,
      name: 'Angular moderno – subjects',
      itemCount: 1,
      parentId: null,
    };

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
      render();

      expect(
        table()
          .rows()
          .map(row => row['categories']),
      ).toEqual([signals.name, 'Sin categoría']);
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

      expect(page.createError()).toBe('Ya hay una categoría con ese nombre en el curso');
      expect(page.managerOpen()).toBe(true);
      expect(page.newCategoryName()).toBe('signals');
    });

    it('CA1 - a created category empties the field and is announced', () => {
      categoryStub.create.mockReturnValue(
        of({ id: 9, name: 'Signals', itemCount: 0, parentId: null }),
      );
      const page = render();
      page.newCategoryName.set('Signals');

      page.createCategory('Signals');

      expect(page.newCategoryName()).toBe('');
      expect(page.categoryStatus()).toBe('Se creó la categoría Signals');
    });

    describe('subcategories', () => {
      const java: ItemCategory = { id: 1, name: 'Java', itemCount: 5, parentId: null };
      const theory: ItemCategory = { id: 2, name: 'Teoría', itemCount: 2, parentId: 1 };
      const other: ItemCategory = { id: 3, name: 'SQL', itemCount: 1, parentId: null };

      const unprocessable = (detail: string): ApiError =>
        new ApiError(
          {
            type: 'about:blank',
            title: 'Unprocessable',
            status: 422,
            detail,
            instance: '/theoretical-challenge/item-categories',
            requestId: 'r2',
          },
          null,
        );

      it('lists only the first-level categories in the filter, counting their subcategories', () => {
        categories.set([other, theory, java]);
        const page = render();

        expect(page.categoryOptions().map(option => option.label)).toEqual([
          'Todas',
          'Sin categoría',
          'Java (5)',
          'SQL (1)',
        ]);
      });

      it('shows a filter of subcategories once a category with some is chosen', () => {
        categories.set([other, theory, java]);
        selectedCategory.set('1');
        const page = render();

        expect(page.selectedCategoryValue()).toBe('1');
        expect(page.subcategoryOptions().map(option => option.label)).toEqual([
          'Todas las subcategorías',
          'Teoría (2)',
        ]);
        expect(page.selectedSubcategoryValue()).toBe('ALL');
      });

      it('has no subcategory filter for a category without subcategories, or without a category', () => {
        categories.set([other, theory, java]);
        selectedCategory.set('3');
        expect(render().subcategoryOptions()).toEqual([]);
        selectedCategory.set(undefined);
        expect(render().subcategoryOptions()).toEqual([]);
      });

      it('filters by a subcategory keeping its parent chosen, and «Todas» goes back to the parent', () => {
        categories.set([other, theory, java]);
        selectedCategory.set('2');
        const page = render();

        expect(page.selectedCategoryValue()).toBe('1');
        expect(page.selectedSubcategoryValue()).toBe('2');

        page.onSubcategoryChange('ALL');
        expect(filterByCategory).toHaveBeenLastCalledWith('1');
        page.onSubcategoryChange('2');
        expect(filterByCategory).toHaveBeenLastCalledWith('2');
      });

      it('creates a subcategory in its parent and closes its form', () => {
        categoryStub.create.mockReturnValue(of(theory));
        const page = render();
        page.addingToId.set(1);
        page.childName.set('Teoría');

        page.createSubcategory({ parentId: 1, name: 'Teoría' });

        expect(categoryStub.create).toHaveBeenCalledWith('Teoría', 1);
        expect(page.addingToId()).toBeNull();
        expect(page.childName()).toBe('');
      });

      it('keeps the form open and says the limit of 20 subcategories (422)', () => {
        categoryStub.create.mockReturnValue(
          throwError(() => unprocessable('name: item.category.subcategory_limit_reached')),
        );
        const page = render();
        page.addingToId.set(1);

        page.createSubcategory({ parentId: 1, name: 'Otra' });

        expect(page.childError()).toBe('Una categoría puede tener hasta 20 subcategorías.');
        expect(page.addingToId()).toBe(1);
      });

      it('says a subcategory cannot have subcategories (422 on parent_id)', () => {
        categoryStub.create.mockReturnValue(
          throwError(() => unprocessable('parent_id: item.category.too_deep')),
        );
        const page = render();

        page.createSubcategory({ parentId: 2, name: 'Hija' });

        expect(page.childError()).toBe(
          'Una subcategoría no puede tener subcategorías: solo hay un nivel.',
        );
      });

      it('says a repeated name among siblings (409)', () => {
        categoryStub.create.mockReturnValue(
          throwError(() => conflict('name: item.category.name_taken')),
        );
        const page = render();

        page.createSubcategory({ parentId: 1, name: 'Teoría' });

        expect(page.childError()).toBe('Ya hay una categoría con ese nombre en el curso');
      });

      it('warns that deleting a category also deletes its subcategories, and how many', () => {
        categories.set([java, theory, { ...theory, id: 4, name: 'Práctica' }, other]);
        const page = render();

        page.deleting.set(java);
        expect(page.deleteMessage()).toContain('También se borran sus 2 subcategorías');

        page.deleting.set(other);
        expect(page.deleteMessage()).not.toContain('subcategorías');
      });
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
      const item = { ...question(4), categories: [{ id: 7, name: signals.name }] };
      value.set(bankPage([item]));
      categoryStub.assign.mockReturnValue(of([]));
      const page = render();

      page.onRowAction({ id: 'categories', item });
      expect(page.assigning()?.itemId).toBe(4);
      expect(page.assignedIds()).toEqual([7]);

      page.assignedIds.set([7, 8]);
      page.saveAssignment();

      expect(categoryStub.assign).toHaveBeenCalledWith(4, [7, 8]);
      expect(page.assigning()).toBeNull();
      expect(reload).toHaveBeenCalled();
    });

    it('titles the categories dialog without the internal number of the question', () => {
      categories.set([signals, subjects]);
      const item = question(4);
      value.set(bankPage([item]));
      const page = render();

      page.onRowAction({ id: 'categories', item });
      fixture.detectChanges();

      expect(pageText()).toContain('Categorías de la pregunta');
      expect(pageText()).not.toContain('pregunta #4');
    });

    it('ERR-059 - a failed deletion is announced with our own copy, not the server text', () => {
      categoryStub.delete.mockReturnValue(
        throwError(() => conflict('id: item.category.still_in_use')),
      );
      const page = render();
      page.deleting.set(subjects);

      page.deleteCategory();

      expect(page.categoryStatus()).toBe('No pudimos eliminar la categoría. Volvé a intentar.');
      expect(page.categoryStatus()).not.toContain('item.category.still_in_use');
    });

    it('ERR-060 - a rejected assignment that names no category field falls back to our copy', () => {
      categories.set([signals, subjects]);
      const item = { ...question(4), categories: [{ id: 7, name: signals.name }] };
      value.set(bankPage([item]));
      // The refusal names a field the drawer has no input for, so no specific text applies.
      categoryStub.assign.mockReturnValue(
        throwError(() => conflict('name: item.category.name_taken')),
      );
      const page = render();

      page.onRowAction({ id: 'categories', item });
      page.saveAssignment();

      expect(page.assignError()).toBe(
        'No se pudieron actualizar las categorías de la pregunta. Revisá la selección e intentá de nuevo.',
      );
    });

    it('ERR-060 - a rejected assignment of a cataloged code shows its own text, not the raw one', () => {
      categories.set([signals, subjects]);
      const item = { ...question(4), categories: [{ id: 7, name: signals.name }] };
      value.set(bankPage([item]));
      categoryStub.assign.mockReturnValue(
        throwError(() => conflict('category_ids: item.category.too_many')),
      );
      const page = render();

      page.onRowAction({ id: 'categories', item });
      page.saveAssignment();

      expect(page.assignError()).toBe('Una pregunta puede estar en hasta 20 categorías');
      expect(page.assignError()).not.toContain('item.category.too_many');
    });

    it('ERR-061 - a name refusal the catalog covers shows its own text, never the server one', () => {
      categoryStub.create.mockReturnValue(
        throwError(() => conflict('name: item.category.name_taken')),
      );
      const page = render();
      page.managerOpen.set(true);

      page.createCategory('signals');

      expect(page.createError()).toBe('Ya hay una categoría con ese nombre en el curso');
      expect(page.createError()).not.toContain('item.category.name_taken');
    });

    it('ERR-061 - a name failure the catalog does not cover falls back to our copy', () => {
      // The refusal names another field, so there is no specific text for the name to show.
      categoryStub.create.mockReturnValue(
        throwError(() => conflict('statement: item.statement.required')),
      );
      const page = render();
      page.managerOpen.set(true);

      page.createCategory('signals');

      expect(page.createError()).toBe('No pudimos guardar la categoría. Volvé a intentar.');
    });
  });
});
