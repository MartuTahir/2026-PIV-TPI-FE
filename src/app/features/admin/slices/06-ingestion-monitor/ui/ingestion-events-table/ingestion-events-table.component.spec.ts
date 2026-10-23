import { ComponentFixture, TestBed } from '@angular/core/testing';
import { formatDate } from '@angular/common';

import {
  provideSpanishI18n,
  provideSwitchableI18n,
} from '../../../../../../core/i18n/i18n-testing';
import { I18nPort } from '../../../../../../core/i18n';

import { IngestedEvent } from '../../data-access/ingestion-event.model';
import {
  EVENT_TIMESTAMP_FORMAT,
  IngestionEventsTableComponent,
} from './ingestion-events-table.component';

describe('IngestionEventsTableComponent', () => {
  let component: IngestionEventsTableComponent;
  let fixture: ComponentFixture<IngestionEventsTableComponent>;

  const event: IngestedEvent = {
    eventId: 'evt-1',
    sourceTeam: 'T03',
    topic: 'challenges.results',
    eventType: 'CHALLENGE_COMPLETED',
    producer: 'tema-03-challenges',
    occurredAt: '2026-09-26T09:59:58Z',
    receivedAt: '2026-09-26T10:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IngestionEventsTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionEventsTableComponent);
    component = fixture.componentInstance;
  });

  it('rows_eventGiven_mapsEveryFieldToAFlatRow', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(component.rows()).toEqual([
      {
        receivedAt: formatDate(event.receivedAt, EVENT_TIMESTAMP_FORMAT, 'en-US'),
        sourceTeam: 'T03',
        topic: 'challenges.results',
        eventType: 'Desafío completado',
        eventTypeCode: 'CHALLENGE_COMPLETED',
        producer: 'tema-03-challenges',
        occurredAt: formatDate(event.occurredAt, EVENT_TIMESTAMP_FORMAT, 'en-US'),
        eventId: 'evt-1',
        errorMessage: null,
        entityId: null,
        scope: '',
        scopeKind: '',
        courseId: null,
        courseHint: '',
      },
    ]);
  });

  it('rows_isoTimestamps_areShownInLocalTimeAndStillSortChronologically', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const [row] = component.rows();
    expect(row['receivedAt']).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(String(row['occurredAt']) < String(row['receivedAt'])).toBe(true);
  });

  it('columns_oneSourcePerTable_doNotRepeatTheSourceOrItsProducer', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const keys = component.columns().map(column => column.key);
    expect(keys).not.toContain('sourceTeam');
    expect(keys).not.toContain('producer');
    expect(keys).not.toContain('eventId');
  });

  it('columns_orderAndKeys_placesEventTypeAndReceivedAt', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const columns = component.columns();
    expect(columns.map(column => column.key)).toEqual(['eventType', 'receivedAt']);
    expect(columns[0].header).toBe('Evento');
    expect(columns[1].header).toBe('Fecha de Registro');
  });

  it('pageSize_alwaysFixedToTen', () => {
    // THEN
    expect(component.pageSize).toBe(10);
  });

  it('pagination_tenOrFewerEvents_hidesPaginationControls', () => {
    // GIVEN: 10 events
    const tenEvents: IngestedEvent[] = Array.from({ length: 10 }, (_, index) => ({
      ...event,
      eventId: `evt-${index + 1}`,
    }));
    fixture.componentRef.setInput('events', tenEvents);

    // WHEN
    fixture.detectChanges();

    // THEN: exactly 1 page means no pagination controls are rendered
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-pagination')).toBeNull();
  });

  it('pagination_moreThanTenEvents_rendersPaginationControls', () => {
    // GIVEN: 11 events (2 pages)
    const elevenEvents: IngestedEvent[] = Array.from({ length: 11 }, (_, index) => ({
      ...event,
      eventId: `evt-${index + 1}`,
    }));
    fixture.componentRef.setInput('events', elevenEvents);

    // WHEN
    fixture.detectChanges();

    // THEN: pagination controls appear to navigate pages
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-pagination')).not.toBeNull();
  });

  it('render_eventsGiven_showsTableInsteadOfEmptyState', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-table')).not.toBeNull();
    expect(element.querySelector('generic-empty-state')).toBeNull();
  });

  it('render_knownEventType_showsItsLabel', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    const cell = element.querySelector('.cell-title');
    expect(cell?.textContent?.trim()).toBe('Desafío completado');
    expect(element.querySelector('table')?.textContent).not.toContain('CHALLENGE_COMPLETED');
    expect(element.querySelector('thead')?.textContent).toContain('Evento');
    expect(element.querySelector('thead')?.textContent).not.toContain('Estado');
    expect(element.querySelector('thead')?.textContent).toContain('Fecha de Registro');
    expect(element.querySelector('thead')?.textContent).not.toContain('Identificador');
    expect(element.querySelector('thead')?.textContent).not.toContain('eventId');
    expect(element.querySelector('generic-tooltip')).toBeNull();
  });

  it('render_unknownEventType_humanizesFallbackInsteadOfRawEnum', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [{ ...event, eventType: 'BRAND_NEW_TYPE' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const cell = (fixture.nativeElement as HTMLElement).querySelector('.cell-title');
    expect(cell?.textContent?.trim()).toBe('Brand nuevo type');
  });

  it('render_eventType_rendersWithoutHoverTooltipPopup', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-tooltip')).toBeNull();
    expect(element.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('render_emptyEvents_showsEmptyStateAndNoRows', () => {
    // GIVEN
    fixture.componentRef.setInput('events', []);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(component.rows()).toEqual([]);
    expect(element.querySelector('generic-empty-state')).not.toBeNull();
    expect(element.querySelector('generic-table')).toBeNull();
  });

  describe('scope column (HU21)', () => {
    const courseId = '7f3c2a10-1b2c-4d5e-8f90-a1b2c3d4e5f6';
    const platformEvent: IngestedEvent = {
      ...event,
      eventId: 'evt-p',
      scope: 'PLATFORM',
      courseId: null,
    };
    const courseEvent: IngestedEvent = { ...event, eventId: 'evt-c', scope: 'COURSE', courseId };

    function render(events: IngestedEvent[], names = new Map<string, string>()): HTMLElement {
      fixture.componentRef.setInput('events', events);
      fixture.componentRef.setInput('courseNames', names);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    /** Text of the scope cell of each body row, in order. */
    function scopeCells(element: HTMLElement): string[] {
      const headers = Array.from(element.querySelectorAll('thead th')).map(
        th => th.textContent?.trim() ?? '',
      );
      const index = headers.findIndex(text => text.includes('Alcance'));
      return Array.from(element.querySelectorAll('tbody tr')).map(
        tr => tr.querySelectorAll('td')[index]?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      );
    }

    it('columns_eventsWithoutScope_keepTheTableAsItWas', () => {
      // GIVEN / WHEN
      const element = render([event]);

      // THEN
      expect(component.columns().map(column => column.key)).toEqual(['eventType', 'receivedAt']);
      expect(element.querySelector('thead')?.textContent).not.toContain('Alcance');
    });

    it('columns_someEventWithScope_addsASortableScopeColumnLast', () => {
      // GIVEN / WHEN
      render([platformEvent]);

      // THEN
      const columns = component.columns();
      expect(columns.map(column => column.key)).toEqual(['eventType', 'receivedAt', 'scope']);
      expect(columns[2]).toEqual({
        key: 'scope',
        header: 'Alcance',
        sortable: true,
        priority: 'secondary',
      });
      expect(columns.every(column => column.sortable)).toBe(true);
    });

    it('render_platformScope_showsPlatformGlobalAsANeutralBadge', () => {
      // GIVEN / WHEN
      const element = render([platformEvent]);

      // THEN
      expect(scopeCells(element)).toEqual(['Plataforma / Global']);
      const badge = element.querySelector('tbody generic-badge .tpi-badge');
      expect(badge?.textContent?.trim()).toBe('Plataforma / Global');
      expect(badge?.className).not.toMatch(/tpi-badge-(primary|secondary|gold|success|danger)/);
      expect(element.querySelector('generic-tooltip')).toBeNull();
    });

    it('render_courseScopeWithKnownName_showsTheNameAsPlainTextWithoutTheId', () => {
      // GIVEN / WHEN
      const element = render([courseEvent], new Map([[courseId, 'Programación IV - 2026']]));

      // THEN
      expect(scopeCells(element)).toEqual(['Programación IV - 2026']);
      const [row] = component.rows();
      expect(row['scopeKind']).toBe('COURSE');
      expect(row['courseId']).toBe(courseId);
      expect(row['courseHint']).toBe('');
      expect(element.querySelector('tbody .cell-course')?.textContent?.trim()).toBe(
        'Programación IV - 2026',
      );
      expect(element.querySelector('tbody generic-badge')).toBeNull();
      expect(element.querySelector('table')?.textContent).not.toContain(courseId);
      expect(element.querySelector('generic-tooltip')).toBeNull();
    });

    it('render_courseScopeWithoutName_showsUnnamedCourseWithTheIdInATooltip', () => {
      // GIVEN / WHEN
      const element = render([courseEvent]);

      // THEN
      expect(scopeCells(element)[0]).toContain('Curso sin nombre');
      expect(element.querySelector('table')?.textContent).not.toContain(courseId);
      expect(component.rows()[0]['courseHint']).toBe(`Id del curso: ${courseId}`);
      const tooltip = element.querySelector('tbody generic-tooltip');
      expect(tooltip).not.toBeNull();
      expect(tooltip?.querySelector('button.tpi-badge')).not.toBeNull();
    });

    it('rows_courseNameArrivesLater_replacesTheUnnamedLabel', () => {
      // GIVEN
      render([courseEvent]);

      // WHEN
      const element = render([courseEvent], new Map([[courseId, 'Programación IV - 2026']]));

      // THEN
      expect(scopeCells(element)).toEqual(['Programación IV - 2026']);
      expect(element.querySelector('generic-tooltip')).toBeNull();
    });

    it('rows_courseScopeWithoutCourseId_isAnUnnamedCourseWithoutTooltip', () => {
      // GIVEN / WHEN
      const element = render([{ ...courseEvent, courseId: null }]);

      // THEN
      const [row] = component.rows();
      expect(row['scope']).toBe('Curso sin nombre');
      expect(row['scopeKind']).toBe('COURSE');
      expect(row['courseId']).toBeNull();
      expect(row['courseHint']).toBe('');
      expect(element.querySelector('generic-tooltip')).toBeNull();
    });

    it('rows_unknownScope_isTreatedAsMissing', () => {
      // GIVEN
      const odd = { ...event, scope: 'TENANT', courseId } as unknown as IngestedEvent;

      // WHEN
      render([odd]);

      // THEN
      expect(component.columns().map(column => column.key)).not.toContain('scope');
      const [row] = component.rows();
      expect(row['scope']).toBe('');
      expect(row['scopeKind']).toBe('');
      expect(row['courseId']).toBeNull();
    });

    it('render_mixedEvents_marksTheMissingScopeAsNoData', () => {
      // GIVEN / WHEN
      const element = render([platformEvent, { ...event, eventId: 'evt-old' }]);

      // THEN
      const cells = scopeCells(element);
      expect(cells).toContain('Plataforma / Global');
      expect(cells.some(cell => cell.includes('Sin dato'))).toBe(true);
      expect(element.querySelector('tbody .tpi-sr-only')?.textContent?.trim()).toBe('Sin dato');
    });

    it('rows_scopeValue_isTheShownTextSoTheColumnSortsByIt', () => {
      // GIVEN / WHEN
      render([courseEvent, platformEvent], new Map([[courseId, 'Algoritmos']]));

      // THEN
      expect(component.rows().map(row => row['scope'])).toEqual([
        'Algoritmos',
        'Plataforma / Global',
      ]);
    });
  });

  describe('language switch', () => {
    beforeEach(() => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [IngestionEventsTableComponent],
        providers: [provideSwitchableI18n()],
      });
      fixture = TestBed.createComponent(IngestionEventsTableComponent);
      component = fixture.componentInstance;
    });

    it('columns_languageChanged_translateTheHeadersWithoutNewEvents', async () => {
      // GIVEN: events already rendered in Spanish
      fixture.componentRef.setInput('events', [event]);
      fixture.detectChanges();
      expect(component.columns().map(column => column.header)).toEqual([
        'Evento',
        'Fecha de Registro',
      ]);

      // WHEN: the language changes and the inputs stay the same
      await TestBed.inject(I18nPort).setLang('en');
      fixture.detectChanges();

      // THEN
      expect(component.columns().map(column => column.header)).toEqual([
        'Event',
        'Registration Date',
      ]);

      // AND: back to Spanish
      await TestBed.inject(I18nPort).setLang('es');
      fixture.detectChanges();
      expect(component.columns()[0].header).toBe('Evento');
    });

    it('scope_languageChanged_translatesTheScopeHeaderAndCells', async () => {
      // GIVEN: a platform event and an unnamed course, rendered in Spanish
      fixture.componentRef.setInput('events', [
        { ...event, eventId: 'evt-p', scope: 'PLATFORM', courseId: null },
        { ...event, eventId: 'evt-c', scope: 'COURSE', courseId: 'C-404' },
      ]);
      fixture.detectChanges();
      expect(component.rows().map(row => row['scope'])).toEqual([
        'Plataforma / Global',
        'Curso sin nombre',
      ]);

      // WHEN: the language changes and the inputs stay the same
      await TestBed.inject(I18nPort).setLang('en');
      fixture.detectChanges();

      // THEN
      expect(component.columns()[2].header).toBe('Scope');
      expect(component.rows().map(row => row['scope'])).toEqual([
        'Platform / Global',
        'Unnamed course',
      ]);
      expect(component.rows()[1]['courseHint']).toBe('Course id: C-404');
      const table = (fixture.nativeElement as HTMLElement).querySelector('table');
      expect(table?.textContent).toContain('Platform / Global');
      expect(table?.textContent).not.toContain('Plataforma / Global');
    });
  });
});
