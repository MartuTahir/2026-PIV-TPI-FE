import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { CoinGrantsAuditPanelComponent } from './coin-grants-audit-panel.component';

const ENTRIES = '/accounting/coin-grants/entries';

const PAGE = {
  content: [
    {
      ledgerEntryId: 'e1',
      grantId: 'g1',
      courseId: 'c1',
      studentId: 's1',
      operation: 'CREDIT',
      amount: 50,
      concept: 'CLASS_PARTICIPATION',
      conceptLabel: 'Participación en clase',
      reason: null,
      requestedBy: 'p1',
      requestedByRole: 'PROFESSOR',
      createdDatetime: '2026-11-07T14:00:00Z',
      voided: false,
      voidedDatetime: null,
      voidedBy: null,
    },
  ],
  page: 0,
  size: 10,
  totalElements: 1,
  totalPages: 1,
};

// Read in camelCase, as the case-converter interceptor hands it over (not installed here).
const POLICY = {
  allowedTargets: ['SINGLE', 'SELECTED'],
  debitEnabled: true,
  maxAmount: 100,
  maxStudents: null,
  concepts: [
    {
      code: 'CLASS_PARTICIPATION',
      label: 'Participación en clase',
      operations: ['CREDIT'],
      requiresReason: false,
    },
  ],
};

describe('CoinGrantsAuditPanelComponent', () => {
  let fixture: ComponentFixture<CoinGrantsAuditPanelComponent>;
  let http: HttpTestingController;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const panel = (): CoinGrantsAuditPanelComponent => fixture.componentInstance;

  async function settle(): Promise<void> {
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
  }

  /** The last request of the list still waiting. */
  function entriesRequest(): TestRequest {
    const pending = http.match(request => request.url.endsWith(ENTRIES));
    expect(pending.length).toBeGreaterThan(0);
    return pending[pending.length - 1];
  }

  const paramsOf = (request: TestRequest): Record<string, string> =>
    Object.fromEntries(new URLSearchParams(request.request.params.toString()));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CoinGrantsAuditPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeI18n(),
        UserLookupService,
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CoinGrantsAuditPanelComponent);
    await settle();
  });

  it('asks the first page of the last seven days, with instants that carry their zone', () => {
    const params = paramsOf(entriesRequest());
    expect(params['page']).toBe('0');
    expect(params['size']).toBe('10');
    expect(params['from']).toMatch(/Z$/);
    expect(params['course_id']).toBeUndefined();
  });

  it('lists what Accounting answers', async () => {
    entriesRequest().flush(PAGE);
    await settle();
    fixture.detectChanges();
    expect(host().querySelector('app-coin-grants-audit-table')).not.toBeNull();
    expect(panel().total()).toBe(1);
  });

  it('says the list is not published yet when Accounting answers 404, with no retry', async () => {
    entriesRequest().flush(null, { status: 404, statusText: 'Not Found' });
    await settle();
    fixture.detectChanges();
    expect(panel().failure()).toEqual({
      messageKey: 'admin.backoffice.audit.coinGrants.table.unavailable',
      retryable: false,
    });
    expect(host().textContent).toContain('admin.backoffice.audit.coinGrants.table.unavailable');
  });

  it('filters by course and student on the server, back on the first page', async () => {
    entriesRequest().flush(PAGE);
    panel().goToPage(3);
    panel().setCourse('c1');
    panel().setStudent('s1');
    await settle();
    const params = paramsOf(entriesRequest());
    expect([params['course_id'], params['student_id'], params['page']]).toEqual(['c1', 's1', '0']);
  });

  it('asks the course of an adjustment first, then its policy and its students', async () => {
    entriesRequest().flush(PAGE);
    panel().openAdjust();
    await settle();
    expect(http.match(request => request.url.endsWith('/coin-grants/policy'))).toEqual([]);

    panel().pickAdjustCourse('c1');
    await settle();
    const policy = http.expectOne(request =>
      request.url.endsWith('/courses/c1/coin-grants/policy'),
    );
    expect(
      http.match(request => request.url.includes('/course-cohorts/c1/participants')).length,
    ).toBe(1);
    policy.flush(POLICY);
    await settle();
    fixture.detectChanges();
    expect(panel().adjustPolicyValue()?.maxAmount).toBe(100);
  });

  it('says why a course cannot be adjusted when Accounting refuses it', async () => {
    entriesRequest().flush(PAGE);
    panel().openAdjust();
    panel().pickAdjustCourse('c1');
    await settle();
    http
      .expectOne(request => request.url.endsWith('/coin-grants/policy'))
      .flush(null, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(panel().adjustPolicyProblemKey()).toBe('accounting.coinAdjustment.errors.forbidden');
  });
});
