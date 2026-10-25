import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../../core/services/toast.service';
import { fakeResource } from '../../data-access/fake-resource.testing';
import { LlmProvidersService } from '../../data-access/llm-providers.service';
import { LlmProvidersPageComponent } from './llm-providers-page.component';
import { AiConsumptionService } from '../../../17-ai-consumption/data-access/ai-consumption.service';

describe('LlmProvidersPageComponent', () => {
  it('usesThePlatformScopeAndSendsToModelsWhenAProviderIsInUse', () => {
    const resource = fakeResource<readonly never[]>([]);
    const route = {} as ActivatedRoute;
    TestBed.configureTestingModule({
      imports: [LlmProvidersPageComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: LlmProvidersService,
          useValue: {
            cardsResource: (): typeof resource => resource,
            protocolsResource: (): typeof resource => resource,
            statusResource: (): typeof resource => resource,
          },
        },
        { provide: ToastService, useValue: {} },
        { provide: AiConsumptionService, useValue: { changeKeyFunds: vi.fn() } },
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LlmProvidersPageComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.scope).toEqual({ kind: 'global' });
    fixture.componentInstance.goToModels();
    expect(navigate).toHaveBeenCalledWith(['../models'], { relativeTo: route });
  });

  it('drawsTheAddActionInThePageHeaderOnceThePanelHasItsScope', () => {
    // GIVEN protocols that read the panel's scope, as the real resource does
    const resource = fakeResource<readonly never[]>([]);
    const protocols = (scope: () => unknown): unknown => ({
      ...resource,
      isLoading: (): boolean => {
        scope();
        return false;
      },
    });
    TestBed.configureTestingModule({
      imports: [LlmProvidersPageComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: LlmProvidersService,
          useValue: {
            cardsResource: (): typeof resource => resource,
            protocolsResource: protocols,
            statusResource: (): typeof resource => resource,
          },
        },
        { provide: ToastService, useValue: {} },
        { provide: AiConsumptionService, useValue: { changeKeyFunds: vi.fn() } },
        provideRouter([]),
      ],
    });

    // WHEN
    const fixture = TestBed.createComponent(LlmProvidersPageComponent);
    fixture.detectChanges();

    // THEN the header carries the action and the panel does not repeat it
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-page [actions] generic-button')?.textContent).toContain(
      'Agregar proveedor',
    );
    expect(element.querySelector('app-llm-providers-panel generic-button.head')).toBeNull();
    expect(element.querySelector('app-llm-providers-panel .head')).toBeNull();
  });
});
