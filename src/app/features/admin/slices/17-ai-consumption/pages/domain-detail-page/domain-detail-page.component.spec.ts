import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { DomainDetail } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { DomainDetailPageComponent } from './domain-detail-page.component';

function createMockResource<T>(
  data: T | null,
  error: unknown,
  onReload?: () => void,
): HttpResourceRef<T | undefined> {
  return {
    value: () => (error ? undefined : (data ?? undefined)),
    isLoading: () => false,
    error: () => error,
    reload: () => {
      onReload?.();
      return true;
    },
    status: () => (error ? 'error' : 'resolved'),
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
  let fixture: ComponentFixture<DomainDetailPageComponent>;
  let mockService: Partial<AiConsumptionService>;
  let navigatedCalls: { path: unknown[]; extras?: unknown }[] = [];

  const createComponent = (
    domainParam = 'tutor',
    queryParams: Record<string, string> = {},
    serviceResponse: DomainDetail | null = MOCK_DETAIL_DATA,
    serviceError: unknown = null,
  ): void => {
    navigatedCalls = [];
    mockService = {
      domainDetailResource: (): HttpResourceRef<DomainDetail | undefined> =>
        createMockResource(serviceResponse, serviceError),
    };

    TestBed.configureTestingModule({
      imports: [DomainDetailPageComponent],
      providers: [
        {
          provide: Router,
          useValue: {
            navigate: (path: unknown[], extras?: unknown): Promise<boolean> => {
              navigatedCalls.push({ path, extras });
              return Promise.resolve(true);
            },
          },
        },
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: mockService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ domain: domainParam }),
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
      ],
    });

    fixture = TestBed.createComponent(DomainDetailPageComponent);
    fixture.detectChanges();
  };

  it('renders domain title, KPIs, latency and models table for a valid domain', () => {
    createComponent('tutor');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Tutor');
    expect(host.textContent).toContain('US$ 60,00');
    expect(host.textContent).toContain('240 ms');
    expect(host.textContent).toContain('850 ms');
    expect(host.textContent).toContain('gpt-4o');
  });

  it('shows not-found state when the domain route parameter is invalid', () => {
    createComponent('invalid_domain_slug');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Dominio no encontrado');
    expect(host.querySelector('app-domain-models-table')).toBeNull();
  });

  it('shows empty state when domain has 0 calls in the period', () => {
    createComponent('tutor', {}, { ...MOCK_DETAIL_DATA, calls: 0, models: [] });

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Sin consumo en este período');
  });

  it('navigates back to domains ranking preserving query parameters on back button click', () => {
    createComponent('tutor', { from: '2026-10-01', to: '2026-10-10', include_non_ai: 'true' });

    const host = fixture.nativeElement as HTMLElement;
    const backLink = host.querySelector<HTMLAnchorElement>('.back-nav generic-back-link');
    expect(backLink).not.toBeNull();

    backLink?.dispatchEvent(new MouseEvent('click', { cancelable: true }));

    expect(navigatedCalls.length).toBe(1);
    expect(navigatedCalls[0].path).toEqual(['/admin/ai-consumption/domains']);
    expect(navigatedCalls[0].extras).toEqual({
      queryParams: {
        from: '2026-10-01',
        to: '2026-10-10',
        include_non_ai: true,
      },
    });
  });

  it('preserves view parameter on back button click when arriving from cards view', () => {
    createComponent('tutor', {
      from: '2026-10-01',
      to: '2026-10-10',
      include_non_ai: 'false',
      view: 'cards',
    });

    const host = fixture.nativeElement as HTMLElement;
    const backLink = host.querySelector<HTMLAnchorElement>('.back-nav generic-back-link');
    expect(backLink).not.toBeNull();

    backLink?.dispatchEvent(new MouseEvent('click', { cancelable: true }));

    expect(navigatedCalls.length).toBe(1);
    expect(navigatedCalls[0].path).toEqual(['/admin/ai-consumption/domains']);
    expect(navigatedCalls[0].extras).toEqual({
      queryParams: {
        from: '2026-10-01',
        to: '2026-10-10',
        include_non_ai: false,
        view: 'cards',
      },
    });
  });

  it('renders error state with retry button when service fails', () => {
    createComponent(
      'tutor',
      {},
      null,
      new HttpErrorResponse({ status: 503, error: { error: 'dependency_unavailable' } }),
    );

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No se pudo cargar el consumo');
    expect(host.textContent).toContain('El servicio de IA no responde en este momento.');
    expect(host.querySelector('generic-button')).not.toBeNull();
  });

  it('triggers reload when retry button is clicked in error state', () => {
    let reloaded = false;
    mockService = {
      domainDetailResource: (): HttpResourceRef<DomainDetail | undefined> =>
        createMockResource<DomainDetail>(
          null,
          new HttpErrorResponse({ status: 503, error: { error: 'dependency_unavailable' } }),
          () => {
            reloaded = true;
          },
        ),
    };

    TestBed.configureTestingModule({
      imports: [DomainDetailPageComponent],
      providers: [
        { provide: Router, useValue: { navigate: (): Promise<boolean> => Promise.resolve(true) } },
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: mockService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ domain: 'tutor' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    });

    fixture = TestBed.createComponent(DomainDetailPageComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const retryBtn = host.querySelector<HTMLButtonElement>('generic-button button');
    expect(retryBtn).not.toBeNull();
    retryBtn?.click();

    expect(reloaded).toBe(true);
  });
});
