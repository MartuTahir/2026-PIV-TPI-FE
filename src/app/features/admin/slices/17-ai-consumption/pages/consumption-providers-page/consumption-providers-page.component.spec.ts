import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ProvidersConsumption } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import {
  ConsumptionProvidersPageComponent,
  formatDateTime,
} from './consumption-providers-page.component';

const PAGE_URL = '/admin/ai-consumption/providers';

function createMockResource<T>(
  data: T | null,
  error: unknown = null,
): HttpResourceRef<T | undefined> & { reload: ReturnType<typeof vi.fn> } {
  const hasVal = !error && data !== null;
  const reloadSpy = vi.fn();
  return {
    value: () => (error ? undefined : (data ?? undefined)),
    hasValue: () => hasVal,
    isLoading: () => false,
    error: () => error,
    reload: reloadSpy,
    status: () => (error ? 'error' : 'resolved'),
  } as unknown as HttpResourceRef<T | undefined> & { reload: ReturnType<typeof vi.fn> };
}

const MOCK_PROVIDERS_DATA: ProvidersConsumption = {
  estimated: true,
  items: [
    {
      providerKey: 'openai',
      displayName: 'OpenAI',
      fundedUsd: '500.0000',
      consumedUsd: '125.5000',
      remainingUsd: '374.5000',
      liveStatus: 'DECLARED_ONLY',
      liveCredit: null,
      lastFundsUpdate: { by: 'admin-1', at: '2026-10-01T10:00:00Z' },
    },
    {
      providerKey: 'anthropic',
      displayName: 'Anthropic',
      fundedUsd: '300.0000',
      consumedUsd: '50.0000',
      remainingUsd: '250.0000',
      liveStatus: 'LIVE',
      liveCredit: { remainingUsd: '250.0000', checkedAt: '2026-10-10T12:00:00Z' },
      lastFundsUpdate: null,
    },
  ],
};

describe('ConsumptionProvidersPageComponent', () => {
  let harness: RouterTestingHarness;
  let component: ConsumptionProvidersPageComponent;
  let mockResource: HttpResourceRef<ProvidersConsumption | undefined> & {
    reload: ReturnType<typeof vi.fn>;
  };
  let includeNonAiAsked: (() => boolean) | undefined;

  const createComponent = async (
    serviceResponse: ProvidersConsumption | null = MOCK_PROVIDERS_DATA,
    serviceError: unknown = null,
    url = PAGE_URL,
  ): Promise<void> => {
    mockResource = createMockResource(serviceResponse, serviceError);
    const mockService: Partial<AiConsumptionService> = {
      providersResource: (
        includeNonAi: () => boolean,
      ): HttpResourceRef<ProvidersConsumption | undefined> => {
        includeNonAiAsked = includeNonAi;
        return mockResource;
      },
      updateProviderFunds: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [ConsumptionProvidersPageComponent],
      providers: [
        provideRouter([
          { path: 'admin/ai-consumption/providers', component: ConsumptionProvidersPageComponent },
        ]),
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: mockService },
      ],
    });

    harness = await RouterTestingHarness.create();
    component = await harness.navigateByUrl(url, ConsumptionProvidersPageComponent);
  };

  const host = (): HTMLElement => harness.routeNativeElement!;

  it('renders title, notice, view toggle, and table by default', async () => {
    await createComponent();

    expect(host().textContent).toContain('Saldo por proveedor');
    expect(host().textContent).toContain('Importes estimados');
    expect(host().querySelector('generic-table')).not.toBeNull();
    expect(host().querySelector('.cards-grid')).toBeNull();
  });

  it('viewAndFilter_inTheUrl_openTheCardsAndCountCoursesWithoutAi', async () => {
    // GIVEN / WHEN: a link to the cards, counting the courses without AI
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?view=cards&include_non_ai=true`);

    // THEN
    expect(component.viewMode()).toBe('cards');
    expect(component.includeNonAi()).toBe(true);
    expect(includeNonAiAsked?.()).toBe(true);
    expect(host().querySelector('.cards-grid')).not.toBeNull();
    expect(host().querySelector('generic-table')).toBeNull();
  });

  it('viewToggle_switched_keepsTheViewInTheUrl', async () => {
    // GIVEN
    await createComponent();
    const router = TestBed.inject(Router);

    // WHEN
    component.onViewModeChange('cards');
    await harness.fixture.whenStable();

    // THEN
    expect(router.url).toContain('view=cards');
    expect(host().querySelector('.cards-grid')).not.toBeNull();
    expect(host().querySelector('generic-table')).toBeNull();

    // WHEN: back to the table, the default, so it leaves the URL
    component.onViewModeChange('list');
    await harness.fixture.whenStable();

    // THEN
    expect(router.url).not.toContain('view=');
    expect(host().querySelector('generic-table')).not.toBeNull();
  });

  it('includeNonAiCheckbox_checked_keepsTheFilterInTheUrlAndAsksForIt', async () => {
    // GIVEN
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?view=cards`);
    const router = TestBed.inject(Router);
    const input = host().querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(input).not.toBeNull();

    // WHEN
    input!.checked = true;
    input!.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();

    // THEN: the filter joins the view already in the URL
    expect(router.url).toContain('include_non_ai=true');
    expect(router.url).toContain('view=cards');
    expect(component.includeNonAi()).toBe(true);
    expect(includeNonAiAsked?.()).toBe(true);
  });

  it('formats rows accurately with locale currency and percentages', async () => {
    await createComponent();

    const rows = component.rows();
    expect(rows.length).toBe(2);
    expect(rows[0]['provider']).toBe('OpenAI');
    expect(rows[0]['funded']).toContain('500');
    expect(rows[0]['consumedPct']).toContain('%');
  });

  it('cards_rendered_showTheSameFormattedValuesAsTheTable', async () => {
    // GIVEN
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?view=cards`);

    // WHEN
    const [openai, anthropic] = component.cards();
    const firstCard = host().querySelector('.provider-card');

    // THEN: one formatting for both views, including the date and time of the last update
    expect(component.rows()[0]['funded']).toBe(openai.funded);
    expect(openai.lastUpdate).toBe(formatDateTime('2026-10-01T10:00:00Z', 'es-AR'));
    expect(firstCard?.textContent).toContain(openai.funded);
    expect(firstCard?.textContent).toContain(openai.consumedPct);
    expect(firstCard?.textContent).toContain(openai.lastUpdate!);
    expect(anthropic.lastUpdate).toBeNull();
  });

  it('renders empty state when there are no provider items', async () => {
    await createComponent({ estimated: false, items: [] });

    expect(host().textContent).toContain('No hay proveedores con consumo');
  });

  it('renders error state with retry when service fails', async () => {
    await createComponent(
      null,
      new HttpErrorResponse({ status: 503, error: { error: 'dependency_unavailable' } }),
    );

    expect(host().textContent).toContain('No se pudo cargar el consumo');
    expect(host().textContent).toContain('El servicio de IA no responde en este momento.');
  });

  it('opens funds drawer when clicking set funds action', async () => {
    await createComponent();

    const drawer = component.fundsDrawer();
    expect(drawer).toBeTruthy();
    const openSpy = vi.spyOn(drawer!, 'openFor');
    component.openFundsDrawer(MOCK_PROVIDERS_DATA.items[0]);
    expect(openSpy).toHaveBeenCalledWith(MOCK_PROVIDERS_DATA.items[0]);
  });

  it('reloads query when drawer emits fundsUpdated', async () => {
    await createComponent();

    component.onFundsUpdated(MOCK_PROVIDERS_DATA.items[0]);
    expect(mockResource.reload).toHaveBeenCalled();
  });
});

describe('formatDateTime', () => {
  it('formatDateTime_isoMoment_keepsTheHourAndMinute', () => {
    // GIVEN / WHEN
    const text = formatDateTime('2026-10-01T10:05:00Z', 'es-AR');

    // THEN: the funds update is a moment, so the time is there, not only the day
    expect(text).toMatch(/\d{1,2}:\d{2}/);
    expect(text).toContain('2026');
  });

  it('formatDateTime_notADate_returnsItAsItCame', () => {
    expect(formatDateTime('not-a-date', 'es-AR')).toBe('not-a-date');
  });
});
