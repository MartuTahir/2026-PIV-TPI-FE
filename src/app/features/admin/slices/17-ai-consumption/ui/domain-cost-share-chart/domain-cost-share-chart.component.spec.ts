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

describe('DomainCostShareChartComponent', () => {
  let fixture: ComponentFixture<DomainCostShareChartComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DomainCostShareChartComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(DomainCostShareChartComponent);
  });

  it('renders donut chart and accessible table with calculated percentages', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const chart = host.querySelector('generic-chart');
    expect(chart).not.toBeNull();

    const table = host.querySelector('generic-table');
    expect(table).not.toBeNull();

    const text = host.textContent ?? '';
    expect(text).toContain('Tutor');
    expect(text).toContain('Mención / Agente');
    expect(text).toContain('60 %');
    expect(text).toContain('40 %');
  });

  it('shows the donut total as a formatted 100 % even when rounded shares would not add up', () => {
    const domains: DomainConsumption['domain'][] = ['tutor', 'moderation', 'unattributed'];
    const costs = ['3.0000', '3.0000', '1.0000'];
    const thirds: DomainConsumption[] = domains.map((domain, index) => ({
      domain,
      calls: 10,
      tokensIn: 100,
      tokensOut: 50,
      costUsd: costs[index],
      avgCostPerCallUsd: '0.1000',
      errors: 0,
      errorRatePct: '0.00',
    }));

    fixture.componentRef.setInput('items', thirds);
    fixture.detectChanges();

    const total = (fixture.nativeElement as HTMLElement).querySelector('.tpi-chart-total');
    expect(total?.textContent?.trim()).toBe('100 %');
  });

  it('shows empty notice when all domain costs are zero', () => {
    const zeroItems: DomainConsumption[] = [
      {
        domain: 'tutor',
        calls: 0,
        tokensIn: 0,
        tokensOut: 0,
        costUsd: '0.0000',
        avgCostPerCallUsd: '0.0000',
        errors: 0,
        errorRatePct: '0.00',
      },
    ];

    fixture.componentRef.setInput('items', zeroItems);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-chart')).toBeNull();
    expect(host.querySelector('generic-table')).toBeNull();
    expect(host.textContent).toContain('Sin costo en el período');
  });
});
