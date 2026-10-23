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
  SEARCH_DEBOUNCE_MS,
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

  const createComponent = async (
    serviceResponse: ProvidersConsumption | null = MOCK_PROVIDERS_DATA,
    serviceError: unknown = null,
    url = PAGE_URL,
  ): Promise<void> => {
    mockResource = createMockResource(serviceResponse, serviceError);
    const mockService: Partial<AiConsumptionService> = {
      providersResource: () => mockResource,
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
    expect(host().querySelector('generic-table')).not.toBeNull();
    expect(host().querySelector('.cards-grid')).toBeNull();
  });

  it('balanceByProvider_help_besideTheTitleNotInsideIt_andNoCalloutBanner', async () => {
    await createComponent();

    const button = host().querySelector<HTMLElement>('app-help-hint button');
    const title = host().querySelector('#providers-page-title')!;

    expect(button).not.toBeNull();
    expect(button!.getAttribute('aria-label')).toBe('Ayuda: Saldo por proveedor');
    expect(title.contains(button)).toBe(false);
    expect(button!.closest('h1, legend, label')).toBeNull();
    expect(host().querySelector('generic-callout')).toBeNull();
    expect(host().querySelector('app-estimated-amounts-note')).toBeNull();
  });

  it('balanceByProvider_help_replacesTheSubtitle_andOpensOnTheDefinitionOfEachAmount', async () => {
    // GIVEN
    await createComponent();

    // WHEN
    host().querySelector<HTMLButtonElement>('app-help-hint button[aria-haspopup]')!.click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    // THEN: no line under the title, and the help opens on the definition of each amount
    expect(host().querySelector('.page-subtitle')).toBeNull();
    expect(host().textContent).not.toContain('Estado financiero, consumo acumulado');
    const panel = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(panel?.getAttribute('aria-label')).toBe('Saldo por proveedor');
    expect(panel?.querySelector('.step')?.textContent).toContain(
      'Aportado es el total declarado para el proveedor',
    );
  });

  it('lastUpdate_missing_showsAPlainDashInTheTableAndInTheCards', async () => {
    // GIVEN: Anthropic has no funds update, so it has no date to show
    await createComponent();

    // THEN: table, with no broken characters
    const tableText = host().querySelector('generic-table')?.textContent ?? '';
    expect(host().querySelector('.update-date')).not.toBeNull();
    expect(host().querySelector('.muted')?.textContent?.trim()).toBe('-');
    expect(tableText).not.toContain('â');

    // WHEN: cards
    await harness.navigateByUrl(`${PAGE_URL}?view=cards`, ConsumptionProvidersPageComponent);
    await harness.fixture.whenStable();

    // THEN
    const cardsText = host().querySelector('.cards-grid')?.textContent ?? '';
    expect(cardsText).not.toContain('â');
    expect(
      Array.from(host().querySelectorAll('.update-value')).map(el => el.textContent?.trim()),
    ).toContain('-');
  });

  it('view_inTheUrl_opensTheCardsView', async () => {
    // GIVEN / WHEN: a link to the cards
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?view=cards`);

    // THEN
    expect(component.viewMode()).toBe('cards');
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

  it('formats rows accurately with locale currency and percentages', async () => {
    await createComponent();

    const rows = component.rows();
    expect(rows.length).toBe(2);
    const openAiRow = rows.find(r => r['provider'] === 'OpenAI');
    expect(openAiRow).toBeDefined();
    expect(openAiRow!['fundedLabel']).toContain('500');
    expect(openAiRow!['consumedPctLabel']).toContain('%');
    expect(openAiRow!['funded']).toBe(500);
  });

  it('cards_rendered_showTheSameFormattedValuesAsTheTable', async () => {
    // GIVEN
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?view=cards`);

    // WHEN
    const [anthropic, openai] = component.cards();
    const cardsElements = host().querySelectorAll('.provider-card');
    const firstCard = cardsElements[0];
    const secondCard = cardsElements[1];

    // THEN: one formatting for both views, including the date and time of the last update
    expect(component.rows()[0]['fundedLabel']).toBe(anthropic.funded);
    expect(component.rows()[1]['fundedLabel']).toBe(openai.funded);
    expect(openai.lastUpdate).toBe(formatDateTime('2026-10-01T10:00:00Z', 'es-AR'));
    expect(anthropic.lastUpdate).toBeNull();
    expect(firstCard?.textContent).toContain(anthropic.funded);
    expect(firstCard?.textContent).toContain(anthropic.consumedPct);
    expect(secondCard?.textContent).toContain(openai.funded);
    expect(secondCard?.textContent).toContain(openai.consumedPct);
    expect(secondCard?.textContent).toContain(openai.lastUpdate!);
  });

  it('filters providers by search query matching name or providerKey', async () => {
    await createComponent();

    component.onSearchChange('anth');
    await harness.fixture.whenStable();
    expect(component.filteredItems().length).toBe(1);
    expect(component.filteredItems()[0].displayName).toBe('Anthropic');

    component.onSearchChange('openai');
    await harness.fixture.whenStable();
    expect(component.filteredItems().length).toBe(1);
    expect(component.filteredItems()[0].displayName).toBe('OpenAI');

    component.onSearchChange('nonexistent');
    await harness.fixture.whenStable();
    expect(component.filteredItems().length).toBe(0);
    expect(component.rows().length).toBe(0);
  });

  it('search_typedFast_keepsTheTextAndWritesTheUrlOnceAfterThePause', async () => {
    // GIVEN
    await createComponent();
    const router = TestBed.inject(Router);

    // WHEN: three keystrokes in a row, the last one a trailing space
    component.onSearchChange('o');
    component.onSearchChange('ope');
    component.onSearchChange('ope ');

    // THEN: it filters at once and the URL has not moved yet
    expect(component.searchTerm()).toBe('ope ');
    expect(component.filteredItems().length).toBe(1);
    expect(router.url).not.toContain('search=');

    // WHEN: the pause passes and the navigation resolves
    await new Promise<void>(resolve => setTimeout(resolve, SEARCH_DEBOUNCE_MS + 100));
    await harness.fixture.whenStable();

    // THEN: the URL carries the trimmed query, but the box keeps what the admin typed
    expect(router.url).toContain('search=ope');
    expect(component.searchTerm()).toBe('ope ');
  });

  it('search_urlChangedFromOutside_updatesTheBox', async () => {
    await createComponent();

    await harness.navigateByUrl(`${PAGE_URL}?search=anth`, ConsumptionProvidersPageComponent);
    await harness.fixture.whenStable();

    expect(component.searchTerm()).toBe('anth');
    expect(component.filteredItems().length).toBe(1);
  });

  it('filters providers by balance status', async () => {
    await createComponent();

    component.onStatusFilterChange('LIVE');
    await harness.fixture.whenStable();
    expect(component.filteredItems().length).toBe(1);
    expect(component.filteredItems()[0].providerKey).toBe('anthropic');

    component.onStatusFilterChange('DECLARED_ONLY');
    await harness.fixture.whenStable();
    expect(component.filteredItems().length).toBe(1);
    expect(component.filteredItems()[0].providerKey).toBe('openai');

    component.onStatusFilterChange('all');
    await harness.fixture.whenStable();
    expect(component.filteredItems().length).toBe(2);
  });

  it('sorts providers according to sortBy option', async () => {
    await createComponent();

    // Default is name-asc: Anthropic, OpenAI
    expect(component.filteredItems()[0].displayName).toBe('Anthropic');
    expect(component.filteredItems()[1].displayName).toBe('OpenAI');

    component.onSortChange('name-desc');
    await harness.fixture.whenStable();
    expect(component.filteredItems()[0].displayName).toBe('OpenAI');
    expect(component.filteredItems()[1].displayName).toBe('Anthropic');

    // funded-desc: OpenAI (500) > Anthropic (300)
    component.onSortChange('funded-desc');
    await harness.fixture.whenStable();
    expect(component.filteredItems()[0].displayName).toBe('OpenAI');

    // consumed-desc: OpenAI (125.5) > Anthropic (50)
    component.onSortChange('consumed-desc');
    await harness.fixture.whenStable();
    expect(component.filteredItems()[0].displayName).toBe('OpenAI');

    // remaining-desc: OpenAI (374.5) > Anthropic (250)
    component.onSortChange('remaining-desc');
    await harness.fixture.whenStable();
    expect(component.filteredItems()[0].displayName).toBe('OpenAI');

    // remaining-asc: Anthropic (250) < OpenAI (374.5)
    component.onSortChange('remaining-asc');
    await harness.fixture.whenStable();
    expect(component.filteredItems()[0].displayName).toBe('Anthropic');
  });

  it('rowActions_rendered_asTheLibraryIconButtonWithAnAccessibleName', async () => {
    await createComponent();

    const triggers = host().querySelectorAll<HTMLElement>(
      'generic-dropdown button.tpi-btn.tpi-btn-ghost.tpi-btn-sm.tpi-btn-icon',
    );

    expect(triggers.length).toBe(2);
    expect(triggers[0].getAttribute('aria-label')).toBe('Acciones de Anthropic');
    expect(host().querySelector('td generic-button')).toBeNull();
  });

  it('rowActions_setFundsSelected_opensTheDrawerForThatProvider', async () => {
    await createComponent();
    const open = vi.spyOn(component, 'openFundsDrawer');

    (component as unknown as { onRowAction(key: string, id: string): void }).onRowAction(
      'openai',
      'setFunds',
    );

    expect(open).toHaveBeenCalledWith(MOCK_PROVIDERS_DATA.items[0]);
  });

  it('sortHeader_renderedForEveryDataColumn_exceptActions', async () => {
    await createComponent();

    const sortable = host().querySelectorAll('th.tpi-sortable-th');
    const headers = host().querySelectorAll('th');

    expect(sortable.length).toBe(7);
    expect(headers.length).toBe(8);
  });

  it('sortHeader_clicked_ordersEveryProviderAndKeepsTheSortInTheUrl', async () => {
    // GIVEN
    await createComponent();
    const router = TestBed.inject(Router);
    const fundedHeader = host().querySelectorAll<HTMLElement>('th.tpi-sortable-th')[1];

    // WHEN: first click is ascending (Anthropic 300 < OpenAI 500)
    fundedHeader.querySelector('button')!.click();
    await harness.fixture.whenStable();

    // THEN
    expect(router.url).toContain('sort=funded-asc');
    expect(component.filteredItems()[0].displayName).toBe('Anthropic');
    expect(host().querySelectorAll('th.tpi-sortable-th')[1].getAttribute('aria-sort')).toBe(
      'ascending',
    );

    // WHEN: second click flips it
    host().querySelectorAll<HTMLElement>('th.tpi-sortable-th')[1].querySelector('button')!.click();
    await harness.fixture.whenStable();

    // THEN
    expect(router.url).toContain('sort=funded-desc');
    expect(component.filteredItems()[0].displayName).toBe('OpenAI');
    expect(host().querySelectorAll('th.tpi-sortable-th')[1].getAttribute('aria-sort')).toBe(
      'descending',
    );
  });

  it('sortSelect_changed_movesTheSortedHeader', async () => {
    // GIVEN
    await createComponent();

    // WHEN
    component.onSortChange('remaining-desc');
    await harness.fixture.whenStable();

    // THEN: the arrow follows the URL, not only the header clicks
    const headers = host().querySelectorAll('th.tpi-sortable-th');
    expect(headers[3].getAttribute('aria-sort')).toBe('descending');
    expect(headers[0].getAttribute('aria-sort')).toBeNull();
  });

  it('onTableSortChange_columnWithoutSortField_isIgnored', async () => {
    await createComponent();
    const router = TestBed.inject(Router);

    component.onTableSortChange({ key: 'actions', direction: 'asc' });
    await harness.fixture.whenStable();

    expect(router.url).not.toContain('sort=');
  });

  it('paginates providers and resets page when search or status filter changes', async () => {
    await createComponent();

    component.onPageSizeChange(1);
    await harness.fixture.whenStable();
    expect(component.paginatedItems().length).toBe(1);
    expect(component.page()).toBe(0);
    expect(component.paginatedItems()[0].displayName).toBe('Anthropic');

    component.onPageChange(1);
    await harness.fixture.whenStable();
    expect(component.page()).toBe(1);
    expect(component.paginatedItems().length).toBe(1);
    expect(component.paginatedItems()[0].displayName).toBe('OpenAI');

    // Changing search resets page to 0
    component.onSearchChange('OpenAI');
    await harness.fixture.whenStable();
    expect(component.page()).toBe(0);
    expect(component.paginatedItems().length).toBe(1);

    // Changing status filter resets page to 0
    component.onPageChange(1);
    await harness.fixture.whenStable();
    component.onStatusFilterChange('all');
    await harness.fixture.whenStable();
    expect(component.page()).toBe(0);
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
