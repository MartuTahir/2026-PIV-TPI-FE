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

    const table = host.querySelector('.share-table');
    expect(table).not.toBeNull();

    const text = host.textContent ?? '';
    expect(text).toContain('Tutor');
    expect(text).toContain('Mención / Agente');
    expect(text).toContain('60 %');
    expect(text).toContain('40 %');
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
    expect(host.querySelector('.share-table')).toBeNull();
    expect(host.textContent).toContain('No se registraron llamadas a LLM');
  });
});
