import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  AuditEntry,
  AuditPage,
  AuditQuery,
  EMPTY_AUDIT_FILTERS,
} from '../../data-access/admin-audit.models';
import { AdminAuditService } from '../../data-access/admin-audit.service';
import { AdminAuditPageComponent } from './admin-audit-page.component';

interface FakeResourceState<T> {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource<T>(state: FakeResourceState<T>): FakeResource<T> {
  const fake: FakeResource<T> = {
    value: (): T | undefined => state.value,
    isLoading: (): boolean => state.isLoading ?? false,
    error: (): unknown => state.error,
    reload: (): boolean => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

function backendError(status: number, message: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: { timestamp: '2026-09-27T20:00:00Z', status, error: 'Error', message },
  });
}

const entry: AuditEntry = {
  eventId: 'evt-1',
  eventType: 'PARAMETER_CHANGED',
  occurredAt: '2026-09-26T15:00:00Z',
  actorId: 'usr-admin-1',
  role: 'ADMIN',
  source: 'tema-12-backoffice-service',
  payload: { resource: 'PAR-13' },
};

describe('AdminAuditPageComponent', () => {
  let fixture: ComponentFixture<AdminAuditPageComponent>;
  let resource: FakeResource<AuditPage>;
  let capturedQuery: (() => AuditQuery) | undefined;

  async function createFixture(state: FakeResourceState<AuditPage>): Promise<void> {
    resource = stubResource(state);
    const serviceStub = {
      auditResource: (query: () => AuditQuery): HttpResourceRef<AuditPage | undefined> => {
        capturedQuery = query;
        return resource as unknown as HttpResourceRef<AuditPage | undefined>;
      },
    };
    await TestBed.configureTestingModule({
      imports: [AdminAuditPageComponent],
      providers: [{ provide: AdminAuditService, useValue: serviceStub }],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAuditPageComponent);
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function button(label: string): HTMLElement | undefined {
    return Array.from(element().querySelectorAll<HTMLElement>('generic-button')).find(
      candidate => candidate.textContent?.trim() === label,
    );
  }

  it('init_firstLoad_queriesFirstPageWithoutFilters', async () => {
    // GIVEN / WHEN
    await createFixture({ isLoading: true });

    // THEN
    expect(capturedQuery?.()).toEqual({ filters: EMPTY_AUDIT_FILTERS, offset: 0 });
    expect(element().querySelector('generic-spinner')).not.toBeNull();
    expect(element().querySelector('app-admin-audit-table')).toBeNull();
  });

  it('init_pageLoaded_rendersTableAndRange', async () => {
    // GIVEN / WHEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });

    // THEN
    expect(element().querySelector('app-admin-audit-filters')).not.toBeNull();
    expect(element().querySelector('app-admin-audit-table')).not.toBeNull();
    expect(element().textContent).toContain('Mostrando 1–1 de 1');
  });

  it('init_nullItemsAndTotal_defaultsToEmptyListWithoutRange', async () => {
    // GIVEN / WHEN
    await createFixture({ value: { items: null, total: null, nextOffset: null } });

    // THEN
    expect(fixture.componentInstance.entries()).toEqual([]);
    expect(fixture.componentInstance.rangeLabel()).toBe('');
  });

  it('forbidden_403_showsPermissionMessageWithoutRetry', async () => {
    // GIVEN / WHEN
    await createFixture({ error: backendError(403, 'Access denied: insufficient permissions') });

    // THEN
    expect(element().textContent).toContain(
      'No tenés permisos para ver la auditoría administrativa.',
    );
    expect(button('Reintentar')).toBeUndefined();
    expect(element().querySelector('app-admin-audit-table')).toBeNull();
  });

  it('unavailable_503_retryClicked_reloadsTheResource', async () => {
    // GIVEN
    await createFixture({ error: backendError(503, 'The identity service is not available') });
    expect(element().textContent).toContain('El servicio de identidad no está disponible.');

    // WHEN
    button('Reintentar')?.click();

    // THEN
    expect(resource.reloadCalls).toBe(1);
  });

  it('badGateway_502_showsBackendDetail', async () => {
    // GIVEN / WHEN
    await createFixture({
      error: backendError(502, 'The identity service does not expose the audit history'),
    });

    // THEN
    expect(element().textContent).toContain(
      'The identity service does not expose the audit history',
    );
    expect(button('Reintentar')).toBeDefined();
  });

  it('nextPage_nextOffsetGiven_movesToThatOffset', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 45, nextOffset: 20 } });

    // WHEN
    button('Siguiente')?.click();

    // THEN
    expect(fixture.componentInstance.offset()).toBe(20);
    expect(capturedQuery?.().offset).toBe(20);
  });

  it('nextPage_lastPage_keepsOffsetAndDisablesNext', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });

    // WHEN
    fixture.componentInstance.nextPage();

    // THEN
    expect(fixture.componentInstance.hasNext()).toBe(false);
    expect(fixture.componentInstance.offset()).toBe(0);
  });

  it('previousPage_firstPage_neverGoesBelowZero', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });

    // WHEN
    fixture.componentInstance.previousPage();

    // THEN
    expect(fixture.componentInstance.hasPrevious()).toBe(false);
    expect(fixture.componentInstance.offset()).toBe(0);
  });

  it('previousPage_secondPage_goesBackOnePage', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 45, nextOffset: 40 } });
    fixture.componentInstance.offset.set(20);

    // WHEN
    fixture.componentInstance.previousPage();

    // THEN
    expect(fixture.componentInstance.offset()).toBe(0);
  });

  it('applyFilters_onLaterPage_resetsOffsetAndForwardsFilters', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 45, nextOffset: 40 } });
    fixture.componentInstance.offset.set(20);
    const filters = { ...EMPTY_AUDIT_FILTERS, eventType: 'PARAMETER_CHANGED' };

    // WHEN
    fixture.componentInstance.applyFilters(filters);

    // THEN
    expect(capturedQuery?.()).toEqual({ filters, offset: 0 });
  });
});
