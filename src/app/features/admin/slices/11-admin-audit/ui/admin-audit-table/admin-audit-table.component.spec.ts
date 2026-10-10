import { ComponentFixture, TestBed } from '@angular/core/testing';
import { formatDate } from '@angular/common';

import { AuditEntry } from '../../data-access/admin-audit.models';
import {
  AUDIT_TIMESTAMP_FORMAT,
  MISSING_VALUE,
  resourceOf,
} from '../../data-access/audit-entry.view';
import { AdminAuditTableComponent, traceOf } from './admin-audit-table.component';

const entry: AuditEntry = {
  eventId: 'evt-1',
  eventType: 'PARAMETER_CHANGED',
  occurredAt: '2026-09-26T15:00:00Z',
  correlationId: 'corr-1',
  actorId: 'usr-admin-1',
  role: 'ADMIN',
  source: 'tema-12-backoffice-service',
  payload: { resource: 'PAR-13' },
};

describe('AdminAuditTableComponent', () => {
  let fixture: ComponentFixture<AdminAuditTableComponent>;
  let component: AdminAuditTableComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAuditTableComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAuditTableComponent);
    component = fixture.componentInstance;
  });

  it('rows_entryGiven_mapsActorActionResourceAndDate', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', [entry]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(component.rows()).toEqual([
      {
        occurredAt: formatDate(entry.occurredAt, AUDIT_TIMESTAMP_FORMAT, 'en-US'),
        actor: 'usr-admin-1',
        role: 'ADMIN',
        action: 'PARAMETER_CHANGED',
        resource: 'PAR-13',
        source: 'tema-12-backoffice-service',
        correlationId: 'corr-1',
        trace: 'corr-1…',
      },
    ]);
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-table')).not.toBeNull();
  });

  it('rows_missingOptionalFields_showsPlaceholders', () => {
    // GIVEN
    const minimal: AuditEntry = {
      eventId: 'evt-2',
      eventType: 'LOGIN',
      occurredAt: '2026-09-26T15:00:00Z',
    };
    fixture.componentRef.setInput('entries', [minimal]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const [row] = component.rows();
    expect(row['actor']).toBe(MISSING_VALUE);
    expect(row['role']).toBe(MISSING_VALUE);
    expect(row['resource']).toBe(MISSING_VALUE);
    expect(row['source']).toBe(MISSING_VALUE);
    expect(row['trace']).toBe(MISSING_VALUE);
  });

  it('rows_unparseableDate_keepsTheRawValue', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', [{ ...entry, occurredAt: 'not-a-date' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['occurredAt']).toBe('not-a-date');
  });

  it('template_noEntries_showsEmptyState', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', []);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-empty-state')).not.toBeNull();
    expect(element.querySelector('generic-table')).toBeNull();
  });
});

describe('resourceOf', () => {
  it('resourceOf_targetKeyOnly_usesTargetKey', () => {
    // GIVEN / WHEN / THEN
    expect(resourceOf({ ...entry, payload: { targetKey: 'cred-42' } })).toBe('cred-42');
  });

  it('resourceOf_blankOrNonTextValues_returnsPlaceholder', () => {
    // GIVEN / WHEN / THEN
    expect(resourceOf({ ...entry, payload: { resource: '  ', targetKey: 7 } })).toBe(MISSING_VALUE);
    expect(resourceOf({ ...entry, payload: null })).toBe(MISSING_VALUE);
  });
  it('traceOf_traceparent_dropsTheVersionPrefix', () => {
    expect(traceOf({ ...entry, correlationId: '00-abcdef0123456789-01' })).toBe('abcdef01…');
  });
});
