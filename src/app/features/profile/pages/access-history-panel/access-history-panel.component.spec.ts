import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { AccessHistoryPanelComponent } from './access-history-panel.component';

const URL_PAGE_0 = '/api/users/me/access-history?page=0&size=10';
const URL_PAGE_1 = '/api/users/me/access-history?page=1&size=10';

/** What users-service sends on the wire; the interceptor turns it into camelCase. */
const PAGE_0 = {
  content: [
    {
      logged_in_at: '2026-10-07T12:00:00Z',
      ip_address: '190.1.2.3',
      user_agent: 'Mozilla/5.0',
      country: 'AR',
      city: 'Rosario',
    },
    {
      logged_in_at: '2026-10-06T09:30:00Z',
      ip_address: '10.0.0.1',
      user_agent: null,
      country: null,
      city: null,
    },
  ],
  page: 0,
  size: 10,
  total_elements: 12,
  total_pages: 2,
  retention_days: 30,
};

describe('AccessHistoryPanelComponent', () => {
  let fixture: ComponentFixture<AccessHistoryPanelComponent>;
  let http: HttpTestingController;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  /** Runs the pending effects (which fire the resource request) and renders the result. */
  async function settle(): Promise<void> {
    fixture.detectChanges();
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AccessHistoryPanelComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeI18n({ 'profile.accessHistory.retention': 'Kept {{ days }} days' }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AccessHistoryPanelComponent);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('lists the first page with place and IP, and "unknown" when it could not be located', async () => {
    await settle();
    http.expectOne(URL_PAGE_0).flush(PAGE_0);
    await settle();

    const text = host().textContent ?? '';
    expect(text).toContain('Rosario, AR');
    expect(text).toContain('190.1.2.3');
    expect(text).toContain('10.0.0.1');
    expect(text).toContain('profile.accessHistory.unknownPlace');
  });

  it('asks for the next page from a keyboard-reachable button', async () => {
    await settle();
    http.expectOne(URL_PAGE_0).flush(PAGE_0);
    await settle();

    const next = host().querySelector<HTMLButtonElement>(
      'button[aria-label="profile.accessHistory.next"]',
    );
    expect(next).not.toBeNull();
    expect(next?.tagName).toBe('BUTTON');
    expect(next?.disabled).toBe(false);
    next?.click();
    await settle();

    http.expectOne(URL_PAGE_1).flush({ ...PAGE_0, page: 1 });
  });

  it('keeps the rows and the pager mounted while the next page loads', async () => {
    await settle();
    http.expectOne(URL_PAGE_0).flush(PAGE_0);
    await settle();

    host()
      .querySelector<HTMLButtonElement>('button[aria-label="profile.accessHistory.next"]')
      ?.click();
    await settle();

    // The request is still pending: the button that had the focus must not be replaced.
    expect(host().querySelector('button[aria-label="profile.accessHistory.next"]')).not.toBeNull();
    expect(host().textContent).toContain('190.1.2.3');
    http.expectOne(URL_PAGE_1).flush({ ...PAGE_0, page: 1 });
  });

  it('lets the user retry after a failed request', async () => {
    await settle();
    http.expectOne(URL_PAGE_0).flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    host().querySelector<HTMLElement>('generic-button')?.click();
    await settle();

    http.expectOne(URL_PAGE_0).flush(PAGE_0);
    await settle();
    expect(host().textContent).toContain('190.1.2.3');
  });

  it('shows the retention the backend reports, also when the history is empty', async () => {
    await settle();
    http
      .expectOne(URL_PAGE_0)
      .flush({ ...PAGE_0, content: [], total_elements: 0, total_pages: 0, retention_days: 7 });
    await settle();

    expect(host().textContent).toContain('Kept 7 days');
  });

  it('does not claim a retention while loading or when the request fails', async () => {
    await settle();
    expect(host().textContent).not.toContain('Kept');

    http.expectOne(URL_PAGE_0).flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(host().textContent).not.toContain('Kept');
  });

  it('shows the empty state when there are no logins', async () => {
    await settle();
    http.expectOne(URL_PAGE_0).flush({ ...PAGE_0, content: [], total_elements: 0, total_pages: 0 });
    await settle();

    expect(host().textContent).toContain('profile.accessHistory.empty');
  });

  it('shows an error state when the request fails', async () => {
    await settle();
    http.expectOne(URL_PAGE_0).flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(host().textContent).toContain('profile.accessHistory.errorTitle');
  });
});
