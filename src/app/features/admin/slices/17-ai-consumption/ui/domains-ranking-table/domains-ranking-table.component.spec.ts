import { OverlayContainer } from '@angular/cdk/overlay';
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
  let component: DomainsRankingTableComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DomainsRankingTableComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(DomainsRankingTableComponent);
    component = fixture.componentInstance;
  });

  it('renders rows in the order given by items', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const rows = host.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);

    expect(rows[0].textContent).toContain('Tutor');
    expect(rows[0].textContent).toContain('US$ 60,00');
    expect(rows[1].textContent).toContain('Mención / Agente');
    expect(rows[1].textContent).toContain('US$ 40,00');
    expect(rows[1].textContent).toContain('5 (1 %)');
  });

  it('renders search input for filtering domains', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.tpi-search-bar')).not.toBeNull();
  });

  it('emits detailRequested when clicking the domain name button', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    let emittedDomain: string | undefined;
    component.detailRequested.subscribe(domain => {
      emittedDomain = domain;
    });

    const host = fixture.nativeElement as HTMLElement;
    const btn =
      host.querySelector<HTMLElement>('.domain-btn button') ??
      host.querySelector<HTMLElement>('generic-button button');
    btn?.click();

    expect(emittedDomain).toBe('tutor');
  });

  it('emits detailRequested when picking Ver detalle from row actions menu', () => {
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.detectChanges();

    let emittedDomain: string | undefined;
    component.detailRequested.subscribe(domain => {
      emittedDomain = domain;
    });

    const host = fixture.nativeElement as HTMLElement;
    const menuBtn = host.querySelector<HTMLButtonElement>('tbody tr generic-dropdown button');
    menuBtn?.click();
    fixture.detectChanges();

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const actionItem = Array.from(overlay.querySelectorAll<HTMLElement>('[role="menuitem"]')).find(
      el => el.textContent?.trim().includes('Ver detalle'),
    );
    actionItem?.click();

    expect(emittedDomain).toBe('tutor');
  });
});
