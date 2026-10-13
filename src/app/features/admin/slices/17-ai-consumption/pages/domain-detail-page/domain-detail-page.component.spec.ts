import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { AiDomain, DomainDetail } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { DomainDetailPageComponent } from './domain-detail-page.component';

@Component({
  template: '',
  standalone: true,
})
class DummyRankingComponent {}

function createMockResource<T>(
  data: () => T | null | undefined,
  error: () => unknown,
  onReload?: () => void,
): HttpResourceRef<T | undefined> {
  return {
    value: () => {
      const err = error();
      if (err) {
        throw new Error('Resource is currently in an error state');
      }
      const val = data();
      return val ?? undefined;
    },
    hasValue: () => {
      const err = error();
      if (err) return false;
      const val = data();
      return val !== null && val !== undefined;
    },
    isLoading: () => false,
    error: () => error(),
    reload: () => {
      onReload?.();
      return true;
    },
    status: () => (error() ? 'error' : 'resolved'),
  } as unknown as HttpResourceRef<T | undefined>;
}

const MOCK_DETAIL_DATA: DomainDetail = {
  domain: 'tutor',
  calls: 1500,
  tokensIn: 50000,
  tokensOut: 20000,
  costUsd: '60.0000',
  avgCostPerCallUsd: '0.0400',
  errors: 3,
  errorRatePct: '0.20',
  period: { from: '2026-10-01', to: '2026-10-10' },
  includeNonAi: false,
  estimated: true,
  latencyMs: {
    p50: 240,
    p95: 850,
  },
  models: [
    {
      providerKey: 'openai',
      model: 'gpt-4o',
      calls: 1500,
      tokensIn: 50000,
      tokensOut: 20000,
      costUsd: '60.0000',
      errors: 3,
    },
  ],
};

describe('DomainDetailPageComponent', () => {
  let harness: RouterTestingHarness;
  let mockService: Partial<AiConsumptionService>;
  let currentResponseFactory: ((domain?: AiDomain) => DomainDetail | null) | null = null;
  let currentError: unknown = null;
  let reloadedCount = 0;

  beforeEach(() => {
    currentResponseFactory = null;
    currentError = null;
    reloadedCount = 0;

    mockService = {
      domainDetailResource: (domainGetter): HttpResourceRef<DomainDetail | undefined> =>
        createMockResource<DomainDetail>(
          () => {
            const domain = domainGetter();
            if (!domain) return undefined;
            if (currentResponseFactory) {
              return currentResponseFactory(domain);
            }
            return {
              ...MOCK_DETAIL_DATA,
              domain,
            };
          },
          () => currentError,
          () => {
            reloadedCount++;
          },
        ),
    };

    TestBed.configureTestingModule({
      imports: [DomainDetailPageComponent, DummyRankingComponent],
      providers: [
        provideRouter([
          { path: 'admin/ai-consumption/domains', component: DummyRankingComponent },
          { path: 'admin/ai-consumption/domains/:domain', component: DomainDetailPageComponent },
        ]),
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: mockService },
      ],
    });
  });

  it('renders domain title, KPIs using GenericStat, latency and models table for a valid domain', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/ai-consumption/domains/tutor', DomainDetailPageComponent);

    const host = harness.routeNativeElement!;
    expect(host.textContent).toContain('Tutor');
    expect(host.textContent).toContain('US$ 60,00');
    expect(host.textContent).toContain('240 ms');
    expect(host.textContent).toContain('850 ms');
    expect(host.textContent).toContain('gpt-4o');

    const statElements = host.querySelectorAll('generic-stat');
    expect(statElements.length).toBe(4);
  });

  it('reactively updates targetDomain and view without recreating component when navigating between domains', async () => {
    harness = await RouterTestingHarness.create();
    const component1 = await harness.navigateByUrl(
      '/admin/ai-consumption/domains/tutor',
      DomainDetailPageComponent,
    );

    expect(component1.targetDomain()).toBe('tutor');
    expect(harness.routeNativeElement?.textContent).toContain('Tutor');

    const component2 = await harness.navigateByUrl(
      '/admin/ai-consumption/domains/evaluator',
      DomainDetailPageComponent,
    );

    expect(component2).toBe(component1);
    expect(component2.targetDomain()).toBe('evaluator');
    expect(harness.routeNativeElement?.textContent).toContain('Evaluador');
  });

  it('shows not-found state when the domain route parameter is invalid', async () => {
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains/invalid_domain_slug',
      DomainDetailPageComponent,
    );

    expect(component.isValidDomain()).toBe(false);
    const host = harness.routeNativeElement!;
    expect(host.textContent).toContain('Dominio no encontrado');
    expect(host.querySelector('app-domain-models-table')).toBeNull();
  });

  it('shows empty state when domain has 0 calls in the period', async () => {
    currentResponseFactory = (domain): DomainDetail => ({
      ...MOCK_DETAIL_DATA,
      domain: domain ?? 'tutor',
      calls: 0,
      models: [],
    });

    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/ai-consumption/domains/tutor', DomainDetailPageComponent);

    const host = harness.routeNativeElement!;
    expect(host.textContent).toContain('Sin consumo en este período');
  });

  it('navigates back to domains ranking preserving query parameters on back button click', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
      '/admin/ai-consumption/domains/tutor?from=2026-10-01&to=2026-10-10&include_non_ai=true',
      DomainDetailPageComponent,
    );

    const host = harness.routeNativeElement!;
    const backLink = host.querySelector<HTMLAnchorElement>('.back-nav generic-back-link');
    expect(backLink).not.toBeNull();

    backLink?.dispatchEvent(new MouseEvent('click', { cancelable: true, button: 0 }));
    await harness.fixture.whenStable();

    const router = TestBed.inject(Router);
    expect(router.url).toContain('/admin/ai-consumption/domains');
    expect(router.url).toContain('from=2026-10-01');
    expect(router.url).toContain('to=2026-10-10');
    expect(router.url).toContain('include_non_ai=true');
  });

  it('preserves view parameter on back button click when arriving from cards view', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
      '/admin/ai-consumption/domains/tutor?from=2026-10-01&to=2026-10-10&include_non_ai=false&view=cards',
      DomainDetailPageComponent,
    );

    const host = harness.routeNativeElement!;
    const backLink = host.querySelector<HTMLAnchorElement>('.back-nav generic-back-link');
    expect(backLink).not.toBeNull();

    backLink?.dispatchEvent(new MouseEvent('click', { cancelable: true, button: 0 }));
    await harness.fixture.whenStable();

    const router = TestBed.inject(Router);
    expect(router.url).toContain('/admin/ai-consumption/domains');
    expect(router.url).toContain('include_non_ai=false');
    expect(router.url).toContain('from=2026-10-01');
    expect(router.url).toContain('to=2026-10-10');
    expect(router.url).toContain('view=cards');
  });

  it('does not trigger SPA navigation on back link when auxiliary or modifier keys are pressed', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
      '/admin/ai-consumption/domains/tutor?from=2026-10-01',
      DomainDetailPageComponent,
    );

    const router = TestBed.inject(Router);
    const initialUrl = router.url;

    const host = harness.routeNativeElement!;
    const backLink = host.querySelector<HTMLAnchorElement>('.back-nav generic-back-link');

    backLink?.dispatchEvent(new MouseEvent('click', { cancelable: true, button: 1 }));
    await harness.fixture.whenStable();
    expect(router.url).toBe(initialUrl);

    backLink?.dispatchEvent(
      new MouseEvent('click', { cancelable: true, button: 0, ctrlKey: true }),
    );
    await harness.fixture.whenStable();
    expect(router.url).toBe(initialUrl);

    backLink?.dispatchEvent(new MouseEvent('click', { cancelable: true, button: 0, altKey: true }));
    await harness.fixture.whenStable();
    expect(router.url).toBe(initialUrl);
  });

  it('renders error state with retry button when service fails and triggers reload on click', async () => {
    currentError = new HttpErrorResponse({
      status: 503,
      error: { error: 'dependency_unavailable' },
    });

    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/ai-consumption/domains/tutor', DomainDetailPageComponent);

    const host = harness.routeNativeElement!;
    expect(host.textContent).toContain('No se pudo cargar el consumo');
    expect(host.textContent).toContain('El servicio de IA no responde en este momento.');

    const retryBtn = host.querySelector<HTMLButtonElement>('generic-button button');
    expect(retryBtn).not.toBeNull();
    retryBtn?.click();

    expect(reloadedCount).toBe(1);
  });

  it('normalizes inverted date range when navigating to invalid URL parameters', async () => {
    harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/admin/ai-consumption/domains/tutor?from=2026-04-30&to=2026-04-01',
      DomainDetailPageComponent,
    );

    expect(component.filters().from).toBe('2026-04-30');
    expect(component.filters().to).toBe('2026-04-30');
  });
});
