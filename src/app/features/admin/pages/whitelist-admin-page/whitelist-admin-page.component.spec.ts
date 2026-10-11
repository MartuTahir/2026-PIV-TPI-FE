import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { vi } from 'vitest';
import { GenericSelect } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { API } from '../../../../core/config/api.config';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { Role } from '../../../../core/models/auth.model';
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
  let actorRoles: ReturnType<typeof signal<Role[]>>;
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
    actorRoles = signal<Role[]>(['ADMIN']);
    vi.spyOn(window, 'scrollTo').mockReturnValue(undefined);
    await TestBed.configureTestingModule({
      imports: [WhitelistAdminPageComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: TokenStoreService,
          useValue: {
            hasAnyRole: (allowed: Role[]) => actorRoles().some(role => allowed.includes(role)),
            isAdmin: () => actorRoles().includes('ADMIN'),
          },
        },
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
    setRole('ADMIN');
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

  function setRole(role: 'ADMIN' | 'GESTOR' | 'PROFESSOR'): void {
    actorRoles.set([role]);
  }

  function roleOptions(): { value: string; label: string }[] {
    const select = fixture.debugElement.query(By.css('generic-select'))
      .componentInstance as GenericSelect;
    return select.options();
  }

  it('offers ADMIN, GESTOR, and PROFESSOR targets only to ADMIN', () => {
    loadPage(0);
    expect(roleOptions().map(option => option.value)).toEqual(['ADMIN', 'GESTOR', 'PROFESSOR']);
    setRole('GESTOR');
    fixture.detectChanges();
    expect(roleOptions().map(option => option.value)).toEqual(['GESTOR', 'PROFESSOR']);
    setRole('PROFESSOR');
    fixture.detectChanges();
    expect(roleOptions()).toEqual([]);
  });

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
    button('Invitar').click();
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
    click('Rechazar');
    fixture.debugElement
      .query(By.css('generic-textarea'))
      .triggerEventHandler('valueChange', 'Invalid invitation');
    fixture.detectChanges();
    click('Confirmar rechazo');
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
    expect(compiled.textContent).toContain('No pudimos cargar la lista blanca.');
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(true);
    click('Reintentar');
    loadPage(0);
    expect(button('Next').disabled).toBe(false);
  });

  it('does not advance the confirmed page after failed navigation and allows retry', () => {
    loadPage(0);
    click('Next');
    expectPage(1).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    click('Reintentar');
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
    expect(compiled.textContent).not.toContain('No pudimos cargar la lista blanca.');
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
    expect(compiled.textContent).not.toContain('No pudimos cargar la lista blanca.');
    expect(information.length).toBe(1);
    http.expectNone(request => request.url === API.whitelist);
  });

  it('does not retry a validation error while requesting page zero', () => {
    expectPage(0).flush(outOfRangeProblem, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    http.expectNone(request => request.url === API.whitelist);
    expect(compiled.textContent).toContain('No pudimos cargar la lista blanca.');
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
    expect(compiled.textContent).toContain('No pudimos cargar la lista blanca.');
    expect(compiled.textContent).toContain(outOfRangeProblem.detail);
    expect(information.length).toBe(1);
    click('Reintentar');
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
    expect(compiled.textContent).toContain('No pudimos cargar la lista blanca.');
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
    click('Invitar');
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

  it('tells the inviter when the email is already registered with the same role', () => {
    loadPage(0);
    fixture.debugElement
      .query(By.css('generic-input'))
      .triggerEventHandler('valueChange', 'ana@utn.edu.ar');
    fixture.detectChanges();
    click('Invitar');
    http
      .expectOne(request => request.url === API.whitelist && request.method === 'POST')
      .flush(
        {
          type: 'https://tpi.utn.frc/errors/already-registered',
          title: 'Already registered',
          status: 409,
          detail: 'An account with that email is already registered.',
          instance: '/api/users/whitelist',
        },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();
    expect(errors).toEqual(['Ese correo ya está registrado.']);
  });

  it('names the current role when the account has a different one', () => {
    loadPage(0);
    fixture.debugElement
      .query(By.css('generic-select'))
      .triggerEventHandler('valueChange', 'GESTOR');
    fixture.debugElement
      .query(By.css('generic-input'))
      .triggerEventHandler('valueChange', 'ana@utn.edu.ar');
    fixture.detectChanges();
    click('Invitar');
    const post = http.expectOne(
      request => request.url === API.whitelist && request.method === 'POST',
    );
    expect(post.request.body).toEqual({ email: 'ana@utn.edu.ar', role: 'GESTOR' });
    post.flush(
      {
        type: 'https://tpi.utn.frc/errors/already-registered-other-role',
        title: 'Already registered',
        status: 409,
        detail: 'An account with that email is already registered with another role.',
        instance: '/api/users/whitelist',
        currentRole: 'PROFESSOR',
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(errors).toEqual([
      'Ese correo ya está registrado como Profesor. Si querés que tenga otro rol, podés manejarlo desde el panel de administración de usuarios.',
    ]);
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
        click('Invitar');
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

describe('WhitelistAdminPageComponent · expiration', () => {
  let fixture: ComponentFixture<WhitelistAdminPageComponent>;
  let http: HttpTestingController;
  let toast: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };

  function request(status: WhitelistRequest['status'], id = 'request-1'): WhitelistRequest {
    return {
      id,
      email: `${id}@utn.edu.ar`,
      status,
      reason: 'Designación de cátedra',
      rejectionReason: status === 'REJECTED' ? 'No corresponde' : undefined,
      createdAt: '2030-01-01T00:00:00Z',
      expiresAt: '2030-01-08T00:00:00Z',
    };
  }

  beforeEach(() => {
    toast = { error: vi.fn(), success: vi.fn() };
    TestBed.configureTestingModule({
      imports: [WhitelistAdminPageComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ToastService, useValue: toast },
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(WhitelistAdminPageComponent);
    http.expectOne(`${API.whitelist}?page=0&size=10`).flush(pageResponse(0, 0));
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      callback(0);
      return 0;
    });
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    vi.restoreAllMocks();
  });

  function load(rows: WhitelistRequest[]): void {
    http.expectOne('/api/users/whitelist/requests').flush(rows);
    fixture.detectChanges();
  }

  function row(id = 'request-1'): HTMLElement {
    const root = fixture.nativeElement as HTMLElement;
    const card = Array.from(root.querySelectorAll<HTMLElement>('generic-card')).find(
      item => item.querySelector('.request-email')?.textContent?.trim() === `${id}@utn.edu.ar`,
    );
    if (!card) throw new Error(`Missing request card ${id}`);
    return card;
  }

  function clickAction(label: string, id = 'request-1'): void {
    const button = Array.from(
      row(id).querySelectorAll<HTMLButtonElement>('generic-button button'),
    ).find(item => item.textContent?.trim() === label);
    if (!button) throw new Error(`Missing ${label} action`);
    button.click();
    fixture.detectChanges();
  }

  function expectExpiredCard(id = 'request-1'): void {
    const card = row(id);
    expect(card.querySelector('generic-badge')?.textContent?.trim()).toBe('Vencida');
    expect(card.textContent).not.toContain('Pendiente');
    expect(card.querySelector('generic-button')).toBeNull();
    expect(card.querySelector('generic-textarea')).toBeNull();
    expect(card.querySelector('.request-actions')).toBeNull();
  }

  it('reports a failed invitation resend as an error', () => {
    load([]);
    const component = fixture.componentInstance as unknown as {
      resendInvitation(entry: {
        id: string;
        email: string;
        role: 'PROFESSOR';
        invitation: { id: string; state: 'EXPIRED'; expiresAt: string };
      }): void;
    };
    component.resendInvitation({
      id: 'entry-1',
      email: 'ada@utn.edu.ar',
      role: 'PROFESSOR',
      invitation: { id: 'inv-1', state: 'EXPIRED', expiresAt: '2026-01-01T00:00:00Z' },
    });
    http
      .expectOne('/api/users/staff-invitations/inv-1/resend')
      .flush(null, { status: 500, statusText: 'Server Error' });
    expect(toast.error).toHaveBeenCalledWith('No pudimos reenviar la invitación.');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('shows explicit Vencida text with no review actions or rejection textarea', () => {
    load([request('EXPIRED')]);
    expectExpiredCard();
    expect(row().textContent).toContain('Venció:');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Finalizadas');
  });

  it('preserves pending controls, deadline display, and approval behavior', () => {
    load([request('PENDING')]);
    expect(row().querySelector('generic-badge')).toBeNull();
    expect(row().querySelector('generic-textarea')).toBeNull();
    expect(row().textContent).toContain('Pide rol');
    expect(row().textContent).toContain('Vence:');
    clickAction('Aprobar');
    const patch = http.expectOne('/api/users/whitelist/requests/request-1');
    expect(patch.request.body).toEqual({ approve: true });
    patch.flush(null);
    http.expectOne(`${API.whitelist}?page=0&size=10`).flush(pageResponse(0, 0));
    fixture.detectChanges();
    expect(row().querySelector('generic-badge')?.textContent?.trim()).toBe('Aprobada');
    expect(toast.success).toHaveBeenCalledWith('Solicitud aprobada');
  });

  it('preserves pending rejection with the existing reason payload', () => {
    load([request('PENDING')]);
    clickAction('Rechazar');
    fixture.componentInstance.setRejectionReason('request-1', 'No corresponde');
    fixture.detectChanges();
    clickAction('Confirmar rechazo');
    const patch = http.expectOne('/api/users/whitelist/requests/request-1');
    expect(patch.request.body).toEqual({ approve: false, rejection_reason: 'No corresponde' });
    patch.flush(null);
    fixture.detectChanges();
    expect(row().textContent).toContain('Rechazada');
    expect(row().textContent).toContain('No corresponde');
    expect(toast.success).toHaveBeenCalledWith('Solicitud rechazada');
  });

  it('asks for a reason before rejecting and does not send an empty one', () => {
    load([request('PENDING')]);
    clickAction('Rechazar');
    expect(row().querySelector('generic-textarea')).not.toBeNull();
    clickAction('Confirmar rechazo');
    http.expectNone('/api/users/whitelist/requests/request-1');
    expect(toast.error).toHaveBeenCalledWith('El rechazo exige un motivo');
  });

  it('closes the reason box when Rechazar is pressed again', () => {
    load([request('PENDING')]);
    clickAction('Rechazar');
    clickAction('Rechazar');
    expect(row().querySelector('generic-textarea')).toBeNull();
  });

  it('shows only the pending panel until another tab is selected', () => {
    load([request('PENDING')]);
    const root = fixture.nativeElement as HTMLElement;
    const panels = Array.from(root.querySelectorAll<HTMLElement>('section.panel'));
    expect(panels.map(panel => panel.hidden)).toEqual([false, true, true]);
  });

  it('loads the administrators only when their tab opens and lists just ADMIN accounts', () => {
    load([]);
    const user = (id: string, role: string, accountStatus = 'ACTIVE'): unknown => ({
      id,
      firstNames: id,
      lastNames: 'Test',
      email: `${id}@utn.edu.ar`,
      role,
      accountStatus,
    });
    http.expectNone(API.users);

    const tabButton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find(item => item.textContent?.includes('Administradores'));
    tabButton!.click();
    http
      .expectOne(API.users)
      .flush([user('ana', 'ADMIN'), user('beto', 'PROFESSOR'), user('carla', 'ADMIN', 'INACTIVE')]);
    fixture.detectChanges();

    const panel = (fixture.nativeElement as HTMLElement).querySelectorAll('section.panel')[2];
    expect(panel.textContent).toContain('ana@utn.edu.ar');
    expect(panel.textContent).toContain('carla@utn.edu.ar');
    expect(panel.textContent).not.toContain('beto@utn.edu.ar');
    expect(panel.querySelector('.admin-count')?.textContent).toContain('1');
  });

  for (const [status, label] of [
    ['APPROVED', 'Aprobada'],
    ['REJECTED', 'Rechazada'],
  ] as const) {
    it(`preserves ${status} rendering without resolution actions`, () => {
      load([request(status)]);
      expect(row().querySelector('generic-badge')?.textContent?.trim()).toBe(label);
      expect(row().querySelector('generic-button')).toBeNull();
      expect(row().querySelector('generic-textarea')).toBeNull();
    });
  }

  for (const returnedStatus of ['EXPIRED', 'PENDING'] as const) {
    it(`handles a stale expired-review error even when reload returns ${returnedStatus}`, () => {
      load([request('PENDING')]);
      clickAction('Aprobar');
      expect(row().querySelector('.request-actions generic-spinner')).not.toBeNull();
      const patch = http.expectOne('/api/users/whitelist/requests/request-1');
      patch.flush(
        {
          type: 'https://tpi.utn.frc/errors/whitelist-request-expired',
          title: 'Whitelist request expired',
          status: 400,
          detail: 'This text may change without changing client behavior.',
          instance: '/api/users/whitelist/requests/request-1',
        },
        { status: 400, statusText: 'Bad Request' },
      );
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(
        'La solicitud venció y ya no puede aprobarse ni rechazarse.',
      );
      load([request(returnedStatus), request('PENDING', 'request-2')]);
      expectExpiredCard();
      clickAction('Aprobar', 'request-2');
      http.expectOne('/api/users/whitelist/requests/request-2').flush(
        {
          type: 'https://tpi.utn.frc/errors/validation',
          status: 400,
          detail: 'Other validation',
        },
        { status: 400, statusText: 'Bad Request' },
      );
    });
  }

  it('names the current role when approving a request for an account with another role', () => {
    load([request('PENDING')]);
    clickAction('Aprobar');
    http.expectOne('/api/users/whitelist/requests/request-1').flush(
      {
        type: 'https://tpi.utn.frc/errors/already-registered-other-role',
        title: 'Already registered',
        status: 409,
        detail: 'An account with that email is already registered with another role.',
        instance: '/api/users/whitelist/requests/request-1',
        current_role: 'GESTOR',
      },
      { status: 409, statusText: 'Conflict' },
    );
    expect(toast.error).toHaveBeenCalledWith(
      'Ese correo ya está registrado como Gestor. Si querés que tenga otro rol, podés manejarlo desde el panel de administración de usuarios.',
    );
  });
});
