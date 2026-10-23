import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { environment } from '../../../../../../../environments/environment';
import { UserLookup, UserLookupService } from '../../../../data-access/user-lookup.service';
import { GROUPED_EVENT_CATEGORIES } from '../../data-access/audit-event-types';
import { AUDIT_PAGE_SIZE } from '../../data-access/admin-audit.models';
import { AUDIT_URL } from '../../data-access/admin-audit.service';
import { AdminAuditFiltersComponent } from '../../ui/admin-audit-filters/admin-audit-filters.component';
import { AdminAuditPageComponent } from './admin-audit-page.component';

const AUDIT_REQUEST_URL = `${environment.apiUrl}${AUDIT_URL}`;

/** The event types of a filter group, as the filter sends them when only the theme is chosen. */
function eventsOf(group: string): string {
  const category = GROUPED_EVENT_CATEGORIES.find(candidate => candidate.groupKey === group);
  return (category?.events ?? []).map(event => event.value).join(',');
}

/**
 * Cross-testing of S3-16 (Mateo), by Máximo: the theme filter end to end. The unit specs check
 * the filter bar and `buildAuditParams` apart; this one runs the real page, the real filter bar,
 * the real `AdminAuditService` and the real case converter, and reads the request that leaves
 * for `GET /backoffice/audit` (BE #215 accepts `eventType=A,B`).
 */
describe('AdminAuditPageComponent with the real filters and service (cross-testing S3-16)', () => {
  let fixture: ComponentFixture<AdminAuditPageComponent>;
  let httpTesting: HttpTestingController;
  let filters: AdminAuditFiltersComponent;

  /** Answers the open audit request with one empty page and returns it. */
  function answerAudit(): TestRequest {
    TestBed.tick();
    const request = httpTesting.expectOne(candidate => candidate.url === AUDIT_REQUEST_URL);
    request.flush({ items: [], total: 0, next_offset: null });
    fixture.detectChanges();
    return request;
  }

  beforeEach(() => {
    const lookupStub = {
      users: signal<ReadonlyMap<string, UserLookup>>(new Map()),
      unknown: signal<ReadonlySet<string>>(new Set()),
      failed: signal<ReadonlySet<string>>(new Set()),
      pending: signal(false),
      request: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [AdminAuditPageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
      ],
    }).overrideComponent(AdminAuditPageComponent, {
      set: { providers: [{ provide: UserLookupService, useValue: lookupStub }] },
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminAuditPageComponent);
    fixture.detectChanges();
    filters = fixture.debugElement.query(By.directive(AdminAuditFiltersComponent))
      .componentInstance as AdminAuditFiltersComponent;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('firstLoad_noTheme_sendsNoEventTypeFilter', () => {
    // GIVEN the page just opened

    // WHEN
    const request = answerAudit();

    // THEN
    expect(request.request.params.has('eventType')).toBe(false);
    expect(request.request.params.get('offset')).toBe('0');
  });

  it('firstLoad_asksOnceForTheLast7DaysTheFilterBarShows', () => {
    // GIVEN the page just opened, with "Últimos 7 días" in the bar

    // WHEN
    const request = answerAudit();

    // THEN one request, bounded to the week on screen (answerAudit expects exactly one)
    const from = new Date(request.request.params.get('from') ?? '');
    const to = new Date(request.request.params.get('to') ?? '');
    const days = (to.getTime() - from.getTime()) / 86_400_000;
    expect(filters.period()).toBe('7d');
    expect(days).toBeGreaterThan(7);
    expect(days).toBeLessThan(8);
  });

  it('themeOnly_parameters_sendsEveryEventTypeOfTheGroupInOneParameter', () => {
    // GIVEN
    answerAudit();
    filters.setEntity('parameters');
    filters.period.set('any');

    // WHEN
    fixture.detectChanges();
    const request = answerAudit();

    // THEN
    expect(request.request.params.getAll('eventType')).toEqual([eventsOf('parameters')]);
    expect(eventsOf('parameters')).toContain('PARAMETER_CHANGED');
  });

  it('themeAndOneEvent_sendsOnlyThatEvent', () => {
    // GIVEN
    answerAudit();
    filters.setEntity('parameters');
    filters.toggleEvent('PARAMETER_CHANGED');
    filters.period.set('any');

    // WHEN
    fixture.detectChanges();
    const request = answerAudit();

    // THEN
    expect(request.request.params.get('eventType')).toBe('PARAMETER_CHANGED');
  });

  it('changingTheTheme_dropsTheEventsOfAnotherTheme', () => {
    // GIVEN an event of the parameters group already chosen
    answerAudit();
    filters.toggleEvent('PARAMETER_CHANGED');
    filters.setEntity('security');
    filters.period.set('any');

    // WHEN
    fixture.detectChanges();
    const request = answerAudit();

    // THEN: the parameter event does not travel with the security theme
    expect(request.request.params.get('eventType')).toBe(eventsOf('security'));
    expect(request.request.params.get('eventType')).not.toContain('PARAMETER_CHANGED');
  });

  it('newThemeFromAnotherPage_startsAgainFromTheFirstPage', () => {
    // GIVEN the ADMIN on the third page
    answerAudit();
    fixture.componentInstance.goToPage(2);
    const thirdPage = answerAudit();
    expect(thirdPage.request.params.get('offset')).toBe(String(2 * AUDIT_PAGE_SIZE));

    // WHEN
    filters.setEntity('credentials');
    filters.period.set('any');
    fixture.detectChanges();
    const request = answerAudit();

    // THEN
    expect(request.request.params.get('offset')).toBe('0');
    expect(request.request.params.get('eventType')).toBe(eventsOf('credentials'));
  });

  it('clear_afterATheme_sendsNoEventTypeFilterAgain', () => {
    // GIVEN
    answerAudit();
    filters.setEntity('system');
    filters.period.set('any');
    fixture.detectChanges();
    answerAudit();

    // WHEN
    filters.clear();
    const request = answerAudit();

    // THEN
    expect(request.request.params.has('eventType')).toBe(false);
    expect(filters.entity()).toBe('all');
  });
});
