import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { GLOBAL_SCOPE } from '../../../09-llm-providers/data-access/llm-provider.models';
import {
  ConsumptionFilters,
  CredentialFunds,
  CredentialsConsumption,
  ProvidersConsumption,
} from '../../data-access/ai-consumption.models';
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
      keys: 2,
      withoutKeyUsd: '0.0800',
      periodSpentUsd: '12.3400',
      periodWithoutKeyUsd: '0.0200',
    },
    {
      providerKey: 'anthropic',
      displayName: 'Anthropic',
      fundedUsd: '300.0000',
      consumedUsd: '50.0000',
      remainingUsd: '250.0000',
      liveStatus: 'DECLARED_ONLY',
      liveCredit: null,
      lastFundsUpdate: null,
      keys: 1,
      withoutKeyUsd: '0.0000',
      periodSpentUsd: '0.5000',
      periodWithoutKeyUsd: '0.0000',
    },
  ],
};

const GROQ_A: CredentialFunds = {
  credentialId: '11111111-1111-4111-8111-111111111111',
  providerKey: 'openai',
  displayName: 'Groq A',
  scope: 'GLOBAL',
  courseCohortId: null,
  fundedUsd: '20.0000',
  consumedUsd: '25.0000',
  remainingUsd: '-5.0000',
  since: '2026-10-01T10:00:00Z',
  lastMovement: { kind: 'SET', amountUsd: '20.0000', by: 'admin-1', at: '2026-10-01T10:00:00Z' },
};

const COURSE_KEY: CredentialFunds = {
  credentialId: '22222222-2222-4222-8222-222222222222',
  providerKey: 'anthropic',
  displayName: 'Claude del curso',
  scope: 'COURSE',
  courseCohortId: '33333333-3333-4333-8333-333333333333',
  fundedUsd: '0.0000',
  consumedUsd: '1.0000',
  remainingUsd: '-1.0000',
  since: null,
  lastMovement: null,
};

const MOCK_CREDENTIALS: CredentialsConsumption = { items: [GROQ_A, COURSE_KEY] };

describe('ConsumptionProvidersPageComponent', () => {
  let harness: RouterTestingHarness;
  let component: ConsumptionProvidersPageComponent;
  let mockResource: HttpResourceRef<ProvidersConsumption | undefined> & {
    reload: ReturnType<typeof vi.fn>;
  };
  let keysResource: HttpResourceRef<CredentialsConsumption | undefined> & {
    reload: ReturnType<typeof vi.fn>;
  };
  let providersFilters: (() => ConsumptionFilters | undefined) | undefined;
  let keysFilters: (() => ConsumptionFilters | undefined) | undefined;
  let canEditFunds = true;

  const createComponent = async (
    serviceResponse: ProvidersConsumption | null = MOCK_PROVIDERS_DATA,
    serviceError: unknown = null,
    url = PAGE_URL,
  ): Promise<void> => {
    mockResource = createMockResource(serviceResponse, serviceError);
    keysResource = createMockResource(MOCK_CREDENTIALS);
    const mockService: Partial<AiConsumptionService> = {
      providersResource: filters => {
        providersFilters = filters;
        return mockResource;
      },
      credentialsResource: filters => {
        keysFilters = filters;
        return keysResource;
      },
      changeKeyFunds: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [ConsumptionProvidersPageComponent],
      providers: [
        provideRouter([
          { path: 'admin/ai-consumption/providers', component: ConsumptionProvidersPageComponent },
        ]),
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: mockService },
        { provide: PermissionsService, useValue: { can: () => canEditFunds } },
      ],
    });

    harness = await RouterTestingHarness.create();
    component = await harness.navigateByUrl(url, ConsumptionProvidersPageComponent);
  };

  const host = (): HTMLElement => harness.routeNativeElement!;

  it('globalFunds_readOnlyWithoutTheConsumptionWriteCode', async () => {
    canEditFunds = false;
    await createComponent();

    expect(component.canEditFunds()).toBe(false);
    canEditFunds = true;
  });

  it('renders title, notice, view toggle, and table by default', async () => {
    await createComponent();

    expect(host().textContent).toContain('Saldo por proveedor');
    expect(host().querySelector('.table-container generic-table')).not.toBeNull();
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
    expect(panel?.querySelector('.step')?.textContent).toContain('El saldo se lleva por key');
  });

  it('lastUpdate_missing_showsAPlainDashInTheTableAndInTheCards', async () => {
    // GIVEN: Anthropic has no funds update, so it has no date to show
    await createComponent();

    // THEN: table, with no broken characters
    const tableText = host().querySelector('.table-container generic-table')?.textContent ?? '';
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
    expect(host().querySelector('.table-container generic-table')).toBeNull();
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
    expect(host().querySelector('.table-container generic-table')).toBeNull();

    // WHEN: back to the table, the default, so it leaves the URL
    component.onViewModeChange('list');
    await harness.fixture.whenStable();

    // THEN
    expect(router.url).not.toContain('view=');
    expect(host().querySelector('.table-container generic-table')).not.toBeNull();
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

  it('offers only the balance states the service can return', async () => {
    await createComponent();

    // GIVEN a service that only declares balances today
    // WHEN the status filter is read
    // THEN there is no option for a live balance the service never sends
    expect(component.statusOptions().map(option => option.value)).toEqual(['all', 'DECLARED_ONLY']);
    expect(component.statusOptions().map(option => option.label)).not.toContain('Saldo en vivo');
  });

  it('filters every provider under the only declared state, and falls back from a live deep link', async () => {
    await createComponent();

    component.onStatusFilterChange('DECLARED_ONLY');
    await harness.fixture.whenStable();
    expect(component.filteredItems().length).toBe(2);

    // An old or hand-written ?status=LIVE no longer matches any row: it shows them all instead.
    await harness.navigateByUrl(`${PAGE_URL}?status=LIVE`, ConsumptionProvidersPageComponent);
    await harness.fixture.whenStable();
    expect(component.statusFilter()).toBe('all');
    expect(component.filteredItems().length).toBe(2);
    expect(TestBed.inject(Router).url).not.toContain('status=');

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

  it('providerRows_carryNoFundsAction_andSayWhatTheyAddUp', async () => {
    // GIVEN the balance is kept per key since 4.17.0
    await createComponent();
    const providers = host().querySelector<HTMLElement>('.table-container')!;

    // THEN a provider is a subtotal: no "Fijar saldo total", only its keys and its usage
    // without a key
    expect(providers.querySelector('generic-dropdown')).toBeNull();
    expect(providers.querySelector('generic-button')).toBeNull();
    expect(providers.textContent).not.toContain('Fijar saldo total');
    expect(providers.textContent).toContain('1 key');
    expect(providers.textContent).toMatch(/2 keys · US\$\s?0,08 sin key/);
  });

  it('period_byDefault_isTheCurrentMonth_forTheProvidersAndTheKeys', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 23, 12, 0, 0));
    try {
      await createComponent();

      const expected = { from: '2026-10-01', to: '2026-10-23', includeNonAi: false };
      expect(providersFilters?.()).toEqual(expected);
      expect(keysFilters?.()).toEqual(expected);
      expect(component.from()).toBe('2026-10-01');
      expect(component.to()).toBe('2026-10-23');
    } finally {
      vi.useRealTimers();
    }
  });

  it('period_inTheUrl_isWhatTheProvidersAndTheKeysAskFor', async () => {
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?from=2026-09-01&to=2026-09-30`);

    expect(providersFilters?.()).toEqual({
      from: '2026-09-01',
      to: '2026-09-30',
      includeNonAi: false,
    });
    expect(keysFilters?.()).toEqual(providersFilters?.());
  });

  it('period_inTheUrlThatIsNotADay_fallsBackToTheDefault', async () => {
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?from=basura&to=2026-13-45`);

    expect(component.from()).toBe(component.defaultFrom);
    expect(component.to()).toBe(component.today);
  });

  it('period_startMovedAfterTheEnd_movesTheEndWithIt_andAnEndBeforeTheStartMovesTheStart', async () => {
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?from=2026-09-01&to=2026-09-30`);
    const router = TestBed.inject(Router);

    component.onFromChange('2026-10-05');
    await harness.fixture.whenStable();
    expect(router.url).toContain('from=2026-10-05');
    expect(router.url).toContain('to=2026-10-05');

    component.onToChange('2026-09-15');
    await harness.fixture.whenStable();
    expect(router.url).toContain('from=2026-09-15');
    expect(router.url).toContain('to=2026-09-15');

    component.onFromChange('');
    await harness.fixture.whenStable();
    expect(router.url).toContain('from=2026-09-15');
  });

  it('periodSpent_shownPerProvider_withWhatItSpentWithoutAKeyBelow', async () => {
    await createComponent();
    const providers = host().querySelector<HTMLElement>('.table-container')!;

    const text = providers.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Gasto del período');
    expect(text).toMatch(/US\$\s?12,34/);
    expect(text).toMatch(/\+ US\$\s?0,02 sin key/);
    expect(providers.querySelectorAll('.period-without-key').length).toBe(1);
  });

  it('periodSpent_sortedDescending_putsTheProviderThatSpentMoreFirst', async () => {
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?sort=periodSpent-desc`);

    expect(component.filteredItems().map(item => item.providerKey)).toEqual([
      'openai',
      'anthropic',
    ]);
  });

  it('cards_showWhatEachProviderAddsUp_withoutAFundsButton', async () => {
    await createComponent(MOCK_PROVIDERS_DATA, null, `${PAGE_URL}?view=cards`);

    const cards = host().querySelector<HTMLElement>('.cards-grid')!;

    expect(cards.querySelector('generic-button')).toBeNull();
    expect(cards.textContent).toContain('2 keys');
    expect(cards.textContent).toContain('Gasto del período');
    expect(cards.textContent).toMatch(/\+ US\$\s?0,02 sin key/);
  });

  it('keys_listedBelow_withTheirScopeAndTheSpentOnesInRed', async () => {
    await createComponent();

    const keys = host().querySelector<HTMLElement>('app-key-funds-table')!;

    expect(host().textContent).toContain('Saldo por key');
    expect(keys.textContent).toContain('Groq A');
    expect(keys.textContent).toContain('Claude del curso');
    expect(keys.textContent).toContain('Curso');
    expect(keys.querySelectorAll('.remaining.spent').length).toBe(2);
  });

  it('keys_searched_filtersTheKeysByTheirProviderToo', async () => {
    await createComponent();

    component.onSearchChange('anthropic');
    await harness.fixture.whenStable();

    expect(component.filteredKeys()).toEqual([COURSE_KEY]);

    component.onSearchChange('groq');
    expect(component.filteredKeys()).toEqual([GROQ_A]);
  });

  it('keyLoad_picked_opensTheKeyFormOnTheAdminApi', async () => {
    // GIVEN the admin loads global and course keys alike through the consumption API
    await createComponent();
    const open = vi.spyOn(component.keyFundsDrawer(), 'openFor');

    // WHEN
    component.onKeyLoad({ credential: COURSE_KEY, kind: 'TOP_UP' });

    // THEN
    expect(open).toHaveBeenCalledWith(
      {
        scope: GLOBAL_SCOPE,
        credentialId: COURSE_KEY.credentialId,
        displayName: 'Claude del curso',
        funds: COURSE_KEY,
      },
      'TOP_UP',
    );
  });

  it('sortHeader_renderedForEveryDataColumn_exceptKeys', async () => {
    await createComponent();
    const providers = host().querySelector<HTMLElement>('.table-container')!;

    const sortable = providers.querySelectorAll('th.tpi-sortable-th');
    const headers = providers.querySelectorAll('th');

    expect(sortable.length).toBe(8);
    expect(headers.length).toBe(9);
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

    component.onTableSortChange({ key: 'keys', direction: 'asc' });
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

  it('fundsUpdated_reloadsTheKeysAndTheProviderSubtotals', async () => {
    await createComponent();

    component.onFundsUpdated();

    expect(keysResource.reload).toHaveBeenCalled();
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
