import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { DomainConsumption } from '../../data-access/ai-consumption.models';
import { DomainsRankingCardsComponent } from './domains-ranking-cards.component';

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
    domain: 'rag',
    calls: 300,
    tokensIn: 10000,
    tokensOut: 5000,
    costUsd: '15.0000',
    avgCostPerCallUsd: '0.0500',
    errors: 1,
    errorRatePct: '0.33',
  },
];

describe('DomainsRankingCardsComponent', () => {
  let fixture: ComponentFixture<DomainsRankingCardsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DomainsRankingCardsComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(DomainsRankingCardsComponent);
  });

  it('renders a card for each domain with formatted metrics', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const cards = host.querySelectorAll('generic-card');
    expect(cards.length).toBe(2);

    expect(cards[0].textContent).toContain('Tutor');
    expect(cards[0].textContent).toContain('US$ 60,00');
    expect(cards[1].textContent).toContain('RAG');
    expect(cards[1].textContent).toContain('US$ 15,00');
  });

  it('generates detail links preserving filters', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.componentRef.setInput('filters', {
      from: '2026-09-01',
      to: '2026-09-30',
      includeNonAi: false,
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const link = host.querySelector<HTMLAnchorElement>('a.detail-link');
    expect(link?.getAttribute('href')).toContain('/admin/ai-consumption/domains/tutor');
    expect(link?.getAttribute('href')).toContain('from=2026-09-01');
    expect(link?.getAttribute('href')).toContain('to=2026-09-30');
    expect(link?.getAttribute('href')).toContain('view=cards');
  });
});
