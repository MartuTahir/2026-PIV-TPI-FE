import { ComponentFixture, TestBed } from '@angular/core/testing';
import { formatDate } from '@angular/common';

import en from '../../../../../../../assets/i18n/en.json';
import { I18nPort } from '../../../../../../core/i18n';
import { FakeI18nPort, provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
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

/** Flattens a nested dictionary into dot-separated keys, e.g. `admin.backoffice.audit.events`. */
function flatten(node: unknown, prefix = ''): Record<string, string> {
  if (typeof node !== 'object' || node === null) return { [prefix]: String(node) };
  return Object.entries(node).reduce<Record<string, string>>(
    (flat, [key, value]) => ({ ...flat, ...flatten(value, prefix ? `${prefix}.${key}` : key) }),
    {},
  );
}

/** Text of every `.cell-sub` of the table, whitespace collapsed. */
function subLines(fixture: ComponentFixture<AdminAuditTableComponent>): (string | undefined)[] {
  const element = fixture.nativeElement as HTMLElement;
  return Array.from(element.querySelectorAll('.cell-sub'), sub =>
    sub.textContent?.replace(/\s+/g, ' ').trim(),
  );
}

describe('AdminAuditTableComponent', () => {
  let fixture: ComponentFixture<AdminAuditTableComponent>;
  let component: AdminAuditTableComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAuditTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAuditTableComponent);
    component = fixture.componentInstance;
  });

  it('rows_entryGiven_holdTheVisibleTextOfEveryCell', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', [entry]);

    // WHEN
    fixture.detectChanges();

    // THEN: the rows hold what the ADMIN reads
    expect(component.rows()).toEqual([
      {
        occurredAt: formatDate(entry.occurredAt, AUDIT_TIMESTAMP_FORMAT, 'en-US'),
        actor: 'usr-admin-1',
        role: 'Administrador',
        action: 'Cambio de parámetro',
        actionCode: 'PARAMETER_CHANGED',
        resource: 'PAR-13',
        source: 'Backoffice',
        correlationId: 'corr-1',
        trace: 'corr-1…',
      },
    ]);
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-table')).not.toBeNull();
  });

  describe('people are never shown as an id', () => {
    const ACTOR_UUID = '0b6f6a1e-6d1c-4c52-9a52-6f2f7f4d1c11';
    const uuidEntry: AuditEntry = { ...entry, actorId: ACTOR_UUID };

    function text(): string {
      return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
    }

    it('actor_uuidWithName_showsTheName', () => {
      fixture.componentRef.setInput('entries', [uuidEntry]);
      fixture.componentRef.setInput('names', new Map([[ACTOR_UUID, 'Ana Pérez']]));
      fixture.detectChanges();

      expect(component.rows()[0]['actor']).toBe('Ana Pérez');
      expect(text()).toContain('Ana Pérez');
      expect(text()).not.toContain(ACTOR_UUID);
    });

    it('actor_uuidWithoutName_saysUnnamedInsteadOfTheUuid', () => {
      fixture.componentRef.setInput('entries', [uuidEntry]);
      fixture.detectChanges();

      expect(component.rows()[0]['actor']).toBe('Usuario sin nombre');
      expect(text()).not.toContain(ACTOR_UUID);
    });

    it('actor_uuidWhileNamesAreBeingRead_waitsInsteadOfSayingUnnamed', () => {
      fixture.componentRef.setInput('entries', [uuidEntry]);
      fixture.componentRef.setInput('resolving', true);
      fixture.detectChanges();

      expect(component.rows()[0]['actor']).toBe('…');
    });

    it('resource_uuid_isNamedLikeAnActor', () => {
      const resourceUuid = '22222222-2222-4222-8222-222222222222';
      fixture.componentRef.setInput('entries', [
        { ...entry, payload: { targetKey: resourceUuid } },
      ]);
      fixture.componentRef.setInput('names', new Map([[resourceUuid, 'Beto Gómez']]));
      fixture.detectChanges();

      expect(component.rows()[0]['resource']).toBe('Beto Gómez');
      expect(text()).not.toContain(resourceUuid);
    });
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

  it('rows_blankRoleAndSource_showsPlaceholders', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', [{ ...entry, role: '  ', source: '' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const [row] = component.rows();
    expect(row['role']).toBe(MISSING_VALUE);
    expect(row['source']).toBe(MISSING_VALUE);
  });

  it('rows_unparseableDate_keepsTheRawValue', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', [{ ...entry, occurredAt: 'not-a-date' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['occurredAt']).toBe('not-a-date');
  });

  it('template_knownCodes_showsTheirNamesInsteadOfTheBackendCodes', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', [entry]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Cambio de parámetro');
    expect(text).not.toContain('PARAMETER_CHANGED');
    expect(subLines(fixture)).toEqual(['usr-admin-1 · Administrador', 'Backoffice']);
  });

  it('template_serviceRoleAndSystemActor_showsServiceAndSystem', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', [{ ...entry, actorId: 'SYSTEM_ALIGN', role: 'MS' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(subLines(fixture)[0]).toBe('Sistema · Servicio');
  });

  it('template_unknownCodes_showsThemAsTheyCame', () => {
    // GIVEN: codes with no name yet must stay apart, not collapse into one "Other …" text
    fixture.componentRef.setInput('entries', [
      { ...entry, eventType: 'PARAMETER_REVERTED', role: 'AUDITOR', source: 'chat-service' },
      { ...entry, eventId: 'evt-3', eventType: 'PARAMETER_ARCHIVED', source: 'quiz-service' },
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    const badges = Array.from(element.querySelectorAll('generic-badge'), badge =>
      badge.textContent?.trim(),
    );
    expect(badges).toEqual(['PARAMETER_REVERTED', 'PARAMETER_ARCHIVED']);
    expect(subLines(fixture)).toEqual([
      'usr-admin-1 · AUDITOR',
      'chat-service',
      'usr-admin-1 · Administrador',
      'quiz-service',
    ]);
  });

  it('columns_spanish_namesEveryHeader', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('entries', [entry]);

    // THEN
    expect(component.columns().map(column => column.header)).toEqual([
      'Cuándo',
      'Evento',
      'Recurso y detalle',
      'Traza',
    ]);
  });

  it('columns_onePageOfTheServer_noColumnIsSortable', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('entries', [entry]);

    // THEN: sorting in memory would only reorder the visible page
    expect(component.columns().some(column => column.sortable)).toBe(false);
  });

  it('template_copyButton_isNamedWithTheTraceItCopies', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', [entry]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const button = (fixture.nativeElement as HTMLElement).querySelector('.copy-btn');
    expect(button?.getAttribute('aria-label')).toBe('Copiar traza corr-1');
    expect(button?.getAttribute('title')).toBe('Copiar traza');
  });

  it('template_noEntries_showsEmptyState', () => {
    // GIVEN
    fixture.componentRef.setInput('entries', []);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-empty-state')?.textContent).toContain(
      'Sin registros de auditoría',
    );
    expect(element.querySelector('generic-table')).toBeNull();
  });
});

describe('AdminAuditTableComponent in English', () => {
  it('rowsAndColumns_englishActive_followTheLanguage', async () => {
    // GIVEN
    await TestBed.configureTestingModule({
      imports: [AdminAuditTableComponent],
      providers: [{ provide: I18nPort, useValue: new FakeI18nPort(flatten(en)) }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AdminAuditTableComponent);
    fixture.componentRef.setInput('entries', [{ ...entry, role: 'MS', actorId: 'SYSTEM' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const component = fixture.componentInstance;
    expect(component.columns().map(column => column.header)).toEqual([
      'When',
      'Event',
      'Resource and detail',
      'Trace',
    ]);
    const [row] = component.rows();
    expect(row['action']).toBe('Parameter change');
    expect(row['actor']).toBe('System');
    expect(row['role']).toBe('Service');
    expect(row['source']).toBe('Backoffice');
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
