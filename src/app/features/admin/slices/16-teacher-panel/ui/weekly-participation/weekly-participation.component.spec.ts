import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericChart, GenericStat, GenericTooltip } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { InsightStatus, WeekRowView } from '../../data-access/course-insights';
import { TeacherPanelWeeklyParticipationComponent } from './weekly-participation.component';

/** A week as the block reads it, with the labels the page builds from its Monday. */
const week = (
  monday: string,
  activeStudents: number | null,
  attempts: number | null,
  pace: number | null,
  partial = false,
): WeekRowView => {
  const [year, month, day] = monday.split('-');
  return {
    week: monday,
    label: `${day}/${month}/${year}`,
    shortLabel: `${day}/${month}`,
    activeStudents,
    attempts,
    pace,
    partial,
  };
};

/** Two full weeks and the week in progress, which has the highest pace and unknown attempts. */
const WEEKS: WeekRowView[] = [
  week('2026-10-26', 6, 30, 2),
  week('2026-11-02', 0, 0, null),
  week('2026-11-09', 4, null, 1.5, true),
];

/** Three full weeks with every figure, so each card can be compared against the week before. */
const FULL_WEEKS: WeekRowView[] = [
  week('2026-10-19', 3, 9, 1),
  week('2026-10-26', 6, 30, 2),
  week('2026-11-02', 9, 30, 1.5),
];

/** The twelve weeks of the usual period, the last one in progress. */
const TWELVE_WEEKS: WeekRowView[] = [
  '2026-08-24',
  '2026-08-31',
  '2026-09-07',
  '2026-09-14',
  '2026-09-21',
  '2026-09-28',
  '2026-10-05',
  '2026-10-12',
  '2026-10-19',
  '2026-10-26',
  '2026-11-02',
  '2026-11-09',
].map((monday, index, all) => week(monday, index + 1, index * 2, 1, index === all.length - 1));

describe('TeacherPanelWeeklyParticipationComponent', () => {
  let fixture: ComponentFixture<TeacherPanelWeeklyParticipationComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelWeeklyParticipationComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelWeeklyParticipationComponent);
  });

  /** Shows the block; the size of the course is only told when a test is about it. */
  function show(
    status: InsightStatus,
    weeks: WeekRowView[] = [],
    totalStudents: number | null = null,
  ): void {
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('weeks', weeks);
    fixture.componentRef.setInput('totalStudents', totalStudents);
    fixture.detectChanges();
  }

  const oneLine = (node: Element | null | undefined): string =>
    (node?.textContent ?? '').replace(/\s+/g, ' ').trim();

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (element().textContent ?? '').replace(/\s+/g, ' ');

  /** Every chart of the kit on screen, in the order they are drawn. */
  const charts = (): GenericChart[] =>
    fixture.debugElement
      .queryAll(By.directive(GenericChart))
      .map(found => found.componentInstance as GenericChart);

  /** The line with the active students of every week. */
  const chart = (): GenericChart | undefined => charts().find(found => found.type() === 'line');

  /** The donut with the share of the course that took part in the last full week. */
  const donut = (): GenericChart | undefined => charts().find(found => found.type() === 'donut');

  /** The legend of the donut (`.tpi-chart-label` of GenericChart), in the order it is drawn. */
  const donutLegend = (): string[] =>
    Array.from(element().querySelectorAll('.weekly-donut .tpi-chart-label')).map(oneLine);

  /** The number in the centre of the donut (`.tpi-chart-total` of GenericChart). */
  const donutTotal = (): string =>
    oneLine(element().querySelector('.weekly-donut .tpi-chart-total'));

  /** The line as a screen reader announces it: the name of the group that wraps it. */
  const chartName = (): string =>
    element().querySelector('.weekly-chart[role="group"]')?.getAttribute('aria-label') ?? '';

  /** The buttons of the view selector of a chart (`generic-segmented`), by what they say. */
  const viewButtons = (chartHost: string): HTMLButtonElement[] =>
    Array.from(
      element().querySelectorAll<HTMLButtonElement>(`${chartHost} generic-segmented button`),
    );

  /** Picks a view of the selector of a chart, by its label. */
  const pickView = (chartHost: string, label: string): void => {
    viewButtons(chartHost)
      .find(button => oneLine(button) === label)
      ?.click();
    fixture.detectChanges();
  };

  /** The rows of the table of a chart, cell by cell. */
  const tableRows = (chartHost: string): string[][] =>
    Array.from(element().querySelectorAll(`${chartHost} tbody tr`)).map(row =>
      Array.from(row.querySelectorAll('td')).map(oneLine),
    );

  /** The labels drawn under the points of the line (`.tpi-chart-label` of GenericChart). */
  const chartLabels = (): string[] =>
    Array.from(element().querySelectorAll('.weekly-chart .tpi-chart-label')).map(oneLine);

  /** The cards of the last full week, in the order they are on screen. */
  const cards = (): HTMLElement[] =>
    Array.from(element().querySelectorAll<HTMLElement>('.last-week-cards > li'));

  /**
   * Label, value and change of every card, as the kit draws them: `.tpi-k` is the label, `.tpi-v`
   * the line of the value and `.tpi-of` the muted suffix beside it, where the change goes.
   */
  const cardFigures = (): string[][] =>
    cards().map(card => {
      const change = oneLine(card.querySelector('.tpi-v .tpi-of'));
      const valueLine = oneLine(card.querySelector('.tpi-v'));
      const value = change === '' ? valueLine : valueLine.slice(0, -change.length).trim();
      return [oneLine(card.querySelector('.tpi-k')), value, change];
    });

  /** The cards of the kit that frame something: with data none, without it the one of the state. */
  const sectionCards = (): HTMLElement[] =>
    Array.from(element().querySelectorAll<HTMLElement>('generic-section-card'));

  describe('line of every week', () => {
    it('chart_ready_drawsTheActiveStudentsOfEveryWeekAsALine', () => {
      // GIVEN / WHEN
      show('ready', WEEKS);

      // THEN: a weekly series, oldest first, with a week of no activity kept as zero
      expect(chart()?.type()).toBe('line');
      // The line leaves the room of its caption in the height of its block, 292 px in all.
      expect(chart()?.height()).toBe(239);
      expect(chart()?.data()).toEqual([
        { label: '26/10', value: 6 },
        { label: '02/11', value: 0 },
        { label: '09/11', value: 4 },
      ]);
    });

    it('chart_twelveWeeks_labelsEveryWeekWithItsDayAndMonth', () => {
      // GIVEN / WHEN: the usual period, whose long dates left most weeks without a label
      show('ready', TWELVE_WEEKS);

      // THEN: tilted, so the twelve fit; no year, and the week in progress like the others
      expect(chart()?.labelMode()).toBe('rotate');
      expect(chartLabels()).toEqual([
        '24/08',
        '31/08',
        '07/09',
        '14/09',
        '21/09',
        '28/09',
        '05/10',
        '12/10',
        '19/10',
        '26/10',
        '02/11',
        '09/11',
      ]);
    });

    it('chart_caption_saysWhatItDrawsAndTheDaysItGoesFromAndToWithTheirYear', () => {
      // GIVEN / WHEN
      show('ready', TWELVE_WEEKS);

      // THEN: it is the title of the chart, and where the year of the short labels is read
      expect(chart()?.caption()).toBe('Alumnos activos por semana · 24/08/2026 – 09/11/2026');
      expect(oneLine(element().querySelector('.weekly-chart figcaption'))).toBe(
        'Alumnos activos por semana · 24/08/2026 – 09/11/2026',
      );
    });

    it('chart_name_announcesEveryWeekByItsFullDateAndThePartialOneInWords', () => {
      // GIVEN / WHEN
      show('ready', WEEKS);

      // THEN: the text alternative of the line never uses the short labels
      expect(chartName()).toBe(
        'Alumnos activos por semana: 26/10/2026 6, 02/11/2026 0, 09/11/2026 (parcial) 4',
      );
      expect(element().querySelector('.weekly-chart[role="group"] generic-chart')).not.toBeNull();
    });

    it('chart_viewSelector_offersTheLineTheOtherDrawingsAndTheAccessibleTable', () => {
      // GIVEN / WHEN
      show('ready', WEEKS);

      // THEN: the heading names the block and the selector is the one of the dashboards
      expect(oneLine(element().querySelector('.weekly-chart [role="heading"]'))).toBe(
        'Participación semanal',
      );
      expect(viewButtons('.weekly-chart').map(oneLine)).toEqual([
        'Línea',
        'Torta',
        'Barras',
        'Horizontal',
        'Tabla accesible',
      ]);
    });

    it('chart_accessibleTable_listsEveryWeekByItsFullDateAndTheActiveStudentsOfIt', () => {
      // GIVEN
      show('ready', WEEKS);

      // WHEN
      pickView('.weekly-chart', 'Tabla accesible');

      // THEN: the full date and the partial week said in words, which the short labels cannot say
      expect(Array.from(element().querySelectorAll('.weekly-chart thead th')).map(oneLine)).toEqual(
        ['Semana', 'Alumnos activos'],
      );
      expect(tableRows('.weekly-chart')).toEqual([
        ['26/10/2026', '6'],
        ['02/11/2026', '0'],
        ['09/11/2026 (parcial)', '4'],
      ]);
      expect(element().querySelector('.weekly-chart generic-chart')).toBeNull();
    });

    it('chart_accessibleTable_keepsToTheHeightOfTheLineAndScrollsInsideIt', () => {
      // GIVEN the twelve weeks of the usual period
      show('ready', TWELVE_WEEKS);

      // WHEN
      pickView('.weekly-chart', 'Tabla accesible');

      // THEN: all of them are in the table, in a box as tall as the line, so the blocks under it
      // do not jump when the view changes
      expect(tableRows('.weekly-chart').length).toBe(TWELVE_WEEKS.length);
      expect(
        element().querySelector<HTMLElement>('.weekly-chart .tpi-table-wrap')?.style.maxHeight,
      ).toBe('292px');
    });

    it('chart_partialWeek_isDrawnLikeTheOthersWithNoMarkNorNoteOnThePage', () => {
      // GIVEN / WHEN: the last week of the period is partial
      show('ready', WEEKS, 14);

      // THEN: only the name the line is announced with tells it apart
      expect(chartLabels()).toEqual(['26/10', '02/11', '09/11']);
      expect(text()).not.toContain('parcial');
      expect(text()).not.toContain('*');
      expect(element().querySelector('.weekly p:not(.tpi-sr-only), .weekly-note')).toBeNull();
      expect(charts().some(found => found.caption().includes('parcial'))).toBe(false);
      expect(chartName()).toContain('09/11/2026 (parcial) 4');
    });

    it('chart_ready_hasNoTableNorDetailBesideItUntilTheTableViewIsPicked', () => {
      // GIVEN / WHEN
      show('ready', WEEKS);

      // THEN
      expect(element().querySelector('table, generic-table, generic-disclosure')).toBeNull();
      expect(text()).not.toContain('detalle');
    });
  });

  describe('donut of the last full week', () => {
    it('donut_sizeOfTheCourseKnown_splitsItIntoWhoTookPartAndWhoDidNot', () => {
      // GIVEN / WHEN: 14 students in the course, 9 of them active in the last full week
      show('ready', FULL_WEEKS, 14);

      // THEN: two named slices, in the accent of the line and in a neutral of the theme
      expect(donut()?.data()).toEqual([
        { label: 'Con actividad', value: 9, color: 'var(--accent-primary-fill)' },
        { label: 'Sin actividad', value: 5, color: 'var(--text-muted)' },
      ]);
      expect(donut()?.height()).toBeUndefined();
    });

    it('donut_viewSelector_offersTheDrawingsAndTheTableWithWhoTookPartAndWhoDidNot', () => {
      // GIVEN: 14 students in the course, 9 of them active in the last full week
      show('ready', FULL_WEEKS, 14);

      // THEN: the heading names the week and the selector is the one of the dashboards
      expect(oneLine(element().querySelector('.weekly-donut [role="heading"]'))).toBe(
        'Última semana completa',
      );
      expect(viewButtons('.weekly-donut').map(oneLine)).toEqual([
        'Torta',
        'Barras',
        'Horizontal',
        'Tabla accesible',
      ]);

      // WHEN
      pickView('.weekly-donut', 'Tabla accesible');

      // THEN
      expect(tableRows('.weekly-donut')).toEqual([
        ['Con actividad', '9'],
        ['Sin actividad', '5'],
      ]);
    });

    it('donut_drawn_namesEverySliceWithItsCountAndPutsTheCourseInItsCentre', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS, 14);

      // THEN: the legend carries the names, so color is not the only way to tell the slices apart
      expect(donutLegend()).toEqual(['Con actividad · 9', 'Sin actividad · 5']);
      expect(donutTotal()).toBe('14');
      expect(
        element().querySelector('.weekly-donut svg[role="img"]')?.getAttribute('aria-label'),
      ).toBe('Con actividad 9, Sin actividad 5');
    });

    it('donut_caption_isItsTitleAndSaysWhichWeekItIsAbout', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS, 14);

      // THEN
      expect(donut()?.caption()).toBe('Participación en la última semana completa (02/11/2026)');
      expect(oneLine(element().querySelector('.weekly-donut figcaption'))).toBe(
        'Participación en la última semana completa (02/11/2026)',
      );
    });

    it('donut_weekInProgress_isNeverTheWeekOfTheDonut', () => {
      // GIVEN / WHEN: the last week of the period is partial and has 4 active students
      show('ready', WEEKS, 14);

      // THEN: the share is the one of the full week before it, where nobody took part
      expect(donut()?.caption()).toBe('Participación en la última semana completa (02/11/2026)');
      expect(
        donut()
          ?.data()
          .map(slice => slice.value),
      ).toEqual([0, 14]);
    });

    it('donut_moreActiveThanListed_clampsTheInactiveToZeroWithoutBreaking', () => {
      // GIVEN / WHEN: the engine counted 9 active students and the panel lists 7
      show('ready', FULL_WEEKS, 7);

      // THEN: never a negative slice
      expect(
        donut()
          ?.data()
          .map(slice => slice.value),
      ).toEqual([9, 0]);
      expect(donutLegend()).toEqual(['Con actividad · 9', 'Sin actividad · 0']);
      expect(donutTotal()).toBe('9');
    });

    it('donut_sizeOfTheCourseUnknownOrZero_isNotDrawnAndTheLineTakesTheRow', () => {
      for (const total of [null, 0]) {
        // GIVEN / WHEN
        show('ready', FULL_WEEKS, total);

        // THEN
        expect(donut()).toBeUndefined();
        expect(charts().map(found => found.type())).toEqual(['line']);
        expect(element().querySelector('.weekly-charts')?.children.length).toBe(1);
      }
    });

    it('donut_noFullWeek_isNotDrawnAndTheLineTakesTheRow', () => {
      // GIVEN / WHEN: the period only holds the week in progress
      show('ready', [WEEKS[2]], 14);

      // THEN: the partial week is never used instead
      expect(donut()).toBeUndefined();
      expect(charts().map(found => found.type())).toEqual(['line']);
    });

    it('donut_activeStudentsOfTheWeekUnknown_isNotDrawn', () => {
      // GIVEN / WHEN: the engine sent no active students for the last full week
      show('ready', [FULL_WEEKS[1], { ...FULL_WEEKS[2], activeStudents: null }], 14);

      // THEN: unknown is not "nobody took part"
      expect(donut()).toBeUndefined();
    });

    it('donut_sizeOfTheCourseArrivesLater_isDrawnAfterTheLine', () => {
      // GIVEN
      show('ready', FULL_WEEKS);
      expect(donut()).toBeUndefined();

      // WHEN
      show('ready', FULL_WEEKS, 14);

      // THEN
      expect(charts().map(found => found.type())).toEqual(['line', 'donut']);
    });
  });

  describe('charts that are not drawn', () => {
    it('charts_ready_areTheLineOfActiveStudentsAndTheDonutAndNoChartOfAttemptsNorPace', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS, 14);

      // THEN: the attempts and the pace are read from their cards only
      expect(charts().map(found => found.type())).toEqual(['line', 'donut']);
      const captions = charts().map(found => found.caption());
      expect(captions.some(caption => caption.includes('Intentos'))).toBe(false);
      expect(captions.some(caption => caption.includes('Ritmo'))).toBe(false);
      expect(cardFigures().map(([label]) => label)).toEqual([
        'Alumnos activos',
        'Intentos',
        'Ritmo de resolución',
      ]);
    });
  });

  describe('layout with data', () => {
    it('layout_ready_isAGroupNamedAfterTheBlockWithNoCardAroundAllOfIt', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS, 14);

      // THEN: the group is the direct child of the block, not the content of a card
      const group = element().querySelector('.weekly');
      expect(group?.getAttribute('role')).toBe('group');
      expect(group?.getAttribute('aria-label')).toBe('Participación semanal');
      expect(group?.parentElement).toBe(element());
      expect(group?.closest('generic-section-card')).toBeNull();
    });

    it('layout_ready_drawsOnlyChartsOfTheKitBesideTheLooseCardsWithNoCardNorHeadingAround', () => {
      // GIVEN / WHEN
      show('ready', WEEKS, 14);

      // THEN: like the donut of the summary, each chart is its own box with its caption inside
      expect(sectionCards().length).toBe(0);
      expect(element().querySelector('app-teacher-panel-insight-block')).toBeNull();
      expect(element().querySelector('h1, h2, h3, h4')).toBeNull();
      const [, chartsCell] = Array.from(element().querySelectorAll('.weekly > *'));
      expect(chartsCell.querySelectorAll('generic-chart').length).toBe(2);
      expect(chartsCell.querySelector('generic-stat, p:not(.tpi-sr-only)')).toBeNull();
      expect(element().querySelectorAll('.weekly > *').length).toBe(2);
      expect(text()).not.toContain('Alumnos con al menos un intento en cada semana.');
    });

    it('layout_ready_readsTheCardsBeforeTheChartsTheyStandBeside', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS, 14);

      // THEN: the cards come first in the page, the line next and the donut last
      const [first, second] = Array.from(element().querySelectorAll('.weekly > *'));
      expect(first.classList.contains('last-week-cards')).toBe(true);
      expect(second.classList.contains('weekly-charts')).toBe(true);
      const [line, share] = Array.from(second.children);
      expect(line.querySelector('generic-chart')).not.toBeNull();
      expect(share.classList.contains('weekly-donut')).toBe(true);
    });
  });

  describe('cards of the last full week', () => {
    it('cards_ready_areANamedListOfThreeFiguresOfTheLastFullWeek', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS);

      // THEN: the week is the name of the list, not a line of text above the cards
      const list = element().querySelector('ul.last-week-cards');
      expect(list?.getAttribute('aria-label')).toBe(
        'Última semana completa: Semana del 02/11/2026',
      );
      expect(text()).not.toContain('Última semana completa');
      expect(text()).not.toContain('Semana del');
      expect(list?.previousElementSibling).toBeNull();
      expect(cardFigures().map(([label]) => label)).toEqual([
        'Alumnos activos',
        'Intentos',
        'Ritmo de resolución',
      ]);
    });

    it('cards_twoFullWeeks_showEachFigureAndHowItMovedAgainstTheWeekBefore', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS);

      // THEN: up, the same and down, never a "+0"
      expect(cardFigures()).toEqual([
        ['Alumnos activos', '9', '+3 vs. la anterior'],
        ['Intentos', '30', 'Igual que la anterior'],
        ['Ritmo de resolución', '1,5', '−0,5 vs. la anterior'],
      ]);
    });

    it('cards_weekInProgress_isNeverTheWeekOfTheCards', () => {
      // GIVEN / WHEN: the last week of the period is partial
      show('ready', WEEKS);

      // THEN: the cards are about the full week before it, not about the one in progress
      expect(element().querySelector('.last-week-cards')?.getAttribute('aria-label')).toBe(
        'Última semana completa: Semana del 02/11/2026',
      );
      expect(cardFigures()).toEqual([
        ['Alumnos activos', '0', '−6 vs. la anterior'],
        ['Intentos', '0', '−30 vs. la anterior'],
        ['Ritmo de resolución', 'Sin datos', ''],
      ]);
    });

    it('cards_figureMissing_sayNoDataAndShowNoChange', () => {
      // GIVEN: the engine sent no attempts for the last full week
      const weeks = [FULL_WEEKS[1], { ...FULL_WEEKS[2], attempts: null }];

      // WHEN
      show('ready', weeks);

      // THEN: the other figures keep their change
      expect(cardFigures()).toEqual([
        ['Alumnos activos', '9', '+3 vs. la anterior'],
        ['Intentos', 'Sin datos', ''],
        ['Ritmo de resolución', '1,5', '−0,5 vs. la anterior'],
      ]);
    });

    it('cards_noFullWeek_sayNoDataInTheThreeAndNameNoWeek', () => {
      // GIVEN / WHEN: the period only holds the week in progress
      show('ready', [WEEKS[2]]);

      // THEN
      expect(cardFigures()).toEqual([
        ['Alumnos activos', 'Sin datos', ''],
        ['Intentos', 'Sin datos', ''],
        ['Ritmo de resolución', 'Sin datos', ''],
      ]);
      expect(element().querySelector('.last-week-cards')?.getAttribute('aria-label')).toBe(
        'Última semana completa',
      );
    });

    it('cards_weeksReadAgain_followTheNewLastFullWeek', () => {
      // GIVEN
      show('ready', WEEKS);

      // WHEN: the block is read again
      show('ready', FULL_WEEKS);

      // THEN
      expect(cardFigures().map(([, value]) => value)).toEqual(['9', '30', '1,5']);
    });

    it('cards_change_goesBesideTheFigureAndNotOnALineOfItsOwn', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS);

      // THEN: the cards stay as short as a label and a figure, so the charts set the height
      const stats = fixture.debugElement
        .queryAll(By.directive(GenericStat))
        .map(stat => stat.componentInstance as GenericStat);
      expect(stats.map(stat => stat.of())).toEqual([
        '+3 vs. la anterior',
        'Igual que la anterior',
        '−0,5 vs. la anterior',
      ]);
      expect(stats.map(stat => stat.hint())).toEqual(['', '', '']);
      expect(element().querySelector('.last-week-cards .tpi-sub')).toBeNull();
    });

    it('cards_figureWithoutAChange_hasNoEmptySuffixBesideIt', () => {
      // GIVEN / WHEN: one full week, so nothing can be compared
      show('ready', [FULL_WEEKS[2]]);

      // THEN
      expect(element().querySelector('.last-week-cards .tpi-of')).toBeNull();
      expect(cardFigures().map(([, value]) => value)).toEqual(['9', '30', '1,5']);
    });

    it('cards_tone_isNeutralSoAChangeIsNeverReadAsGoodOrBad', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS);

      // THEN
      const tones = fixture.debugElement
        .queryAll(By.directive(GenericStat))
        .map(stat => (stat.componentInstance as GenericStat).tone());
      expect(tones).toEqual(['neutral', 'neutral', 'neutral']);
    });

    it('cards_everyCard_hasAHelpButtonThatNamesItAndSaysWhatItsFigureMeans', () => {
      // GIVEN / WHEN
      show('ready', FULL_WEEKS);

      // THEN: one keyboard button per card, beside the stat and never inside it
      const buttons = cards().map(card => Array.from(card.querySelectorAll('button')));
      expect(
        buttons.map(inCard => inCard.map(button => button.getAttribute('aria-label'))),
      ).toEqual([
        ['Qué muestra la tarjeta Alumnos activos'],
        ['Qué muestra la tarjeta Intentos'],
        ['Qué muestra la tarjeta Ritmo de resolución'],
      ]);
      expect(buttons.every(([button]) => button.type === 'button')).toBe(true);
      expect(buttons.every(([button]) => button.closest('generic-stat') === null)).toBe(true);
      const helps = fixture.debugElement
        .queryAll(By.css('.last-week-cards > li'))
        .map(card =>
          (card.query(By.directive(GenericTooltip)).componentInstance as GenericTooltip).text(),
        );
      expect(helps).toEqual([
        'Alumnos con al menos un intento en la semana.',
        'Intentos cerrados en la semana, aprobados o no.',
        'Desafíos aprobados por alumno activo en la semana.',
      ]);
    });
  });

  describe('states without data', () => {
    /** The block as one card as wide as the row: nothing beside it, no chart and no cards. */
    function expectOneCardAndNoFigures(): void {
      expect(sectionCards().length).toBe(1);
      expect(sectionCards()[0].closest('.weekly')).toBeNull();
      expect(oneLine(sectionCards()[0].querySelector('h3'))).toBe('Participación semanal');
      expect(element().querySelector('.weekly')).toBeNull();
      expect(chart()).toBeUndefined();
      expect(cards().length).toBe(0);
    }

    it('state_empty_saysThereIsNoDataInOneCardAndDrawsNoChart', () => {
      // GIVEN / WHEN
      show('empty');

      // THEN
      expect(text()).toContain('Todavía no hay datos de este curso');
      expectOneCardAndNoFigures();
    });

    it('state_loading_isBusyInOneCardAndDrawsNoChart', () => {
      // GIVEN / WHEN
      show('loading');

      // THEN
      expect(element().querySelector('[aria-busy]')?.getAttribute('aria-busy')).toBe('true');
      expectOneCardAndNoFigures();
    });

    for (const [status, words] of [
      ['forbidden', 'Sin acceso a estos datos'],
      ['tooLarge', 'Demasiados datos para calcular este bloque'],
      ['unavailable', 'No disponible para este curso'],
    ] as const) {
      it(`state_${status}_saysWhyInOneCardAndDrawsNoChart`, () => {
        // GIVEN / WHEN
        show(status);

        // THEN
        expect(text()).toContain(words);
        expectOneCardAndNoFigures();
      });
    }

    for (const [status, words] of [
      ['error', 'No se pudo cargar este bloque'],
      ['unavailable', 'No disponible para este curso'],
    ] as const) {
      it(`state_${status}AndRetry_asksThePageToReadAgain`, () => {
        // GIVEN
        let retries = 0;
        fixture.componentInstance.retry.subscribe(() => (retries += 1));
        show(status);

        // WHEN
        Array.from(element().querySelectorAll('button'))
          .find(button => (button.textContent ?? '').includes('Reintentar'))
          ?.click();

        // THEN
        expect(text()).toContain(words);
        expectOneCardAndNoFigures();
        expect(retries).toBe(1);
      });
    }

    it('state_dataArrivesAfterLoading_swapsTheCardOfTheStateForTheSplitLayout', () => {
      // GIVEN
      show('loading');
      expect(element().querySelector('.weekly')).toBeNull();

      // WHEN
      show('ready', WEEKS);

      // THEN
      expect(element().querySelector('.weekly')).not.toBeNull();
      expect(element().querySelector('[aria-busy="true"]')).toBeNull();
      expect(cards().length).toBe(3);
      expect(chart()).toBeDefined();
    });
  });
});
