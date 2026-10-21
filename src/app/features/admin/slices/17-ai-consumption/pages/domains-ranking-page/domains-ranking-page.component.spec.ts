import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { AI_DOMAINS, DomainsConsumption } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { DomainsRankingPageComponent } from './domains-ranking-page.component';

function createMockResource<T>(data: T | null, error: unknown): HttpResourceRef<T | undefined> {
  return {
    value: () => {
      if (error) {
        throw new Error('Resource is currently in an error state');
      }
      return data ?? undefined;
    },
    hasValue: () => !error && data !== null && data !== undefined,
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
  let harness: RouterTestingHarness;
  let mockService: Partial<AiConsumptionService>;
  let currentResponse: DomainsConsumption | null = MOCK_DOMAINS_DATA;
  let currentError: unknown = null;

  beforeEach(() => {
    currentResponse = MOCK_DOMAINS_DATA;
    currentError = null;

    mockService = {
      domainsResource: (): HttpResourceRef<DomainsConsumption | undefined> =>
        createMockResource(currentResponse, currentError),
    };

    TestBed.configureTestingModule({
      imports: [DomainsRankingPageComponent],
      providers: [
        provideRouter([
          { path: 'admin/ai-consumption/domains', component: DomainsRankingPageComponent },
        ]),
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: mockService },
      ],
    });
  });

  it('renders ranking title, notice, chart and table by default', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/ai-consumption/domains', DomainsRankingPageComponent);

    const host = harness.routeNativeElement!;
    expect(host.textContent).toContain('Consumo por dominio');
    expect(host.textContent).toContain('Importes estimados');
    expect(host.querySelector('app-domain-cost-share-chart')).not.toBeNull();
    expect(host.querySelector('app-domains-ranking-table')).not.toBeNull();
    expect(host.querySelector('app-domains-ranking-cards')).toBeNull();
  });

  it('initializes filters from route query parameters', async () => {
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains?from=2026-09-01&to=2026-09-30&include_non_ai=true&view=cards',
      DomainsRankingPageComponent,
    );

    expect(component.from()).toBe('2026-09-01');
    expect(component.to()).toBe('2026-09-30');
    expect(component.includeNonAi()).toBe(true);
    expect(component.viewMode()).toBe('cards');

    const host = harness.routeNativeElement!;
    expect(host.querySelector('app-domains-ranking-cards')).not.toBeNull();
    expect(host.querySelector('app-domains-ranking-table')).toBeNull();
  });

  it('reactively updates filters and view mode when URL query parameters change', async () => {
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains',
      DomainsRankingPageComponent,
    );

    expect(component.from()).toBeUndefined();
    expect(component.to()).toBeUndefined();
    expect(component.includeNonAi()).toBe(false);
    expect(component.viewMode()).toBe('list');

    await harness.navigateByUrl(
      '/admin/ai-consumption/domains?from=2026-10-01&to=2026-10-10&include_non_ai=true&view=cards',
      DomainsRankingPageComponent,
    );

    expect(component.from()).toBe('2026-10-01');
    expect(component.to()).toBe('2026-10-10');
    expect(component.includeNonAi()).toBe(true);
    expect(component.viewMode()).toBe('cards');
  });

  it('navigates merging query parameters on filter changes and view mode change', async () => {
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains?from=2026-10-01',
      DomainsRankingPageComponent,
    );

    const router = TestBed.inject(Router);

    component.onViewModeChange('cards');
    await harness.fixture.whenStable();
    expect(router.url).toContain('from=2026-10-01');
    expect(router.url).toContain('view=cards');

    component.onIncludeNonAiChange(true);
    await harness.fixture.whenStable();
    expect(router.url).toContain('from=2026-10-01');
    expect(router.url).toContain('view=cards');
    expect(router.url).toContain('include_non_ai=true');

    const host = harness.routeNativeElement!;
    const toInput = host.querySelector<HTMLInputElement>('generic-input.filter-to input')!;
    toInput.value = '2026-10-15';
    toInput.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    expect(router.url).toContain('to=2026-10-15');
  });

  it('lists the ten domains: the ones with usage first, the rest in zero', async () => {
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains',
      DomainsRankingPageComponent,
    );

    const domains = component.items().map(item => item.domain);
    expect(domains.length).toBe(AI_DOMAINS.length);
    expect(domains.slice(0, 2)).toEqual(['tutor', 'evaluator']);
    expect(new Set(domains)).toEqual(new Set(AI_DOMAINS));
    expect(
      component
        .items()
        .slice(2)
        .every(item => item.calls === 0),
    ).toBe(true);
    expect(component.usedItems().length).toBe(2);
  });

  it('renders a row for every domain, including the ones without calls', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/ai-consumption/domains', DomainsRankingPageComponent);

    const text = harness.routeNativeElement!.textContent;
    expect(text).toContain('RAG');
    expect(text).toContain('Moderador');
    expect(text).toContain('Plataforma');
    expect(text).toContain('Sin dominio informado');
  });

  it('keeps the empty state when no domain had calls, instead of ten rows in zero', async () => {
    currentResponse = { ...MOCK_DOMAINS_DATA, items: [] };
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains',
      DomainsRankingPageComponent,
    );

    expect(component.usedItems().length).toBe(0);
    expect(harness.routeNativeElement!.textContent).toContain('No hay consumo registrado');
    expect(harness.routeNativeElement!.textContent).not.toContain('Moderador');
  });

  it('renders empty state when there are no domain items', async () => {
    currentResponse = { ...MOCK_DOMAINS_DATA, items: [] };
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/ai-consumption/domains', DomainsRankingPageComponent);

    const host = harness.routeNativeElement!;
    expect(host.textContent).toContain('No hay consumo registrado');
  });

  it('renders error state with retry button when service fails', async () => {
    currentResponse = null;
    currentError = new HttpErrorResponse({
      status: 503,
      error: { error: 'dependency_unavailable' },
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/ai-consumption/domains', DomainsRankingPageComponent);

    const host = harness.routeNativeElement!;
    expect(host.textContent).toContain('No se pudo cargar el consumo');
    expect(host.textContent).toContain('El servicio de IA no responde en este momento.');
    expect(host.querySelector('generic-button')).not.toBeNull();
  });

  it('normalizes inverted date range when navigating to invalid URL parameters', async () => {
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains?from=2026-04-30&to=2026-04-01',
      DomainsRankingPageComponent,
    );

    expect(component.from()).toBe('2026-04-30');
    expect(component.to()).toBe('2026-04-01');
    expect(component.filters().from).toBe('2026-04-30');
    expect(component.filters().to).toBe('2026-04-30');
  });

  it('clamps to date to avoid inverted range in URL when from change exceeds current to', async () => {
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains?from=2026-04-01&to=2026-04-10',
      DomainsRankingPageComponent,
    );

    const router = TestBed.inject(Router);
    const host = harness.routeNativeElement!;
    const fromInput = host.querySelector<HTMLInputElement>('generic-input.filter-from input')!;
    fromInput.value = '2026-04-20';
    fromInput.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();

    expect(router.url).toContain('from=2026-04-20');
    expect(router.url).toContain('to=2026-04-20');
    expect(component.filters().to).toBe('2026-04-20');
  });
});
