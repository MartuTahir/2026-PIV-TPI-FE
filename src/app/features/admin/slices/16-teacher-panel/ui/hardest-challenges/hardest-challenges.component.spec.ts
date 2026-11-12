import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GenericTableRow } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { HARDEST_CHALLENGES_PAGE_SIZE, InsightStatus } from '../../data-access/course-insights';
import { TeacherPanelHardestChallengesComponent } from './hardest-challenges.component';

const challenge = (index: number, title = `Desafío ${index}`): GenericTableRow => ({
  id: `${index}`,
  challenge: title,
  failureRate: `${90 - index} %`,
  approvalRate: `${10 + index} %`,
  students: 20 + index,
  avgTime: '12 min 34 s',
});

describe('TeacherPanelHardestChallengesComponent', () => {
  let fixture: ComponentFixture<TeacherPanelHardestChallengesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelHardestChallengesComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelHardestChallengesComponent);
  });

  function show(status: InsightStatus, rows: GenericTableRow[] = []): void {
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('rows', rows);
    fixture.detectChanges();
  }

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (element().textContent ?? '').replace(/\s+/g, ' ');
  const headers = (): string[] =>
    Array.from(element().querySelectorAll('thead th')).map(th =>
      (th.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  const firstCells = (): string[] =>
    Array.from(element().querySelectorAll('tbody tr')).map(tr =>
      (tr.querySelector('td')?.textContent ?? '').trim(),
    );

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

  it('hardestChallenges_moreChallengesThanAPage_showsOnlyTheWorstOnesFirst', () => {
    // GIVEN
    const rows = Array.from({ length: HARDEST_CHALLENGES_PAGE_SIZE + 3 }, (_, index) =>
      challenge(index),
    );

    // WHEN
    show('ready', rows);

    // THEN: the rest are a page away, not a longer screen
    expect(firstCells().length).toBe(HARDEST_CHALLENGES_PAGE_SIZE);
    expect(firstCells()[0]).toBe('Desafío 0');
  });

  it('hardestChallenges_table_hasACaptionForScreenReaders', () => {
    // GIVEN / WHEN
    show('ready', [challenge(0)]);

    // THEN
    const table = element().querySelector('table');
    const named =
      (table?.querySelector('caption')?.textContent ?? '') +
      (table?.getAttribute('aria-label') ?? '');
    expect(named).toContain('Desafíos del curso ordenados del más difícil al más fácil');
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
});
