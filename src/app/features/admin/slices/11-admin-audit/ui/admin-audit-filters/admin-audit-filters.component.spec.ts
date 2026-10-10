import { outputToObservable } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { AuditFilters, EMPTY_AUDIT_FILTERS } from '../../data-access/admin-audit.models';
import {
  AdminAuditFiltersComponent,
  FUTURE_DATE_TIME_MESSAGE,
  INVERTED_RANGE_MESSAGE,
} from './admin-audit-filters.component';

describe('AdminAuditFiltersComponent', () => {
  let fixture: ComponentFixture<AdminAuditFiltersComponent>;
  let component: AdminAuditFiltersComponent;
  let emitted: AuditFilters[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAuditFiltersComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAuditFiltersComponent);
    component = fixture.componentInstance;
    emitted = [];
    outputToObservable(component.filtersApplied).subscribe(filters => emitted.push(filters));
    fixture.detectChanges();
  });

  function buttons(): HTMLElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'));
  }

  it('init_noValues_rendersTheFieldsAndTwoActions', () => {
    // GIVEN / WHEN
    const element = fixture.nativeElement as HTMLElement;

    // THEN
    expect(element.querySelectorAll('generic-input').length).toBe(2);
    expect(element.querySelectorAll('input[type="datetime-local"]').length).toBe(2);
    expect(element.querySelectorAll('generic-select').length).toBe(1);
    expect(buttons().map(button => button.textContent?.trim())).toEqual([
      'Limpiar',
      'Aplicar filtros',
    ]);
  });

  it('fromError_futureStart_showsMessageAndBlocksApply', () => {
    // GIVEN a start far in the future
    component.from.set('2999-01-01T00:00');

    // WHEN
    component.apply();

    // THEN
    expect(component.fromError()).toBe(FUTURE_DATE_TIME_MESSAGE);
    expect(emitted).toEqual([]);
  });

  it('apply_valuesTyped_emitsTrimmedFilters', () => {
    // GIVEN
    component.resource.set('  PAR-13 ');
    component.actorId.set(' usr-admin-1');
    component.eventType.set('PARAMETER_CHANGED ');
    component.from.set('2026-09-26T00:00');
    component.to.set('2026-09-27T23:59');

    // WHEN
    buttons()[1].click();

    // THEN
    expect(emitted).toEqual([
      {
        resource: 'PAR-13',
        actorId: 'usr-admin-1',
        eventType: 'PARAMETER_CHANGED',
        from: '2026-09-26T00:00',
        to: '2026-09-27T23:59',
      },
    ]);
  });

  it('rangeError_fromAfterTo_showsMessageAndBlocksApply', () => {
    // GIVEN
    component.from.set('2026-09-28T00:00');
    component.to.set('2026-09-27T00:00');

    // WHEN
    component.apply();

    // THEN
    expect(component.rangeError()).toBe(INVERTED_RANGE_MESSAGE);
    expect(emitted).toEqual([]);
  });

  it('rangeError_sameInstantOrOneSideEmpty_isValid', () => {
    // GIVEN
    component.from.set('2026-09-27T10:00');
    component.to.set('2026-09-27T10:00');
    const sameInstant = component.rangeError();

    // WHEN
    component.to.set('');

    // THEN
    expect(sameInstant).toBe('');
    expect(component.rangeError()).toBe('');
  });

  it('clear_valuesTyped_resetsFieldsAndEmitsEmptyFilters', () => {
    // GIVEN
    component.resource.set('PAR-13');
    component.from.set('2026-09-26T00:00');

    // WHEN
    buttons()[0].click();

    // THEN
    expect(component.resource()).toBe('');
    expect(component.from()).toBe('');
    expect(emitted).toEqual([EMPTY_AUDIT_FILTERS]);
  });

  it('fromError_clockMovedAfterTheScreenOpened_usesTheLiveClock', () => {
    // GIVEN a value that is future now and becomes past later
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 9, 10, 0, 0));
    component.from.set('2026-10-09T10:20');
    const whileFuture = component.fromError();

    // WHEN the clock advances and the value is set again
    vi.setSystemTime(new Date(2026, 9, 9, 10, 30, 0));
    component.from.set('2026-10-09T10:25');

    // THEN the validation follows the live clock, not the value frozen at open
    expect(whileFuture).toBe(FUTURE_DATE_TIME_MESSAGE);
    expect(component.fromError()).toBe('');

    vi.useRealTimers();
  });
});
