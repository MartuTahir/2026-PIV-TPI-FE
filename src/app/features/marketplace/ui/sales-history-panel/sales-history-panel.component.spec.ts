import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SalesHistoryPage } from '../../data-access/sales-summary.models';
import { SalesHistoryPanelComponent } from './sales-history-panel.component';

const HISTORY: SalesHistoryPage = {
  content: [
    {
      orderId: 'o-2',
      studentId: 'u-1',
      displayName: 'Ana Pérez',
      orderKind: 'CHEST',
      chestId: 3,
      itemName: 'Cofrazo',
      itemType: null,
      units: 1,
      coinsSpent: 1000,
      purchasedAt: '2026-10-30T14:00:00Z',
    },
    {
      orderId: 'o-1',
      studentId: 'u-2',
      displayName: null,
      orderKind: 'DIRECT',
      offerId: 5,
      itemName: 'Vidilla',
      itemType: 'LIFE',
      units: 1,
      coinsSpent: 1,
      purchasedAt: '2026-10-29T14:00:00Z',
    },
  ],
  page: { size: 10, number: 0, totalElements: 2, totalPages: 1 },
  totals: { orders: 2, units: 2, coinsSpent: 1001 },
  facets: {
    students: [
      { studentId: 'u-1', displayName: 'Ana Pérez', orders: 1, units: 1, coinsSpent: 1000 },
      { studentId: 'u-2', displayName: null, orders: 1, units: 1, coinsSpent: 1 },
    ],
    items: [
      {
        orderKind: 'CHEST',
        chestId: 3,
        itemName: 'Cofrazo',
        orders: 1,
        units: 1,
        coinsSpent: 1000,
      },
      { orderKind: 'DIRECT', offerId: 5, itemName: 'Vidilla', orders: 1, units: 1, coinsSpent: 1 },
    ],
  },
};

describe('SalesHistoryPanelComponent', () => {
  let fixture: ComponentFixture<SalesHistoryPanelComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SalesHistoryPanelComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(SalesHistoryPanelComponent);
    fixture.componentRef.setInput('history', HISTORY);
    fixture.detectChanges();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('lists who bought what, with the totals of the filtered set', () => {
    const rows = Array.from(host().querySelectorAll('tbody tr'));
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Ana Pérez');
    expect(rows[0].textContent).toContain('Cofre: Cofrazo');
    expect(rows[1].textContent).toContain('Alumno sin nombre');
    expect(rows[1].textContent).toContain('Vidilla');
    expect(host().querySelector('.totals')?.textContent).toContain('1.001');
  });

  it('offers every buyer and item as a filter, with what they spent', () => {
    const options = Array.from(host().querySelectorAll('option')).map(o => o.textContent?.trim());
    expect(options).toContain('Todas las personas');
    expect(options).toContain('Ana Pérez · 1.000 monedas');
    expect(options).toContain('Cofre: Cofrazo · 1.000 monedas');
  });

  it('emits the person picked and offers to clear the filters once one is set', () => {
    const picked: string[] = [];
    fixture.componentInstance.studentIdChange.subscribe(value => picked.push(value));
    const select = host().querySelector('select')!;
    select.value = 'u-1';
    select.dispatchEvent(new Event('change'));
    expect(picked).toEqual(['u-1']);

    expect(host().textContent).not.toContain('Limpiar filtros');
    fixture.componentRef.setInput('studentId', 'u-1');
    fixture.detectChanges();
    expect(host().textContent).toContain('Limpiar filtros');
  });

  it('shows the error with a retry instead of the table', () => {
    fixture.componentRef.setInput('failed', true);
    fixture.detectChanges();
    expect(host().textContent).toContain('No pudimos cargar el historial de compras.');
    expect(host().querySelector('tbody')).toBeNull();
  });
});
