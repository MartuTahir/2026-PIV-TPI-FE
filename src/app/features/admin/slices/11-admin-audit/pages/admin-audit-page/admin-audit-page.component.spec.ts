import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ExportService } from '../../../07-admin-dashboard-shell/services/export.service';
import {
  AuditEntry,
  AuditExport,
  AuditFilters,
  AuditPage,
  AuditQuery,
  EMPTY_AUDIT_FILTERS,
} from '../../data-access/admin-audit.models';
import { AdminAuditService } from '../../data-access/admin-audit.service';
import { AUDIT_CSV_COLUMNS, toAuditExportRow } from '../../data-access/audit-entry.view';
import {
  AdminAuditPageComponent,
  TRUNCATED_EXPORT_NOTICE,
  auditExportFileName,
} from './admin-audit-page.component';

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
  /** Simulates the resource resolving a new page, so dependent computeds refresh. */
  setValue: (value: T) => void;
}

function stubResource<T>(state: FakeResourceState<T>): FakeResource<T> {
  const value = signal<T | undefined>(state.value);
  const fake: FakeResource<T> = {
    value: (): T | undefined => value(),
    isLoading: (): boolean => state.isLoading ?? false,
    error: (): unknown => state.error,
    reload: (): boolean => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
    setValue: (next: T): void => value.set(next),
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
  source: 'backoffice-service',
  payload: { resource: 'PAR-13' },
};

describe('AdminAuditPageComponent', () => {
  let fixture: ComponentFixture<AdminAuditPageComponent>;
  let resource: FakeResource<AuditPage>;
  let capturedQuery: (() => AuditQuery) | undefined;
  let exportFilters: AuditFilters[];
  let exportResult: Observable<AuditExport>;
  let exportService: {
    exportToJson: ReturnType<typeof vi.fn>;
    exportToCsv: ReturnType<typeof vi.fn>;
  };

  async function createFixture(state: FakeResourceState<AuditPage>): Promise<void> {
    resource = stubResource(state);
    exportFilters = [];
    exportResult = of({ entries: [entry], truncated: false });
    exportService = { exportToJson: vi.fn(), exportToCsv: vi.fn() };
    const serviceStub = {
      auditResource: (query: () => AuditQuery): HttpResourceRef<AuditPage | undefined> => {
        capturedQuery = query;
        return resource as unknown as HttpResourceRef<AuditPage | undefined>;
      },
      fetchForExport: (filters: AuditFilters): Observable<AuditExport> => {
        exportFilters.push(filters);
        return exportResult;
      },
    };
    await TestBed.configureTestingModule({
      imports: [AdminAuditPageComponent],
      providers: [
        { provide: AdminAuditService, useValue: serviceStub },
        { provide: ExportService, useValue: exportService },
      ],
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
    expect(element().querySelector('.table-card[aria-busy="true"]')).not.toBeNull();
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
    await createFixture({ error: backendError(503, 'Service Unavailable') });
    expect(element().textContent).toContain('El Backoffice no está disponible.');

    // WHEN
    button('Reintentar')?.click();

    // THEN
    expect(resource.reloadCalls).toBe(1);
  });

  it('badGateway_502_showsBackendDetail', async () => {
    // GIVEN / WHEN
    await createFixture({
      error: backendError(502, 'The Backoffice did not answer in time'),
    });

    // THEN
    expect(element().textContent).toContain('The Backoffice did not answer in time');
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

  it('previousPage_afterNext_returnsToThePreviousOffset', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 45, nextOffset: 20 } });
    fixture.componentInstance.nextPage();

    // WHEN
    fixture.componentInstance.previousPage();

    // THEN
    expect(fixture.componentInstance.offset()).toBe(0);
    expect(fixture.componentInstance.hasPrevious()).toBe(false);
  });

  it('previousPage_backendStepNotPageSize_returnsToTheExactVisitedOffsets', async () => {
    // GIVEN: the backend advances 15 records per page instead of AUDIT_PAGE_SIZE
    await createFixture({ value: { items: [entry], total: 45, nextOffset: 15 } });
    fixture.componentInstance.nextPage();
    resource.setValue({ items: [entry], total: 45, nextOffset: 30 });
    fixture.componentInstance.nextPage();
    expect(fixture.componentInstance.offset()).toBe(30);

    // WHEN
    fixture.componentInstance.previousPage();
    const afterFirstBack = fixture.componentInstance.offset();
    fixture.componentInstance.previousPage();

    // THEN
    expect(afterFirstBack).toBe(15);
    expect(fixture.componentInstance.offset()).toBe(0);
    expect(fixture.componentInstance.hasPrevious()).toBe(false);
  });

  it('applyFilters_onLaterPage_resetsOffsetHistoryAndForwardsFilters', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 45, nextOffset: 20 } });
    fixture.componentInstance.nextPage();
    expect(fixture.componentInstance.hasPrevious()).toBe(true);
    const filters = { ...EMPTY_AUDIT_FILTERS, eventType: 'PARAMETER_CHANGED' };

    // WHEN
    fixture.componentInstance.applyFilters(filters);

    // THEN
    expect(capturedQuery?.()).toEqual({ filters, offset: 0 });
    expect(fixture.componentInstance.hasPrevious()).toBe(false);
  });

  it('applyFilters_afterAnError_queriesTheNewFiltersFromTheFirstPage', async () => {
    // GIVEN
    await createFixture({
      error: backendError(502, 'The Backoffice did not answer in time'),
    });
    const filters = { ...EMPTY_AUDIT_FILTERS, resource: 'PAR-13', from: '2026-09-26T00:00' };

    // WHEN
    fixture.componentInstance.applyFilters(filters);

    // THEN
    expect(capturedQuery?.()).toEqual({ filters, offset: 0 });
  });
  it('exportHistory_json_downloadsEveryFilteredRecordWithTheFrontKeys', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });
    const filters = { ...EMPTY_AUDIT_FILTERS, resource: 'PAR-13' };
    fixture.componentInstance.applyFilters(filters);

    // WHEN
    fixture.componentInstance.exportHistory('json');

    // THEN
    expect(exportFilters).toEqual([filters]);
    expect(exportService.exportToJson).toHaveBeenCalledWith([entry], auditExportFileName());
    expect(exportService.exportToCsv).not.toHaveBeenCalled();
    expect(fixture.componentInstance.exporting()).toBe(false);
  });

  it('exportHistory_csv_downloadsTheTableColumnsWithThePayload', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });

    // WHEN
    fixture.componentInstance.exportHistory('csv');

    // THEN
    expect(exportService.exportToCsv).toHaveBeenCalledWith(
      [toAuditExportRow(entry, 'en-US')],
      auditExportFileName(),
      AUDIT_CSV_COLUMNS,
    );
  });

  it('exportHistory_truncated_showsThePartialExportNotice', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 5000, nextOffset: 20 } });
    exportResult = of({ entries: [entry], truncated: true });

    // WHEN
    fixture.componentInstance.exportHistory('csv');
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.exportNotice()).toBe(TRUNCATED_EXPORT_NOTICE);
    expect(element().textContent).toContain(TRUNCATED_EXPORT_NOTICE);
  });

  it('exportHistory_backendFails_showsTheErrorAndSavesNothing', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });
    exportResult = throwError(() => backendError(503, 'Service Unavailable'));

    // WHEN
    fixture.componentInstance.exportHistory('json');
    fixture.detectChanges();

    // THEN
    expect(exportService.exportToJson).not.toHaveBeenCalled();
    expect(element().textContent).toContain('No se pudo exportar la auditoría');
    expect(element().textContent).toContain('El Backoffice no está disponible.');
    expect(fixture.componentInstance.exporting()).toBe(false);
  });

  it('exportHistory_whileExporting_ignoresASecondRequest', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });
    const pending = new Subject<AuditExport>();
    exportResult = pending;
    fixture.componentInstance.exportHistory('json');

    // WHEN
    fixture.componentInstance.exportHistory('csv');
    pending.next({ entries: [entry], truncated: false });
    pending.complete();

    // THEN
    expect(exportFilters.length).toBe(1);
    expect(exportService.exportToCsv).not.toHaveBeenCalled();
  });

  it('exportButtons_click_downloadEachFormat', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });

    // WHEN
    button('Exportar CSV')?.querySelector('button')?.click();
    fixture.detectChanges();

    // THEN
    expect(exportService.exportToCsv).toHaveBeenCalledTimes(1);
    expect(exportService.exportToJson).not.toHaveBeenCalled();

    // WHEN
    button('Exportar JSON')?.querySelector('button')?.click();

    // THEN
    expect(exportService.exportToJson).toHaveBeenCalledWith([entry], auditExportFileName());
    expect(exportService.exportToCsv).toHaveBeenCalledTimes(1);
  });

  it('exportDisabled_whileThePageLoads_isTrue', async () => {
    // GIVEN / WHEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null }, isLoading: true });

    // THEN
    expect(fixture.componentInstance.exportDisabled()).toBe(true);
  });

  it('exportDisabled_afterTheHistoryFailed_isTrue', async () => {
    // GIVEN / WHEN
    await createFixture({ error: backendError(503, 'Service Unavailable') });

    // THEN
    expect(fixture.componentInstance.exportDisabled()).toBe(true);
    fixture.componentInstance.exportHistory('csv');
    expect(exportFilters).toEqual([]);
  });

  it('applyFilters_afterATruncatedExport_dropsThePartialNotice', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 5000, nextOffset: 20 } });
    exportResult = of({ entries: [entry], truncated: true });
    fixture.componentInstance.exportHistory('csv');
    fixture.detectChanges();
    expect(element().textContent).toContain(TRUNCATED_EXPORT_NOTICE);

    // WHEN
    fixture.componentInstance.applyFilters({ ...EMPTY_AUDIT_FILTERS, resource: 'PAR-01' });
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.exportNotice()).toBeNull();
    expect(element().textContent).not.toContain(TRUNCATED_EXPORT_NOTICE);
  });

  it('applyFilters_afterAFailedExport_dropsTheError', async () => {
    // GIVEN
    await createFixture({ value: { items: [entry], total: 1, nextOffset: null } });
    exportResult = throwError(() => backendError(503, 'Service Unavailable'));
    fixture.componentInstance.exportHistory('json');
    fixture.detectChanges();
    expect(element().textContent).toContain('No se pudo exportar la auditoría');

    // WHEN
    fixture.componentInstance.applyFilters({ ...EMPTY_AUDIT_FILTERS, resource: 'PAR-01' });
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.exportFailure()).toBeNull();
    expect(element().textContent).not.toContain('No se pudo exportar la auditoría');
  });

  it('exportHistory_emptyHistory_isDisabledAndDoesNothing', async () => {
    // GIVEN
    await createFixture({ value: { items: [], total: 0, nextOffset: null } });

    // WHEN
    fixture.componentInstance.exportHistory('json');

    // THEN
    expect(fixture.componentInstance.exportDisabled()).toBe(true);
    expect(exportFilters).toEqual([]);
  });

  it('auditExportFileName_givenDay_namesTheFileAfterIt', () => {
    // GIVEN / WHEN
    const name = auditExportFileName(new Date(2026, 9, 7, 12, 0));

    // THEN
    expect(name).toBe('auditoria-administrativa-2026-10-07');
  });

  it('auditExportFileName_lateAtNight_usesTheLocalDay', () => {
    // GIVEN 23:30 local time, already the next day in UTC west of Greenwich
    const lateAtNight = new Date(2026, 9, 8, 23, 30);

    // WHEN
    const name = auditExportFileName(lateAtNight);

    // THEN
    expect(name).toBe('auditoria-administrativa-2026-10-08');
  });
});
