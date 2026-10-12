import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ProvidersConsumption } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { ConsumptionProvidersPageComponent } from './consumption-providers-page.component';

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
  let fixture: ComponentFixture<ConsumptionProvidersPageComponent>;
  let component: ConsumptionProvidersPageComponent;
  let mockResource: HttpResourceRef<ProvidersConsumption | undefined> & {
    reload: ReturnType<typeof vi.fn>;
  };
  let mockService: Partial<AiConsumptionService>;

  const createComponent = (
    serviceResponse: ProvidersConsumption | null = MOCK_PROVIDERS_DATA,
    serviceError: unknown = null,
  ): void => {
    mockResource = createMockResource(serviceResponse, serviceError);
    mockService = {
      providersResource: (): HttpResourceRef<ProvidersConsumption | undefined> => mockResource,
      updateProviderFunds: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [ConsumptionProvidersPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: mockService },
      ],
    });

    fixture = TestBed.createComponent(ConsumptionProvidersPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  it('renders title, notice, view toggle, and table by default', () => {
    createComponent();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Saldo por proveedor');
    expect(host.textContent).toContain('Importes estimados');
    expect(host.querySelector('generic-table')).not.toBeNull();
    expect(host.querySelector('.cards-grid')).toBeNull();
  });

  it('switches between list and cards view mode', () => {
    createComponent();

    component.onViewModeChange('cards');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.cards-grid')).not.toBeNull();
    expect(host.querySelector('generic-table')).toBeNull();

    component.onViewModeChange('list');
    fixture.detectChanges();
    expect(host.querySelector('generic-table')).not.toBeNull();
  });

  it('formats rows accurately with locale currency and percentages', () => {
    createComponent();

    const rows = component.rows();
    expect(rows.length).toBe(2);
    expect(rows[0]['provider']).toBe('OpenAI');
    expect(rows[0]['funded']).toContain('500');
    expect(rows[0]['consumedPct']).toContain('%');
  });

  it('toggles includeNonAi checkbox and updates state', () => {
    createComponent();

    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(input).not.toBeNull();
    if (input) {
      input.checked = true;
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    expect(component.includeNonAi()).toBe(true);
  });

  it('renders empty state when there are no provider items', () => {
    createComponent({ estimated: false, items: [] });

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No hay proveedores con consumo');
  });

  it('renders error state with retry when service fails', () => {
    createComponent(
      null,
      new HttpErrorResponse({ status: 503, error: { error: 'dependency_unavailable' } }),
    );

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No se pudo cargar el consumo');
    expect(host.textContent).toContain('El servicio de IA no responde en este momento.');
  });

  it('opens funds drawer when clicking set funds action', () => {
    createComponent();

    const drawer = component.fundsDrawer();
    expect(drawer).toBeTruthy();
    if (drawer) {
      const openSpy = vi.spyOn(drawer, 'openFor');
      component.openFundsDrawer(MOCK_PROVIDERS_DATA.items[0]);
      expect(openSpy).toHaveBeenCalledWith(MOCK_PROVIDERS_DATA.items[0]);
    }
  });

  it('reloads query when drawer emits fundsUpdated', () => {
    createComponent();

    component.onFundsUpdated(MOCK_PROVIDERS_DATA.items[0]);
    expect(mockResource.reload).toHaveBeenCalled();
  });
});
