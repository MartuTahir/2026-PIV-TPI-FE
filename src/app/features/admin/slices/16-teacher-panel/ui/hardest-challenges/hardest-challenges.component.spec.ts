import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericPagination, GenericSelect, GenericTableRow } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { InsightStatus } from '../../data-access/course-insights';
import { TeacherPanelHardestChallengesComponent } from './hardest-challenges.component';

/** A challenge as `toChallengeRows` gives it: the numbers to sort by and the words to show. */
const challenge = (index: number, title = `Desafío ${index}`): GenericTableRow => ({
  id: `${index}`,
  challenge: title,
  failureRate: 90 - index,
  failureRateText: `${90 - index} %`,
  approvalRate: 10 + index,
  approvalRateText: `${10 + index} %`,
  students: 20 + index,
  studentsText: 20 + index,
  avgTime: 754,
  avgTimeText: '12 min 34 s',
});

/** A challenge with the figures given, to tell the order of a number from the order of its text. */
const withFailure = (title: string, failureRate: number): GenericTableRow => ({
  ...challenge(0, title),
  id: title,
  failureRate,
  failureRateText: `${failureRate} %`,
});

const manyChallenges = (count: number): GenericTableRow[] =>
  Array.from({ length: count }, (_, index) => challenge(index));

describe('TeacherPanelHardestChallengesComponent', () => {
  let fixture: ComponentFixture<TeacherPanelHardestChallengesComponent>;

  beforeEach(async () => {
    // The view and the page size are remembered: every spec starts from a first visit.
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [TeacherPanelHardestChallengesComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelHardestChallengesComponent);
  });

  afterEach(() => localStorage.clear());

  function show(status: InsightStatus, rows: GenericTableRow[] = []): void {
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('rows', rows);
    fixture.detectChanges();
  }

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const oneLine = (node: Element | null | undefined): string =>
    (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const text = (): string => oneLine(element());
  const headers = (): string[] =>
    Array.from(element().querySelectorAll('thead th')).map(th => oneLine(th));
  const firstCells = (): string[] =>
    Array.from(element().querySelectorAll('tbody tr')).map(tr => oneLine(tr.querySelector('td')));

  /** The name of every card on screen, in order. */
  const cardNames = (): string[] =>
    Array.from(element().querySelectorAll('.challenge-cards .challenge-name')).map(oneLine);

  /** Types in the search field. */
  function search(value: string): void {
    const input = element().querySelector<HTMLInputElement>('generic-search-field input');
    if (!input) {
      throw new Error('Search field not found');
    }
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  /** Clicks a header of the table to sort by it. */
  function sortBy(header: string): void {
    const button = Array.from(
      element().querySelectorAll<HTMLButtonElement>('thead th button'),
    ).find(candidate => oneLine(candidate).startsWith(header));
    if (!button) {
      throw new Error(`Header ${header} not found`);
    }
    button.click();
    fixture.detectChanges();
  }

  /** Picks a view with the toggle of the kit, by its label. */
  function pickView(label: string): void {
    const button = Array.from(
      element().querySelectorAll<HTMLButtonElement>('generic-view-toggle button'),
    ).find(candidate => oneLine(candidate).includes(label));
    if (!button) {
      throw new Error(`View ${label} not found`);
    }
    button.click();
    fixture.detectChanges();
  }

  const pagination = (): GenericPagination =>
    fixture.debugElement.query(By.directive(GenericPagination))
      .componentInstance as GenericPagination;

  it('hardestChallenges_ready_listsTheTitleTheRatesAndTheAverageTime', () => {
    // GIVEN / WHEN
    show('ready', [challenge(0, 'Recursividad I'), challenge(1, 'Punteros')]);

    // THEN: worst first, as the rows were given
    expect(text()).toContain('Desafíos más difíciles del curso');
    expect(headers().map(header => header.split(' ')[0])).toEqual([
      'Desafío',
      'Reprobación',
      'Aprobación',
      'Alumnos',
      'Tiempo',
    ]);
    expect(firstCells()).toEqual(['Recursividad I', 'Punteros']);
    const firstRow = element().querySelector('tbody tr')?.textContent ?? '';
    expect(firstRow).toContain('90 %');
    expect(firstRow).toContain('10 %');
    expect(firstRow).toContain('20');
    expect(firstRow).toContain('12 min 34 s');
  });

  describe('page size', () => {
    it('hardestChallenges_pageSize_startsAtTheDenseSizeOfTheOtherTables', () => {
      // GIVEN / WHEN: 25 challenges
      show('ready', manyChallenges(25));

      // THEN: twenty on the first page and the pager says how many there are
      expect(firstCells().length).toBe(20);
      expect(firstCells()[0]).toBe('Desafío 0');
      expect(pagination().total()).toBe(25);
      expect(pagination().pageSize()).toBe(20);
    });

    it('hardestChallenges_nextPage_showsTheRest', () => {
      // GIVEN
      show('ready', manyChallenges(25));

      // WHEN
      Array.from(element().querySelectorAll<HTMLButtonElement>('generic-pagination button'))
        .find(button => button.getAttribute('aria-label') === 'Página siguiente')
        ?.click();
      fixture.detectChanges();

      // THEN
      expect(firstCells()).toEqual([20, 21, 22, 23, 24].map(index => `Desafío ${index}`));
    });

    it('hardestChallenges_anotherPageSize_isUsedAndRemembered', () => {
      // GIVEN
      show('ready', manyChallenges(25));

      // WHEN: the teacher picks five per page
      fixture.debugElement
        .query(By.directive(GenericPagination))
        .triggerEventHandler('pageSizeChange', 5);
      fixture.detectChanges();

      // THEN: five rows, on the first page, and the choice survives a reload
      expect(firstCells()).toEqual([0, 1, 2, 3, 4].map(index => `Desafío ${index}`));
      const stored = Object.entries(localStorage).find(([key]) =>
        key.includes('teacherPanel.challenges'),
      );
      expect(stored?.[1]).toBe('5');
    });
  });

  describe('sort', () => {
    it('hardestChallenges_noSortChosen_keepsTheHardestFirst', () => {
      // GIVEN / WHEN
      show('ready', [withFailure('Medio', 40), withFailure('Duro', 80), withFailure('Fácil', 10)]);

      // THEN: the order the rows came in
      expect(firstCells()).toEqual(['Medio', 'Duro', 'Fácil']);
    });

    it('hardestChallenges_sortByFailureRate_ordersByTheNumberNotByTheText', () => {
      // GIVEN: "9 %" is over "10 %" and "100 %" as text, and under them as numbers
      show('ready', [withFailure('A', 100), withFailure('B', 9), withFailure('C', 10)]);

      // WHEN
      sortBy('Reprobación');

      // THEN: ascending by number
      expect(firstCells()).toEqual(['B', 'C', 'A']);

      // WHEN: the same header again
      sortBy('Reprobación');

      // THEN: descending
      expect(firstCells()).toEqual(['A', 'C', 'B']);
    });

    it('hardestChallenges_sortByChallenge_ordersByTitle', () => {
      // GIVEN
      show('ready', [withFailure('Punteros', 50), withFailure('Arreglos', 40)]);

      // WHEN
      sortBy('Desafío');

      // THEN
      expect(firstCells()).toEqual(['Arreglos', 'Punteros']);
    });

    it('hardestChallenges_sortWithPages_sortsTheWholeListBeforeCuttingIt', () => {
      // GIVEN: 25 challenges, the easiest last
      show('ready', manyChallenges(25));

      // WHEN: sorted by failure rate, lowest first
      sortBy('Reprobación');

      // THEN: the first page has the lowest ones of the whole list, not of the first page
      expect(firstCells()[0]).toBe('Desafío 24');
      expect(firstCells().length).toBe(20);
    });
  });

  describe('search', () => {
    it('hardestChallenges_search_keepsTheChallengesWhoseTitleMatchesWithNoRegardForCaseOrAccents', () => {
      // GIVEN
      show('ready', [
        challenge(0, 'Recursión simple'),
        challenge(1, 'Punteros'),
        challenge(2, 'RECURSIVIDAD doble'),
      ]);

      // WHEN
      search('recurs');

      // THEN
      expect(firstCells()).toEqual(['Recursión simple', 'RECURSIVIDAD doble']);
      expect(pagination().total()).toBe(2);
    });

    it('hardestChallenges_search_looksAtTheTitleAndNotAtTheFigures', () => {
      // GIVEN: 90 is the failure rate of the first one
      show('ready', [challenge(0, 'Punteros'), challenge(1, 'Arreglos')]);

      // WHEN
      search('90');

      // THEN
      expect(text()).toContain('Ningún desafío coincide');
    });

    it('hardestChallenges_searchWithNoMatch_saysSoAndDrawsNoTableNorPager', () => {
      // GIVEN
      show('ready', [challenge(0, 'Punteros')]);

      // WHEN
      search('xyz');

      // THEN
      expect(text()).toContain('Ningún desafío coincide');
      expect(text()).toContain('Probá con otro nombre o limpiá la búsqueda.');
      expect(element().querySelector('table')).toBeNull();
      expect(element().querySelector('generic-pagination')).toBeNull();
    });

    it('hardestChallenges_search_startsAgainFromTheFirstPage', () => {
      // GIVEN: on the second of two pages
      show('ready', manyChallenges(25));
      Array.from(element().querySelectorAll<HTMLButtonElement>('generic-pagination button'))
        .find(button => button.getAttribute('aria-label') === 'Página siguiente')
        ?.click();
      fixture.detectChanges();
      expect(firstCells().length).toBe(5);

      // WHEN: a search that matches all but the page is gone
      search('Desafío');

      // THEN: back on the first page
      expect(firstCells()[0]).toBe('Desafío 0');
    });
  });

  describe('view', () => {
    it('hardestChallenges_firstVisit_isAListThatCanBeSwitchedToCards', () => {
      // GIVEN / WHEN
      show('ready', [challenge(0, 'Recursividad I')]);

      // THEN
      const labels = Array.from(element().querySelectorAll('generic-view-toggle button')).map(
        oneLine,
      );
      expect(labels.some(label => label.includes('Lista'))).toBe(true);
      expect(labels.some(label => label.includes('Tarjetas'))).toBe(true);
      expect(element().querySelector('table')).not.toBeNull();
      expect(element().querySelector('.challenge-cards')).toBeNull();
    });

    it('hardestChallenges_cards_drawOneCardPerChallengeWithItsFourFigures', () => {
      // GIVEN
      show('ready', [challenge(0, 'Recursividad I'), challenge(1, 'Punteros')]);

      // WHEN
      pickView('Tarjetas');

      // THEN: no table, a card each, in the order they came in
      expect(element().querySelector('table')).toBeNull();
      expect(cardNames()).toEqual(['Recursividad I', 'Punteros']);
      const first = element().querySelector('.challenge-cards li');
      const figures = Array.from(first?.querySelectorAll('.challenge-figure') ?? []).map(oneLine);
      expect(figures).toEqual([
        'Reprobación 90 %',
        'Aprobación 10 %',
        'Alumnos 20',
        'Tiempo promedio 12 min 34 s',
      ]);
    });

    it('hardestChallenges_cards_haveTheSameHelpAsTheColumns', () => {
      // GIVEN
      show('ready', [challenge(0, 'Recursividad I')]);

      // WHEN
      pickView('Tarjetas');

      // THEN: one named help button per figure
      const names = Array.from(element().querySelectorAll('.challenge-cards button.trigger')).map(
        button => button.getAttribute('aria-label'),
      );
      expect(names).toEqual([
        'Qué muestra la tarjeta Reprobación',
        'Qué muestra la tarjeta Aprobación',
        'Qué muestra la tarjeta Alumnos',
        'Qué muestra la tarjeta Tiempo promedio',
      ]);
    });

    it('hardestChallenges_viewPicked_isRememberedForTheNextVisit', () => {
      // GIVEN
      show('ready', [challenge(0, 'Recursividad I')]);

      // WHEN
      pickView('Tarjetas');

      // THEN: a new instance starts on the cards
      expect(localStorage.getItem('tpi.view.admin.teacherPanel.challenges')).toBe('cards');
      const next = TestBed.createComponent(TeacherPanelHardestChallengesComponent);
      next.componentRef.setInput('status', 'ready');
      next.componentRef.setInput('rows', [challenge(0, 'Recursividad I')]);
      next.detectChanges();
      expect((next.nativeElement as HTMLElement).querySelector('.challenge-cards')).not.toBeNull();
    });

    it('hardestChallenges_cards_followTheSearchAndThePages', () => {
      // GIVEN: 25 challenges as cards
      show('ready', manyChallenges(25));
      pickView('Tarjetas');

      // THEN: twenty on the first page
      expect(cardNames().length).toBe(20);

      // WHEN: the teacher searches
      search('Desafío 2');

      // THEN: "Desafío 2", "Desafío 20".."Desafío 24"
      expect(cardNames()).toEqual([
        'Desafío 2',
        'Desafío 20',
        'Desafío 21',
        'Desafío 22',
        'Desafío 23',
        'Desafío 24',
      ]);
      expect(pagination().total()).toBe(6);
    });

    it('hardestChallenges_cards_canBeSortedFromTheSelectThatReplacesTheHeaders', () => {
      // GIVEN
      show('ready', [withFailure('A', 100), withFailure('B', 9), withFailure('C', 10)]);
      pickView('Tarjetas');
      const select = fixture.debugElement.query(By.directive(GenericSelect));
      const optionLabels = (select.componentInstance as GenericSelect)
        .options()
        .map(option => option.label);
      expect(optionLabels[0]).toBe('Más difíciles primero');
      expect(optionLabels).toContain('Reprobación: de menor a mayor');
      expect(optionLabels).toContain('Desafío: de A a Z');

      // WHEN
      select.triggerEventHandler('valueChange', 'failureRate:asc');
      fixture.detectChanges();

      // THEN: by number, lowest first
      expect(cardNames()).toEqual(['B', 'C', 'A']);

      // WHEN: back to the order they came in
      select.triggerEventHandler('valueChange', 'default');
      fixture.detectChanges();

      // THEN
      expect(cardNames()).toEqual(['A', 'B', 'C']);
    });

    it('hardestChallenges_list_hasNoSortSelectBecauseItsHeadersSort', () => {
      // GIVEN / WHEN
      show('ready', [challenge(0)]);

      // THEN
      expect(element().querySelector('.challenges-sort')).toBeNull();
    });

    it('hardestChallenges_switchingView_dropsTheSortSoTheTableNeverSortsWithoutAnArrow', () => {
      // GIVEN: sorted in the table
      show('ready', [withFailure('A', 100), withFailure('B', 9), withFailure('C', 10)]);
      sortBy('Reprobación');
      expect(firstCells()).toEqual(['B', 'C', 'A']);

      // WHEN: to the cards and back
      pickView('Tarjetas');
      pickView('Lista');

      // THEN: the order they came in
      expect(firstCells()).toEqual(['A', 'B', 'C']);
    });
  });

  it('hardestChallenges_table_hasACaptionForScreenReaders', () => {
    // GIVEN / WHEN
    show('ready', [challenge(0)]);

    // THEN
    const table = element().querySelector('table');
    const named =
      (table?.querySelector('caption')?.textContent ?? '') +
      (table?.getAttribute('aria-label') ?? '');
    expect(named).toContain('Desafíos del curso, por defecto del más difícil al más fácil');
  });

  it('hardestChallenges_empty_saysThereIsNoDataAndDrawsNoTable', () => {
    // GIVEN / WHEN
    show('empty');

    // THEN
    expect(text()).toContain('Todavía no hay datos de este curso');
    expect(element().querySelector('table')).toBeNull();
  });

  it('hardestChallenges_errorAndRetry_asksThePageToReadAgain', () => {
    // GIVEN
    let retries = 0;
    fixture.componentInstance.retry.subscribe(() => (retries += 1));
    show('error');

    // WHEN
    Array.from(element().querySelectorAll('button'))
      .find(button => (button.textContent ?? '').includes('Reintentar'))
      ?.click();

    // THEN
    expect(text()).toContain('No se pudo cargar este bloque');
    expect(element().querySelector('table')).toBeNull();
    expect(retries).toBe(1);
  });

  it('hardestChallenges_forbidden_showsTheAccessState', () => {
    // GIVEN / WHEN
    show('forbidden');

    // THEN
    expect(text()).toContain('Sin acceso a estos datos');
    expect(element().querySelector('table')).toBeNull();
  });

  it('hardestChallenges_noneQualifies_saysNoneStandsOutAndNamesTheMinimumOfStudents', () => {
    // GIVEN
    fixture.componentRef.setInput('noneQualify', true);

    // WHEN
    show('empty');

    // THEN
    expect(text()).toContain('Ningún desafío se destaca por su dificultad');
    expect(text()).toContain('al menos 5 alumnos');
    expect(text()).not.toContain('Todavía no hay datos de este curso');
  });

  it('hardestChallenges_courseWithoutData_keepsTheGenericEmptyState', () => {
    // GIVEN / WHEN
    show('empty');

    // THEN
    expect(text()).toContain('Todavía no hay datos de este curso');
    expect(text()).not.toContain('se destaca');
  });
});
