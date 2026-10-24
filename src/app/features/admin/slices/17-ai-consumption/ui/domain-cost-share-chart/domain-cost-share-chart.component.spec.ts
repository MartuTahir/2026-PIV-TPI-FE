import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { DomainConsumption } from '../../data-access/ai-consumption.models';
import { DomainCostShareChartComponent } from './domain-cost-share-chart.component';

const SAMPLE_ITEMS: DomainConsumption[] = [
  {
    domain: 'tutor',
    calls: 100,
    tokensIn: 5000,
    tokensOut: 2000,
    costUsd: '60.0000',
    avgCostPerCallUsd: '0.6000',
    errors: 0,
    errorRatePct: '0.00',
  },
  {
    domain: 'agent',
    calls: 50,
    tokensIn: 3000,
    tokensOut: 1000,
    costUsd: '40.0000',
    avgCostPerCallUsd: '0.8000',
    errors: 2,
    errorRatePct: '4.00',
  },
];

function costItem(domain: DomainConsumption['domain'], costUsd: string): DomainConsumption {
  return {
    domain,
    calls: 10,
    tokensIn: 100,
    tokensOut: 50,
    costUsd,
    avgCostPerCallUsd: '0.1000',
    errors: 0,
    errorRatePct: '0.00',
  };
}

describe('DomainCostShareChartComponent', () => {
  let fixture: ComponentFixture<DomainCostShareChartComponent>;

  /** Legend rows of the donut: name and percentage, as written beside each slice. */
  const rows = (): string[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.tpi-chart-label'),
      label => label.textContent?.replace(/\s+/g, ' ').replace(' · ', ' ').trim() ?? '',
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DomainCostShareChartComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(DomainCostShareChartComponent);
  });

  it('shows the donut with the name and percentage of each function in its legend', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    expect(rows()).toEqual(['Tutor 60 %', 'Mención / Agente 40 %']);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-chart')).not.toBeNull();
    expect(host.querySelector('generic-table')).toBeNull();
    expect(host.querySelector('.tpi-chart-total')?.textContent?.trim()).toBe('100 %');
  });

  it('adds up what is left after the three biggest as one "Otras" row', () => {
    fixture.componentRef.setInput('items', [
      costItem('tutor', '50.0000'),
      costItem('evaluator', '20.0000'),
      costItem('moderation', '10.0000'),
      costItem('generator', '8.0000'),
      costItem('agent', '6.0000'),
      costItem('rag', '4.0000'),
      costItem('platform', '2.0000'),
    ]);
    fixture.detectChanges();

    expect(rows().length).toBe(4);
    expect(rows()[3]).toBe('Otras 20 %');
  });

  it('adds together the entries that carry the same name instead of repeating it', () => {
    fixture.componentRef.setInput('items', [
      costItem('tutor', '90.0000'),
      costItem('brand_new' as DomainConsumption['domain'], '6.0000'),
      costItem('brand_new' as DomainConsumption['domain'], '4.0000'),
    ]);
    fixture.detectChanges();

    expect(rows()).toEqual(['Tutor 90 %', 'brand_new 10 %']);
  });

  it('keeps an unknown domain apart from the cost that is truly unattributed', () => {
    fixture.componentRef.setInput('items', [
      costItem('unattributed', '6.0000'),
      costItem('brand_new' as DomainConsumption['domain'], '4.0000'),
    ]);
    fixture.detectChanges();

    expect(rows()).toEqual(['Sin funcionalidad informada 60 %', 'brand_new 40 %']);
  });

  it('hides the donut from assistive technology, since the list says all of it', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-chart')?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('lists every function with its cost for screen readers, the folded ones included', () => {
    fixture.componentRef.setInput('items', [
      costItem('tutor', '50.0000'),
      costItem('evaluator', '20.0000'),
      costItem('moderation', '10.0000'),
      costItem('generator', '8.0000'),
      costItem('agent', '6.0000'),
    ]);
    fixture.detectChanges();

    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('ul.tpi-sr-only li');
    expect(items.length).toBe(5);
    expect(items[0].textContent).toContain('Tutor');
    expect(items[0].textContent).toContain('50');
  });

  it('shows the empty notice when all domain costs are zero', () => {
    fixture.componentRef.setInput('items', [costItem('tutor', '0.0000')]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-chart')).toBeNull();
    expect(host.textContent).toContain('Sin costo en el período');
  });
});
