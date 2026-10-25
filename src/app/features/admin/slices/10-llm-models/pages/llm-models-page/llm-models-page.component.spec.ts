import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { LlmProvidersService } from '../../../09-llm-providers/data-access/llm-providers.service';
import { FunctionModelsService } from '../../data-access/function-models.service';
import { LlmModelsPageComponent } from './llm-models-page.component';

describe('LlmModelsPageComponent', () => {
  it('usesThePlatformScopeAndSendsTheCandidateToCalibration', () => {
    const resource = (): FakeResource<readonly never[]> => fakeResource<readonly never[]>([]);
    const single = (): FakeResource<undefined> => fakeResource(undefined);
    const route = {} as ActivatedRoute;
    TestBed.configureTestingModule({
      imports: [LlmModelsPageComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: LlmProvidersService,
          useValue: { cardsResource: resource, protocolsResource: resource, testExisting: vi.fn() },
        },
        {
          provide: FunctionModelsService,
          useValue: {
            tutorResource: single,
            singleResource: single,
            chatModerationChainResource: single,
            activeEvaluatorResource: single,
            evaluatorCandidateResource: single,
            overridesResource: resource,
            courseAssignmentsResource: resource,
            courseDeploymentsResource: resource,
          },
        },
        { provide: ToastService, useValue: {} },
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LlmModelsPageComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.scope).toEqual({ kind: 'global' });
    fixture.componentInstance.goToCalibration();
    expect(navigate).toHaveBeenCalledWith(['../golden-set/runs'], { relativeTo: route });
  });
});
