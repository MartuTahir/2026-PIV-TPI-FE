import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { TimeseriesTableComponent, TimeseriesTableRow } from './timeseries-table.component';

function row(overrides: Partial<TimeseriesTableRow> = {}): TimeseriesTableRow {
  return {
    periodStart: '28/09/2026',
    periodEnd: '04/10/2026',
    cost: 'US$ 1,80',
    calls: '150',
    tokensIn: '70.000',
    tokensOut: '24.000',
    status: 'Cerrado',
    isPartial: false,
    ...overrides,
  };
}

describe('TimeseriesTableComponent', () => {
  let fixture: ComponentFixture<TimeseriesTableComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TimeseriesTableComponent] });
    fixture = TestBed.createComponent(TimeseriesTableComponent);
    fixture.componentRef.setInput('columns', [
      { key: 'periodStart', header: 'Desde' },
      { key: 'cost', header: 'Costo', align: 'right' },
      { key: 'status', header: 'Estado' },
    ]);
  });

  it('shows one row per period, with the status as text', () => {
    fixture.componentRef.setInput('rows', [
      row(),
      row({ periodStart: '05/10/2026', status: 'Parcial', isPartial: true }),
    ]);
    fixture.detectChanges();

    const rows = Array.from(host().querySelectorAll('tbody tr')).map(tr => tr.textContent ?? '');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Cerrado');
    expect(rows[1]).toContain('05/10/2026');
    expect(rows[1]).toContain('Parcial');
  });

  it('labels the columns with their headers', () => {
    fixture.componentRef.setInput('rows', [row()]);
    fixture.detectChanges();

    const headers = Array.from(host().querySelectorAll('th')).map(th => th.textContent?.trim());
    expect(headers).toEqual(expect.arrayContaining(['Desde', 'Costo', 'Estado']));
  });
});
