import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ProviderConsumption, ProviderFundsRequest } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { ProviderFundsDrawerComponent } from './provider-funds-drawer.component';

describe('ProviderFundsDrawerComponent', () => {
  let component: ProviderFundsDrawerComponent;
  let fixture: ComponentFixture<ProviderFundsDrawerComponent>;
  let aiServiceMock: {
    updateProviderFunds: ReturnType<
      typeof vi.fn<
        (
          providerKey: string,
          payload: ProviderFundsRequest,
          idempotencyKey: string,
        ) => Observable<ProviderConsumption>
      >
    >;
  };
  let toastServiceMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const mockProvider: ProviderConsumption = {
    providerKey: 'openai',
    displayName: 'OpenAI',
    fundedUsd: '500.0000',
    consumedUsd: '150.0000',
    remainingUsd: '350.0000',
    liveStatus: 'DECLARED_ONLY',
    liveCredit: null,
    lastFundsUpdate: { by: 'admin-1', at: '2026-10-01T12:00:00Z' },
  };

  beforeEach(async () => {
    aiServiceMock = {
      updateProviderFunds:
        vi.fn<
          (
            providerKey: string,
            payload: ProviderFundsRequest,
            idempotencyKey: string,
          ) => Observable<ProviderConsumption>
        >(),
    };
    toastServiceMock = {
      success: vi.fn(),
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ProviderFundsDrawerComponent],
      providers: [
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: aiServiceMock },
        { provide: ToastService, useValue: toastServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProviderFundsDrawerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates component and starts closed', () => {
    expect(component).toBeTruthy();
    expect(component.open()).toBe(false);
  });

  it('openFor sets provider and initializes form cleanly', () => {
    component.openFor(mockProvider);
    fixture.detectChanges();

    expect(component.open()).toBe(true);
    expect(component.provider()).toEqual(mockProvider);
    expect(component.amount()).toBe('500.0000');
    expect(component.reason()).toBe('');
    expect(component.amountError()).toBe('');
  });

  it('validates required and invalid amount', () => {
    component.openFor(mockProvider);
    component.amount.set('');
    component.reason.set('Valid reason');

    component.submit();

    expect(component.amountError()).toContain('obligatorio');
    expect(aiServiceMock.updateProviderFunds).not.toHaveBeenCalled();

    component.amount.set('not-a-number');
    component.submit();
    expect(component.amountError()).toContain('positivo');
    expect(aiServiceMock.updateProviderFunds).not.toHaveBeenCalled();
  });

  it('validates required and max length reason', () => {
    component.openFor(mockProvider);
    component.amount.set('600.00');
    component.reason.set('');

    component.submit();

    expect(component.reasonError()).toContain('obligatorio');
    expect(aiServiceMock.updateProviderFunds).not.toHaveBeenCalled();

    component.reason.set('a'.repeat(501));
    component.submit();
    expect(component.reasonError()).toContain('500');
    expect(aiServiceMock.updateProviderFunds).not.toHaveBeenCalled();
  });

  it('submits valid funds payload with idempotency key and closes on success', () => {
    const updatedProvider: ProviderConsumption = {
      ...mockProvider,
      fundedUsd: '600.0000',
      remainingUsd: '450.0000',
    };
    aiServiceMock.updateProviderFunds.mockReturnValue(of(updatedProvider));
    const emitSpy = vi.spyOn(component.fundsUpdated, 'emit');

    component.openFor(mockProvider);
    component.amount.set('600.0000');
    component.reason.set('Monthly adjustment');

    component.submit();

    expect(aiServiceMock.updateProviderFunds).toHaveBeenCalled();
    const firstCall = aiServiceMock.updateProviderFunds.mock.calls[0] as unknown[];
    expect(firstCall[0]).toBe('openai');
    expect(firstCall[1]).toEqual({ amountUsd: '600.0000', reason: 'Monthly adjustment' });
    expect(typeof firstCall[2]).toBe('string');
    expect((firstCall[2] as string).length).toBeGreaterThan(0);
    expect(toastServiceMock.success).toHaveBeenCalled();
    expect(emitSpy).toHaveBeenCalledWith(updatedProvider);
    expect(component.open()).toBe(false);
  });

  it('handles 422 invalid_amount failure from service', () => {
    aiServiceMock.updateProviderFunds.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              type: 'urn:tpi:llm:problem:invalid-amount',
              error: 'invalid_amount',
              minimumUsd: '150.0000',
            },
          }),
      ),
    );

    component.openFor(mockProvider);
    component.amount.set('100.00');
    component.reason.set('Reduce funds below consumed');

    component.submit();

    expect(component.isSubmitting()).toBe(false);
    expect(component.amountError()).toBeTruthy();
    expect(component.generalError()).toBe('');
  });

  it('validates that the amount must be different from current funded balance', () => {
    component.openFor(mockProvider);
    component.amount.set('500.0000');
    component.reason.set('Some reason');

    component.submit();

    expect(component.amountError()).toBe(
      TestBed.inject(I18nPort).t('admin.aiConsumption.drawer.errors.amountUnchanged'),
    );
    expect(aiServiceMock.updateProviderFunds).not.toHaveBeenCalled();
    expect(component.isAmountUnchanged()).toBe(true);
  });

  it('submit_sameTotalWrittenWithoutDecimals_isStillUnchanged', () => {
    // GIVEN the current total is "500.0000" and the admin types it as "500"
    component.openFor(mockProvider);
    component.amount.set('500');
    component.reason.set('Some reason');

    // WHEN
    component.submit();

    // THEN no request: it is the same money
    expect(component.isAmountUnchanged()).toBe(true);
    expect(component.amountError()).toBe(
      TestBed.inject(I18nPort).t('admin.aiConsumption.drawer.errors.amountUnchanged'),
    );
    expect(aiServiceMock.updateProviderFunds).not.toHaveBeenCalled();
  });

  it('saveButton_withTheCurrentTotal_staysEnabledAndExplainsOnClick', () => {
    // GIVEN the drawer just opened, with the current total already in the field
    component.openFor(mockProvider);
    component.reason.set('Some reason');
    fixture.detectChanges();
    const save = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('.drawer-actions button'),
    ).at(-1);
    expect(save).toBeDefined();

    // WHEN
    expect(save!.disabled).toBe(false);
    save!.click();
    fixture.detectChanges();

    // THEN the field says why nothing was saved
    expect(component.amountError()).toBe(
      TestBed.inject(I18nPort).t('admin.aiConsumption.drawer.errors.amountUnchanged'),
    );
    expect(aiServiceMock.updateProviderFunds).not.toHaveBeenCalled();
  });

  it('handles 503 retry_after and locks submission temporarily', () => {
    vi.useFakeTimers();
    try {
      aiServiceMock.updateProviderFunds.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 503,
              error: {
                type: 'urn:tpi:llm:problem:dependency-unavailable',
                error: 'dependency_unavailable',
                retryAfter: 2,
              },
            }),
        ),
      );

      component.openFor(mockProvider);
      component.amount.set('700.00');
      component.reason.set('Retry test');

      component.submit();

      expect(component.retryAfterSeconds()).toBe(2);
      expect(component.retryLocked()).toBe(true);

      // Trying to submit while locked does nothing
      aiServiceMock.updateProviderFunds.mockClear();
      component.submit();
      expect(aiServiceMock.updateProviderFunds).not.toHaveBeenCalled();

      vi.advanceTimersByTime(2000);
      expect(component.retryLocked()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reuses idempotency key on retry with the exact same payload', () => {
    aiServiceMock.updateProviderFunds.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );

    component.openFor(mockProvider);
    component.amount.set('700.00');
    component.reason.set('Retry test');

    component.submit();
    const firstCallKey = aiServiceMock.updateProviderFunds.mock.calls[0][2];

    // Retry with identical amount and reason
    component.submit();
    const secondCallKey = aiServiceMock.updateProviderFunds.mock.calls[1][2];

    expect(secondCallKey).toBe(firstCallKey);
  });

  it('generates a new idempotency key when payload changes', () => {
    aiServiceMock.updateProviderFunds.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );

    component.openFor(mockProvider);
    component.amount.set('700.00');
    component.reason.set('Initial attempt');

    component.submit();
    const firstCallKey = aiServiceMock.updateProviderFunds.mock.calls[0][2];

    // Change reason
    component.reason.set('Modified reason');
    component.submit();
    const secondCallKey = aiServiceMock.updateProviderFunds.mock.calls[1][2];

    expect(secondCallKey).not.toBe(firstCallKey);
  });

  it('resets idempotency tracker when switching provider in openFor', () => {
    aiServiceMock.updateProviderFunds.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );

    component.openFor(mockProvider);
    component.amount.set('700.00');
    component.reason.set('Provider 1 attempt');
    component.submit();
    const firstCallKey = aiServiceMock.updateProviderFunds.mock.calls[0][2];

    const otherProvider = { ...mockProvider, providerKey: 'anthropic', displayName: 'Anthropic' };
    component.openFor(otherProvider);
    component.amount.set('700.00');
    component.reason.set('Provider 1 attempt');
    component.submit();
    const secondCallKey = aiServiceMock.updateProviderFunds.mock.calls[1][2];

    expect(secondCallKey).not.toBe(firstCallKey);
  });
});
