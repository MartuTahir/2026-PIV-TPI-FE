import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { DomainsConsumption } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { DomainsRankingPageComponent } from './domains-ranking-page.component';

function createMockResource<T>(data: T | null, error: unknown): HttpResourceRef<T | undefined> {
  return {
    value: () => (error ? undefined : (data ?? undefined)),
    isLoading: () => false,
    error: () => error,
    reload: () => false,
    status: () => (error ? 'error' : 'resolved'),
  } as unknown as HttpResourceRef<T | undefined>;
}

const MOCK_DOMAINS_DATA: DomainsConsumption = {
  period: { from: '2026-10-01', to: '2026-10-10' },
  includeNonAi: false,
  estimated: true,
  items: [
    {
      domain: 'tutor',
      calls: 1000,
      tokensIn: 40000,
      tokensOut: 15000,
      costUsd: '70.0000',
      avgCostPerCallUsd: '0.0700',
      errors: 0,
      errorRatePct: '0.00',
    },
    {
      domain: 'evaluator',
      calls: 500,
      tokensIn: 20000,
      tokensOut: 10000,
      costUsd: '30.0000',
      avgCostPerCallUsd: '0.0600',
      errors: 2,
      errorRatePct: '0.40',
    },
  ],
};

describe('DomainsRankingPageComponent', () => {
  let fixture: ComponentFixture<DomainsRankingPageComponent>;
  let mockService: Partial<AiConsumptionService>;

  const createComponent = (
    queryParams: Record<string, string> = {},
    serviceResponse: DomainsConsumption | null = MOCK_DOMAINS_DATA,
    serviceError: unknown = null,
  ): void => {
    mockService = {
      domainsResource: (): HttpResourceRef<DomainsConsumption | undefined> =>
        createMockResource(serviceResponse, serviceError),
    };

    TestBed.configureTestingModule({
      imports: [DomainsRankingPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: mockService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
      ],
    });

    fixture = TestBed.createComponent(DomainsRankingPageComponent);
    fixture.detectChanges();
  };

  it('renders ranking title, notice, chart and table by default', () => {
    createComponent();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Consumo por dominio');
    expect(host.textContent).toContain('Importes estimados');
    expect(host.querySelector('app-domain-cost-share-chart')).not.toBeNull();
    expect(host.querySelector('app-domains-ranking-table')).not.toBeNull();
    expect(host.querySelector('app-domains-ranking-cards')).toBeNull();
  });

  it('initializes filters from route query parameters', () => {
    createComponent({
      from: '2026-09-01',
      to: '2026-09-30',
      include_non_ai: 'true',
      view: 'cards',
    });

    const component = fixture.componentInstance;
    expect(component.from()).toBe('2026-09-01');
    expect(component.to()).toBe('2026-09-30');
    expect(component.includeNonAi()).toBe(true);
    expect(component.viewMode()).toBe('cards');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-domains-ranking-cards')).not.toBeNull();
    expect(host.querySelector('app-domains-ranking-table')).toBeNull();
  });

  it('renders empty state when there are no domain items', () => {
    createComponent({}, { ...MOCK_DOMAINS_DATA, items: [] });

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No hay consumo registrado');
  });

  it('renders error state with retry button when service fails', () => {
    createComponent(
      {},
      null,
      new HttpErrorResponse({ status: 503, error: { error: 'dependency_unavailable' } }),
    );

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No se pudo cargar el consumo');
    expect(host.textContent).toContain('El servicio de IA no responde en este momento.');
    expect(host.querySelector('generic-button')).not.toBeNull();
  });
});
