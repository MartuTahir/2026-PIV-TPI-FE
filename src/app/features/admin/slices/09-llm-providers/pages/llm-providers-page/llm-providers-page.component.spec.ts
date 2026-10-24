import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../../core/services/toast.service';
import { fakeResource } from '../../data-access/fake-resource.testing';
import { LlmProvidersService } from '../../data-access/llm-providers.service';
import { LlmProvidersPageComponent } from './llm-providers-page.component';

describe('LlmProvidersPageComponent', () => {
  it('usesThePlatformScopeAndSendsToModelsWhenAProviderIsInUse', () => {
    const resource = fakeResource<readonly never[]>([]);
    const navigate = vi.fn((..._args: unknown[]) => Promise.resolve(true));
    const route = {};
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
        { provide: Router, useValue: { navigate } },
        { provide: ActivatedRoute, useValue: route },
      ],
    });
    const fixture = TestBed.createComponent(LlmProvidersPageComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.scope).toEqual({ kind: 'global' });
    fixture.componentInstance.goToModels();
    expect(navigate).toHaveBeenCalledWith(['../models'], { relativeTo: route });
  });
});
