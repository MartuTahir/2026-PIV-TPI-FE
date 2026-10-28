import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GenericTableRow } from '@2026-p4-fe/ui';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { IngestionHistoryFilters } from '../../data-access/ingestion-monitor.model';
import { IngestionMonitorService, PagedQuery } from '../../data-access/ingestion-monitor.service';
import {
  acceptedEvent,
  failure,
  MonitorFakes,
  monitorFakes,
  page,
  sourceOverview,
} from '../../testing/ingestion-monitor.testing';
import { IngestionHistoryPanelComponent } from './ingestion-history-panel.component';

const FROM = '2026-10-27T12:00:00.000Z';

describe('IngestionHistoryPanelComponent', () => {
  let fixture: ComponentFixture<IngestionHistoryPanelComponent>;
  let fakes: MonitorFakes;
  let requestCourses: ReturnType<typeof vi.fn>;

  async function createFixture(): Promise<void> {
    fakes = monitorFakes();
    requestCourses = vi.fn();
    await TestBed.configureTestingModule({
      imports: [IngestionHistoryPanelComponent],
      providers: [
        { provide: IngestionMonitorService, useValue: fakes.service },
        {
          provide: CourseLookupService,
          useValue: {
            names: signal<ReadonlyMap<string, string>>(new Map([['c-1', 'Programación IV']])),
            request: requestCourses,
          },
        },
        provideSpanishI18n(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionHistoryPanelComponent);
    fixture.componentRef.setInput('from', FROM);
    fixture.componentRef.setInput('sources', [
      sourceOverview({
        sourceTeam: 'T03',
        eventTypes: [
          { eventType: 'CHALLENGE_COMPLETED', events: 90 },
          { eventType: 'CHALLENGE_ABORTED', events: 5 },
        ],
      }),
      sourceOverview({
        sourceTeam: 'T02',
        eventTypes: [{ eventType: 'COURSE_CREATED', events: 1 }],
      }),
    ]);
    fixture.detectChanges();
  }

  function query(): PagedQuery<IngestionHistoryFilters> {
    return fakes.historyQuery[0]() as PagedQuery<IngestionHistoryFilters>;
  }

  function open(row: GenericTableRow): void {
    (fixture.componentInstance as unknown as { open: (r: GenericTableRow) => void }).open(row);
  }

  it('init_requestsNewestFirstWithoutFilters', async () => {
    // GIVEN / WHEN
    await createFixture();

    // THEN
    expect(query()).toEqual({
      from: FROM,
      page: 0,
      filters: { sourceTeam: '', eventType: '', order: 'DESC' },
    });
  });

  it('typeOptions_onlyOfferTheTypesSeenForTheFilteredSource', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fixture.componentRef.setInput('sourceTeam', 'T02');
    fixture.detectChanges();

    // THEN
    const values = fixture.componentInstance.typeOptions().map(option => option.value);
    expect(values).toEqual(['', 'COURSE_CREATED']);
  });

  it('rows_showTheCourseByNameAndAskForTheCourses', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fakes.history.set({ value: page([acceptedEvent({ scope: 'COURSE', courseId: 'c-1' })]) });
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.rows()[0]['scope']).toBe('Programación IV');
    expect(requestCourses).toHaveBeenCalledWith(new Set(['c-1']));
  });

  it('row_opensTheDetailByItsRowId', async () => {
    // GIVEN
    await createFixture();
    fakes.history.set({ value: page([acceptedEvent()]) });
    fixture.detectChanges();

    // WHEN
    open(fixture.componentInstance.rows()[0]);

    // THEN
    expect(fakes.detailId[0]()).toBe('5b0e7c1a-uuid');
  });

  it('rowOfAnOlderBackendWithoutId_doesNotOpenADetail', async () => {
    // GIVEN
    await createFixture();
    fakes.history.set({ value: page([acceptedEvent({ id: undefined })]) });
    fixture.detectChanges();

    // WHEN
    open(fixture.componentInstance.rows()[0]);

    // THEN
    expect(fakes.detailId[0]()).toBe('');
  });

  it('detail_showsTheTraceOfEarlierFailures', async () => {
    // GIVEN
    await createFixture();
    fixture.componentInstance.selectedId.set('5b0e7c1a-uuid');

    // WHEN
    fakes.detail.set({
      value: {
        event: acceptedEvent(),
        failures: [failure({ status: 'RECOVERED', recoveredAt: '2026-10-28T11:00:00Z' })],
      },
    });
    fixture.detectChanges();

    // THEN
    const detail = fixture.componentInstance.detail();
    expect(detail?.failures.length).toBe(1);
    expect(detail?.failures[0].status).toBe('Resuelto');
    expect(detail?.failures[0].reason).toBe('Falló: Datos con formato incorrecto');
  });

  it('detailOfAnotherEvent_isNotShownForTheSelectedOne', async () => {
    // GIVEN
    await createFixture();
    fixture.componentInstance.selectedId.set('other');

    // WHEN
    fakes.detail.set({ value: { event: acceptedEvent(), failures: [] } });

    // THEN
    expect(fixture.componentInstance.detail()).toBeNull();
  });
});
