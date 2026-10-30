import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { textOf } from '../../../../testing/dom.testing';
import { SalesSummaryFailure } from '../../data-access/sales-summary.models';
import { SalesFailuresTableComponent } from './sales-failures-table.component';

describe('SalesFailuresTableComponent', () => {
  let fixture: ComponentFixture<SalesFailuresTableComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SalesFailuresTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(SalesFailuresTableComponent);
  });

  function render(failures: SalesSummaryFailure[]): HTMLElement {
    fixture.componentRef.setInput('failures', failures);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('labels the section and the column headers', () => {
    const element = render([]);

    expect(element.querySelector('h4')?.textContent).toContain('Pedidos fallidos por motivo');
    const headers = Array.from(element.querySelectorAll('th')).map(th => th.textContent?.trim());
    expect(headers).toEqual(['Motivo', 'Pedidos']);
  });

  it('renders each reason with a human-readable label and its count', () => {
    const element = render([
      { reason: 'INSUFFICIENT_FUNDS', count: 3 },
      { reason: 'ITEM_PROVISION_FAILED', count: 2 },
      { reason: 'HOLD_NOT_SETTLED', count: 1 },
      { reason: 'EXPIRED', count: 1 },
      { reason: 'REJECTED', count: 1 },
    ]);

    const text = textOf(element);
    expect(text).toContain('Saldo insuficiente');
    expect(text).toContain('No se pudo entregar el ítem');
    expect(text).toContain('No se pudo cobrar la reserva de monedas');
    expect(text).toContain('El pedido venció');
    expect(text).toContain('La reserva de monedas fue rechazada');
    expect(text).not.toContain('INSUFFICIENT_FUNDS');
    expect(element.querySelectorAll('tbody tr').length).toBe(5);
  });

  it('groups the thousands of a count', () => {
    const element = render([{ reason: 'EXPIRED', count: 7150 }]);

    expect(textOf(element)).toContain('7.150');
  });

  it('shows an unknown reason as sent instead of a missing key', () => {
    const element = render([{ reason: 'SOMETHING_NEW' as never, count: 4 }]);

    expect(textOf(element)).toContain('SOMETHING_NEW');
  });

  it('shows the empty message and still explains the stock limitation', () => {
    const element = render([]);

    expect(textOf(element)).toContain('No hubo pedidos fallidos en este período.');
    expect(element.querySelector('.footnote')?.textContent).toContain('falta de stock');
  });
});
