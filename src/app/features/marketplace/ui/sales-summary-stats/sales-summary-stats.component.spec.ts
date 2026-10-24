import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { textOf } from '../../../../testing/dom.testing';
import { SalesSummaryStatsComponent } from './sales-summary-stats.component';

describe('SalesSummaryStatsComponent', () => {
  let fixture: ComponentFixture<SalesSummaryStatsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SalesSummaryStatsComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(SalesSummaryStatsComponent);
  });

  function render(totalCoinsSpent: number, confirmedOrders: number, failedOrders: number): void {
    fixture.componentRef.setInput('totalCoinsSpent', totalCoinsSpent);
    fixture.componentRef.setInput('confirmedOrders', confirmedOrders);
    fixture.componentRef.setInput('failedOrders', failedOrders);
    fixture.detectChanges();
  }

  it('shows each figure next to its text label', () => {
    render(900, 6, 2);

    const stats = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-stat'),
    ).map(stat => textOf(stat));
    expect(stats.length).toBe(4);
    expect(stats[0]).toContain('Monedas gastadas');
    expect(stats[0]).toContain('900');
    expect(stats[1]).toContain('Pedidos confirmados');
    expect(stats[1]).toContain('6');
    expect(stats[2]).toContain('Pedidos fallidos');
    expect(stats[2]).toContain('2');
    // No average is passed: a dash, never a made-up zero.
    expect(stats[3]).toContain('Promedio por pedido');
    expect(stats[3]).toContain('—');
  });

  it('shows the average per order when it is known', () => {
    render(900, 6, 2);
    fixture.componentRef.setInput('averagePerOrder', 150);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Promedio por pedido 150');
  });

  it('renders zeros as valid figures', () => {
    render(0, 0, 0);

    expect(textOf(fixture)).toContain('Monedas gastadas 0');
    expect(textOf(fixture)).toContain('Pedidos fallidos 0');
  });

  it('groups thousands with the Spanish pattern', () => {
    render(34130, 1200, 7);

    expect(textOf(fixture)).toContain('Monedas gastadas 34.130');
    expect(textOf(fixture)).toContain('Pedidos confirmados 1.200');
  });
});
