import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { DomainConsumption } from '../../data-access/ai-consumption.models';
import { DomainsRankingTableComponent } from './domains-ranking-table.component';

const SAMPLE_ITEMS: DomainConsumption[] = [
  {
    domain: 'tutor',
    calls: 1500,
    tokensIn: 50000,
    tokensOut: 20000,
    costUsd: '60.0000',
    avgCostPerCallUsd: '0.0400',
    errors: 0,
    errorRatePct: '0.00',
  },
  {
    domain: 'agent',
    calls: 500,
    tokensIn: 30000,
    tokensOut: 10000,
    costUsd: '40.0000',
    avgCostPerCallUsd: '0.0800',
    errors: 5,
    errorRatePct: '1.00',
  },
];

describe('DomainsRankingTableComponent', () => {
  let fixture: ComponentFixture<DomainsRankingTableComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DomainsRankingTableComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(DomainsRankingTableComponent);
  });

  it('renders rows in the order given by items', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const rows = host.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);

    expect(rows[0].textContent).toContain('Tutor');
    expect(rows[0].textContent).toContain('US$ 60,00');
    expect(rows[1].textContent).toContain('Mencion/Agent');
    expect(rows[1].textContent).toContain('US$ 40,00');
    expect(rows[1].textContent).toContain('5 (1.00 %)');
  });

  it('links to domain detail including current query filters', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.componentRef.setInput('filters', {
      from: '2026-10-01',
      to: '2026-10-10',
      includeNonAi: true,
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const link = host.querySelector<HTMLAnchorElement>('a.domain-link');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toContain('/admin/ai-consumption/domains/tutor');
    expect(link?.getAttribute('href')).toContain('from=2026-10-01');
    expect(link?.getAttribute('href')).toContain('to=2026-10-10');
    expect(link?.getAttribute('href')).toContain('include_non_ai=true');
  });
});
