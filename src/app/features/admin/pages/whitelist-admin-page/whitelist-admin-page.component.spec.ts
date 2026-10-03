import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { API } from '../../../../core/config/api.config';
import { authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { ToastService } from '../../../../core/services/toast.service';
import { AdminUsersService } from '../../data-access/admin-users.service';
import {
  WhitelistEntry,
  WhitelistPageResponse,
  WhitelistRequest,
} from '../../data-access/admin-users.model';
import { WhitelistAdminPageComponent } from './whitelist-admin-page.component';

function pageResponse(page: number, totalElements = 21): WhitelistPageResponse {
  return {
    content: Array.from(
      { length: Math.min(10, Math.max(0, totalElements - page * 10)) },
      (_, index): WhitelistEntry => ({
        id: `entry-${page * 10 + index}`,
        email: `professor-${page * 10 + index}@example.com`,
        role: 'PROFESSOR',
        createdAt: '2026-09-30T12:00:00Z',
      }),
    ),
    page,
    size: 10,
    totalElements,
    totalPages: Math.ceil(totalElements / 10),
  };
}

describe('WhitelistAdminPageComponent pagination', () => {
  let fixture: ComponentFixture<WhitelistAdminPageComponent>;
  let http: HttpTestingController;
  let compiled: HTMLElement;
  let errors: string[];
  let successes: string[];
  let information: string[];
  const outOfRangeProblem = {
    type: 'https://tpi.utn.edu.ar/errors/validation',
    title: 'Invalid request',
    status: 400,
    detail: 'Some future backend wording.',
    instance: '/api/users/whitelist',
    requestId: 'test-request',
  };
  const pendingRequest: WhitelistRequest = {
    id: 'request-1',
    email: 'requested@example.com',
    status: 'PENDING',
    reason: 'Course invitation',
  };

  beforeEach(async () => {
    errors = [];
    successes = [];
    information = [];
    vi.spyOn(window, 'scrollTo').mockReturnValue(undefined);
    await TestBed.configureTestingModule({
      imports: [WhitelistAdminPageComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: {} },
        {
          provide: ToastService,
          useValue: {
            success: (message: string): void => {
              successes.push(message);
            },
            error: (message: string): void => {
              errors.push(message);
            },
            info: (message: string): void => {
              information.push(message);
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(WhitelistAdminPageComponent);
    compiled = fixture.nativeElement as HTMLElement;
    http.expectOne(API.whitelistRequests).flush([pendingRequest]);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    vi.restoreAllMocks();
  });

  function expectPage(page: number): TestRequest {
    const request = http.expectOne(`${API.whitelist}?page=${page}&size=10`);
    expect(request.request.method).toBe('GET');
    return request;
  }

  function loadPage(page: number, totalElements = 21): void {
    expectPage(page).flush(pageResponse(page, totalElements));
    fixture.detectChanges();
  }

  function button(label: string): HTMLButtonElement {
    const result = Array.from(compiled.querySelectorAll<HTMLButtonElement>('button')).find(
      item => item.textContent?.trim() === label,
    );
    expect(result).toBeDefined();
    return result!;
  }

  function click(label: string): void {
    button(label).click();
    fixture.detectChanges();
  }

  function triggerNavigation(label: string): void {
    const element = fixture.debugElement
      .queryAll(By.css('.pagination-bar generic-button'))
      .find(item => (item.nativeElement as HTMLElement).textContent?.trim() === label);
    element!.triggerEventHandler('click', undefined);
    fixture.detectChanges();
  }

  it('requests page zero with size ten and renders only its content and totals', () => {
    loadPage(0);
    expect(compiled.querySelectorAll('tbody tr').length).toBe(10);
    expect(compiled.textContent).toContain('professor-0@example.com');
    expect(compiled.textContent).not.toContain('professor-10@example.com');
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 1 of 3');
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('21 records');
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(false);
  });

  it('requests the following and previous backend pages when navigating', () => {
    loadPage(0);
    click('Next');
    loadPage(1);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 2 of 3');
    expect(compiled.textContent).toContain('professor-10@example.com');
    click('Previous');
    loadPage(0);
    expect(button('Previous').disabled).toBe(true);
  });

  it('never requests negative pages or pages beyond the final page even if events are triggered', () => {
    loadPage(0);
    triggerNavigation('Previous');
    http.expectNone(request => request.url === API.whitelist);
    click('Next');
    loadPage(1);
    click('Next');
    loadPage(2);
    expect(button('Next').disabled).toBe(true);
    triggerNavigation('Next');
    http.expectNone(request => request.url === API.whitelist);
  });

  it('disables navigation while a page is loading', () => {
    loadPage(0);
    click('Next');
    const request = expectPage(1);
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(true);
    triggerNavigation('Next');
    http.expectNone(item => item.url === API.whitelist);
    request.flush(pageResponse(1));
  });

  it('disables both controls for a single page while showing totals', () => {
    loadPage(0, 3);
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(true);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 1 of 1');
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('3 records');
  });

  it('shows zero totals and disables navigation for an empty whitelist', () => {
    loadPage(0, 0);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 0 of 0');
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('0 records');
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(true);
  });

  it('resets to page zero and reloads after adding an entry', () => {
    loadPage(0);
    click('Next');
    loadPage(1);
    fixture.debugElement
      .query(By.css('generic-input'))
      .triggerEventHandler('valueChange', 'new@example.com');
    fixture.detectChanges();
    button('Habilitar').click();
    const request = http.expectOne(
      request => request.url === API.whitelist && request.method === 'POST',
    );
    expect(request.request.body).toEqual({ email: 'new@example.com', role: 'PROFESSOR' });
    request.flush({ id: 'new-entry' });
    loadPage(0, 22);
    expect(button('Previous').disabled).toBe(true);
    expect(successes.length).toBe(1);
  });

  it('resets to page zero after approval and preserves the resolved request state', () => {
    loadPage(0);
    click('Next');
    loadPage(1);
    click('Aprobar');
    http.expectOne(API.whitelistRequestById(pendingRequest.id)).flush(null);
    const response = pageResponse(0, 22);
    response.content[0].email = pendingRequest.email;
    expectPage(0).flush(response);
    fixture.detectChanges();
    expect(button('Previous').disabled).toBe(true);
    expect(compiled.querySelector('tbody tr')?.textContent).toContain(pendingRequest.email);
    expect(compiled.textContent).toContain('Aprobada');
    http.expectNone(API.whitelistRequests);
  });

  it('does not reload entries after rejecting a request', () => {
    loadPage(0);
    fixture.debugElement
      .query(By.css('generic-textarea'))
      .triggerEventHandler('valueChange', 'Invalid invitation');
    fixture.detectChanges();
    click('Rechazar');
    http.expectOne(API.whitelistRequestById(pendingRequest.id)).flush(null);
    fixture.detectChanges();
    http.expectNone(request => request.url === API.whitelist);
    expect(compiled.textContent).toContain('Rechazada');
  });

  it('moves to the previous page after deleting the only row of a non-first page', () => {
    loadPage(0, 11);
    click('Next');
    loadPage(1, 11);
    click('Quitar');
    http.expectOne(`${API.whitelist}/entry-10`).flush(null);
    loadPage(0, 10);
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(true);
  });

  it('stays on the current page after deleting one of several rows', () => {
    loadPage(0);
    click('Next');
    loadPage(1);
    click('Quitar');
    http.expectOne(`${API.whitelist}/entry-10`).flush(null);
    loadPage(1, 20);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 2 of 2');
  });

  it('keeps page zero valid after deleting the final entry', () => {
    loadPage(0, 1);
    click('Quitar');
    http.expectOne(`${API.whitelist}/entry-0`).flush(null);
    loadPage(0, 0);
    expect(button('Previous').disabled).toBe(true);
  });

  it('preserves the error state when a page request fails', () => {
    expectPage(0).flush(
      { detail: 'Requested page is out of range.' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(compiled.textContent).toContain('No pudimos cargar la whitelist.');
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(true);
    click('Retry');
    loadPage(0);
    expect(button('Next').disabled).toBe(false);
  });

  it('does not advance the confirmed page after failed navigation and allows retry', () => {
    loadPage(0);
    click('Next');
    expectPage(1).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    click('Retry');
    loadPage(0);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 1 of 3');
    click('Next');
    loadPage(1);
  });

  it('recovers once to page zero on validation regardless of the backend detail wording', () => {
    loadPage(0);
    click('Next');
    loadPage(1);
    click('Next');
    expectPage(2).flush(outOfRangeProblem, { status: 400, statusText: 'Bad Request' });
    loadPage(0, 19);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 1 of 2');
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('19 records');
    expect(information).toEqual(['The whitelist changed. Reloading the first page.']);
    expect(compiled.textContent).not.toContain('No pudimos cargar la whitelist.');
    expect(compiled.textContent).not.toContain(outOfRangeProblem.detail);
    expect(button('Previous').disabled).toBe(true);
    http.expectNone(request => request.url === API.whitelist);
  });

  it('recovers to page zero when a validation response omits detail', () => {
    loadPage(0);
    click('Next');
    loadPage(1);
    click('Next');
    expectPage(2).flush(
      { type: outOfRangeProblem.type, title: outOfRangeProblem.title, status: 400 },
      { status: 400, statusText: 'Bad Request' },
    );
    loadPage(0, 19);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 1 of 2');
    expect(compiled.textContent).not.toContain('No pudimos cargar la whitelist.');
    expect(information.length).toBe(1);
    http.expectNone(request => request.url === API.whitelist);
  });

  it('does not retry a validation error while requesting page zero', () => {
    expectPage(0).flush(outOfRangeProblem, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    http.expectNone(request => request.url === API.whitelist);
    expect(compiled.textContent).toContain('No pudimos cargar la whitelist.');
    expect(compiled.textContent).toContain(outOfRangeProblem.detail);
    expect(information).toEqual([]);
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(true);
  });

  it('also handles direct HttpClient range errors without the application interceptor', () => {
    loadPage(0);
    vi.spyOn(TestBed.inject(AdminUsersService), 'listWhitelist').mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 400, error: outOfRangeProblem })),
    );
    click('Next');
    loadPage(0);
    expect(button('Next').disabled).toBe(false);
    expect(information.length).toBe(1);
  });

  it('does not loop if the page-zero recovery request also fails', () => {
    loadPage(0);
    click('Next');
    expectPage(1).flush(outOfRangeProblem, { status: 400, statusText: 'Bad Request' });
    expectPage(0).flush(outOfRangeProblem, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    http.expectNone(request => request.url === API.whitelist);
    expect(compiled.textContent).toContain('No pudimos cargar la whitelist.');
    expect(compiled.textContent).toContain(outOfRangeProblem.detail);
    expect(information.length).toBe(1);
    click('Retry');
    loadPage(0);
  });

  it('does not retry non-validation errors on a non-zero page and shows their problem detail', () => {
    loadPage(0);
    click('Next');
    expectPage(1).flush(
      { ...outOfRangeProblem, type: 'https://tpi.utn.edu.ar/errors/access-denied', status: 403 },
      { status: 403, statusText: 'Forbidden' },
    );
    fixture.detectChanges();
    http.expectNone(request => request.url === API.whitelist);
    expect(compiled.textContent).toContain('No pudimos cargar la whitelist.');
    expect(compiled.textContent).toContain(outOfRangeProblem.detail);
    expect(information).toEqual([]);
    expect(button('Next').disabled).toBe(true);
  });

  it('cancels an older navigation request when an added entry reloads page zero', () => {
    loadPage(0);
    click('Next');
    const older = expectPage(1);
    fixture.debugElement
      .query(By.css('generic-input'))
      .triggerEventHandler('valueChange', 'new@example.com');
    fixture.detectChanges();
    click('Habilitar');
    http
      .expectOne(request => request.url === API.whitelist && request.method === 'POST')
      .flush({ id: 'new-entry' });
    expect(older.cancelled).toBe(true);
    const response = pageResponse(0, 22);
    response.content[0].email = 'new@example.com';
    expectPage(0).flush(response);
    fixture.detectChanges();
    expect(compiled.textContent).toContain('new@example.com');
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 1 of 3');
  });

  it('cancels older navigation on approval and hides unconfirmed pagination status', () => {
    loadPage(0);
    click('Next');
    const older = expectPage(1);
    click('Aprobar');
    http.expectOne(API.whitelistRequestById(pendingRequest.id)).flush(null);
    fixture.detectChanges();
    expect(older.cancelled).toBe(true);
    expect(compiled.querySelector('.pagination-info')?.textContent?.trim()).toBe('');
    loadPage(0, 22);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 1 of 3');
  });

  it('does not announce previous-page totals during an approval refresh', () => {
    loadPage(0);
    click('Next');
    loadPage(1);
    click('Aprobar');
    http.expectOne(API.whitelistRequestById(pendingRequest.id)).flush(null);
    fixture.detectChanges();
    expect(compiled.querySelector('.pagination-info')?.textContent?.trim()).toBe('');
    loadPage(0, 22);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('22 records');
  });

  it('cancels pending whitelist GET requests when the component is destroyed', () => {
    const request = expectPage(0);
    fixture.destroy();
    expect(request.cancelled).toBe(true);
  });

  for (const action of ['add', 'delete', 'approve']) {
    it(`cancels a pending ${action} request on destruction without starting another whitelist load`, () => {
      loadPage(0);
      let request: TestRequest;
      if (action === 'add') {
        fixture.debugElement
          .query(By.css('generic-input'))
          .triggerEventHandler('valueChange', 'new@example.com');
        fixture.detectChanges();
        click('Habilitar');
        request = http.expectOne(item => item.url === API.whitelist && item.method === 'POST');
      } else if (action === 'delete') {
        click('Quitar');
        request = http.expectOne(`${API.whitelist}/entry-0`);
      } else {
        click('Aprobar');
        request = http.expectOne(API.whitelistRequestById(pendingRequest.id));
      }
      fixture.destroy();
      expect(request.cancelled).toBe(true);
      http.expectNone(item => item.url === API.whitelist);
    });
  }

  it('does not navigate or reload after a failed deletion', () => {
    loadPage(0, 11);
    click('Next');
    loadPage(1, 11);
    click('Quitar');
    http
      .expectOne(`${API.whitelist}/entry-10`)
      .flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    http.expectNone(request => request.url === API.whitelist);
    expect(compiled.querySelector('.pagination-info')?.textContent).toContain('Page 2 of 2');
    expect(errors.length).toBe(1);
  });

  it('keeps a persistent live status and native keyboard-accessible pagination buttons', () => {
    loadPage(0);
    const nav = compiled.querySelector('nav.pagination-bar');
    const status = compiled.querySelector('.pagination-info');
    expect(nav?.getAttribute('aria-label')).toBe('Whitelist pagination');
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.getAttribute('aria-live')).toBe('polite');
    expect(status?.getAttribute('aria-atomic')).toBe('true');
    expect(button('Next').tabIndex).toBe(0);
    expect(button('Next').type).toBe('button');
    button('Next').focus();
    expect(document.activeElement).toBe(button('Next'));
    click('Next');
    loadPage(1);
    expect(compiled.querySelector('.pagination-info')).toBe(status);
    expect(status?.textContent).toContain('Page 2 of 3');
    button('Previous').focus();
    expect(document.activeElement).toBe(button('Previous'));
  });
});
